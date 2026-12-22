import { GoogleTagManagerLoader } from "@/components/google-tag-manager-loader";
import { gtmContainerId } from "@/lib/analytics";

/**
 * Google Tag Manager container — `GTM-PF5KDMW4`.
 *
 * One piece, rendered once from the root layout: `GoogleTagManagerLoader`
 * injects the bootstrap after `window.load`, and only after the visitor
 * accepts. The container is where the Microsoft Clarity tag lives, so leaving
 * `gtm.js` unrequested until then is what stops a declined visit from being
 * recorded.
 *
 * There is no `<noscript>` half. That iframe requested `ns.html` from Google on
 * every JS-less visit — before anyone could consent — and the site's own GA4
 * tag is JavaScript-only, so it counted nobody either way.
 *
 * When it loads, and why: a throttled 390px trace put `gtm.js` and the tags it
 * fires inside the window a visitor is trying to use the tool in (239ms here,
 * plus a Clarity collect at 2.5s that this container loads). It is also not
 * the site's measurement path — GA4 is configured directly in
 * `components/google-analytics.tsx`, so page views, `download_start` and
 * `platform_switch` do not depend on this container being early.
 *
 * `afterInteractive` was early by a second; `lazyOnload` was no better, because
 * an inline bootstrap is part of the payload and executes at parse time
 * whatever the strategy says (measured: `gtm.js` at 792ms, `load` still
 * pending). The Consent Mode v2 defaults in `components/consent-mode.tsx` are a
 * plain inline head script, so they always run before any tag.
 *
 * One Google property per job: the direct GA4 tag (`G-8YQHV877RV`, with the
 * older `G-TLNZNDJD4J` excluded) in `components/google-analytics.tsx` remains the measurement
 * path for this site, and they are what the `download_start` /
 * `platform_switch` events are sent to. Do not also configure GA4
 * configuration tags for those measurement IDs inside this container — that
 * counts every page view once more per property.
 * GTM is here for everything else (remarketing, verification pixels, future
 * tags) and sees the same custom events through `lib/analytics.ts`, which
 * mirrors each one into `dataLayer`. The triggers that read those events are
 * in `gtm/GTM-PF5KDMW4-events.json`, with import steps in `gtm/README.md`.
 */
export function GoogleTagManager() {
  if (!gtmContainerId) return null;
  return <GoogleTagManagerLoader containerId={gtmContainerId} />;
}
