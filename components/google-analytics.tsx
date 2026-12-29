"use client";

import { CONSENT_EVENT, readConsent } from "@/components/consent-mode";
import Script from "next/script";
import { useEffect } from "react";

import { gaMeasurementIds, trackEvent } from "@/lib/analytics";
import { gtagCommand as gtag } from "@/lib/gtag";
import { whenIdle } from "@/lib/idle";

/**
 * One Google tag for the whole site — gtag.js loaded once, then `config`d for
 * the verified GA4 destination in `gaMeasurementIds` (`G-8YQHV877RV`).
 * The older `G-TLNZNDJD4J` destination is intentionally not configured.
 * Loading the script twice, once per property, would pull duplicate copies
 * of the same library; configuring twice does not.
 *
 * Why this is a component and not a pasted `<head>` snippet:
 *
 * - It must be rendered exactly once per document, so it lives in the root
 *   layout rather than in every page.
 * - The tag has to load *after* the Consent Mode v2 defaults in the document
 *   head (`ConsentModeScript`), otherwise gtag.js starts with storage
 *   granted. `afterInteractive` keeps it off the critical path and after
 *   those inline defaults.
 *
 * NO manual `page_view` is sent here, on purpose. GA4's enhanced measurement
 * ships with "Page changes based on browser history events" enabled, and the
 * App Router's `pushState` navigations already look like page changes to it.
 * Adding a second page_view per route change (the usual Next.js guide
 * approach) counted every navigation twice — visible in the collect requests
 * as two hits with the same `dp`. That toggle lives in the GA4 admin UI (Web
 * stream → Enhanced measurement → Page views), not in a gtag option, so the
 * tag defers to it: `config` sends the first page view, GA sends the rest.
 */
/**
 * `config` must run once per document. Module scope (not a ref) so React
 * StrictMode's double-invoked effects in development, and any remount in
 * production, cannot count the same first page view twice.
 */
let configured = false;
/** Guards against two effects queueing the same idle config before either runs. */
let scheduled = false;

export function safeLanding(href: string) {
  const url = new URL(href);
  const safe = new URL(/^(?:\/[a-z0-9-]+)*\/?$/i.test(url.pathname) ? url.pathname : "/", url.origin);
  const allowed = {
    utm_source: /^(youtube|instagram|facebook|tiktok)$/,
    utm_medium: /^organic_social$/,
    utm_campaign: /^creator_workflows$/,
    utm_content: /^(day(0[1-9]|[1-8][0-9]|90)|long(0[1-9]|1[0-2]))$/,
  };
  for (const [field, rule] of Object.entries(allowed)) {
    const values = url.searchParams.getAll(field);
    if (values.length === 1 && rule.test(values[0])) safe.searchParams.set(field, values[0]);
  }
  return safe.href;
}

export function GoogleAnalytics() {
  useEffect(() => {
    if (!gaMeasurementIds.length || configured || scheduled) return;
    scheduled = true;

    // Deferred to idle: `config` is what makes gtag.js start collecting, and
    // running it during hydration put a collect hit in the same long task as
    // the URL field's first keystrokes. Nothing on the page reads GA, so the
    // only cost is that the session is registered a few hundred ms later — the
    // page view is still attributed to the same document.
    const cancel = whenIdle(() => {
      if (configured) return;
      configured = true;
      gtag("js", new Date());
      for (const id of gaMeasurementIds) gtag("config", id, {
        page_location: safeLanding(location.href),
        page_referrer: document.referrer ? new URL(document.referrer).origin : "",
      });
    });

    return () => {
      cancel();
      // Cancelled before it ran (StrictMode's mount/unmount/mount): allow the
      // next effect to queue it, or the site would ship with GA silent.
      if (!configured) scheduled = false;
    };
  }, []);

  /**
   * Platform switches, tracked by delegation. The switcher and the home grid
   * are plain `<Link>`s (the grid is a server component), so the listener
   * reads `data-platform` / `data-platform-from` off the anchor instead of
   * turning every card into a client component. Capture phase: the event is
   * queued before the App Router starts the navigation.
   */
  useEffect(() => {
    function recordDay() {
      const key = "lamptik-visit-day";
      try {
        if (readConsent() !== "granted") return localStorage.removeItem(key);
        const today = new Date().toISOString().slice(0, 10);
        const previous = localStorage.getItem(key);
        if (previous === today) return;
        localStorage.setItem(key, today);
        if (previous && previous < today) trackEvent("return_visit", {});
      } catch { /* Storage may be unavailable. */ }
    }
    recordDay();
    window.addEventListener(CONSENT_EVENT, recordDay);
    const installed = () => trackEvent("pwa_install", {});
    window.addEventListener("appinstalled", installed);
    function onClick(event: MouseEvent) {
      if (event.target instanceof Element && event.target.closest('a[rel~="sponsored"]')) {
        const placement = event.target.closest("a[rel~=sponsored]")?.getAttribute("data-sponsor-placement")
          ?? event.target.closest("[data-ad-slot]")?.getAttribute("data-ad-slot") ?? "partner";
        trackEvent("sponsor_link_clicked", { placement });
      }
      const anchor =
        event.target instanceof Element ? event.target.closest("a[data-platform]") : null;
      const to = anchor?.getAttribute("data-platform");
      if (!to) return;
      trackEvent("platform_switch", {
        from: anchor?.getAttribute("data-platform-from") ?? "direct",
        to,
      });
    }
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener(CONSENT_EVENT, recordDay);
      window.removeEventListener("appinstalled", installed);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  if (!gaMeasurementIds.length) return null;

  return (
    <Script
      id="ga-gtag"
      strategy="afterInteractive"
      src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
        gaMeasurementIds[0],
      )}`}
    />
  );
}
