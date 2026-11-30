/**
 * Monetization engine — one network (Monetag): the click-triggered Smartlink,
 * with no ad script on page load.
 *
 * Why the old display stack went away (2026-11-14):
 *
 *   The page used to carry Adsterra banners in nine placements, a HilltopAds
 *   MultiTag and a side rail per margin — three networks bidding on the same
 *   visitor. Adsterra's creative domains are on Safe Browsing lists often
 *   enough to cost organic impressions, and every one of those slots was a
 *   third-party request competing with the tool's LCP/INP. The measured result
 *   was $0.00 over 447 Adsterra impressions while Monetag's Direct Link was
 *   the only line that paid. So: no Adsterra, no HilltopAds, no banner frames,
 *   no side rails.
 *
 * Current stack (2026-11-18): the Direct Link/Smartlink rotation below, plus
 * the Web Push service worker at `/sw.js` (zone 12293328). There is NO ad
 * script on page load: the Monetag MultiTag (zone 312113) was removed because
 * its 105 KB loader and its ad hosts (`quge5.com`, `6opo.com`, and the
 * `ekhay.com` vignette the zone injected) competed with first paint and froze
 * the UI on mobile while a creative hung. A cold visit now makes zero
 * requests to any ad network — every monetized surface is a click the visitor
 * makes, on an action button that already exists for its own sake.
 *
 * Design rules (non-negotiable):
 *   1. The download is never delayed by an ad. The Smartlink opens alongside
 *      the click, after the file hand-off has been dispatched.
 *   2. Our own UI never paints over the page: no vignette element, no social
 *      bar, no overlay of our own — and no third-party script that can paint
 *      one for us.
 *   3. Capped for automatic triggers only. The Smartlink is rate-limited in
 *      `lib/smartlink.ts` — one auto-trigger per 90 seconds and ten per day per
 *      browser — so a burst of five format clicks is not taxed five times.
 *      Explicit clicks on a labelled partner unit are never capped: the visitor
 *      asked for that tab.
 *
 * Every env read below is a static `process.env.NEXT_PUBLIC_*` member
 * expression — Next.js inlines those at build time.
 */

/**
 * Primary Monetag Direct Link (Smartlink): zone 12078941, the account's
 * high-CPM line (measured at ~$3.29 CPM). It is the first link every rotation
 * starts with, and the fallback wherever a secondary link is unset.
 */
export const smartlinkUrl =
  process.env.NEXT_PUBLIC_SMARTLINK_URL?.trim() || "https://uplcm.com/4/12078941";

/** Second link in the rotation, used by the secondary partner placements. */
export const smartlinkUrl2 =
  process.env.NEXT_PUBLIC_SMARTLINK_URL_2?.trim() || "https://uplcm.com/4/12263665";

/** Third link in the rotation; keeps one zone from seeing every trigger. */
export const smartlinkUrl3 =
  process.env.NEXT_PUBLIC_SMARTLINK_URL_3?.trim() || "https://uplcm.com/4/12263661";

/**
 * Reserved creative formats, as one source of truth.
 *
 * Every partner placement renders inside a box with a fixed aspect ratio, so
 * the layout below it is identical before and after the creative paints. The
 * three standard sizes are expressed here rather than typed into the component:
 *
 *   leaderboard   728 × 90   desktop banner (under-tool, in-content)
 *   mobileBanner  320 × 50   phone banner (< 640px, same placements)
 *   rectangle     300 × 250  square unit (result panel, and the phone fallback)
 *
 * `components/ads/visual-ad-slot.tsx` publishes these as `--ad-ratio` and
 * `--ad-ratio-mobile`; `app/globals.css` pins them; `npm run check:ads`
 * measures the rendered box against whichever ratio is in force at that width.
 */
export const AD_FORMATS = {
  leaderboard: { width: 728, height: 90, label: "728×90" },
  mobileBanner: { width: 320, height: 50, label: "320×50" },
  rectangle: { width: 300, height: 250, label: "300×250" },
} as const;

export type AdFormatId = keyof typeof AD_FORMATS;

/** `"728 / 90"` — the CSS `aspect-ratio` value for a format. */
export function adAspect(format: AdFormatId): string {
  const { width, height } = AD_FORMATS[format];
  return `${width} / ${height}`;
}

/** Monetag domain-verification token, emitted as `<meta name="monetag">`. */
export const monetagVerification = process.env.NEXT_PUBLIC_MONETAG_META?.trim() || null;

/** True when at least one Monetag surface is configured. */
export const adsConfigured = Boolean(smartlinkUrl);

/**
 * Frequency cap for the click-triggered Smartlink.
 *
 * A downloader visitor downloads several files per session; opening a partner
 * tab on every one turns the site into the redirect pattern the market's worst
 * tools use, and bounce rate eats the impressions the tab was meant to earn.
 * One open per 90 seconds, at most ten per day, keeps a burst of format clicks
 * event instead of a tax on repeat use.
 */
export const SMARTLINK_WINDOW_MS = 90 * 1000;
export const SMARTLINK_MAX_PER_WINDOW = 1;
export const SMARTLINK_DAY_MS = 24 * 60 * 60 * 1000;
export const SMARTLINK_MAX_PER_DAY = 10;
