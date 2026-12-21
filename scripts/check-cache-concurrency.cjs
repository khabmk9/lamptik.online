/**
 * Shared-cache subscriber cancellation regression suite for lib/cache.ts.
 *
 * Proves the confirmed defect is fixed: one client's cancellation must not
 * abort shared upstream work while other clients still wait, upstream work is
 * aborted only when no subscribers remain, cancelled work never becomes a
 * cached success, completed entries leave in-flight tracking, and abort
 * listeners are removed. Also checks source-level key isolation for providers
 * and fresh resolves in lib/media.ts.
 */
const fs = require("node:fs");
const ts = require("typescript");
const assert = require("node:assert/strict");

const src = fs.readFileSync("lib/cache.ts", "utf8");
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", js)(mod.exports, require, mod);
const { runOnce, cacheGet, cacheSet, cacheDelete } = mod.exports;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let unhandled = 0;
process.on("unhandledRejection", () => {
  unhandled += 1;
});

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeSignal() {
  const listeners = new Set();
  const signal = {
    _aborted: false,
    get aborted() {
      return signal._aborted;
    },
    addEventListener(type, fn) {
      if (type === "abort") listeners.add(fn);
    },
    removeEventListener(type, fn) {
      if (type === "abort") listeners.delete(fn);
    },
    abort() {
      if (signal._aborted) return;
      signal._aborted = true;
      for (const fn of [...listeners]) fn();
    },
    listenerCount() {
      return listeners.size;
    },
  };
  return signal;
}

const isAbort = (error) => error && error.name === "AbortError";

// Keep the event loop alive: runOnce deadline timers are unref'd like in the
// server, and this test awaits them without any other pending work.
const keepAlive = setInterval(() => {}, 1000);

