// Run against a local production build with NEXT_PUBLIC_AD_EXPERIMENT_NATIVE=1.
// All external requests are intercepted. Never contact the publisher network.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const origin = "http://127.0.0.1:3400";
const key = "0ad863ed76820bcd6aa0f486b39bd714";

async function check(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 920 }, serviceWorkers: "block", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", extraHTTPHeaders: { "sec-ch-ua": '"Google Chrome";v="143", "Chromium";v="143", "Not A(Brand";v="24"', "sec-ch-ua-mobile": width === 390 ? "?1" : "?0", "sec-ch-ua-platform": width === 390 ? '"Android"' : '"Windows"' } });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, "webdriver", { get: () => undefined }); });
  let native = 0, rectangles = 0;
  if (width === 1366) await ctx.addInitScript(() => {
    if (window !== window.top) return;
    localStorage.setItem("lamptik-consent-v2", "denied");
    localStorage.setItem("lamptik-ad-choice-v2", "denied");
  });
  await ctx.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) {
      if (url.pathname === "/ad-frame" && !url.search) rectangles++;
      return route.continue();
    }
    if (url.href === "https://bellnewyork.org/21/" + key) {
      native++;
      return route.fulfill({ contentType: "application/javascript", body:
        'document.getElementById("container-' + key + '").append(document.createElement("canvas"));' });
    }
    return route.abort();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(origin);
  const slot = page.locator('[data-ad-slot="under-tool"][data-ad-format="Native"]');
  await slot.scrollIntoViewIfNeeded();
  assert.equal(await slot.locator("iframe").count(), 0);
  assert.equal(native, 0);
  const consent = value => page.evaluate(v => {
    localStorage.setItem("lamptik-ad-choice-v2", v);
    document.documentElement.dataset.displayAds = v === "granted" ? "on" : "off";
    window.dispatchEvent(new CustomEvent("lamptik:consent"));
  }, value);
  if (width === 390) await page.getByRole("button", { name: "Accept all", exact: true }).click();
  else await consent("granted");
  await slot.and(page.locator('[data-ad-state="filled"]')).waitFor();
  await consent("granted");
  const frame = slot.frameLocator("iframe");
  assert.equal(await frame.locator('script[src="https://bellnewyork.org/21/' + key + '"]').count(), 1);
  assert.equal(await frame.locator("#container-" + key).count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  // Native delivery stacks four cards and measures about 1148px tall at 300px.
  const boxBefore = await slot.boundingBox();
  assert.ok(boxBefore.height < 300, "native box starts at the 300×250 size");
  assert.ok(await frame.locator("#container-" + key).innerHTML().then(h => h.includes("canvas")), "creative painted");
  await frame.locator("canvas").evaluate(c => { c.style.display = "block"; c.style.width = "300px"; c.style.height = "1128px"; });
  await slot.and(page.locator('[data-ad-state="filled"]')).waitFor();
  await page.waitForFunction(sel => (document.querySelector(sel)?.getBoundingClientRect().height ?? 0) >= 1140, '[data-ad-slot="under-tool"][data-ad-format="Native"]');
  const boxAfter = await slot.boundingBox();
  assert.ok(boxAfter.height >= 1140, "native slot grows to fit the creative");
  assert.ok(boxAfter.height <= 1600, "native slot stays within its height cap");
  // A widget above the cap is rejected rather than clipped.
  await frame.locator("canvas").evaluate(c => { c.style.height = "1700px"; });
  await slot.and(page.locator('[data-ad-state="pending"]')).waitFor();
  await consent("denied");
  await slot.locator("iframe").waitFor({ state: "detached" });
  assert.equal(native, 1);
  assert.equal(rectangles, 0);
  console.log(width, "consent, single native replacement, overflow and revocation passed");
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.QA_CHROMIUM || undefined });
  try {
    for (const width of [390, 1366]) await check(browser, width);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
