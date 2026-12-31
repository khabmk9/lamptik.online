#!/usr/bin/env node
/**
 * Behavioural regression test for the contextual native ad card.
 *
 * Uses Playwright with controlled mock advertising responses. No request ever
 * reaches a real ad network: every external request is aborted or fulfilled
 * with a test fixture, so no commercial impression can be generated.
 *
 * It drives the real component on real integrated pages (creator tool and
 * guide) and checks:
 *   - initial denied state, Accept all, ads-only, analytics-only
 *   - withdraw and re-grant without reload
 *   - unmount and remount cleanup
 *   - successful, delayed, empty and blocked creative outcomes
 *   - script injection counts, fallback visibility, compact empty state
 *   - rendered placement markers for the approved preview placements
 *
 * Environment:
 *   AD_TEST_URL       test an already running server (built or dev)
 *   AD_TEST_CHROME    explicit Chromium executable path
 *   AD_TEST_PORT      local port for the spawned dev server (default 3419)
 */
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const TOOL_PATH = "/subtitle-timing-editor";
const GUIDE_PATH = "/guides/download-tiktok-video-without-watermark";
const AD_SRC_FRAGMENT = "bellnewyork.org/21/";

const MOCK_CREATIVE = `(() => {
  const mount = () => {
    const host = document.querySelector('[data-native-ad-container]');
    if (!host) return;
    if (host.querySelector('#mock-creative')) return;
    const a = document.createElement('a');
    a.id = 'mock-creative';
    a.href = '#test';
    a.style.cssText = 'display:block;width:260px;height:180px;background:#223;color:#fff;padding:8px';
    a.textContent = 'Controlled test creative';
    host.appendChild(a);
  };
  mount();
})();`;

function findSystemChrome() {
  if (process.env.AD_TEST_CHROME && fs.existsSync(process.env.AD_TEST_CHROME)) {
    return process.env.AD_TEST_CHROME;
  }
  const candidates =
    process.platform === "win32"
      ? [
          "C:/Program Files/Google/Chrome/Application/chrome.exe",
          "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
          "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
          "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
        ]
      : process.platform === "darwin"
        ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
          ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

async function launchBrowser() {
  const executablePath = findSystemChrome();
  return chromium.launch(executablePath ? { executablePath } : {});
}

function startDevServer(port) {
  const env = {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_AD_PRODUCTION_UNDER_TOOL: "1",
    NEXT_PUBLIC_AD_PRODUCTION_RESPONSIVE_FOOTER: "1",
    NEXT_PUBLIC_AD_PRODUCTION_DESKTOP_SIDEBAR: "1",
    NEXT_PUBLIC_AD_PRODUCTION_CONTEXTUAL_NATIVE_CARDS: "1",
    NEXT_PUBLIC_AD_PRODUCTION_NON_OBSTRUCTIVE_MOBILE: "",
    NEXT_PUBLIC_ADSTERRA_SMARTLINK: "",
    NEXT_PUBLIC_AD_EXPERIMENT_LAYOUT: "",
    NEXT_PUBLIC_AD_EXPERIMENT_NATIVE_CARDS: "",
    NEXT_PUBLIC_AD_EXPERIMENT: "",
  };
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [nextBin, "dev", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", () => {});
  child.stderr.on("data", () => {});
  return child;
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status > 0) return;
    } catch {
      // not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`server did not answer at ${url}`);
}

async function resolveBaseUrl() {
  if (process.env.AD_TEST_URL) {
    return { baseUrl: process.env.AD_TEST_URL.replace(/\/+$/, ""), stop: async () => {} };
  }
  const port = Number(process.env.AD_TEST_PORT || 3419);
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = startDevServer(port);
  try {
    await waitForServer(`${baseUrl}${TOOL_PATH}`, 120000);
  } catch (error) {
    child.kill();
    throw error;
  }
  return {
    baseUrl,
    stop: async () => {
      child.kill();
      await new Promise((resolve) => setTimeout(resolve, 300));
    },
  };
}

/**
 * Context with every external request aborted and the native loader fulfilled
 * or aborted according to `loaderMode`.
 *   "creative"  -> paints the controlled test creative immediately
 *   "delayed"   -> paints it after 1500ms
 *   "empty"     -> returns an empty script (no creative)
 *   "blocked"   -> aborts the loader request (network failure)
 */
async function newContext(browser, baseUrl, loaderMode, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport || { width: 1366, height: 900 },
    serviceWorkers: "block",
  });
  const state = { loaderRequests: 0, externalRequests: [] };
  const origin = new URL(baseUrl).origin;
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) {
      if (url.pathname.startsWith("/api/")) return route.abort();
      return route.continue();
    }
    if (url.href.includes(AD_SRC_FRAGMENT)) {
      state.loaderRequests += 1;
      if (loaderMode === "blocked") return route.abort("failed");
      if (loaderMode === "empty") {
        return route.fulfill({
          status: 200,
          contentType: "application/javascript",
          body: "/* controlled empty loader */",
        });
      }
      const body =
        loaderMode === "delayed"
          ? `setTimeout(function(){${MOCK_CREATIVE}},1500);`
          : MOCK_CREATIVE;
      return route.fulfill({ status: 200, contentType: "application/javascript", body });
    }
    state.externalRequests.push(url.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, state, errors };
}

