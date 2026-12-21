/**
 * Analytics attempt-id behaviour check (Playwright, Chromium).
 *
 * Verifies the browser's resolve events for the attempt-id contract:
 *   - every submission creates a fresh random UUID, sent to the server as
 *     `attempt` and used as the GA4 `attempt_id`;
 *   - each attempt emits exactly one terminal event (resolve_success or
 *     resolve_error), and a retry is a new, distinguishable attempt;
 *   - no URL, token or private text is present in any event parameter;
 *   - with consent denied, no resolve event reaches dataLayer at all.
 *
 * Runs against a local TLS Next server with /api/fetch mocked, so no real
 * provider or advertisement is touched.
 */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const port = 3391;
const origin = "https://127.0.0.1:" + port;
const app = require("next")({ dev: false, hostname: "127.0.0.1", port });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_KEYS = new Set(["platform", "reason", "attempt_id", "elapsed_ms"]);

const video = {
  id: "7123456789012345678",
  title: "QA example",
  duration: 12,
  thumbnail: "",
  author: { username: "sample", nickname: "Sample", avatar: null },
  stats: { likes: 0, comments: 0, shares: 0, plays: 0 },
  quality: "sd",
  source: "tikwm",
  downloads: { video: "/api/download" },
};
const okPayload = {
  ok: true,
  video,
  media: { ...video, platform: "tiktok", author: "Sample", videoHd: "/api/download" },
};

async function collectEvents(page) {
  return page.evaluate(() => {
    const out = [];
    for (const entry of window.dataLayer || []) {
      let arr = null;
      if (Array.isArray(entry)) arr = entry;
      else if (entry && typeof entry === "object" && typeof entry.length === "number") {
        try {
          arr = Array.from(entry);
        } catch {
          arr = null;
        }
      }
      if (arr && arr[0] === "event" && typeof arr[1] === "string" && arr[1].startsWith("resolve_")) {
        out.push({ name: arr[1], params: arr[2] || {} });
      }
    }
    return out;
  });
}

async function waitFor(page, predicate, label, timeoutMs = 9000) {
  const deadline = Date.now() + timeoutMs;
  let last = [];
  while (Date.now() < deadline) {
    last = await collectEvents(page);
    if (predicate(last)) return last;
    await sleep(120);
  }
  throw new Error(`timed out waiting for ${label}; saw ${JSON.stringify(last)}`);
}

function assertCleanParams(events) {
  for (const event of events) {
    const keys = Object.keys(event.params);
    for (const key of keys) {
      assert(ALLOWED_KEYS.has(key), `unexpected event parameter "${key}"`);
    }
    for (const value of Object.values(event.params)) {
      if (typeof value === "string") {
        assert(!/https?:|tiktok\.com|token=|\.mp4/i.test(value), `event leaked a URL-like value`);
      }
    }
  }
}

