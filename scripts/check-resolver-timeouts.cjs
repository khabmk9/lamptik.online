/**
 * Timeout architecture guard for `lib/load-balancer.ts`.
 *
 * The old waterfall gave every provider 4.5s regardless of its real work, so
 * a healthy slow provider was discarded. The replacement must still behave
 * under every controlled delay: a slow provider inside its own budget wins,
 * a timed-out provider is aborted and fails over, an external deadline or
 * disconnect cancels the running provider without tripping the circuit
 * breaker, a cancelled operation cannot overwrite a later success, and no
 * late rejection escapes unhandled.
 */
const fs = require("node:fs");
const ts = require("typescript");
const assert = require("node:assert/strict");

const src = fs.readFileSync("lib/load-balancer.ts", "utf8");
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", js)(mod.exports, require, mod);
const { runWaterfall, waterfallHealthSnapshot } = mod.exports;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let unhandled = 0;
process.on("unhandledRejection", () => {
  unhandled += 1;
});
const abortedSignals = [];

function slowProvider(name, delay, timeoutMs, value = name) {
  return {
    name,
    timeoutMs,
    fn: (signal) => {
      signal.addEventListener("abort", () => abortedSignals.push(name), { once: true });
      return sleep(delay).then(() => ({ value, abortedAtEnd: signal.aborted }));
    },
  };
}