const placement = '[data-ad-placement="contextual-native-cards"]';

async function cardState(page) {
  return page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const container = el.querySelector("[data-native-ad-container]");
    const fallback = el.querySelector("[data-native-ad-fallback]");
    const text = el.textContent || "";
    return {
      state: el.getAttribute("data-ad-state"),
      hasFallback: Boolean(fallback),
      fallbackHeight: fallback ? Math.round(fallback.getBoundingClientRect().height) : 0,
      containerHeight: container ? Math.round(container.getBoundingClientRect().height) : 0,
      hasSponsoredLabel: text.includes("Sponsored"),
      hasCreative: Boolean(el.querySelector("#mock-creative")),
      loaders: document.querySelectorAll("#adsterra-native-loader").length,
    };
  }, placement);
}

async function acceptAll(page) {
  await page.getByRole("button", { name: "Accept all", exact: true }).click();
  await page.waitForFunction(
    () => localStorage.getItem("lamptik-ad-choice-v2") === "granted",
    null,
    { timeout: 5000 },
  );
}

async function setConsent(page, { analytics, ads }) {
  await page.evaluate(
    ([analyticsValue, adsValue]) => {
      localStorage.setItem("lamptik-consent-v2", analyticsValue ? "granted" : "denied");
      localStorage.setItem("lamptik-ad-choice-v2", adsValue ? "granted" : "denied");
      window.dispatchEvent(
        new CustomEvent("lamptik:consent", { detail: analyticsValue ? "granted" : "denied" }),
      );
    },
    [analytics, ads],
  );
}

async function waitForCardState(page, expected, timeout = 12000) {
  await page.waitForFunction(
    ([selector, want]) => {
      const el = document.querySelector(selector);
      return Boolean(el) && el.getAttribute("data-ad-state") === want;
    },
    [placement, expected],
    { timeout },
  );
  return cardState(page);
}

// Wait for React hydration: a hydrated host element carries React internals.
async function waitHydrated(page) {
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-ad-placement="contextual-native-cards"]');
      if (!el) return false;
      return Object.keys(el).some(
        (key) => key.startsWith("__reactProps$") || key.startsWith("__reactFiber$"),
      );
    },
    null,
    { timeout: 30000 },
  );
}

async function openTool(browser, baseUrl, loaderMode, options) {
  const session = await newContext(browser, baseUrl, loaderMode, options);
  await session.page.goto(`${baseUrl}${TOOL_PATH}`, { waitUntil: "domcontentloaded" });
  await session.page.locator(placement).waitFor({ state: "attached", timeout: 60000 });
  await waitHydrated(session.page);
  return session;
}

