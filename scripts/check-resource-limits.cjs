/**
 * Bounded resource management check.
 *
 * Loads lib/concurrency.ts (no network, no Next server) and proves:
 * - the resolver queue caps active jobs and rejects excess work quickly;
 * - an aborted queued job leaves the queue without touching active work;
 * - releasing a job starts the next queued job (FIFO);
 * - the proxy-transfer limiter caps active transfers and releases once.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(path.join(process.cwd(), "lib/concurrency.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

class AppError extends Error {
  constructor(code, message, hint) {
    super(message);
    this.code = code;
    this.hint = hint;
  }
}
const moduleExports = {};
new Function("exports", "require", "module", compiled)(
  moduleExports,
  (name) => {
    if (name === "@/lib/errors") return { AppError };
    throw new Error("unexpected import " + name);
  },
  { exports: moduleExports },
);

const { withResolveSlot, tryAcquireTransferSlot } = moduleExports;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function main() {
  process.env.RESOLVE_CONCURRENCY = "2";
  process.env.RESOLVE_QUEUE_MAX = "2";
  process.env.DOWNLOAD_CONCURRENCY = "2";
  delete globalThis.__lamptikResolveQueue;
  delete globalThis.__lamptikTransferCount;

  let active = 0;
  let maxActive = 0;
  const gates = [deferred(), deferred(), deferred()];
  const started = [];
  const run = (index, signal) =>
    withResolveSlot(signal, async () => {
      started.push(index);
      active += 1;
      maxActive = Math.max(maxActive, active);
      try {
        return await gates[index].promise;
      } finally {
        active -= 1;
      }
    });

  const first = run(0);
  const second = run(1);
  await Promise.resolve();
  assert.deepEqual(started, [0, 1], "two jobs run immediately");

  const abortController = new AbortController();
  const third = run(2, abortController.signal);
  const fourth = run(2);
  await Promise.resolve();
  assert.equal(started.length, 2, "queued jobs wait for a slot");

  await assert.rejects(
    run(2),
    (error) => error.code === "RATE_LIMITED",
    "queue overflow fails fast with RATE_LIMITED",
  );

  abortController.abort();
  await assert.rejects(third, (error) => error.name === "AbortError", "queued abort rejects");
  assert.equal(started.length, 2, "aborted waiter never runs");

  gates[0].resolve("a");
  assert.equal(await first, "a");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(started, [0, 1, 2], "released slot starts the waiting job");
  assert.equal(maxActive, 2, "active resolves never exceed the cap");

  gates[1].resolve("b");
  gates[2].resolve("c");
  await Promise.all([second, fourth]);
  assert.equal(globalThis.__lamptikResolveQueue.active, 0, "active count returns to zero");

  const releaseA = tryAcquireTransferSlot();
  const releaseB = tryAcquireTransferSlot();
  assert.ok(releaseA && releaseB, "two transfer slots acquired");
  assert.equal(tryAcquireTransferSlot(), null, "third transfer slot is refused");
  releaseA();
  releaseA();
  const releaseC = tryAcquireTransferSlot();
  assert.ok(releaseC, "released slot can be acquired again");
  assert.equal(tryAcquireTransferSlot(), null, "double release does not add capacity");
  releaseB();
  releaseC();
  assert.ok(tryAcquireTransferSlot(), "all slots available after release");
  assert.equal(globalThis.__lamptikTransferCount.active, 1, "one active transfer remains");

  console.log("resource limits: bounded resolve queue (2 active / 2 queued), abort removal, FIFO, overflow refusal, transfer cap 2");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.log("FAIL", error?.name, error?.message);
    process.exit(1);
  },
);
