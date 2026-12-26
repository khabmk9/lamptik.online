/**
 * TikTok transient-422 recovery regression.
 *
 * Exercises the real GET route with a stubbed upstream resolver and clocked
 * fetches. Proves:
 *   - one fresh resolution (cache bypass) and one retry on a stale/expired URL;
 *   - a resolved fresh URL is never reused when it equals the stale URL;
 *   - a failed fresh retry returns bodyless 422 and never loops;
 *   - transient failures never trigger an expiry retry.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { NextRequest } = require("next/server");

function load(name, overrides = {}) {
  const mod = {};
  const js = ts.transpileModule(fs.readFileSync(name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("exports", "require", js)(mod, (p) => {
    if (overrides[p]) return overrides[p];
    return p.startsWith("@/") ? load(p.slice(2), overrides) : p.startsWith("./")
      ? load(require("node:path").join(require("node:path").dirname(name), p), overrides)
      : require(p);
  });
  return mod;
}

const OLD = "https://v16.tiktokcdn.com/old.mp4";
const FRESH = "https://v16.tiktokcdn.com/fresh.mp4";
const ID = "7554076781209242902";
const AUTHOR = "leokellr";
const BYTES = 8192;
const body = new Uint8Array(BYTES);
for (let i = 0; i < BYTES; i += 1) body[i] = (i * 7) % 251;

let resolveCalls = 0;
let freshResolver = async () => FRESH;
let fetchLog = [];
let failFresh = false;

const relay = load("lib/relay-policy");
relay.mediaRequest = async (url, headers) => {
  fetchLog.push(String(url));
  if (String(url) === OLD) return new Response("", { status: 403 });
  if (String(url) === FRESH) {
    if (failFresh) return new Response("", { status: 403 });
    return new Response(body, {
      status: 200,
      headers: { "Content-Type": "video/mp4", "Content-Length": String(BYTES), ETag: '"fresh-v1"' },
    });
  }
  throw new Error("unexpected fetch " + url);
};

const tiktokStub = {
  resolveVideo: async (url, options) => {
    resolveCalls += 1;
    assert.equal(options.fresh, true, "fresh resolution must bypass the cache");
    assert.equal(url, `https://www.tiktok.com/@${AUTHOR}/video/${ID}`);
    assert.ok(options.signal, "fresh resolution must carry an abort signal");
    const fresh = await freshResolver();
    if (!fresh) throw new Error("resolver unavailable");
    return {
      video: {
        downloads: {
          video: `/api/download?kind=video&u=${encodeURIComponent(fresh)}&id=${ID}&author=${AUTHOR}&platform=tiktok`,
          audio: null,
        },
      },
    };
  },
};

const route = load("app/api/download/route", {
  "@/lib/tiktok": tiktokStub,
  "@/lib/relay-policy": relay,
});

let ipCounter = 0;
function request(path, init = {}) {
  return route.GET(
    new NextRequest("http://127.0.0.1/api/download?" + path, {
      headers: { "x-forwarded-for": `203.0.113.${++ipCounter % 250}`, ...(init.headers ?? {}) },
    }),
  );
}
const query = `platform=tiktok&kind=video&u=${encodeURIComponent(OLD)}&id=${ID}&author=${AUTHOR}`;

(async () => {
  // 1. Stale signed URL -> exactly one fresh resolution and retry -> full file.
  resolveCalls = 0;
  fetchLog = [];
  freshResolver = async () => FRESH;
  failFresh = false;
  const ok = await request(query);
  assert.equal(ok.status, 200);
  assert.equal((await ok.arrayBuffer()).byteLength, BYTES);
  assert.equal(resolveCalls, 1);
  assert.deepEqual(fetchLog, [OLD, FRESH]);
  console.log("1. stale TikTok URL recovered with one fresh resolution and exact bytes");

  // 2. Fresh resolver hands back the same stale URL -> no stale reuse, 422.
  resolveCalls = 0;
  fetchLog = [];
  freshResolver = async () => OLD;
  failFresh = false;
  const same = await request(query);
  assert.equal(same.status, 422);
  assert.equal(same.headers.get("X-Lamptik-Error"), "tiktok_stream_expired");
  assert.equal((await same.arrayBuffer()).byteLength, 0);
  assert.equal(resolveCalls, 1);
  assert.deepEqual(fetchLog, [OLD]);
  console.log("2. same stale URL rejected without retry");

  // 3. Fresh URL also fails -> one fresh resolution, then bodyless 422, no loop.
  resolveCalls = 0;
  fetchLog = [];
  freshResolver = async () => FRESH;
  failFresh = true;
  const bad = await request(query);
  assert.equal(bad.status, 422);
  assert.equal(bad.headers.get("X-Lamptik-Error"), "tiktok_stream_expired");
  assert.equal((await bad.arrayBuffer()).byteLength, 0);
  assert.equal(resolveCalls, 1);
  assert.equal(fetchLog.filter((u) => u === OLD).length, 1);
  assert.ok(fetchLog.filter((u) => u === FRESH).length <= 2);
  console.log("3. failed fresh stream returns bodyless 422 without an infinite loop");

  // 4. Fresh resolver failure -> 422, never loops.
  resolveCalls = 0;
  fetchLog = [];
  freshResolver = async () => null;
  const none = await request(query);
  assert.equal(none.status, 422);
  assert.equal((await none.arrayBuffer()).byteLength, 0);
  assert.equal(resolveCalls, 1);
  assert.deepEqual(fetchLog, [OLD]);
  console.log("4. unavailable fresh resolver returns bodyless 422");

  // 5. Test the handlers, including a network failure, without live requests.
  for (const status of [429, 500, 503, 0]) {
    resolveCalls = 0;
    relay.mediaRequest = async () => {
      if (!status) throw new Error("offline");
      return new Response(null, { status });
    };
    const get = await request(query);
    assert.equal(get.headers.get("X-Lamptik-Error"),status === 429 ? "rate_limited" : "upstream_unavailable");
    const head = await route.HEAD(new NextRequest("http://127.0.0.1/api/download?"+query,{method:"HEAD"}));
    assert.notEqual(head.headers.get("X-Lamptik-Error"),"tiktok_stream_expired");
    if(status===429)assert.equal(head.status,429);
    assert.equal(resolveCalls,0);
  }
  console.log("5. rate limits, outages and disconnects do not mark links expired");
  // 6. Route source uses the full fresh resolver, not a cached/direct reuse path.
  const source = fs.readFileSync("app/api/download/route.ts", "utf8");
  assert.ok(source.includes("resolveVideo(canonical, { fresh: true, signal: controller.signal })"));
  assert.ok(!source.includes("TIKWM_MEDIA_BASE"));
  console.log("6. bounded fresh resolver wiring verified");

  console.log("TikTok recovery: all 6 cases passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