async function run() {
  const { baseUrl, stop } = await resolveBaseUrl();
  const browser = await launchBrowser();
  const results = [];
  const record = (name) => {
    results.push(name);
    console.log(`  ok - ${name}`);
  };

  try {
    // 1. Initial denied: no loader, compact fallback, no sponsored label.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "creative");
      const before = await cardState(page);
      assert.equal(before.state, "idle", "initial state is idle without consent");
      assert.equal(before.hasFallback, true, "first-party fallback visible");
      assert.equal(before.hasSponsoredLabel, false, "no sponsored label without a creative");
      assert.ok(before.fallbackHeight <= 72, `fallback is compact (${before.fallbackHeight}px)`);
      assert.equal(before.containerHeight, 0, "no reserved min-height box");
      assert.equal(state.loaderRequests, 0, "no loader request before consent");
      assert.equal(await page.locator("#adsterra-native-loader").count(), 0);
      assert.deepEqual(errors, []);
      await context.close();
      record("initial consent denied");
    }

    // 2. Accept all without reload: ads granted, creative fills once.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "creative");
      await page.evaluate(() => {
        window.__noReloadMarker = 1;
      });
      await acceptAll(page);
      const filled = await waitForCardState(page, "filled");
      assert.equal(filled.hasCreative, true, "creative painted");
      assert.equal(filled.hasFallback, false, "fallback hidden after fill");
      assert.equal(filled.hasSponsoredLabel, true, "sponsored label shown with creative");
      assert.equal(filled.loaders, 1, "exactly one loader script");
      assert.equal(state.loaderRequests, 1, "exactly one loader request");
      assert.equal(await page.evaluate(() => window.__noReloadMarker), 1, "no reload on accept");
      assert.deepEqual(errors, []);
      await context.close();
      record("accept all without reload");
    }

    // 3. Ads granted, analytics denied: ads still load.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "creative");
      await setConsent(page, { analytics: false, ads: true });
      const filled = await waitForCardState(page, "filled");
      assert.equal(filled.hasCreative, true, "ads run without analytics consent");
      assert.equal(state.loaderRequests, 1);
      const stored = await page.evaluate(() => ({
        analytics: localStorage.getItem("lamptik-consent-v2"),
        ads: localStorage.getItem("lamptik-ad-choice-v2"),
      }));
      assert.equal(stored.analytics, "denied");
      assert.equal(stored.ads, "granted");
      assert.deepEqual(errors, []);
      await context.close();
      record("ads granted, analytics denied");
    }

    // 4. Analytics granted, ads denied: no ad loader is requested.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "creative");
      await setConsent(page, { analytics: true, ads: false });
      await page.waitForTimeout(800);
      const card = await cardState(page);
      assert.equal(card.state, "idle", "ads stay off when only analytics is granted");
      assert.equal(card.hasFallback, true);
      assert.equal(card.hasSponsoredLabel, false);
      assert.equal(state.loaderRequests, 0);
      assert.deepEqual(errors, []);
      await context.close();
      record("analytics granted, ads denied");
    }

    // 5 & 6. Withdraw and re-grant without reload.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "creative");
      await page.evaluate(() => {
        window.__noReloadMarker = 1;
      });
      await setConsent(page, { analytics: false, ads: true });
      await waitForCardState(page, "filled");
      const firstLoaders = state.loaderRequests;

      // Withdrawal without reload: script, creative and label are removed.
      await setConsent(page, { analytics: false, ads: false });
      await waitForCardState(page, "idle");
      const withdrawn = await cardState(page);
      assert.equal(withdrawn.hasCreative, false, "creative cleared on withdrawal");
      assert.equal(withdrawn.hasFallback, true, "fallback returns on withdrawal");
      assert.equal(withdrawn.hasSponsoredLabel, false, "sponsored label removed");
      assert.equal(withdrawn.loaders, 0, "loader script removed");
      assert.equal(await page.evaluate(() => window.__noReloadMarker), 1, "no reload on withdrawal");

      // Re-grant without reload: exactly one loader, no duplicate injection.
      await setConsent(page, { analytics: false, ads: true });
      const again = await waitForCardState(page, "filled");
      assert.equal(again.loaders, 1, "exactly one loader after re-grant");
      assert.equal(again.hasCreative, true, "creative repainted after re-grant");
      assert.equal(state.loaderRequests, firstLoaders + 1, "one new loader request after re-grant");
      assert.equal(await page.evaluate(() => window.__noReloadMarker), 1, "no reload on re-grant");
      assert.deepEqual(errors, []);
      await context.close();
      record("withdrawal and re-grant without reload");
    }

    // 7. Component unmount and remount through client-side navigation.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "creative");
      await acceptAll(page);
      await waitForCardState(page, "filled");
      assert.equal(await page.locator("#mock-creative").count(), 1);

      await page.locator('nav[aria-label="Breadcrumb"] a[href="/tools"]').first().click();
      await page.waitForURL(`${baseUrl}/tools`, { timeout: 30000 });
      assert.equal(await page.locator("#adsterra-native-loader").count(), 0, "loader removed on unmount");
      assert.equal(await page.locator(`${placement} #mock-creative`).count(), 0, "creative removed on unmount");

      await page.goBack({ waitUntil: "domcontentloaded" });
      await page.locator(placement).waitFor({ state: "attached", timeout: 30000 });
      await waitForCardState(page, "filled");
      const remounted = await cardState(page);
      assert.equal(remounted.loaders, 1, "no duplicate loader after remount");
      assert.equal(await page.locator("#mock-creative").count(), 1, "creative painted once after remount");
      assert.equal(state.loaderRequests, 2, "one loader request per mount");
      assert.deepEqual(errors, []);
      await context.close();
      record("unmount and remount");
    }

    // 8. Delayed creative: fallback stays until the creative arrives.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "delayed");
      await acceptAll(page);
      const loading = await waitForCardState(page, "loading", 4000);
      assert.equal(loading.hasFallback, true, "fallback visible during delay");
      assert.equal(loading.hasSponsoredLabel, false, "no sponsored label while delayed");
      const filled = await waitForCardState(page, "filled", 6000);
      assert.equal(filled.hasCreative, true, "late creative fills the slot");
      assert.equal(filled.hasFallback, false);
      assert.equal(state.loaderRequests, 1, "no duplicate request while waiting");
      assert.deepEqual(errors, []);
      await context.close();
      record("delayed creative");
    }

    // 9. Empty creative: compact fallback after timeout, no sponsored label.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "empty");
      await acceptAll(page);
      const empty = await waitForCardState(page, "empty", 15000);
      assert.equal(await page.locator(placement).getAttribute("data-ad-evidence"), "timeout");
      assert.equal(empty.hasCreative, false);
      assert.equal(empty.hasFallback, true, "fallback visible on empty inventory");
      assert.equal(empty.hasSponsoredLabel, false, "no sponsored label on empty inventory");
      assert.ok(empty.fallbackHeight <= 72, `empty fallback compact (${empty.fallbackHeight}px)`);
      assert.equal(empty.containerHeight, 0, "empty container reserves no height");
      assert.equal(empty.loaders, 1, "loader not retried after timeout");
      assert.equal(state.loaderRequests, 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
      assert.deepEqual(errors, []);
      await context.close();
      record("empty creative");
    }

    // A large wrapper, a blank iframe and a transparent link are not creatives.
    for (const width of [320, 390, 1366]) {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "empty");
      await page.setViewportSize({ width, height: 900 });
      await setConsent(page, { analytics: false, ads: true });
      await page.waitForSelector("#adsterra-native-loader", { state: "attached" });
      const host = page.locator(placement).locator("[data-native-ad-container]");
      await host.evaluate((el) => {
        const wrapper = document.createElement("div");
        wrapper.style.height = "250px";
        wrapper.innerHTML = '<iframe sandbox src="https://blank.invalid/fixture" width="250" height="160"></iframe><a href="#fixture" style="display:block;height:60px;opacity:0">Fixture</a>';
        el.appendChild(wrapper);
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
      const blank = await cardState(page);
      assert.equal(await page.locator(placement).getAttribute("data-ad-evidence"), "unverified");
      assert.equal(blank.hasFallback, true);
      assert.equal(blank.hasSponsoredLabel, false);
      assert.equal(blank.containerHeight, 0);
      await host.evaluate(el => {
        el.querySelector("iframe").remove();
        el.querySelector("a").style.opacity = "1";
      });
      await waitForCardState(page, "filled");
      await host.evaluate(el => el.querySelector("div").remove());
      const removed = await waitForCardState(page, "empty");
      assert.equal(await page.locator(placement).getAttribute("data-ad-evidence"), "removed");
      assert.equal(removed.hasFallback, true);
      assert.equal(removed.containerHeight, 0);
      assert.equal(state.loaderRequests, 1);
      assert.deepEqual(errors, []);
      await context.close();
      record(`blank, visible and removed creative at ${width}px`);
    }

    // 10. Blocked loader: compact fallback, single attempt, no crash.
    {
      const { context, page, state, errors } = await openTool(browser, baseUrl, "blocked");
      await acceptAll(page);
      const blocked = await waitForCardState(page, "blocked", 6000);
      assert.equal(blocked.hasFallback, true, "fallback visible when loader is blocked");
      assert.equal(blocked.hasSponsoredLabel, false);
      assert.ok(blocked.fallbackHeight <= 72, "blocked fallback compact");
      assert.equal(blocked.containerHeight, 0);
      await page.waitForTimeout(600);
      assert.equal(blocked.loaders, 0, "failed loader element removed");
      assert.equal(state.loaderRequests, 1, "no retry loop after blocked loader");
      assert.deepEqual(errors, []);
      await context.close();
      record("blocked creative");
    }

    // 11. Rendered placement markers on integrated pages (preview flags ON).
    {
      const { context, page, state, errors } = await newContext(browser, baseUrl, "creative");
      await page.goto(`${baseUrl}${TOOL_PATH}`, { waitUntil: "domcontentloaded" });
      await page.locator(placement).waitFor({ state: "attached", timeout: 60000 });
      const toolMarkers = await page.evaluate(() => ({
        native: document.querySelectorAll('[data-ad-placement="contextual-native-cards"]').length,
        footer: document.querySelectorAll('[data-ad-experiment="layout-footer"]').length,
        sidebar: document.querySelectorAll('[data-ad-experiment="layout-sidebar"]').length,
        underTool: document.querySelectorAll('[data-ad-slot="under-tool"]').length,
        mobileSticky: document.querySelectorAll('[data-ad-experiment="mobile-sticky"]').length,
        sponsor: document.querySelectorAll('[data-ad-experiment="sponsor-section"]').length,
      }));
      assert.equal(toolMarkers.native, 1, "creator tool has native cards placement");
      assert.equal(toolMarkers.footer, 1, "creator tool has responsive footer placement");
      assert.equal(toolMarkers.sidebar, 1, "creator tool has desktop sidebar placement");
      assert.ok(toolMarkers.underTool >= 1, "creator tool has under-tool placement");
      assert.equal(toolMarkers.mobileSticky, 0, "mobile sticky stays OFF in preview");
      assert.equal(toolMarkers.sponsor, 0, "sponsor section stays OFF (Smartlink disabled)");

      await page.goto(`${baseUrl}${GUIDE_PATH}`, { waitUntil: "domcontentloaded" });
      await page.locator(placement).waitFor({ state: "attached", timeout: 60000 });
      const guideMarkers = await page.evaluate(() => ({
        native: document.querySelectorAll('[data-ad-placement="contextual-native-cards"]').length,
        footer: document.querySelectorAll('[data-ad-experiment="layout-footer"]').length,
        sidebar: document.querySelectorAll('[data-ad-experiment="layout-sidebar"]').length,
      }));
      assert.equal(guideMarkers.native, 1, "guide has native cards placement");
      assert.equal(guideMarkers.footer, 1, "guide has responsive footer placement");
      assert.equal(guideMarkers.sidebar, 1, "guide has desktop sidebar placement");
      assert.equal(state.loaderRequests, 0, "no ad request before consent on marker pages");
      assert.deepEqual(errors, []);

      // Mobile layout: no horizontal overflow, footer placement visible.
      await page.setViewportSize({ width: 390, height: 900 });
      const mobile = await page.evaluate(() => {
        const footer = document.querySelector('[data-ad-experiment="layout-footer"]');
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          footerPresent: Boolean(footer),
        };
      });
      assert.equal(mobile.overflow, false, "no horizontal overflow at 390px");
      assert.equal(mobile.footerPresent, true);
      await context.close();
      record("rendered placement markers and mobile layout");
    }
  } finally {
    await browser.close();
    await stop();
  }

  console.log(`\nnative-ad-card behavioural checks passed (${results.length} scenarios)`);
}

run().catch((error) => {
  console.error("native-ad-card behavioural check failed:");
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
