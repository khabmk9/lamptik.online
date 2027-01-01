// Local preview only. No third-party traffic. Build with contextual native cards enabled.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const origin = new URL(process.env.AD_TEST_URL || "http://127.0.0.1:3577").origin;
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);

async function check(browser, width, mode) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: "block" });
  try {
    let hits = 0;
    await ctx.route("**/*", route => {
      const u = new URL(route.request().url());
      if (u.origin === origin && !/^\/(ad-frame|api)/.test(u.pathname)) return route.continue();
      if (u.hostname !== "bellnewyork.org" || !u.pathname.startsWith("/21/")) return route.abort();
      hits++;
      if (mode === "blocked") return route.abort();
      const body = mode === "empty" ? "" : `document.currentScript.parentNode.insertAdjacentHTML("beforeend",'<a href="#fixture" style="display:block;padding:24px;background:#163052;color:white;border-radius:12px">Offline sponsored card</a>')`;
      return route.fulfill({ contentType: "application/javascript", body });
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    await page.clock.install();
    await page.addInitScript(() => {
      localStorage.setItem("lamptik-consent-v2", "denied");
      localStorage.setItem("lamptik-ad-choice-v2", "denied");
    });
    await page.goto(origin);
    await page.waitForLoadState("networkidle");
    const slot = page.locator("[data-reading-pause]");
    const reveal = async () => {
      await slot.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    };
    const consent = async value => {
      await page.evaluate(v => {
        localStorage.setItem("lamptik-ad-choice-v2", v);
        dispatchEvent(new CustomEvent("lamptik:consent", { detail: "denied" }));
      }, value);
      await reveal();
    };
    await reveal();
    await page.clock.fastForward(12000);
    assert.equal(hits, 0);
    await consent("granted");
    await page.clock.fastForward(7000);
    await page.mouse.move(5, 12);
    await page.clock.fastForward(5500);
    assert.equal(hits, 0, "activity must restart the idle timer");
    await page.clock.fastForward(5000);
    await page.waitForFunction(() => ["confirmed", "loader-loaded", "blocked"].includes(document.querySelector("[data-reading-pause]").dataset.adEvidence));
    if (mode === "blocked" || mode === "empty") {
      await page.clock.fastForward(10000);
      await page.locator('[data-reading-pause][data-ad-state="'+mode+'"]').waitFor({state:"attached"});
      assert((await slot.boundingBox()).height <= 1);
    } else {
      const dismiss = slot.getByRole("button", { name: "Dismiss sponsored cards" });
      await dismiss.waitFor();
      assert(await slot.getByText("Offline sponsored card").isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (mode === "withdraw") await consent("denied");
      else await dismiss.click();
      await dismiss.waitFor({state:"detached"});
      assert.equal(await slot.locator("script").count(), 0);
      await consent("granted");
      await page.clock.fastForward(15000);
    }
    assert.equal(hits, 1);
    console.log("PASS", width, mode);
  } finally { await ctx.close(); }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    for (const width of [320,390,1366]) await check(browser,width,"dismiss");
    for (const mode of ["withdraw","blocked","empty"]) await check(browser,390,mode);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
