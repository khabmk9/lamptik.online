const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const http = require("node:http");
const https = require("node:https");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { setTimeout: wait } = require("node:timers/promises");
const crypto = require("node:crypto");

// Only the process-local upstream transport is replaced. Keep the request's
// actual idle timeout, AbortSignal and Node response-to-Web stream adapter.
function load(name) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(name + ".ts", "utf8"), {
    compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, esModuleInterop:true}
  }).outputText;
  new Function("exports", "require", js)(exports, p => p.startsWith("@/") ? load(p.slice(2)) :
    p.startsWith("./") ? load(path.join(path.dirname(name), p)) : require(p));
  return exports;
}

async function run() {
  const original = https.request;
  const chunk = Buffer.alloc(65536, 107);
  const chunks = 128;
  const total = chunks * chunk.length;
  const expected = crypto.createHash("sha256");
  for (let i = 0; i < chunks; i++) expected.update(chunk);
  let socket, response;
  const fixture = http.createServer((req, res) => {
    res.writeHead(200, {"Content-Length": total, "Content-Type": "video/mp4"});
    if (req.url === "/idle") {
      res.write(chunk);
      return;
    }
    let count = 0;
    function pump() {
      while (count < chunks && !res.destroyed) {
        count++;
        if (!res.write(chunk)) {
          res.once("drain", pump);
          return;
        }
      }
      res.end();
    }
    pump();
  });
  fixture.listen(0, "127.0.0.1");
  await once(fixture, "listening");
  https.request = (url, options, callback) => {
    assert.equal(url.origin, "https://fixture.tiktokcdn.com");
    return http.request({hostname:"127.0.0.1", port:fixture.address().port, path:url.pathname,
      signal:options.signal, timeout:options.timeout, agent:false}, res => {
      response = res;
      socket = res.socket;
      callback(res);
    });
  };
  const {mediaRequest} = load("lib/relay-policy");
  const get = (route, signal = new AbortController().signal) => mediaRequest(
    new URL("https://fixture.tiktokcdn.com/" + route), {}, signal);
  try {
    const start = Date.now();
    const body = (await get("slow")).body.getReader();
    const digest = crypto.createHash("sha256");
    const first = await body.read();
    let bytes = first.value.length;
    digest.update(first.value);
    await wait(500);
    assert.equal(response.isPaused(), true);
    assert.equal(response.complete, false);
    console.log("Backpressure observed", {buffered:response.readableLength, timeout:socket.timeout});
    await wait(32000);
    console.log("After 32.5s", {destroyed:socket.destroyed});
    for (;;) {
      const next = await body.read();
      if (next.done) break;
      bytes += next.value.length;
      digest.update(next.value);
    }
    assert.equal(bytes, total);
    assert.equal(digest.digest("hex"), expected.digest("hex"));
    console.log("Resumed and verified", bytes, Date.now()-start);
    const cancel = (await get("cancel")).body.getReader();
    await cancel.read();
    await cancel.cancel();
    await wait(100);
    assert(socket.destroyed);
    console.log("Cancel closed the socket");
    const idle = (await get("idle")).body.getReader();
    await idle.read();
    const idleStart = Date.now();
    await assert.rejects(async () => {while (!(await idle.read()).done) {}});
    const elapsed = Date.now()-idleStart;
    assert(elapsed >= 28000 && elapsed < 40000);
    assert(socket.destroyed);
    console.log("Idle upstream still timed out", elapsed);
  } finally {
    https.request = original;
    fixture.closeAllConnections();
    fixture.close();
  }
}
const guard = setTimeout(() => { console.error("test deadline"); process.exit(1); }, 90000);
run().catch(e => {console.error(e.name,e.code,e.stack?.split("\n").slice(0,3));process.exitCode = 1}).finally(() => clearTimeout(guard));