(async () => {
  await app.prepare();
  const server = require("node:https").createServer(
    { key: fs.readFileSync(process.env.QA_TLS_KEY), cert: fs.readFileSync(process.env.QA_TLS_CERT) },
    app.getRequestHandler(),
  );
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const browser = await chromium.launch();
  try {
    // ---- 1. Consent granted: fail, retry, then success --------------------
    const ctx = await browser.newContext({ serviceWorkers: "block", ignoreHTTPSErrors: true });
    const serverBodies = [];
    await ctx.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith("/ad-frame")) {
        return route.fulfill({ contentType: "text/html", body: "<html></html>" });
      }
      if (url.pathname === "/api/fetch") {
        let body = {};
        try {
          body = route.request().postDataJSON() || {};
        } catch {
          body = {};
        }
        serverBodies.push(body);
        const target = String(body.url || "");
        if (target.includes("5602")) {
          return route.fulfill({
            status: 429,
            json: { ok: false, error: { code: "RATE_LIMITED", message: "Please try again later." } },
          });
        }
        return route.fulfill({ json: okPayload });
      }
      if (url.pathname.startsWith("/api/")) return route.abort();
      return route.continue();
    });
    await ctx.addInitScript(() => localStorage.setItem("lamptik-consent-v2", "granted"));
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(origin + "/", { timeout: 30000, waitUntil: "domcontentloaded" });
    const field = page.locator("#video-url");
    await field.waitFor();

    // Fail attempt
    const failUrl = "https://www.tiktok.com/@sample/video/7123456789012345602";
    await field.fill(failUrl);
    await field.press("Enter");
    let events = await waitFor(
      page,
      (list) => list.some((event) => event.name === "resolve_error"),
      "resolve_error",
    );
    const failRequest = events.filter((event) => event.name === "resolve_request");
    const failTerminals = events.filter((event) => event.name === "resolve_error");
    assert.equal(failRequest.length, 1, "one resolve_request for the failed attempt");
    assert.equal(failTerminals.length, 1, "one terminal outcome for the failed attempt");
    const failAttempt = failRequest[0].params.attempt_id;
    assert.match(failAttempt, UUID, "attempt id is a random UUID");
    assert.equal(failTerminals[0].params.attempt_id, failAttempt);
    assert.equal(failTerminals[0].params.reason, "RATE_LIMITED");
    assert.equal(typeof failTerminals[0].params.elapsed_ms, "number");
    assert.equal(serverBodies.at(-1).attempt, failAttempt, "server receives the same attempt id");
    assert.equal(events.filter((event) => event.name === "resolve_success").length, 0);
    assertCleanParams(events);

    // Retry (inline "Retry now"): a new, distinguishable attempt
    await page.getByRole("button", { name: /Retry now/i }).click();
    events = await waitFor(
      page,
      (list) => list.filter((event) => event.name === "resolve_error").length === 2,
      "retry resolve_error",
    );
    const retryAttempt = events.filter((event) => event.name === "resolve_request").at(-1).params
      .attempt_id;
    assert.match(retryAttempt, UUID);
    assert.notEqual(retryAttempt, failAttempt, "retry gets its own attempt id");
    assert.equal(events.filter((event) => event.name === "resolve_error").at(-1).params.attempt_id, retryAttempt);
    assert.equal(serverBodies.at(-1).attempt, retryAttempt);
    assert.equal(serverBodies.at(-1).force, true, "retry is a forced fresh resolve");

    // Success attempt
    const okUrl = "https://www.tiktok.com/@sample/video/7123456789012345679";
    await field.fill(okUrl);
    await field.press("Enter");
    events = await waitFor(
      page,
      (list) => list.some((event) => event.name === "resolve_success"),
      "resolve_success",
    );
    const okAttempt = events.find((event) => event.name === "resolve_success").params.attempt_id;
    assert.match(okAttempt, UUID);
    assert.notEqual(okAttempt, retryAttempt);
    assert.ok(![failAttempt, retryAttempt].includes(okAttempt));
    assert.equal(serverBodies.at(-1).attempt, okAttempt);
    assert.equal(
      events.filter((event) => event.params.attempt_id === okAttempt && event.name !== "resolve_request")
        .length,
      1,
      "success attempt has exactly one terminal outcome",
    );
    assertCleanParams(events);

    // Every attempt seen so far has exactly one terminal outcome.
    const attempts = [...new Set(events.map((event) => event.params.attempt_id).filter(Boolean))];
    for (const attempt of attempts) {
      const terminals = events.filter(
        (event) => event.params.attempt_id === attempt && event.name !== "resolve_request",
      );
      assert.equal(terminals.length, 1, `attempt ${attempt} serialized ${terminals.length} terminals`);
    }
    await ctx.close();

    // ---- 2. Consent denied: nothing reaches dataLayer ---------------------
    const denied = await browser.newContext({ serviceWorkers: "block", ignoreHTTPSErrors: true });
    const deniedBodies = [];
    await denied.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith("/ad-frame")) {
        return route.fulfill({ contentType: "text/html", body: "<html></html>" });
      }
      if (url.pathname === "/api/fetch") {
        deniedBodies.push(route.request().postDataJSON());
        return route.fulfill({ status: 400, json: { ok: false, error: { code: "INVALID_URL", message: "Paste a video link first." } } });
      }
      if (url.pathname.startsWith("/api/")) return route.abort();
      return route.continue();
    });
    await denied.addInitScript(() => localStorage.setItem("lamptik-consent-v2", "denied"));
    const deniedPage = await denied.newPage();
    await deniedPage.goto(origin + "/", { timeout: 30000, waitUntil: "domcontentloaded" });
    const deniedField = deniedPage.locator("#video-url");
    await deniedField.waitFor();
    await deniedField.fill("https://www.tiktok.com/@sample/video/7123456789012345678");
    await deniedField.press("Enter");
    await sleep(1200);
    assert.equal((await collectEvents(deniedPage)).length, 0, "events fired without consent");
    assert.equal(deniedBodies.length, 1);
    assert.equal(deniedBodies[0].attempt, undefined);
    await denied.close();

    console.log(
      `analytics attempt ids: ${attempts.length} attempts checked, one terminal outcome each, retry separated, consent respected`,
    );
  } finally {
    await browser.close();
    server.close();
    await app.close();
  }
})().then(
  () => process.exit(0),
  (error) => {
    console.log("FAIL", error.name, error.message, (error.stack || "").split("\n").find((line) => line.includes("check-analytics-attempts")));
    process.exit(1);
  },
);
