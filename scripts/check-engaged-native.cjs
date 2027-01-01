#!/usr/bin/env node
// Exercise the compiled Safe Zone page. Local-only, intercept every third-party request.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const origin = new URL(process.env.AD_TEST_URL || "http://127.0.0.1:3577").origin;
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
const campaign = '[data-ad-placement="contextual-native-cards"]';

async function scenario(browser, mode, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 840 }, serviceWorkers: "block" });
  try {
    let requests = 0;
    await ctx.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && !/^\/(ad-frame|api)/.test(url.pathname)) return route.continue();
      if (url.hostname !== "bellnewyork.org" || !url.pathname.startsWith("/21/")) return route.abort();
      requests++;
      if (mode === "blocked") return route.abort();
      const body = mode === "empty"
        ? 'document.currentScript.parentElement.insertAdjacentHTML("beforeend", "<div style=height:200px></div>")'
        : 'document.currentScript.parentElement.insertAdjacentHTML("beforeend", "<a href=#fixture style=display:block;height:120px>Offline card</a>")';
      return route.fulfill({ status: 200, contentType: "application/javascript", body });
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    await page.clock.install();
    await page.addInitScript(() => {
      localStorage.setItem("lamptik-consent-v2", "denied");
      if (!localStorage.getItem("lamptik-ad-choice-v2")) localStorage.setItem("lamptik-ad-choice-v2", "denied");
    });
    const slot = page.locator(campaign);
    const loader = page.locator("#adsterra-native-loader");
    const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const reveal = async () => {
      await slot.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await settle();
    };
    const grant = async value => {
      await page.evaluate(ads => {
        localStorage.setItem("lamptik-ad-choice-v2", ads);
        window.dispatchEvent(new CustomEvent("lamptik:consent", { detail: "denied" }));
      }, value);
      await settle();
    };
    const activity = async count => {
      for (let i = 0; i < count; i++) {
        await page.keyboard.press("Shift");
        await page.clock.fastForward(3100);
      }
    };
    await page.goto(origin + "/tiktok-safe-zone-checker", { waitUntil: "domcontentloaded" });
    await slot.waitFor({ state: "visible" });
    await reveal();
    assert.equal(await slot.count(), 1);
    await activity(7);
    assert.equal(requests, 0, "consent denied");
    await grant("granted");
    await page.clock.fastForward(22000);
    assert.equal(requests, 0, "idle");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await settle();
    await activity(7);
    assert.equal(requests, 0, "offscreen");
    await reveal();
    await page.clock.fastForward(500);
    const expected = mode === "empty" ? "empty" : mode === "blocked" ? "blocked" : "filled";
    if (mode === "empty") {
      await loader.waitFor({ state: "attached" });
      await page.clock.fastForward(8500);
    }
    await page.locator(campaign + '[data-ad-state="' + expected + '"]').waitFor();
    assert.equal(requests, 1);
    if (expected === "filled") {
      const dismiss = page.getByRole("button", { name: "Dismiss sponsored cards" });
      assert(await dismiss.isVisible());
      if (mode === "dismiss") await dismiss.click();
      else await grant("denied");
      await loader.waitFor({ state: "detached" });
      assert.equal(await page.getByText("Offline card").count(), 0);
      await grant("granted");
      await page.reload({ waitUntil: "domcontentloaded" });
      await reveal();
      await activity(7);
      assert.equal(requests, 1, "no second request in session");
    }
    assert(await slot.locator("[data-native-ad-fallback]").isVisible());
    assert.equal(await slot.locator("[data-native-ad-container]").evaluate(el => el.offsetHeight), 0);
    assert(!(await slot.innerText()).includes("Sponsored"));
    console.log("PASS", mode, width, "native requests intercepted:", requests);
  } finally {
    await ctx.close();
  }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.AD_TEST_CHROME || undefined });
  try {
    for (const [mode, width] of [["dismiss", 390], ["withdraw", 1366], ["empty", 320], ["blocked", 768]]) {
      await scenario(browser, mode, width);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
