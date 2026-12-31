/**
 * Monetization engine — one network, one banner, one Smartlink: Adsterra.
 *
 * Four surfaces, all Adsterra, and nothing else:
 *
 *   1. Display banners: two inline 300×250 units (zone 31840967) — one
 *      under the tool, one in a guide's opening section — and a
 *      desktop-only 728×90 leaderboard below the tool, from its own zone
 *      and only when that zone's key is configured. Every one is mounted
 *      by `components/ads/visual-ad-slot.tsx` inside its own reserved
 *      `--ad-ratio` frame after first paint. The loader runs in a
 *      same-origin `app/ad-frame` page that placement frames for it,
 *      because the invoke script writes its creative into the document it
 *      runs in — never at document level, never on page load. Each unit
 *      sits in its own section, spaced from the next, so two tagged
 *      units never share one container.
 *   2. The Social Bar (zone 31823106), one `<script>` in the head,
 *      rendered by `components/adsterra-social-bar.tsx` with `async` and
 *      `data-cfasync="false"`, inside `<OptionalService purpose="ads">` so
 *      nothing is requested before ads consent. Its own fixed strip (measured
 *      2026-12-03 at `top: 10`) is the only fixed element the site's
 *      advertising paints, and the header holds its content below it.
 *   3. The Direct Smartlink (zone 32636242) behind the house partner cards
 *      and behind the click triggers (input focus, paste, submit, download)
 *      — a tab that opens only on a real gesture, capped in
 *      `lib/smartlink.ts`.
 *
 * What was removed (2026-12-03), and why it must not come back:
 *
 *   - Monetag. Its MultiTag/Web Push loader (105 KB, `quge5.com`,
 *     `5gvci.com`, `/sw.js`) competed with first paint and froze the UI
 *     on mobile while a creative hung, and its "banner" format was an
 *     In-Page Push notification, not an inline creative. No Monetag
 *     script, worker, meta token or zone id is served or referenced now.
 *   - Ezoic. Its ads.txt proxy answered `404` for this domain — no seller
 *     records ever existed — so its route could only ever publish a
 *     missing file. The route, its `next.config.ts` header rule and the
 *     ads.txt parser are gone with it.
 *
 * Design rules (non-negotiable):
 *   1. The download is never delayed by an ad. The Smartlink opens
 *      alongside the click, after the file hand-off has been dispatched.
 *   2. Our own UI never paints over the page: no vignette, no social bar,
 *      no overlay. The banner script mounts inside its reserved frame, so
 *      it cannot paint one either.
 *   3. Automatic triggers are capped. The Smartlink is rate-limited in
 *      `lib/smartlink.ts` — one auto-trigger per 90 seconds and ten per
 *      day per browser — so a burst of format clicks is not taxed five
 *      times. Explicit clicks on a labelled partner unit are never capped:
 *      the visitor asked for that tab.
 *   4. File actions stay available after the browser hand-off.
 *
 * Every env read below is a static `process.env.NEXT_PUBLIC_*` member
 * expression — Next.js inlines those at build time.
 */

/**
 * Adsterra Direct Smartlink (zone 32636242).
 *
 * The one paid click surface: every house partner card, the paste button,
 * the submit button and the download buttons open this in a new tab. It is
 * a real, resolvable URL — no redirect chain, no fake download button.
 */
// Smartlink promotional destinations are disabled in this branch: the
// Adsterra Direct Smartlink redirect (ardance.org) proved unreliable, so
// no sponsor tab or promotional anchor opens until a verified destination
// is configured via NEXT_PUBLIC_ADSTERRA_SMARTLINK.
export const smartlinkUrl =
  process.env.NEXT_PUBLIC_ADSTERRA_SMARTLINK?.trim() || "";

/**
 * The display unit: Adsterra's 300×250 iframe banner, zone 31840967.
 *
 * The key and zone are what the network's panel prints. The loader is
 * never appended to our own document: the placement frames `app/ad-frame`, a
 * same-origin page that carries `atOptions` and the loader. That page has to
 * be a real URL (an about:blank frame has no referer). The 2026-12-23
 * dashboard snippet (unit 300x250_1, zone 31840967) sets `atOptions` with key
 * `f0075be743457b9b238d0d701fbd9d8b`, height 250, width 300, then loads
 * `https://bellnewyork.org/22/f0075be743457b9b238d0d701fbd9d8b`. Real-browser
 * checks on 2026-12-24 showed that official host failing with
 * `net::ERR_CONNECTION_RESET` for the banner and Social Bar, while the same
 * key on `www.highperformanceformat.com/<key>/invoke.js` returned 200 and
 * painted a real creative. The built-in default below therefore keeps the
 * measured working delivery host used by production; set
 * NEXT_PUBLIC_ADSTERRA_BANNER_LOADER to the official URL after that host is
 * verified to deliver. Adsterra's creative is served into an iframe sized
 * exactly 300×250, which is why the reserved box is pinned to that ratio at
 * every width. A 728×90 creative has to come from a zone sized for it, which
 * is why the leaderboard is a second zone (`ADSTERRA_LEADERBOARD` below)
 * instead of the rectangle stretched.
 */
