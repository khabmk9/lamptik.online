const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const http = require("node:http");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const OUT = path.join(".scratch", "bench");
const MAX_SEGMENTS = 3;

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
  const counted = new ReadableStream({
    async start(c) {
      const reader = r.body.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        c.enqueue(value);
      }
      c.close();
    },
    cancel(reason) { return r.body.cancel(reason).catch(() => undefined); },
  });
  await pipeline(Readable.fromWeb(counted), ws, { signal });
  const st = await fs.promises.stat(file);
  return st.size;
}

async function segmentedDownload(url, file, probe, signal) {
  const total = probe.total;
  const etag = probe.etag;
  const segments = Math.min(MAX_SEGMENTS, Math.max(1, Math.ceil(total / (256 * 1024))));
  const bounds = [];
  let start = 0;
  for (let i = 0; i < segments; i++) {
    const end = i === segments - 1 ? total - 1 : Math.min(total - 1, start + Math.ceil((total - start) / (segments - i)) - 1);
    bounds.push({ start, end });
    start = end + 1;
  }
  if (start !== total) throw new Error("bounds mismatch");

  await fs.promises.rm(file, { force: true }).catch(() => {});
  await fs.promises.writeFile(file, Buffer.alloc(0));
  await fs.promises.truncate(file, total);

  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason ?? new Error("cancelled"));
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    await Promise.all(bounds.map(async ({ start: from, end: to }) => {
      const expected = `bytes ${from}-${to}/${total}`;
      const r = await fetch(url, {
        headers: { Range: `bytes=${from}-${to}`, "If-Range": etag },
        signal: controller.signal,
        cache: "no-store",
      });
      const cr = r.headers.get("content-range");
      const bodyEtag = r.headers.get("etag");
      const type = r.headers.get("content-type");
      const len = r.headers.get("content-length");
      if (r.status !== 206 || cr !== expected || bodyEtag !== etag || (len !== null && Number(len) !== to - from + 1)) {
        await r.body?.cancel().catch(() => undefined);
        throw new Error(`segment validation failed status=${r.status}`);
      }
      const ws = fs.createWriteStream(file, { flags: "r+", start: from });
      let written = 0;
      const bounded = new ReadableStream({
        async start(c) {
          const reader = r.body.getReader();
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            written += value.byteLength;
            if (written > to - from + 1) { c.error(new Error("excess bytes")); return; }
            c.enqueue(value);
          }
          c.close();
        },
        cancel(reason) { return r.body.cancel(reason).catch(() => undefined); },
      });
      await pipeline(Readable.fromWeb(bounded), ws, { signal: controller.signal });
      if (written !== to - from + 1) throw new Error(`byte count mismatch ${written}`);
    }));
    // coverage
    // (bounds already cover exactly; verify size)
    const st = await fs.promises.stat(file);
    if (st.size !== total) throw new Error("final size mismatch");
    return { bytes: total, segments };
  } catch (e) {
    controller.abort(e);
    await fs.promises.rm(file, { force: true }).catch(() => {});
    throw e;
  } finally {
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}

async function probe(url, signal) {
  const r = await fetch(url, { headers: { Range: "bytes=0-0" }, signal, cache: "no-store" });
  const headers = {
    status: r.status,
    etag: r.headers.get("etag"),
    type: r.headers.get("content-type"),
    contentRange: r.headers.get("content-range"),
    acceptRanges: r.headers.get("accept-ranges"),
  };
  await r.body?.cancel().catch(() => undefined);
  const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(headers.contentRange || "");
  const total = m ? Number(m[3]) : null;
  return { ...headers, total };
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
    process.stdout.write("generating… ");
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
    console.log("single:", full.error ? full.error : `${full.bytes} bytes ${full.ms}ms ${Math.round(full.bytes/full.ms)} KB/s peak ${full.peakMiB} MiB`);

    const pr = await probe(url);
    const seg = await measure(async () => {
      const r = await segmentedDownload(url, segFile, pr);
      return { ...r, sha256: await sha256File(segFile) };
    });
    console.log("segmented:", seg.error ? seg.error : `${seg.bytes} bytes ${seg.ms}ms ${Math.round(seg.bytes/seg.ms)} KB/s ${seg.segments} segs peak ${seg.peakMiB} MiB`);

    let shaMatch = false;
    if (!full.error && !seg.error) {
      const fullSha = await sha256File(fullFile);
      const segSha = await sha256File(segFile);
      shaMatch = fullSha === segSha && full.bytes === seg.bytes;
      console.log("SHA match:", shaMatch, fullSha.slice(0, 12));
    }

    results.push({ label, bytes, full, seg, shaMatch });
    server.close();
  }

  // Write results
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
  console.log("\nResults written to .scratch/bench/benchmark-results.json");
})();
