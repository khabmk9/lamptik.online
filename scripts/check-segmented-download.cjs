const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");

process.env.NEXT_PUBLIC_SEGMENTED_DOWNLOADS = "true";

function load(name) {
  const mod = {};
  const js = ts.transpileModule(fs.readFileSync(name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("exports", "require", js)(mod, (p) => {
    if (p.startsWith("@/")) return load(p.slice(2));
    if (p.startsWith("./")) return load(path.join(path.dirname(name), p));
    return require(p);
  });
  return mod;
}

const { parseContentRange, canSegment, probeRange, segmentedDownload } = load("lib/segmented-download");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lamptik-seg-"));
function tmpFile(name) { return path.join(tmp, name); }

function makeRangeResponse(buf, status = 206) {
  return (url, init = {}) => {
    const range = init.headers && init.headers.Range;
    if (!range) {
      // Probe uses bytes=0-0; handle as range too.
      const slice = buf.subarray(0, 1);
      return Promise.resolve(new Response(slice, {
        status: 206,
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Range": `bytes 0-0/${buf.length}`,
          "Content-Length": String(slice.length),
          "Accept-Ranges": "bytes",
          "ETag": "\"test-etag\"",
        },
      }));
    }
    const m = /^bytes=(\d+)-(\d*)$/.exec(range);
    const start = Number(m[1]);
    const end = m[2] === "" ? buf.length - 1 : Number(m[2]);
    const slice = buf.subarray(start, end + 1);
    return Promise.resolve(new Response(slice, {
      status: 206,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Range": `bytes ${start}-${end}/${buf.length}`,
        "Content-Length": String(slice.length),
        "Accept-Ranges": "bytes",
        "ETag": "\"test-etag\"",
      },
    }));
  };
}

function makeWritable(file, behavior = {}) {
  let fd = null;
  let closed = false;
  const abortCalls = { count: 0 };
  return {
    abortCalls,
    handle: {
      createWritable: async () => ({
        truncate: async (size) => {
          if (behavior.truncateThrows) throw new Error("disk full");
          fd = fs.openSync(file, "w");
          fs.ftruncateSync(fd, size);
        },
        write: async ({ position, data }) => {
          if (behavior.abortDuringWrite) {
            // Simulate cancellation landing while the final write is in flight.
            setTimeout(() => behavior.abortController.abort(), 0);
          }
          const buf = Buffer.from(data);
          fs.writeSync(fd, buf, 0, buf.length, position);
          if (behavior.abortAfterWrite) behavior.abortController.abort();
        },
        close: async () => {
          if (closed) return;
          closed = true;
          if (fd !== null) fs.closeSync(fd);
          fd = null;
        },
        abort: async () => {
          abortCalls.count += 1;
          try { if (fd !== null && !closed) fs.closeSync(fd); } catch {}
          fd = null;
          try { fs.rmSync(file, { force: true }); } catch {}
        },
      }),
    },
  };
}