export const ADSTERRA_BANNER = {
  key:
    process.env.NEXT_PUBLIC_ADSTERRA_BANNER_KEY?.trim() ||
    "f0075be743457b9b238d0d701fbd9d8b",
  zone: process.env.NEXT_PUBLIC_ADSTERRA_BANNER_ZONE?.trim() || "31840967",
  loader:
    process.env.NEXT_PUBLIC_ADSTERRA_BANNER_LOADER?.trim() ||
    "https://www.highperformanceformat.com/f0075be743457b9b238d0d701fbd9d8b/invoke.js",
  fallbackLoader:
    process.env.NEXT_PUBLIC_ADSTERRA_BANNER_FALLBACK_LOADER?.trim() ||
    "https://bellnewyork.org/22/f0075be743457b9b238d0d701fbd9d8b",
  width: 300,
  height: 250,
} as const;

// Public embed assigned to LampTik's desktop banner. An explicit empty key disables it.
const defaultLeaderboardKey = "a907b6525c54481ebdaccb4ed1cac87e";
const leaderboardKey =
  process.env.NEXT_PUBLIC_ADSTERRA_LEADERBOARD_KEY?.trim() ?? defaultLeaderboardKey;

export const ADSTERRA_LEADERBOARD = {
  key: leaderboardKey,
  zone:
    process.env.NEXT_PUBLIC_ADSTERRA_LEADERBOARD_ZONE?.trim() ||
    (leaderboardKey === defaultLeaderboardKey ? "31823107" : ""),
  // Official dashboard snippet for 728×90_1 (zone 31823107):
  // https://bellnewyork.org/22/a907b6525c54481ebdaccb4ed1cac87e. The
  // NEXT_PUBLIC_ADSTERRA_LEADERBOARD_LOADER env var is read statically here and
  // replaces this loader at build time when set (empty falls back to default).
  // Both hosts are Adsterra publisher-authorized loaders tied to this key.
  // Live diagnosis 2026-12-24: bellnewyork.org answered HTTP 200 from a
  // desktop IP, but production Chrome reported ERR_QUIC_PROTOCOL_ERROR /
  // QUIC_NETWORK_IDLE_TIMEOUT for the leaderboard auction, while
  // highperformanceformat.com/<key>/invoke.js answered 200 and set the
  // leaderboard zone cookie (pipn_31823107_3). The primary loader is the
  // highperformanceformat endpoint and ad-frame falls back to the dashboard
  // bellnewyork endpoint on error or when no creative paints in 5 seconds.
  loader:
    process.env.NEXT_PUBLIC_ADSTERRA_LEADERBOARD_LOADER?.trim() ||
    "https://www.highperformanceformat.com/" + leaderboardKey + "/invoke.js",
  fallbackLoader:
    process.env.NEXT_PUBLIC_ADSTERRA_LEADERBOARD_FALLBACK_LOADER?.trim() ||
    "https://bellnewyork.org/22/" + leaderboardKey,
  width: 728,
  height: 90,
} as const;

/**
 * Reserved creative formats, as one source of truth.
 *
 * Reserve the assigned rectangle or leaderboard size before the loader runs.
 */
export const AD_FORMATS = {
  rectangle: { width: 300, height: 250, label: "300×250" },
  leaderboard: { width: 728, height: 90, label: "728×90" },
} as const;

export type AdFormatId = keyof typeof AD_FORMATS;

/** `"300 / 250"` — the CSS `aspect-ratio` value for a format. */
export function adAspect(format: AdFormatId): string {
  const { width, height } = AD_FORMATS[format];
  return `${width} / ${height}`;
}

