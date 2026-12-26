const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const http = require("node:http");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const ts = require("typescript");

process.env.NEXT_PUBLIC_SEGMENTED_DOWNLOADS = "true";

function loadTs(name) {
  const mod = {};
  const js = ts.transpileModule(fs.readFileSync(name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("exports", "require", js)(mod, (p) => {
    if (p.startsWith("@/")) return loadTs(p.slice(2));
    if (p.startsWith("./")) return loadTs(path.join(path.dirname(name), p));
    return require(p);
  });
  return mod;
}

const { segmentedDownload, probeRange, canSegment } = loadTs("lib/segmented-download");

const OUT = path.join(".scratch", "bench");
const SIZES = [
  { label: "10MB", bytes: 10 * 1024 * 1024 },
  { label: "50MB", bytes: 50 * 1024 * 1024 },
  { label: "100MB", bytes: 100 * 1024 * 1024 },
  { label: "300MB", bytes: 300 * 1024 * 1024 },
  { label: "600MiB", bytes: 600 * 1024 * 1024 },
];

function sha256File(f) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash("sha256");
    fs.createReadStream(f).on("data", (d) => h.update(d)).on("end", () => resolve(h.digest("hex"))).on("error", reject);
  });
}

function genFile(file, size) {
  if (fs.existsSync(file) && fs.statSync(file).size === size) return;
  const fd = fs.openSync(file, "w");
  const chunk = Buffer.alloc(1024 * 1024);
  for (let i = 0; i < chunk.length; i++) chunk[i] = (i * 31 + 7) % 256;
  let written = 0;
  while (written < size) {
    const n = Math.min(chunk.length, size - written);
    fs.writeSync(fd, chunk, 0, n);
    written += n;
  }
  fs.closeSync(fd);
}

function startServer(file, port) {
  const stat = fs.statSync(file);
  const size = stat.size;
  const etag = `"bench-${size}"`;
  const server = http.createServer((req, res) => {
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d+)-(\d*)$/.exec(range);
      const start = Number(m[1]);
      const end = m[2] === "" ? size - 1 : Number(m[2]);
      if (start > end || end >= size) { res.statusCode = 416; res.end(); return; }
      const len = end - start + 1;
      res.statusCode = 206;
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
      res.setHeader("Content-Length", String(len));
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("ETag", etag);
      const rs = fs.createReadStream(file, { start, end });
      rs.pipe(res);
    } else {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Length", String(size));
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("ETag", etag);
      fs.createReadStream(file).pipe(res);
    }
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve({ server, port, size, etag }));
  });
}

async function singleDownload(url, file, signal) {
  await fs.promises.rm(file, { force: true }).catch(() => {});
  const r = await fetch(url, { signal, cache: "no-store" });
  if (r.status !== 200 || !r.body) throw new Error("single status " + r.status);
  const ws = fs.createWriteStream(file);
  await pipeline(Readable.fromWeb(r.body), ws, { signal });
  const st = await fs.promises.stat(file);
  return st.size;
}

function makePicker(file) {
  let fd = null;
  let closed = false;
  return {
    showSaveFilePicker: async () => ({
      createWritable: async () => ({
        truncate: async (size) => {
          fd = fs.openSync(file, "w");
          fs.ftruncateSync(fd, size);
        },
        write: async ({ position, data }) => {
          const buf = Buffer.from(data);
          fs.writeSync(fd, buf, 0, buf.length, position);
        },
        close: async () => {
          if (closed) return;
          closed = true;
          if (fd !== null) fs.closeSync(fd);
          fd = null;
        },
        abort: async () => {
          try { if (fd !== null && !closed) fs.closeSync(fd); } catch {}
          fd = null;
          fs.rmSync(file, { force: true });
        },
      }),
    }),
  };
}

async function segmentedRun(url, file, probe, signal) {
  await fs.promises.rm(file, { force: true }).catch(() => {});
  global.window = makePicker(file);
  const ac = new AbortController();
  const onExternalAbort = () => ac.abort(signal?.reason ?? new Error("cancelled"));
  if (signal) {
    if (signal.aborted) ac.abort(signal.reason);
    else signal.addEventListener("abort", onExternalAbort, { once: true });
  }
  try {
    const res = await segmentedDownload(url, probe, { signal: ac.signal });
    return res;
  } finally {
    if (signal) signal.removeEventListener("abort", onExternalAbort);
  }
}

function measure(fn) {
  const t0 = performance.now();
  let peak = process.memoryUsage().rss;
  const timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 50);
  return fn().then((r) => {
    clearInterval(timer);
    return { ...r, ms: Math.round(performance.now() - t0), peakMiB: Math.round(peak / 1048576) };
  }).catch((e) => {
    clearInterval(timer);
    return { error: e.message, ms: Math.round(performance.now() - t0), peakMiB: Math.round(peak / 1048576) };
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const results = [];
  for (const { label, bytes } of SIZES) {
    console.log(`\n=== ${label} (${bytes} bytes) ===`);
    const file = path.join(OUT, `${label}.bin`);
    process.stdout.write("generating... ");
    genFile(file, bytes);
    console.log("done");

    const { server, port, size, etag } = await startServer(file, 0);
    const actualPort = server.address().port;
    const url = `http://127.0.0.1:${actualPort}/file.bin`;

    const fullFile = path.join(OUT, `${label}.full`);
    const segFile = path.join(OUT, `${label}.seg`);

    const full = await measure(async () => {
      const n = await singleDownload(url, fullFile);
      return { bytes: n, sha256: await sha256File(fullFile) };
    });
    console.log("single:", full.error ? full.error : `${full.bytes} bytes ${full.ms}ms ${Math.round(full.bytes / full.ms)} KB/s peak ${full.peakMiB} MiB`);

    const pr = await probeRange(url);
    const can = canSegment(pr);
    let seg;
    if (!can) {
      seg = { error: "not segmentable", ms: 0, peakMiB: 0 };
    } else {
      seg = await measure(async () => {
        const r = await segmentedRun(url, segFile, pr);
        return { ...r, sha256: await sha256File(segFile) };
      });
      console.log("segmented:", seg.error ? seg.error : `${seg.bytes} bytes ${seg.ms}ms ${Math.round(seg.bytes / seg.ms)} KB/s ${seg.segments} segs peak ${seg.peakMiB} MiB`);
    }

    let shaMatch = false;
    if (!full.error && !seg.error) {
      const fullSha = await sha256File(fullFile);
      const segSha = await sha256File(segFile);
      shaMatch = fullSha === segSha && full.bytes === seg.bytes;
      console.log("SHA match:", shaMatch, fullSha.slice(0, 12));
    }

    results.push({ label, bytes, full, seg, shaMatch, canSegment: can });
    server.close();
  }

  fs.writeFileSync(path.join(OUT, "benchmark-results.json"), JSON.stringify(results, null, 2));

  console.log("\n\n=== SUMMARY ===");
  console.log("size     | single ms | single KB/s | seg ms | seg KB/s | speedup | sha match");
  for (const r of results) {
    const f = r.full, s = r.seg;
    const fKbps = f.error ? "ERR" : Math.round(f.bytes / f.ms);
    const sKbps = s.error ? "ERR" : Math.round(s.bytes / s.ms);
    const speedup = (f.error || s.error) ? "n/a" : (f.ms / s.ms).toFixed(2) + "x";
    console.log(`${r.label.padEnd(8)} | ${String(f.ms).padStart(9)} | ${String(fKbps).padStart(11)} | ${String(s.ms).padStart(6)} | ${String(sKbps).padStart(9)} | ${String(speedup).padStart(7)} | ${r.shaMatch}`);
  }
})();
