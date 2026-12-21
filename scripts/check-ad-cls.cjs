/**
 * Controlled Social Bar CLS lifecycle check (Chromium, simulated creatives).
 *
 * Drives the built app with a local strip that mimics the measured Adsterra
 * Social Bar (351x150 phone / 527x150 desktop at top:10). Proves the header
 * clearance is reserved before first paint from CSS (no hydration mismatch,
 * no post-hydration 168px jump), that late strips at 0/500/3000/21000ms and
 * missing creatives do not shift the page, and that ads-denied pages reserve
 * nothing. Assertions target CLS <= 0.05.
 *
 * Run from a built tree:
 *   QA_TLS_KEY=... QA_TLS_CERT=... node scripts/check-ad-cls.cjs
 */
const { chromium } = require("playwright");
const fs = require("fs");
const assert = require("node:assert/strict");
const port = 3391;
const origin = "https://127.0.0.1:" + port;
const app = require("next")({ dev: false, hostname: "127.0.0.1", port });

const video = { id: "7123456789012345678", title: "QA example", duration: 12, thumbnail: "", author: { username: "sample", nickname: "Sample", avatar: null }, stats: { likes: 0, comments: 0, shares: 0, plays: 0 }, quality: "sd", source: "tikwm", downloads: { video: "/api/download" } };
const payload = { ok: true, video, media: { ...video, platform: "tiktok", author: "Sample", videoHd: "/api/download" } };

async function scenario(browser, { name, width, height, mobile, adChoice, stripDelay, waitMs, mockFetch, result }) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", ignoreHTTPSErrors: true });
  await ctx.addInitScript(([choice]) => {
    if (choice === "none") {
      localStorage.removeItem("lamptik-consent-v2");
      localStorage.removeItem("lamptik-ad-choice-v2");
    } else {
      localStorage.setItem("lamptik-consent-v2", choice === "granted" ? "granted" : "denied");
      localStorage.setItem("lamptik-ad-choice-v2", choice);
    }
    window.__cls = 0;
    window.__supported = PerformanceObserver.supportedEntryTypes.includes("layout-shift");
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
  }, [adChoice]);
  const errors = [];
  await ctx.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== origin) return r.abort();
    if (u.pathname.startsWith("/api/fetch") && mockFetch) return r.fulfill({ json: payload });
    if (u.pathname.startsWith("/ad-frame")) return r.fulfill({ contentType: "text/html", body: "<html></html>" });
    if (u.pathname.startsWith("/api/")) return r.abort();
    return r.continue();
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.name));
  p.on("console", (m) => { if (m.type() === "error" && /hydrat/i.test(m.text())) errors.push("hydration:" + m.text().slice(0, 80)); });
  await p.goto(origin + "/", { waitUntil: "domcontentloaded", timeout: 30000 });
  const injectStrip = () => p.evaluate(([w]) => {
    if (document.getElementById("qa-simulated-social-bar")) return;
    const strip = document.createElement("div");
    strip.id = "qa-simulated-social-bar";
    strip.style.cssText = `position:fixed;top:10px;left:10px;width:${w}px;height:150px;z-index:2147483646;background:#123;pointer-events:auto`;
    document.documentElement.appendChild(strip);
  }, [Math.min(width-20, mobile ? 351 : 527)]);
  if (result) {
    await p.waitForSelector("#video-url", { timeout: 15000 });
    await p.locator("#video-url").fill("https://www.tiktok.com/@sample/video/7123456789012345678");
    await p.locator("#video-url").press("Enter");
    await p.locator('[data-ad-guard="result"]').waitFor({ timeout: 15000 });
    await injectStrip();
  } else if (typeof stripDelay === "number") {
    setTimeout(() => { void injectStrip(); }, stripDelay);
  }
  await p.waitForTimeout(waitMs);
  const out = await p.evaluate(() => ({
    supported: window.__supported,
    cls: Number(window.__cls.toFixed(4)),
    headerPad: getComputedStyle(document.documentElement).getPropertyValue("--lamptik-header-pad").trim(),
    stripFound: Boolean(document.getElementById("qa-simulated-social-bar")),
    headerPadPx: parseFloat(getComputedStyle(document.querySelector("header")).paddingTop),
  }));
  await ctx.close();
  return { name, ...out, errors };
}