(async () => {
  // 1. parseContentRange validation.
  assert.deepEqual(parseContentRange("bytes 0-0/10"), { start: 0, end: 0, total: 10 });
  assert.equal(parseContentRange("bytes 0-10/10"), null);
  assert.equal(parseContentRange("garbage"), null);
  console.log("1. parseContentRange passed");

  // 2. canSegment validation.
  const goodProbe = { status: 206, etag: "\"abcdefghij\"", contentType: "application/octet-stream", contentRange: "bytes 0-0/1024", acceptRanges: "bytes", total: 1024 };
  assert.equal(canSegment(goodProbe), true);
  const badProbe = { ...goodProbe, etag: "weak" };
  assert.equal(canSegment(badProbe), false);
  assert.equal(canSegment({ ...goodProbe, contentEncoding: "gzip" }), false);
  assert.equal(canSegment({ ...goodProbe, contentLength: "1024" }), false);
  console.log("2. canSegment passed");

  const size = 64 * 1024;
  const buf = Buffer.alloc(size);
  for (let i = 0; i < size; i++) buf[i] = (i * 31 + 7) % 256;

  // 3. Pre-aborted signal never opens picker or touches disk.
  {
    const file = tmpFile("preaborted.bin");
    const ac = new AbortController();
    ac.abort();
    let pickerCalled = false;
    global.fetch = makeRangeResponse(buf);
    global.window = {
      showSaveFilePicker: async () => {
        pickerCalled = true;
        return { createWritable: async () => ({}) };
      },
    };
    await assert.rejects(() => segmentedDownload(`http://example.test/file`, goodProbe, { signal: ac.signal }), /abort|cancel/i);
    assert.equal(pickerCalled, false);
    console.log("3. pre-aborted signal passed");
  }

  // 4. Successful real download writes exact bytes.
  {
    const file = tmpFile("ok.bin");
    const { handle, abortCalls } = makeWritable(file);
    global.fetch = makeRangeResponse(buf);
    global.window = { async showSaveFilePicker() {
      assert.equal(this, global.window, "native picker must retain the Window receiver");
      return handle;
    } };
    const probe = await probeRange("http://example.test/file");
    assert.equal(canSegment(probe), true);
    const res = await segmentedDownload("http://example.test/file", probe);
    assert.equal(res.fallback, false);
    assert.equal(res.bytes, size);
    const out = fs.readFileSync(file);
    assert.equal(out.length, size);
    assert.equal(out.equals(buf), true);
    console.log("4. successful segmented download passed");
  }

  // 5. Cancellation during transfer aborts writable and removes partial file.
  {
    const file = tmpFile("cancel.bin");
    const { handle } = makeWritable(file);
    let fetchCalls = 0;
    global.fetch = async (url, init) => {
      fetchCalls += 1;
      const range = init.headers.Range;
      const m = /^bytes=(\d+)-(\d*)$/.exec(range);
      const start = Number(m[1]);
      const end = m[2] === "" ? size - 1 : Number(m[2]);
      const slice = buf.subarray(start, end + 1);
      const stream = new ReadableStream({
        async start(c) {
          c.enqueue(slice.subarray(0, Math.ceil(slice.length / 2)));
          await new Promise((r) => setTimeout(r, 20));
          if (init.signal.aborted) {
            c.error(new Error("cancelled"));
            return;
          }
          c.enqueue(slice.subarray(Math.ceil(slice.length / 2)));
          c.close();
        },
      });
      return new Response(stream, {
        status: 206,
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Range": `bytes ${start}-${end}/${size}`,
          "Content-Length": String(slice.length),
          "Accept-Ranges": "bytes",
          "ETag": "\"test-etag\"",
        },
      });
    };
    global.window = { showSaveFilePicker: async () => handle };
    const ac = new AbortController();
    const probe = { ...goodProbe, total: size, contentRange: `bytes 0-0/${size}` };
    // make probe's total consistent with buf
    const p = await probeRange("http://example.test/file").catch(() => probe);
    const chosenProbe = canSegment(p) ? p : probe;
    const promise = segmentedDownload("http://example.test/file", chosenProbe, { signal: ac.signal });
    setTimeout(() => ac.abort(), 5);
    await assert.rejects(promise, /abort|cancel/i);
    assert.equal(fs.existsSync(file), false, "partial file should be removed");
    console.log("5. cancellation during transfer passed");
  }

  // 6. truncate failure calls writable.abort.
  {
    const file = tmpFile("truncate.bin");
    const { handle, abortCalls } = makeWritable(file, { truncateThrows: true });
    global.fetch = makeRangeResponse(buf);
    global.window = { showSaveFilePicker: async () => handle };
    const probe = await probeRange("http://example.test/file").catch(() => goodProbe);
    const chosenProbe = canSegment(probe) ? probe : goodProbe;
    await assert.rejects(() => segmentedDownload("http://example.test/file", chosenProbe), /disk full/i);
    assert.ok(abortCalls.count >= 1, "writable.abort should be called");
    console.log("6. truncate failure recovery passed");
  }

  // 7. Abort landing during the final write does not report success.
  {
    const file = tmpFile("finalwrite.bin");
    const ac = new AbortController();
    const { handle, abortCalls } = makeWritable(file, { abortAfterWrite: true, abortController: ac });
    global.fetch = makeRangeResponse(buf.subarray(0, 1024));
    global.window = { showSaveFilePicker: async () => handle };
    const smallProbe = { ...goodProbe, total: 1024, contentRange: "bytes 0-0/1024" };
    const probe = await probeRange("http://example.test/file").catch(() => smallProbe);
    const chosenProbe = canSegment(probe) ? probe : smallProbe;
    await assert.rejects(() => segmentedDownload("http://example.test/file", chosenProbe, { signal: ac.signal }), /abort|cancel/i);
    assert.ok(abortCalls.count >= 1, "writable.abort should be called");
    console.log("7. final-write cancellation passed");
  }

  // Reject inconsistent ranges before writing any bytes to the destination.
  for (const [name, status, headers, length] of [
    ["ignored", 200, {}, 1024],
    ["etag", 206, { ETag: '"new-version"' }, 1024],
    ["type", 206, { "Content-Type": "text/html" }, 1024],
    ["encoding", 206, { "Content-Encoding": "gzip" }, 1024],
    ["total", 206, { "Content-Range": "bytes 0-1023/1025" }, 1024],
    ["length", 206, { "Content-Length": "1023" }, 1024],
    ["short", 206, {}, 512],
    ["long", 206, {}, 1025],
  ]) {
    const file = tmpFile(name + ".bin");
    const { handle, abortCalls } = makeWritable(file);
    global.window = { showSaveFilePicker: async () => handle };
    global.fetch = async (_url, init) => {
      assert.equal(init.headers["If-Range"], goodProbe.etag);
      return new Response(buf.subarray(0, length), {
        status, headers: {
          "Content-Type": goodProbe.contentType, "Content-Range": "bytes 0-1023/1024",
          ETag: goodProbe.etag, ...headers,
        },
      });
    };
    await assert.rejects(segmentedDownload("https://example.test/file", goodProbe), /segment/);
    assert.equal(abortCalls.count, 1);
    assert.equal(fs.existsSync(file), false);
  }
  global.window = {};
  assert.equal((await segmentedDownload("https://example.test/file", goodProbe)).fallback, true);
  global.window = { async showSaveFilePicker() { throw new DOMException("Cancelled", "AbortError"); } };
  await assert.rejects(segmentedDownload("https://example.test/file", goodProbe), { name: "AbortError" });
  console.log("Segmented download: all behavioral checks passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
});
