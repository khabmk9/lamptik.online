// Isolated test of the staging-only component. No network access or vendor code.
async function verify() {
  const { default: fs } = await import("node:fs");
  const { default: path } = await import("node:path");
  const { default: assert } = await import("node:assert/strict");
  const { default: ts } = await import("typescript");
  const { chromium } = await import("playwright");

  const sources = {};
  for (const [name, pkg, file] of [
    ["react", "react", "react"],
    ["react/jsx-runtime", "react", "react-jsx-runtime"],
    ["scheduler", "scheduler", "scheduler"],
    ["react-dom", "react-dom", "react-dom"],
    ["react-dom/client", "react-dom", "react-dom-client"],
  ]) {
    sources[name] = fs.readFileSync(path.join(path.dirname(require.resolve(pkg)), "cjs", file + ".production.js"), "utf8");
  }
  for (const [name, file] of [
    ["@/lib/ad-experiments", "lib/ad-experiments.ts"],
    ["@/components/ads/sponsor-preview", "components/ads/sponsor-preview.tsx"],
    ["layout", "app/(site)/staging/ads/staging-ad-layout.tsx"],
  ]) {
    sources[name] = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
  }
  sources["@/components/consent-mode"] =
    'exports.allowAds = () => localStorage.getItem("lamptik-ad-choice-v2") === "granted"; exports.CONSENT_EVENT="lamptik:consent";';
  sources["@/lib/monetization"] = 'exports.smartlinkUrl = "";';
  sources["next/link"] = 'exports.default="a"';


  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    const unexpected = [];
    const origin = "https://127.0.0.1/staging/ads";
    await context.route("**/*", async route => {
      if (route.request().url() !== origin) {
        unexpected.push(route.request().url());
        return route.abort();
      }
      await route.fulfill({ contentType: "text/html", body: '<!doctype html><html><body><main id="root"></main></body></html>' });
    });
    const page = await context.newPage();
    page.on("pageerror", e => unexpected.push(e.message));
    page.setDefaultTimeout(4000);
    await page.clock.install();
    const render = async () => {
      await page.goto(origin);
      const cssDir = ".next/static/css";
      for (const file of fs.readdirSync(cssDir).filter(f => f.endsWith(".css"))) {
        const css = fs.readFileSync(path.join(cssDir, file), "utf8").replace(/@font-face\s*\{[^}]*\}/g, "");
        await page.addStyleTag({ content: css });
      }
      await page.evaluate(sources => {
        const modules = {};
        function load(id) {
          if (modules[id]) return modules[id];
          if (!(id in sources)) throw Error(id);
          const exports = modules[id] = {};
          new Function("require", "exports", "process", sources[id])(load, exports, {
            env: { NEXT_PUBLIC_AD_EXPERIMENT_LAYOUT: "1", NODE_ENV: "production" },
          });
          return exports;
        }
        const root = load("react-dom/client").createRoot(document.getElementById("root"));
        root.render(load("react").createElement(load("layout").StagingAdLayout));
      }, sources);
      await page.locator("[data-staging-ad-layout]").waitFor();
    };
    const consent = async decision => page.evaluate(value => {
      localStorage.setItem("lamptik-ad-choice-v2", value);
      dispatchEvent(new Event("lamptik:consent"));
    }, decision);
    const button = name => page.getByRole("button", { name, exact: true });
    const phase = name => page.locator('[data-offer-phase="' + name + '"]');
    const offer = page.locator("[data-offer-phase]");
    await render();
    assert.equal(await offer.count(), 0);
    await consent("granted");
    await phase("ready").waitFor();
    await button("Empty inventory").click();
    await offer.waitFor({ state: "detached" });
    await button("Filled ads").click();
    await phase("ready").waitFor();
    for (const width of [320, 390, 768, 1366]) {
      await page.setViewportSize({ width, height: 844 });
      const sidebar = page.locator('[data-staging-ad="sidebar"]');
      assert.equal(await sidebar.isVisible(), width >= 1280);
      for (const unit of ["contextual", "native", "under-tool", "footer"]) {
        assert(await page.locator('[data-staging-ad="' + unit + '"]').isVisible());
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "overflow " + width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Start timed preview").click();
    await phase("counting").waitFor();
    await offer.scrollIntoViewIfNeeded();
    await page.clock.runFor(20000);
    assert(await phase("counting").isVisible(), "idle time must not count");
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Shift");
      await page.clock.runFor(3000);
      if (i < 5) assert(await phase("counting").isVisible(), "early display");
    }
    await page.clock.runFor(300);
    await phase("contextual").waitFor();
    assert.equal(await offer.locator("a,iframe,script").count(), 0);
    assert((await offer.boundingBox()).y >= (await button("Simulate hand-off").boundingBox()).y + 48);
    await button("Dismiss sponsored offer").click();
    await offer.waitFor({ state: "detached" });
    await render();
    await button("Simulate hand-off").click();
    assert.equal(await offer.count(), 0, "dismissal must survive reload");
    await page.evaluate(() => sessionStorage.clear());
    await render();
    await button("Simulate hand-off").click();
    await phase("ready").waitFor();
    assert.equal(await phase("completion").count(), 0);
    await button("Simulate completed save").click();
    await phase("completion").waitFor();
    assert(await button("Dismiss sponsored offer").isVisible());
    await page.clock.runFor(8100);
    await offer.waitFor({ state: "detached" });
    await render();
    await page.clock.runFor(500);
    assert.equal(await offer.count(), 0, "shared cap");
    await page.evaluate(() => sessionStorage.clear());
    await render();
    await phase("ready").waitFor();
    await consent("denied");
    await offer.waitFor({ state: "detached" });
    assert.deepEqual(unexpected, []);
    console.log("PASS: staging-only layout, 4 viewport widths, consent, no fill, idle, active timing, dismissal, completion timeout, session cap, zero external requests");
  } finally {
    await browser.close();
  }
}
verify().catch(e => { console.error(e); process.exitCode = 1; });