(async () => {
  await app.prepare();
  const server = require("https").createServer({ key: fs.readFileSync(process.env.QA_TLS_KEY), cert: fs.readFileSync(process.env.QA_TLS_CERT) }, app.getRequestHandler());
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  const browser = await chromium.launch();
  try {
    const common = { width: 1366, height: 900, mobile: false };
    const cases = [
      ...[[360,800],[375,812],[412,915],[768,1024],[1366,768],[1440,900],[1920,1080]].map(([width,height]) =>
        ({width,height,mobile:width<768,name:"strip-"+width,adChoice:"granted",stripDelay:500,waitMs:3000,expectPad:168})),
      { ...common, name: "desktop-fresh", adChoice: "none", waitMs: 2500, expectPad: 12 },
      { ...common, name: "desktop-returning-0ms", adChoice: "granted", stripDelay: 0, waitMs: 2500, expectPad: 168 },
      { ...common, name: "desktop-500ms", adChoice: "granted", stripDelay: 500, waitMs: 3000, expectPad: 168 },
      { ...common, name: "desktop-3000ms", adChoice: "granted", stripDelay: 3000, waitMs: 5500, expectPad: 168 },
      { ...common, name: "desktop-denied", adChoice: "denied", waitMs: 2500, expectPad: 12 },
      { ...common, name: "desktop-result", adChoice: "granted", mockFetch: true, result: true, waitMs: 3000, expectPad: 168 },
      { ...common, name: "desktop-missing-30s", adChoice: "granted", waitMs: 30000, expectPad: 168 },
      { ...common, name: "desktop-30500ms", adChoice: "granted", stripDelay: 30500, waitMs: 32500, expectPad: 168 },
      { ...common, width: 390, height: 844, mobile: true, name: "mobile-fresh", adChoice: "none", waitMs: 2500, expectPad: 12 },
      { ...common, width: 390, height: 844, mobile: true, name: "mobile-returning-0ms", adChoice: "granted", stripDelay: 0, waitMs: 2500, expectPad: 168 },
      { ...common, width: 390, height: 844, mobile: true, name: "mobile-500ms", adChoice: "granted", stripDelay: 500, waitMs: 3000, expectPad: 168 },
      { ...common, width: 390, height: 844, mobile: true, name: "mobile-result", adChoice: "granted", mockFetch: true, result: true, waitMs: 3000, expectPad: 168 },
      { ...common, width: 390, height: 844, mobile: true, name: "mobile-missing-30s", adChoice: "granted", waitMs: 30000, expectPad: 168 },
    ];
    for (const c of cases) {
      const r = await Promise.race([
        scenario(browser, c),
        new Promise((_, rej) => setTimeout(() => rej(new Error("scenario-timeout:" + c.name)), Math.max(c.waitMs + 15000, 25000))),
      ]);
      console.log(JSON.stringify({ name: r.name, cls: r.cls, headerPad: r.headerPad, stripFound: r.stripFound, errors: r.errors }));
      assert(r.supported);
      assert.equal(r.stripFound, Boolean(c.result || typeof c.stripDelay === "number"));
      assert(r.cls <= 0.05, `${r.name}: CLS ${r.cls} > 0.05`);
      assert.equal(r.errors.length, 0, `${r.name}: page errors ${JSON.stringify(r.errors)}`);
      assert.equal(Math.round(r.headerPadPx), c.expectPad, `${r.name}: header padding ${r.headerPadPx}px expected ${c.expectPad}px`);
    }
    console.log("Social Bar CLS lifecycle: all scenarios passed (CLS <= 0.05)");
  } finally {
    await browser.close();
    server.close();
    await app.close();
  }
})().then(() => process.exit(0), (e) => { console.log("FAIL", e.message); process.exit(1); });