(async () => {
  // 1. Controlled slow providers succeed inside their own budgets. Run the
  //    requested delays concurrently so the check costs one 30s wait, not 70s.
  const delays = [1000, 4000, 5000, 8000, 12000, 15000, 30000];
  const sweep = await Promise.all(
    delays.map(async (delay) => {
      const started = Date.now();
      const result = await runWaterfall([slowProvider(`sweep:${delay}`, delay, delay + 2000)]);
      return { delay, elapsed: Date.now() - started, result };
    }),
  );
  for (const row of sweep) {
    assert.equal(row.result.value, `sweep:${row.delay}`);
    assert.equal(row.result.abortedAtEnd, false);
    assert(row.elapsed >= row.delay - 25, `${row.delay}ms provider answered too early`);
    assert(row.elapsed < row.delay + 1500, `${row.delay}ms provider took ${row.elapsed}ms`);
  }
  console.log("slow providers at 1/4/5/8/12/15/30s succeed inside their own budgets");

  // 2. Timeout aborts the losing provider and fails over immediately.
  {
    const started = Date.now();
    const result = await runWaterfall([
      slowProvider("failover:slow", 1500, 300),
      { name: "failover:fast", timeoutMs: 1000, fn: async () => "fast" },
    ]);
    assert.equal(result, "fast");
    assert(Date.now() - started < 900, "timeout did not fail over promptly");
    assert(abortedSignals.includes("failover:slow"), "timed-out provider signal was not aborted");
  }
  console.log("timeout aborts the provider signal and fails over");

  // 3. Immediate provider failure and an invalid-media rejection fall through.
  {
    const result = await runWaterfall([
      { name: "invalid:throws", timeoutMs: 500, fn: async () => { throw new Error("invalid media"); } },
      { name: "invalid:sync", timeoutMs: 500, fn: () => { throw new Error("sync boom"); } },
      { name: "invalid:good", timeoutMs: 500, fn: () => sleep(50).then(() => "good") },
    ]);
    assert.equal(result, "good");
  }
  console.log("immediate failure, sync throw and invalid media fall through");

  // 4. All providers failing rejects with the last error.
  await assert.rejects(
    runWaterfall([
      { name: "all:1", timeoutMs: 200, fn: async () => { throw new Error("first"); } },
      { name: "all:2", timeoutMs: 200, fn: async () => { throw new Error("second"); } },
    ]),
    /second/,
  );
  console.log("all providers failing rejects with the last error");

  // 5. External abort (deadline or browser disconnect) cancels the running
  //    provider, never starts the next one, and does not record a failure.
  {
    const controller = new AbortController();
    let secondStarted = false;
    const pending = runWaterfall(
      [
        slowProvider("cancel:one", 3000, 5000),
        { name: "cancel:never", timeoutMs: 500, fn: async () => { secondStarted = true; return "never"; } },
      ],
      { signal: controller.signal },
    );
    setTimeout(() => controller.abort(), 100);
    const started = Date.now();
    await assert.rejects(pending, (error) => error.name === "AbortError");
    assert(Date.now() - started < 600, "abort did not reject promptly");
    assert(abortedSignals.includes("cancel:one"), "running provider signal was not aborted");
    assert.equal(secondStarted, false, "a provider started after the external abort");
    const snapshot = waterfallHealthSnapshot();
    // A cancelled provider is never recorded as an upstream failure: either it
    // has no record at all, or its failure count and cooldown stay zero.
    assert(!snapshot["cancel:one"] || snapshot["cancel:one"].failures === 0, "a cancelled provider tripped the breaker");
    assert(!snapshot["cancel:one"]?.coolingDown);
    assert.equal(snapshot["cancel:never"], undefined);
  }
  console.log("external abort cancels the provider without tripping the breaker");

  // 6. A provider resolving late after cancellation cannot overwrite a later
  //    successful result, and its late settlement stays handled.
  {
    const controller = new AbortController();
    const late = runWaterfall(
      [
        {
          name: "late:provider",
          timeoutMs: 4000,
          fn: async () => {
            await sleep(400);
            return "late-value";
          },
        },
      ],
      { signal: controller.signal },
    );
    setTimeout(() => controller.abort(), 50);
    await assert.rejects(late, (error) => error.name === "AbortError");
    await sleep(600);
    const fresh = await runWaterfall([
      { name: "late:fresh", timeoutMs: 500, fn: async () => "fresh-value" },
    ]);
    assert.equal(fresh, "fresh-value");
    assert.equal(unhandled, 0, "a late rejection escaped unhandled");
  }
  console.log("cancelled work cannot overwrite a later success");

  // 7. A successful provider is not left aborted, and an already-aborted
  //    signal starts no provider at all.
  {
    const clean = await runWaterfall([slowProvider("clean:one", 50, 500)]);
    assert.equal(clean.abortedAtEnd, false);
    assert(!abortedSignals.includes("clean:one"));

    let started = false;
    const pre = new AbortController();
    pre.abort();
    await assert.rejects(
      runWaterfall(
        [{ name: "pre:never", timeoutMs: 500, fn: async () => { started = true; return "x"; } }],
        { signal: pre.signal },
      ),
      (error) => error.name === "AbortError",
    );
    assert.equal(started, false);
  }
  console.log("successful signals stay untouched and pre-aborted calls start nothing");

  await sleep(50);
  assert.equal(unhandled, 0, "unhandled rejection count is not zero");
  console.log("resolver timeout architecture: all scenarios passed");

  // 8. Regression guard for lib/youtube.ts timer leak & cancellation wiring:
  //    every race/deadline timer must be cleared on settle/cancel and unref'd,
  //    and client abort signals must propagate through media.ts and the route.
  const fs = require("node:fs");
  const ytSource = fs.readFileSync("lib/youtube.ts", "utf8");
  assert(ytSource.includes("clearTimeout(timer)"), "withDeadline must clear its timer on settle/cancel");
  assert(ytSource.includes("clearTimeout(fallbackTimer)"), "resolveYouTubeStreams must clear fallbackTimer");
  assert(ytSource.includes("raceController.abort()"), "resolveYouTubeStreams must abort losing mirror timers");
  assert(ytSource.includes("primaryController.abort()"), "resolveYouTubeStreams must abort losing primary timer");
  assert(!/new Promise<never>\(\(_resolve,\s*reject\)\s*=>\s*\{\s*setTimeout\(/.test(ytSource), "no untracked bare setTimeout inside Promise.race");
  const routeSource = fs.readFileSync("app/api/youtube/route.ts", "utf8");
  assert(routeSource.includes("signal: request.signal"), "POST /api/youtube must forward request.signal");
  const mediaSource = fs.readFileSync("lib/media.ts", "utf8");
  assert(mediaSource.includes("resolveYouTubePlatform(canonical, resolveSignal)"), "lib/media.ts must forward resolveSignal to YouTube");
  console.log("youtube timer-cleanup and cancellation wiring: passed");
})().then(
  () => process.exit(0),
  (error) => {
    console.log("FAIL", error.message);
    process.exit(1);
  },
);
