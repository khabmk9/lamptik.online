// Exercise the built UI with deterministic local responses. No provider or ad traffic.
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const fixture = require("node:fs").readFileSync("public/apple-touch-icon.png");
const port = 3682;
const origin = "http://127.0.0.1:" + port;
const app = require("next")({ dev: false, hostname: "127.0.0.1", port });

async function run() {
  await app.prepare();
  const server = require("node:http").createServer(app.getRequestHandler());
  await new Promise(resolve => server.listen(port, "127.0.0.1", resolve));
  const browser = await chromium.launch({executablePath: process.env.QA_CHROME || undefined});
  try {
    for (const width of [320, 390, 1366]) {
      const page = await browser.newPage({viewport:{width,height:850},serviceWorkers:"block"});
      page.setDefaultTimeout(12000);
      const requests = [];
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem("lamptik-consent-v2","denied");
        localStorage.setItem("lamptik-ad-choice-v2","denied");
      });
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || url.pathname.startsWith("/ad-frame")) return route.abort();
        if (url.pathname === "/api/image") return route.fulfill({
          contentType:"image/png", headers:{"Content-Disposition":"attachment; filename=photo.png"}, body:fixture
        });
        if (!url.pathname.startsWith("/api/")) return route.continue();
        if (route.request().method() !== "POST") return route.abort();
        const path = url.pathname;
        requests.push(path);
        if (path === "/api/fetch") return route.fulfill({json:{ok:false,error:{
          code:"UNSUPPORTED_URL",message:"This post is a photo or carousel."
        }}});
        const images = [1,2].map(index => ({index,kind:"image",url:"/apple-touch-icon.png",download:"/api/image?i="+index}));
        return route.fulfill({json:{ok:true,post:{id:"123",title:"Demo",author:"test",images,items:images,
          canonicalUrl:"https://www.instagram.com/p/Abc123xyz/",music:{download:"/api/download?kind=audio"}}}});
      });
      await page.goto(origin);
      const input = page.locator("#video-url");
      await page.waitForSelector(".tool-cta:enabled");
      for (const [url, path, expected] of [
        ["https://www.tiktok.com/@demo/photo/7123456789012345678", "/api/tiktok/photo", ["photo"]],
        ["https://www.instagram.com/p/Abc123xyz/", "/api/instagram/photo", ["fetch","photo"]],
        ["https://vt.tiktok.com/ZExample/", "/api/tiktok/photo", ["fetch","photo"]]
      ]) {
        requests.length = 0;
        await input.fill(url);
        await input.press("Enter");
        await page.locator('a[href="/api/image?i=2"]').waitFor();
        const [download] = await Promise.all([
          page.waitForEvent("download"), page.locator('a[href="/api/image?i=2"]').click()
        ]);
        assert.equal(await download.failure(), null);
        assert.deepEqual(require("node:fs").readFileSync(await download.path()),fixture);
        assert.deepEqual(requests.map(p => p.split("/").pop()),expected);
        assert.equal(requests.at(-1),path);
        assert.equal(await page.locator(path.includes("instagram") ?
          'a[href^="/api/instagram/zip"]' : 'a[href*="kind=audio"]').count(),1);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.getByRole("button",{name:"Use another link"}).click();
        await input.waitFor();
      }
      assert.deepEqual(errors,[]);
      console.log("PASS", width, "TikTok slides, sound, Instagram carousel, ZIP, short link, reset");
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
    await app.close();
  }
}
run().then(()=>process.exit(0)).catch(err=>{console.error(err);process.exit(1)});