/**
 * The Adsterra Social Bar (zone 31823106).
 *
 * One script, rendered once per document by
 * `components/adsterra-social-bar.tsx` as a `<script>` in the document
 * head, with `data-cfasync="false"` and `async`: it is parsed with the
 * document, so it mounts on load without waiting for hydration, and
 * Cloudflare's email/JS rewriting cannot touch the request. It is consent-gated
 * (`<OptionalService purpose="ads">` in `components/root-document.tsx`), so
 * nothing is requested before the visitor grants ads consent. It paints its own
 * fixed strip (measured 2026-12-03: 351×150 at `top: 10` on a 390px
 * phone, 527×150 at `top: 10` on desktop); that is the whole unit, so the
 * header measures it and holds its content below it, and the
 * consent bar still lifts itself above a bottom-anchored strip when a
 * network paints one. It is why the site's own `sticky-bottom` house bar
 * is no longer mounted — two strips is a UI conflict, not a second
 * impression. It is labelled by the network, not
 * by us, so `/privacy` names it explicitly instead of implying only the
 * banner and the cards exist. The official dashboard snippet for Social Bar
 * unit SocialBar_1 (zone 31823106) is
 * `<script data-cfasync="false" src="https://bellnewyork.org/14/aa5970551494e27bff8ab691d97650ea"></script>`.
 * Real-browser checks on 2026-12-24 measured that official host failing with
 * `net::ERR_CONNECTION_RESET`, so the built-in default keeps the measured
 * working `www.highperformanceformat.com/aa5970551494e27bff8ab691d97650ea/invoke.js`
 * source used by production. NEXT_PUBLIC_ADSTERRA_SOCIAL_BAR_SRC overrides it
 * at build time.
 */
export const ADSTERRA_SOCIAL_BAR = {
  zone:
    process.env.NEXT_PUBLIC_ADSTERRA_SOCIAL_BAR_ZONE?.trim() || "31823106",
  src:
    process.env.NEXT_PUBLIC_ADSTERRA_SOCIAL_BAR_SRC?.trim() ||
    "https://www.highperformanceformat.com/aa5970551494e27bff8ab691d97650ea/invoke.js",
} as const;

/**
 * The Adsterra Native Banner (zone 33122017) — contextual cards.
 *
 * Unlike the iframe display banners, the Native Banner ships as a script plus
 * a container div (`container-<key>`). It paints contextual cards into that
 * container and supports widget layouts 1:1, 1:2, 1:3, 1:4, 2:1, 2:2, 3:1
 * and 4:1 (selected in the Adsterra GET CODE dialog; default 4:1). It can be
 * placed anywhere in the page body. Consent-gated at runtime: the script is
 * only injected after ads consent is granted.
 *
 * Zone 33122017 is Active in Adsterra. The default loader below is the
 * official dashboard snippet host; override via NEXT_PUBLIC_ADSTERRA_NATIVE_SRC
 * after verifying delivery. The container id is derived from the key.
 */
const defaultNativeKey = "0ad863ed76820bcd6aa0f486b39bd714";
const nativeKey =
  process.env.NEXT_PUBLIC_ADSTERRA_NATIVE_KEY?.trim() || defaultNativeKey;

export const ADSTERRA_NATIVE = {
  key: nativeKey,
  zone:
    process.env.NEXT_PUBLIC_ADSTERRA_NATIVE_ZONE?.trim() || "33122017",
  src:
    process.env.NEXT_PUBLIC_ADSTERRA_NATIVE_SRC?.trim() ||
    "https://bellnewyork.org/21/" + nativeKey,
  containerId:
    process.env.NEXT_PUBLIC_ADSTERRA_NATIVE_CONTAINER?.trim() ||
    "container-" + nativeKey,
  widgetLayout:
    process.env.NEXT_PUBLIC_ADSTERRA_NATIVE_LAYOUT?.trim() || "4:1",
  width: 0,
  height: 0,
} as const;

/** True when at least one Adsterra surface is configured. */
export const adsConfigured = Boolean(
  smartlinkUrl || ADSTERRA_BANNER.key || ADSTERRA_SOCIAL_BAR.src,
);

/**
 * Frequency cap for the click-triggered Smartlink.
 *
 * A downloader visitor downloads several files per session; opening a
 * partner tab on every one turns the site into the redirect pattern the
 * market's worst tools use, and bounce rate eats the impressions the tab
 * was meant to earn. One open per 90 seconds, at most ten per day, keeps a
 * burst of format clicks event instead of a tax on repeat use.
 */
export const SMARTLINK_WINDOW_MS = 90 * 1000;
export const SMARTLINK_MAX_PER_WINDOW = 1;
export const SMARTLINK_DAY_MS = 24 * 60 * 60 * 1000;
export const SMARTLINK_MAX_PER_DAY = 10;