(async () => {
  // 1. Two clients, both complete: one upstream call, both get the value.
  {
    let calls = 0;
    const gate = deferred();
    const task = () => {
      calls += 1;
      return gate.promise;
    };
    const a = runOnce("s1", task);
    const b = runOnce("s1", task);
    gate.resolve("value-1");
    assert.deepEqual(await Promise.all([a, b]), ["value-1", "value-1"]);
    assert.equal(calls, 1, "two clients must share one upstream call");
    console.log("1. two clients complete on one shared upstream call");
  }

  // 2. Two clients, first cancels: second still completes, upstream not aborted.
  {
    let calls = 0;
    let upstreamAborted = false;
    const gate = deferred();
    const task = (signal) => {
      calls += 1;
      signal.addEventListener("abort", () => {
        upstreamAborted = true;
      });
      return gate.promise;
    };
    const s1 = fakeSignal();
    const s2 = fakeSignal();
    const a = runOnce("s2", task, { signal: s1 });
    const b = runOnce("s2", task, { signal: s2 });
    s1.abort();
    await assert.rejects(a, isAbort);
    assert.equal(upstreamAborted, false, "first cancellation aborted shared upstream");
    assert.equal(s1.listenerCount(), 0, "first client abort listener not removed");
    gate.resolve("value-2");
    assert.equal(await b, "value-2");
    assert.equal(upstreamAborted, false);
    assert.equal(s2.listenerCount(), 0, "second client abort listener not removed");
    assert.equal(calls, 1);
    console.log("2. first cancels: second completes, upstream stays alive, listeners removed");
  }

  // 3. Two clients, second cancels: first still completes.
  {
    let calls = 0;
    let upstreamAborted = false;
    const gate = deferred();
    const task = (signal) => {
      calls += 1;
      signal.addEventListener("abort", () => {
        upstreamAborted = true;
      });
      return gate.promise;
    };
    const s1 = fakeSignal();
    const s2 = fakeSignal();
    const a = runOnce("s3", task, { signal: s1 });
    const b = runOnce("s3", task, { signal: s2 });
    s2.abort();
    await assert.rejects(b, isAbort);
    assert.equal(upstreamAborted, false);
    gate.resolve("value-3");
    assert.equal(await a, "value-3");
    assert.equal(calls, 1);
    assert.equal(s1.listenerCount(), 0);
    assert.equal(s2.listenerCount(), 0);
    console.log("3. second cancels: first completes, upstream stays alive");
  }

  // 4. All clients cancel: upstream aborted at once, no cached success.
  {
    let calls = 0;
    let upstreamAborted = false;
    const gate = deferred();
    const task = async (signal) => {
      calls += 1;
      signal.addEventListener("abort", () => {
        upstreamAborted = true;
      });
      await gate.promise;
      if (signal.aborted) throw new Error("cancelled work must not cache");
      cacheSet("s4", "should-not-cache", 60_000);
      return "value-4";
    };
    const s1 = fakeSignal();
    const s2 = fakeSignal();
    const a = runOnce("s4", task, { signal: s1 });
    const b = runOnce("s4", task, { signal: s2 });
    s1.abort();
    s2.abort();
    await assert.rejects(a, isAbort);
    await assert.rejects(b, isAbort);
    assert.equal(upstreamAborted, true, "last cancellation did not abort upstream");
    assert.equal(s1.listenerCount(), 0);
    assert.equal(s2.listenerCount(), 0);
    gate.resolve();
    await sleep(20);
    assert.equal(cacheGet("s4"), null, "cancelled work became a cached success");
    assert.equal(calls, 1);
    console.log("4. all cancel: upstream aborted, cancelled work never cached");
  }

  // 5. Ten simultaneous identical requests share one upstream call.
  {
    let calls = 0;
    const gate = deferred();
    const task = () => {
      calls += 1;
      return gate.promise.then(() => "value-5");
    };
    const all = Array.from({ length: 10 }, () => runOnce("s5", task));
    gate.resolve();
    const results = await Promise.all(all);
    assert.equal(calls, 1);
    assert(results.every((v) => v === "value-5"));
    console.log("5. ten simultaneous identical requests resolve from one call");
  }

  // 6. First client disconnects immediately (pre-aborted and same-tick abort).
  {
    let calls = 0;
    const task = () => {
      calls += 1;
      return sleep(30).then(() => "value-6");
    };
    const pre = fakeSignal();
    pre.abort();
    await assert.rejects(runOnce("s6a", task, { signal: pre }), isAbort);
    assert.equal(calls, 0, "a pre-aborted client started upstream work");

    const gate = deferred();
    let upstreamAborted = false;
    let sharedCalls = 0;
    const sharedTask = (signal) => {
      sharedCalls += 1;
      signal.addEventListener("abort", () => {
        upstreamAborted = true;
      });
      return gate.promise;
    };
    const s1 = fakeSignal();
    const s2 = fakeSignal();
    const a = runOnce("s6b", sharedTask, { signal: s1 });
    const b = runOnce("s6b", sharedTask, { signal: s2 });
    s1.abort(); // immediate same-tick disconnect
    await assert.rejects(a, isAbort);
    assert.equal(upstreamAborted, false);
    gate.resolve("value-6b");
    assert.equal(await b, "value-6b");
    assert.equal(sharedCalls, 1);
    console.log("6. first client disconnects immediately; others unaffected");
  }

  // 7. Shared upstream timeout rejects every subscriber and aborts the signal.
  {
    let calls = 0;
    let upstreamAborted = false;
    const task = (signal) => {
      calls += 1;
      return new Promise((_, reject) => {
        signal.addEventListener("abort", () => {
          upstreamAborted = true;
          const error = new Error("upstream deadline");
          error.name = "AbortError";
          reject(error);
        });
      });
    };
    const s1 = fakeSignal();
    const s2 = fakeSignal();
    const a = runOnce("s7", task, { signal: s1, deadlineMs: 80 });
    const b = runOnce("s7", task, { signal: s2, deadlineMs: 80 });
    await assert.rejects(a, isAbort);
    await assert.rejects(b, isAbort);
    assert.equal(upstreamAborted, true, "deadline did not abort upstream");
    assert.equal(calls, 1);
    assert.equal(s1.listenerCount(), 0);
    assert.equal(s2.listenerCount(), 0);
    console.log("7. shared upstream timeout aborts work and rejects all subscribers");
  }

  // 8. Failed upstream is not retained; a retry starts new work and succeeds.
  {
    let calls = 0;
    const task = async () => {
      calls += 1;
      await sleep(20);
      if (calls === 1) throw new Error("upstream failed");
      return "value-8";
    };
    await assert.rejects(runOnce("s8", task), /upstream failed/);
    assert.equal(await runOnce("s8", task), "value-8");
    assert.equal(calls, 2, "failed upstream poisoned in-flight tracking");
    console.log("8. failed upstream followed by successful retry");
  }

  // 9. New subscriber arriving during cancellation gets fresh work.
  {
    let calls = 0;
    const gateOld = deferred();
    const gateNew = deferred();
    const task = (signal) => {
      calls += 1;
      if (calls === 1) {
        signal.addEventListener("abort", () => gateOld.reject(new Error("old-aborted")));
        return gateOld.promise;
      }
      return gateNew.promise;
    };
    const s1 = fakeSignal();
    const old = runOnce("s9", task, { signal: s1 });
    s1.abort();
    await assert.rejects(old, isAbort);
    const fresh = runOnce("s9", task);
    assert.equal(calls, 2, "new subscriber joined cancelled work");
    gateNew.resolve("fresh-value");
    assert.equal(await fresh, "fresh-value");
    console.log("9. new subscriber arriving during cancellation starts fresh work");
  }

  // 10. Expired cache entry during concurrent access resolves fresh once.
  {
    cacheSet("s10", "expired-value", 10);
    await sleep(25);
    assert.equal(cacheGet("s10"), null, "expired entry was served");
    let calls = 0;
    const gate = deferred();
    const task = () => {
      calls += 1;
      return gate.promise;
    };
    const a = runOnce("s10", task);
    const b = runOnce("s10", task);
    gate.resolve("fresh-10");
    assert.deepEqual(await Promise.all([a, b]), ["fresh-10", "fresh-10"]);
    assert.equal(calls, 1);
    cacheDelete("s10");
    console.log("10. expired cache entry during concurrent access resolved fresh once");
  }

  // 11. Different providers with similar identifiers use separate jobs.
  {
    let calls = 0;
    const gates = [deferred(), deferred()];
    const task = () => {
      const gate = gates[calls];
      calls += 1;
      return gate.promise;
    };
    const tiktok = runOnce("media:tiktok:https://example.com/p/1", task);
    const instagram = runOnce("media:instagram:https://example.com/p/1", task);
    assert.equal(calls, 2, "identical canonical ids on different providers shared a job");
    gates[0].resolve("tiktok-value");
    gates[1].resolve("instagram-value");
    assert.deepEqual(await Promise.all([tiktok, instagram]), ["tiktok-value", "instagram-value"]);
    console.log("11. different providers with similar identifiers stay isolated");
  }

  // 12. Different requested formats stay isolated.
  {
    let calls = 0;
    const gates = [deferred(), deferred()];
    const task = () => {
      const gate = gates[calls];
      calls += 1;
      return gate.promise;
    };
    const video = runOnce("media:tiktok:https://example.com/p/1:video", task);
    const audio = runOnce("media:tiktok:https://example.com/p/1:audio", task);
    assert.equal(calls, 2, "different formats shared one in-flight job");
    gates[0].resolve("video-value");
    gates[1].resolve("audio-value");
    assert.deepEqual(await Promise.all([video, audio]), ["video-value", "audio-value"]);
    console.log("12. different requested formats stay isolated by key");
  }

  // 13. Old promise completing after a new request starts cannot replace data.
  {
    let calls = 0;
    const gateOld = deferred();
    const gateNew = deferred();
    const task = async (signal) => {
      calls += 1;
      if (calls === 1) {
        await gateOld.promise;
        if (signal.aborted) throw new Error("old cancelled");
        return "old-value";
      }
      return gateNew.promise;
    };
    const s1 = fakeSignal();
    const old = runOnce("s13", task, { signal: s1 });
    s1.abort();
    await assert.rejects(old, isAbort);
    const fresh = runOnce("s13", task);
    gateOld.resolve();
    await sleep(20);
    let settled = false;
    fresh.then(() => {
      settled = true;
    });
    await sleep(10);
    assert.equal(settled, false, "late old result replaced the current request");
    gateNew.resolve("new-value");
    assert.equal(await fresh, "new-value");
    console.log("13. old promise completing late cannot replace current data");
  }

  // Source-level key isolation checks in lib/media.ts.
  const mediaSrc = fs.readFileSync("lib/media.ts", "utf8");
  assert(
    mediaSrc.includes("const cacheKey = `media:${platform}:${canonical}`"),
    "media cache key must include platform and canonical URL",
  );
  assert(
    mediaSrc.includes(":fresh"),
    "fresh resolves must use an isolated in-flight key",
  );
  assert(
    mediaSrc.includes("if (resolveSignal.aborted)") && mediaSrc.includes("cacheSet(cacheKey, result"),
    "cancelled resolves must not be cached",
  );
  console.log("source: cache key separates platform, fresh resolves are isolated, cancelled work is not cached");

  const hung = runOnce("hung", () => new Promise(() => {}), {deadlineMs: 50});
  const second = runOnce("hung", async () => "wrong");
  const watchdog = setTimeout(() => process.exit(1), 2000);
  await Promise.all([assert.rejects(hung, isAbort), assert.rejects(second, isAbort)]);
  assert.equal(await runOnce("hung", async () => "fresh"), "fresh");
  clearTimeout(watchdog);
  await assert.rejects(runOnce("falsy", () => Promise.reject(null)), e => e === null);
  const a1 = new AbortController(), a2 = new AbortController();
  const oldWriter = mod.exports.cacheWriter("refresh", a1.signal);
  const newer = mod.exports.cacheWriter("refresh", a2.signal);
  oldWriter.close();
  assert(newer.current());
  newer.close();
  assert(!oldWriter.current());
  await sleep(50);
  clearInterval(keepAlive);
  assert.equal(unhandled, 0, `unhandled rejections: ${unhandled}`);
  console.log("cache concurrency: all 16 scenarios passed");
})().then(
  () => process.exit(0),
  (error) => {
    console.log("FAIL", error.message);
    process.exit(1);
  },
);
