/**
 * Reliability pipeline check (Playwright-free, no network).
 *
 * Starts a local built Next server and a fake Upstash REST store, sends a
 * signed log-drain batch containing attempt diagnostics, then asserts that
 * the private reliability dashboard shows the counts, percentiles, transfer
 * completion and failure categories. Also checks that the dashboard is
 * private (404 without the token) and never echoes the attempt payload URLs.
 */
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");

const port = 3394;
const origin = "https://127.0.0.1:" + port;
const redisPort = 3494;
const secret = "qa-drain-secret-0123456789abcdef";
const token = "qa-dashboard-token-123";

async function main() {
  // ---- fake Upstash Redis REST store ------------------------------------
  const strings = new Map();
  const hashes = new Map();
  const redis = http.createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/pipeline") {
      res.writeHead(404);
      res.end();
      return;
    }
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      let commands = [];
      try {
        commands = JSON.parse(raw);
      } catch {
        commands = [];
      }
      const out = [];
      for (const command of Array.isArray(commands) ? commands : []) {
        const [name, key, a, b] = command;
        if (name === "SET") {
          const exists = strings.has(key) || hashes.has(key);
          if (command.includes("NX") && exists) out.push({ result: null });
          else {
            strings.set(key, a);
            out.push({ result: "OK" });
          }
        } else if (name === "INCRBY") {
          const next = (Number(strings.get(key)) || 0) + Number(a);
          strings.set(key, String(next));
          out.push({ result: next });
        } else if (name === "HINCRBY") {
          const hash = hashes.get(key) ?? new Map();
          const next = (Number(hash.get(a)) || 0) + Number(b);
          hash.set(a, String(next));
          hashes.set(key, hash);
          out.push({ result: next });
        } else if (name === "HGETALL") {
          const hash = hashes.get(key) ?? new Map();
          const flat = [];
          for (const [field, value] of hash) flat.push(field, value);
          out.push({ result: flat });
        } else {
          out.push({ result: null });
        }
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(out));
    });
  });
  await new Promise((resolve) => redis.listen(redisPort, "127.0.0.1", resolve));

  process.env.KV_REST_API_URL = `http://127.0.0.1:${redisPort}`;
  process.env.KV_REST_API_TOKEN = "qa-store-token";
  process.env.LOG_DRAIN_SECRET = secret;
  process.env.RELIABILITY_DASHBOARD_TOKEN = token;
  process.env.MONTHLY_HOSTING_USD = "6";

  const app = require("next")({ dev: false, hostname: "127.0.0.1", port });
  await app.prepare();
  const server = https.createServer(
    {
      key: fs.readFileSync(process.env.QA_TLS_KEY),
      cert: fs.readFileSync(process.env.QA_TLS_CERT),
    },
    app.getRequestHandler(),
  );
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));

  function request(path, options = {}) {
    return new Promise((resolve, reject) => {
      const req = https.request(
        origin + path,
        { method: options.method ?? "GET", headers: options.headers ?? {}, rejectUnauthorized: false },
        (res) => {
          let body = "";
          res.on("data", (chunk) => {
            body += chunk;
          });
          res.on("end", () => resolve({ status: res.statusCode, body, headers: res.headers }));
        },
      );
      req.on("error", reject);
      if (options.body) req.write(options.body);
      req.end();
    });
  }

  try {
    const now = Date.now();
    const lines = [
      {
        id: "evt-1",
        timestamp: now,
        message:
          "[fetch] " +
          JSON.stringify({
            platform: "tiktok",
            attempt: "11111111-1111-4111-8111-111111111111",
            outcome: "ok",
            stage: "resolve",
            linkCategory: "canonical",
            browser: "chrome",
            retry: 0,
            durationMs: 1200,
          }),
      },
      {
        id: "evt-2",
        timestamp: now,
        message:
          "[fetch] " +
          JSON.stringify({
            platform: "instagram",
            attempt: "22222222-2222-4222-8222-222222222222",
            outcome: "fail",
            stage: "resolve",
            linkCategory: "short",
            browser: "safari",
            retry: 1,
            durationMs: 8000,
            code: "PROVIDER_UNAVAILABLE",
            errorCategory: "unavailable",
          }),
      },
      {
        id: "evt-3",
        timestamp: now,
        message:
          "[fetch] " +
          JSON.stringify({
            platform: "unknown",
            attempt: "33333333-3333-4333-8333-333333333333",
            outcome: "fail",
            stage: "validate",
            linkCategory: "invalid",
            browser: "firefox",
            retry: 0,
            durationMs: 2,
            code: "INVALID_URL",
            errorCategory: "invalid_input",
          }),
      },
      {
        id: "evt-4",
        timestamp: now,
        message:
          "[download] handoff " +
          JSON.stringify({
            delivery: "direct",
            platform: "tiktok",
            kind: "video",
            status: 302,
            bytes: 1000000,
            attempt: "11111111-1111-4111-8111-111111111111",
          }),
      },
      {
        id: "evt-5",
        timestamp: now,
        message:
          "[download] transfer " +
          JSON.stringify({
            platform: "tiktok",
            kind: "video",
            status: 200,
            attempt: "11111111-1111-4111-8111-111111111111",
            outcome: "end",
            bytes: 1000000,
            elapsed_ms: 2000,
          }),
      },
      {
        id: "evt-6",
        timestamp: now,
        message:
          "[download] transfer " +
          JSON.stringify({
            platform: "tiktok",
            kind: "video",
            status: 206,
            attempt: "11111111-1111-4111-8111-111111111111",
            outcome: "cancel",
            bytes: 250000,
            elapsed_ms: 500,
          }),
      },
      {
        id: "evt-7",
        timestamp: now,
        message:
          "[download] fail " +
          JSON.stringify({
            attempt: "44444444-4444-4444-8444-444444444444",
            platform: "facebook",
            kind: "video",
            errorCategory: "upstream",
          }),
      },
    ];
    const raw = lines.map((line) => JSON.stringify(line)).join("\n");
    const signature = crypto.createHmac("sha1", secret).update(raw).digest("hex");
    const oversized = await request("/api/log-drain", {
      method: "POST", headers: {"x-vercel-signature": signature}, body: "x".repeat(4 * 1024 * 1024 + 1)
    });
    assert.equal(oversized.status, 413);
    const drained = await request("/api/log-drain", {
      method: "POST",
      headers: { "content-type": "application/x-ndjson", "x-vercel-signature": signature },
      body: raw,
    });
    assert.equal(drained.status, 200, "log-drain accepts the signed batch");
    const drainedBody = JSON.parse(drained.body);
    assert.equal(drainedBody.stored, true, "batch is stored");
    assert.ok(drainedBody.counted >= 5, "diagnostic rows are counted");

    // Replay adds nothing.
    const replay = await request("/api/log-drain", {
      method: "POST",
      headers: { "content-type": "application/x-ndjson", "x-vercel-signature": signature },
      body: raw,
    });
    assert.equal(JSON.parse(replay.body).counted, 0, "replayed batch is idempotent");

    const denied = await request("/internal/reliability");
    assert.equal(denied.status, 404, "dashboard is private without a token");
    const wrong = await request("/internal/reliability?token=wrong");
    assert.equal(wrong.status, 404, "dashboard rejects a wrong token");

    assert.equal((await request("/internal/reliability?token=" + token)).status, 404);
    const page = await request("/internal/reliability?days=1", { headers: { authorization: "Bearer " + token } });
    assert.equal(page.status, 200, "dashboard renders with the token");
    assert.match(page.body, /tiktok/i);
    assert.match(page.body, /100\.0%/);
    assert.match(page.body, /0\.0%/);
    assert.match(page.body, /unavailable 1/);
    assert.match(page.body, /invalid_input: 1/);
    assert.match(page.body, /1 end \/ 0 err \/ 1 cancel \(50\.0%\)/);
    assert.match(page.body, /1\.2 MB/);
    assert.match(page.body, /Download failure categories<\/strong><ul><li>upstream: 1/);
    assert.doesNotMatch(page.body, /https?:\/\/www\.tiktok\.com/);
    assert.doesNotMatch(page.body, new RegExp(secret));
    assert.match(page.headers["x-robots-tag"] ?? "", /noindex/i);

    console.log("reliability pipeline: signed drain stored, idempotent, private dashboard rendered with counts and P50/P95");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => redis.close(resolve));
    await app.close();
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.log("FAIL", error?.name, error?.message);
    process.exit(1);
  },
);
