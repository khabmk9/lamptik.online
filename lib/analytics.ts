import { readConsent } from "@/components/consent-mode";
import { gtagCommand, pushDataLayerEvent } from "@/lib/gtag";

/**
 * Google Analytics 4 configuration.
 *
 * One verified destination receives this site's traffic:
 * `G-8YQHV877RV` (the stream for https://www.lamptik.online/). The older
 * `G-TLNZNDJD4J` destination is deliberately excluded until its ownership
 * and purpose are independently verified; do not add it back here.
 *
 * The ID is declared once rather than pasted into each route.
 * `NEXT_PUBLIC_GA_MEASUREMENT_ID` overrides it (comma-separated lists are
 * accepted), and setting it to an empty string disables the tag — so a
 * preview or a retired property needs no code change.
 *
 * Consent is handled separately: `components/consent-mode.tsx` puts Google
 * Consent Mode v2 into "denied" before this tag loads, and the tag itself
 * still sends cookieless page views in that state. Nothing here grants
 * storage on its own.
 */
const DEFAULT_GA_ID = "G-8YQHV877RV";

/** One env value → zero or more collated measurement IDs. `""` disables. */
function parseMeasurementIds(raw: string | undefined, fallback: string): string[] {
  const value = raw?.trim();
  if (value === "") return [];
  if (!value) return [fallback];
  return value
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export const gaMeasurementIds: readonly string[] = Array.from(
  new Set(parseMeasurementIds(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID, DEFAULT_GA_ID)),
);

/** The destination gtag.js is loaded with; the rest are `config`-only. */
export const gaMeasurementId = gaMeasurementIds[0] ?? "";

/**
 * Google Tag Manager container. Declared here, next to the measurement ID,
 * because both are the site's Google tag configuration and both are read by
 * the root layout. `NEXT_PUBLIC_GTM_ID` overrides it; an empty value disables
 * the container entirely (useful on a preview that should not pollute it).
 */
export const gtmContainerId =
  process.env.NEXT_PUBLIC_GTM_ID?.trim() ?? "GTM-PF5KDMW4";

/**
 * Microsoft Clarity is installed in the GTM container (GTM-PF5KDMW4), tag
 * `clarity.ms/tag/z54f4bht6y`, and therefore starts only after an Accept — the
 * container itself is not loaded before then. There is deliberately no second
 * install path here: injecting
 * `NEXT_PUBLIC_CLARITY_ID` as a direct tag would load Clarity twice and split
 * one visitor's recording across two sessions. If Clarity ever moves out of
 * GTM, add it here and delete the container tag in the same change.
 */

/**
 * Ahrefs Web Analytics site key. The script is cookieless and stores no
 * personal data, so it is not gated behind the consent bar the way GA4 and
 * the ad tags are — there is nothing to consent to. Same override shape as
 * the tags above: `NEXT_PUBLIC_AHREFS_ANALYTICS_KEY` replaces it, and an
 * unset value would silently disable the install only if this fallback were
 * removed.
 */
export const ahrefsAnalyticsKey =
  process.env.NEXT_PUBLIC_AHREFS_ANALYTICS_KEY?.trim() || "bvFt4FqjILDAl/TYJk2XAA";

/**
 * Ahrefs Site Audit ownership token. Rendered as
 * `<meta name="ahrefs-site-verification" content="…">` in the root layout, so
 * it is on the homepage (and every other page) in the server HTML — Ahrefs
 * does not execute JavaScript. The same token is also served as a file at
 * `/ahrefs_…`, an independent method for the same verification.
 */
export const ahrefsSiteVerification =
  process.env.NEXT_PUBLIC_AHREFS_SITE_VERIFICATION?.trim() ||
  "31d8588b0be8a718465b7565aabe1e038c4cd5423bc8bacf2c515277cbed212c";

/**
 * Structured parameters for a download click. The visible label cannot carry
 * this: "Server 02" is either the SD rendition or the alternate CDN, and the
 * audio button says "M4A" while the bridge's is a real MP3.
 */
export interface DownloadEventMeta {
  /** Container the visitor receives. */
  format: "mp4" | "m4a" | "mp3" | "audio";
  /** Where the bytes come from: forced-attachment proxy, raw CDN in the
   *  visitor's own gesture, or the ffmpeg bridge. */
  delivery: "proxy" | "direct" | "bridge";
  /** Video renditions only. */
  quality?: "hd" | "sd";
}

/** The custom events this site sends, kept as a union so a typo is a build
 *  error instead of a stray row in GA4.
 *
 * ad_slot_result records exactly one outcome per mounted ad request: a sized
 * creative or a ten-second post-load timeout for consenting visitors. zone_key
 * is a format alias, never a publisher key. Neither outcome establishes
 * billable impressions or network fill. ad_slot_late_fill is a separate
 * diagnostic when a creative paints after the timeout, so the same request
 * never emits two ad_slot_result outcomes.
 *
 * `web_vitals` is emitted by `components/web-vitals.tsx` once per pageview per
 * metric (LCP, CLS, INP) when the page is hidden — field numbers for the
 * performance work, from our own analytics rather than a dashboard.
 *
 * `ad_intent_armed` is emitted by `lib/ad-intent.ts` the first time a visitor
 * does something that only a real tool user does — the moment the post-intent
 * push networks are allowed to load. Its `trigger` dimension is what turns
 * "did gating cost us impressions?" into a query instead of an argument. */
export type AnalyticsEvent =
  | "tool_view" | "paste_attempt" | "paste_success" | "platform_detected"
  | "resolve_error" | "result_view" | "format_selected" | "download_handoff"
  | "download_another" | "sample_started" | "sample_completed"
  | "creator_tool_opened" | "creator_tool_completed" | "sponsor_link_clicked"
  | "ad_slot_requested" | "ad_slot_eligible" | "pwa_install" | "return_visit"
  | "resolve_request"
  | "resolve_failure"
  | "resolve_success"
  | "download_start"
  | "platform_switch"
  | "ad_slot_result"
  | "ad_slot_late_fill"
  | "ad_slot_visible"
  | "ad_intent_armed"
  | "web_vitals"
  /** A sponsor tab opened after a file hand-off — see lib/smartlink.ts. */
  | "smartlink_open";

/**
 * Send one GA4 event.
 *
 * Custom events require affirmative consent. Google handles automatic page views at
 * collection time. With `analytics_storage: denied` the hit still leaves as a
 * cookieless ping, which is exactly what the privacy policy describes.
 */
export function trackEvent(
  name: AnalyticsEvent,
  params: Record<string, string | number | boolean | undefined>,
): void {
  if (typeof window === "undefined" || readConsent() !== "granted") return;
  if (Object.values(params).some(value => typeof value === "string" && /https?:|[?&](?:url|token)=/i.test(value))) return;

  // Mirrored into `dataLayer` so a GTM trigger can use the same event. GTM
  // reads plain objects, gtag.js reads commands — one push per consumer.
  if (gtmContainerId) pushDataLayerEvent(name, params);

  if (!gaMeasurementIds.length) return;
  gtagCommand("event", name, params);
}
