/**
 * Facebook retry regression.
 *
 * Verifies:
 *   - recoverable vs definitive failure classification
 *   - Retry-After parsing (seconds and HTTP date, bounded)
 *   - cancellable delay rejects on abort
 *   - resolveFacebookPlatform retries only recoverable failures, once,
 *     with a cancellable 1200 ms delay, and never retries definitive content.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(name, overrides = {}) {
  const mod = {};
  const js = ts.transpileModule(fs.readFileSync(name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("exports", "require", js)(mod, (p) => {
    if (overrides[p]) return overrides[p];
    return p.startsWith("@/")
      ? load(p.slice(2), overrides)
      : p.startsWith("./")
        ? load(require("node:path").join(require("node:path").dirname(name), p), overrides)
        : require(p);
  });
  return mod;
}

const retry = load("lib/facebook-retry");

(async () => {
  // 1. Classification: definitive content states are not recoverable.
  class AppError extends Error {
    constructor(code, message, hint) { super(message); this.name = "AppError"; this.code = code; this.hint = hint; }
  }
  assert.equal(retry.isRecoverableFacebookError(new Error("network down")), true, "network errors recoverable");
  assert.equal(retry.isRecoverableFacebookError(null), true, "null recoverable");
  assert.equal(retry.isRecoverableFacebookError(new AppError("INVALID_URL", "bad", "")), false, "INVALID_URL not recoverable");
  assert.equal(retry.isRecoverableFacebookError(new AppError("BAD_REQUEST", "left domain", "")), false, "BAD_REQUEST not recoverable");
  assert.equal(retry.isRecoverableFacebookError(new AppError("PROVIDER_UNAVAILABLE", "Facebook returned a login page instead of a video.", "")), false, "login wall not recoverable");
  assert.equal(retry.isRecoverableFacebookError(new AppError("PROVIDER_UNAVAILABLE", "Age-restricted or friends-only videos can't be resolved", "")), false, "age-restricted not recoverable");
  assert.equal(retry.isRecoverableFacebookError(new AppError("PROVIDER_UNAVAILABLE", "Facebook didn't expose a downloadable stream for this video.", "")), true, "no-stream recoverable");
  assert.equal(retry.isRecoverableFacebookError(new AppError("UPSTREAM_ERROR", "throttle", "")), true, "upstream error recoverable");
  const abortErr = new Error("cancelled"); abortErr.name = "AbortError";
  assert.equal(retry.isRecoverableFacebookError(abortErr), false, "abort not recoverable");
  console.log("1. recoverable/definitive classification passed");

  // 2. Retry-After parsing.
  assert.equal(retry.retryDelayFromHeader(null, 1200), 1200, "null keeps fallback");
  assert.equal(retry.retryDelayFromHeader("3", 1200), 3000, "seconds parsed");
  assert.equal(retry.retryDelayFromHeader("0", 1200), 0, "zero allowed");
  assert.equal(retry.retryDelayFromHeader("999", 1200), null, "exceeds retry budget");
  assert.equal(retry.retryDelayFromHeader("60", 1200), null, "60s exceeds retry budget");
  assert.equal(retry.retryDelayFromHeader("5", 1200), 5000, "5s stays within budget");
  assert.equal(retry.retryDelayFromHeader("not-a-number", 1200), 1200, "garbage keeps fallback");
  console.log("2. Retry-After parsing passed");

  // 3. Cancellable delay resolves normally.
  const t0 = Date.now();
  await retry.cancellableDelay(20, undefined);
  assert.ok(Date.now() - t0 >= 15, "delay waited");
  console.log("3. cancellable delay resolves");

  // 4. Cancellable delay rejects on abort, promptly.
  const ac = new AbortController();
  const p = retry.cancellableDelay(10_000, ac.signal);
  setTimeout(() => ac.abort(new Error("boom")), 10);
  let rejected = false;
  try { await p; } catch (e) { rejected = true; assert.ok(/boom|cancel/i.test(String(e?.message ?? e))); }
  assert.equal(rejected, true, "aborted delay rejects");
  console.log("4. cancellable delay aborts promptly");

  // 5. Static checks on resolveFacebookPlatform.
  const src = fs.readFileSync("lib/media.ts", "utf8");
  assert.ok(src.includes("isRecoverableFacebookError"), "uses classifier");
  assert.ok(src.includes("retryDelayFromHeader"), "Retry-After helper used");
  assert.ok(src.includes("cancellableDelay(retryDelay, signal)"), "cancellable delay used");
  assert.ok(/for \(let attempt = 0; attempt < 2/.test(src), "bounded to one retry");
  assert.ok(!/setTimeout\(resolve, 1_200\)/.test(src), "no uncancellable delay");
  console.log("5. resolveFacebookPlatform wiring verified");

  // 6. facebook.ts respects Retry-After + cancellable delay.
  const fb = fs.readFileSync("lib/facebook.ts", "utf8");
  assert.ok(fb.includes("retryDelayFromHeader"), "Retry-After parsed");
  assert.ok(fb.includes("cancellableDelay"), "cancellable delay used");
  console.log("6. fetchWithTransientRetry wiring verified");


  // Exercise the real page and share-link ladders, replacing only HTTP and the clock.
  const errors = load("lib/errors");
  const waits = [];
  let requests = 0;
  let header;
  const fbResolver = load("lib/facebook", {
    "@/lib/errors": errors,
    "@/lib/mp4": {},
    "@/lib/facebook-retry": {
      ...retry,
      cancellableDelay: async ms => { waits.push(ms); },
    },
    "@/lib/http": {
      ...load("lib/http"),
      timedFetch: async () => {
        requests++;
        return new Response("back off", { status: 429, headers: header ? { "Retry-After": header } : {} });
      },
    },
  });
  const future = new Date(Date.now() + 60_000).toUTCString();
  for (const [value, delays] of [["2", [2000]], ["60", []], [future, []], ["bad", [1200]], [null, [1200]]]) {
    for (const url of ["https://www.facebook.com/reel/1234567890/", "https://fb.watch/abcd123/"]) {
      requests = 0;
      waits.length = 0;
      header = value;
      let failure;
      try { await fbResolver.extractFacebook(url); } catch (error) { failure = error; }
      assert.equal(failure?.code, "RATE_LIMITED", String(failure));
      assert.equal(retry.isRecoverableFacebookError(failure), false);
      const response = errors.errorResponse(failure);
      assert.equal(response.status, 429);
      assert.equal(response.headers.get("retry-after"), value === "bad" ? null : value);
      assert.equal((await response.json()).error.code, "RATE_LIMITED");
      assert.deepEqual(waits, delays);
      assert.equal(requests, delays.length + 1, "no mirror requests after a final 429");
    }
  }
  for (const value of [" ", "1.5", "0x2", "2e0"]) {
    assert.equal(retry.retryDelayFromHeader(value, 1200), 1200);
  }
  console.log("7. Facebook 429 through extraction and error serialization passed");
  console.log("Facebook retry: all checks passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
