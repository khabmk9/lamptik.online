const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const base = "http://127.0.0.1:3402";
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const width of [320, 390, 1366]) {
      const page = await browser.newPage({ viewport: { width, height: 850 }, serviceWorkers: "block" });
      page.setDefaultTimeout(12000);
      await page.addInitScript(() => {
        localStorage.setItem("lamptik-consent-v2", "denied");
        localStorage.setItem("lamptik-ad-choice-v2", "denied");
      });
      const video = {
        id: "7123456789012345678", title: "QA example", duration: 12, thumbnail: "",
        author: { username: "sample", nickname: "Sample", avatar: null },
        stats: { likes: 0, comments: 0, shares: 0, plays: 0 },
        quality: "sd", source: "tikwm", downloads: { video: "/api/download" },
      };
      await page.context().route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== base || url.pathname.startsWith("/ad-frame")) return route.abort();
        if (url.pathname.startsWith("/api/")) return route.fulfill({
          json: { ok: true, video, media: { ...video, platform: "tiktok", author: "Sample", videoHd: "/api/download" } },
        });
        return route.continue();
      });
      await page.goto(base);
      const input = page.locator("#video-url");
      await input.fill("https://www.tiktok.com/@sample/video/" + video.id);
      await input.press("Enter");
      const download = page.getByRole("button", { name: /Server 01/ }).first();
      await download.waitFor();
      const card = page.locator("[data-result-sponsor]");
      assert.equal(await card.count(), 0);
      const setAds = value => page.evaluate(choice => {
        localStorage.setItem("lamptik-ad-choice-v2", choice);
        window.dispatchEvent(new CustomEvent("lamptik:consent", { detail: "denied" }));
      }, value);
      await setAds("granted");
      await card.waitFor();
      assert.equal(await card.count(), 1);
      assert.equal(await page.locator('[data-ad-slot="under-tool"]').count(), 0);
      const link = card.getByRole("link");
      assert.match(await link.getAttribute("rel"), /sponsored/);
      assert.equal(await link.getAttribute("target"), "_blank");
      const box = await card.boundingBox();
      const button = await download.boundingBox();
      assert(box.y >= button.y + button.height && box.x >= 0 && box.x + box.width <= width + 1);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await setAds("denied");
      await card.waitFor({ state: "detached" });
      assert(await download.isVisible());
      console.log(width, "PASS, card height", box.height);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
