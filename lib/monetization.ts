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
 *      rendered by `components/adsterra-social-bar.tsx` with `async`
 *      and no consent gate; its own fixed strip (measured 2026-12-03 at
 *      `top: 10`) is the only fixed element the site's advertising paints,
 *      and the header holds its content below it.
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
 *   4. The NEXT download waits ten seconds; the current one never does.
 *      The hand-off is dispatched at 0 ms and only then does
 *      `DOWNLOAD_COOLDOWN_MS` hold the panel's download buttons. It is an
 *      in-flow timer, not an overlay: it covers nothing, delays no file,
 *      and unlocks by itself.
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
export const smartlinkUrl =
  process.env.NEXT_PUBLIC_ADSTERRA_SMARTLINK?.trim() ||
  "https://ardance.org/4/4907be49cf63e01fe047fa8dd8184d74";

/**
 * The display unit: Adsterra's 300×250 iframe banner, zone 31840967.
 *
 * The key and zone are what the network's panel prints. The loader is
 * never appended to our own document: the placement frames `app/ad-frame`, a
 * same-origin page that carries `atOptions` and the loader. That page has to
 * be a real URL — Adsterra answers a request with no referer (an about:blank
 * frame) with an empty script. Its host is deliberately
 * `www.highperformanceformat.com`, not the assigned `bellnewyork.org`:
 * measured from the site's own network on 2026-12-03, `bellnewyork.org`
 * completes no TLS handshake at all (`Recv failure: Connection was
 * reset`, IPv4 and IPv6) while this same key's `.../<key>/invoke.js`
 * answers `200` with the 50 KB loader on the other host. On the assigned
 * host the reserved box could never leave its fallback card. Adsterra's creative is served
 * into an iframe sized exactly 300×250, which is why the reserved box is
 * pinned to that ratio at every width. A 728×90 creative has to come from
 * a zone sized for it, which is why the leaderboard is a second zone
 * (`ADSTERRA_LEADERBOARD` below) instead of the rectangle stretched.
 */
export const ADSTERRA_BANNER = {
  key:
    process.env.NEXT_PUBLIC_ADSTERRA_BANNER_KEY?.trim() ||
    "f0075be743457b9b238d0d701fbd9d8b",
  zone: process.env.NEXT_PUBLIC_ADSTERRA_BANNER_ZONE?.trim() || "31840967",
  loader:
    process.env.NEXT_PUBLIC_ADSTERRA_BANNER_LOADER?.trim() ||
    "https://www.highperformanceformat.com/f0075be743457b9b238d0d701fbd9d8b/invoke.js",
  width: 300,
  height: 250,
} as const;

/**
 * The desktop leaderboard: a 728×90 display zone, mounted only at 1024px+.
 *
 * It is a SEPARATE zone on purpose. The account has one display format (a
 * 300×250 rectangle), and a 728×90 creative has to come from a zone sized
 * for it — reusing the rectangle's key would print a 300×250 creative into a
 * leaderboard box. There is no default key here, because inventing one would
 * render an empty box on every desktop page: until the owner creates the zone
 * and sets `NEXT_PUBLIC_ADSTERRA_LEADERBOARD_KEY`, `VisualAdSlot` returns
 * `null` and reserves nothing, exactly like the Smartlink-gated surface.
 *
 * The loader is derived from the key on the same reachable host as the
 * banner (`www.highperformanceformat.com`, `.../<key>/invoke.js`), for the
 * same measured reason: the assigned `bellnewyork.org` completes no TLS
 * handshake from this network.
 */
const leaderboardKey =
  process.env.NEXT_PUBLIC_ADSTERRA_LEADERBOARD_KEY?.trim() || "";

export const ADSTERRA_LEADERBOARD = {
  key: leaderboardKey,
  zone:
    process.env.NEXT_PUBLIC_ADSTERRA_LEADERBOARD_ZONE?.trim() || "",
  loader:
    process.env.NEXT_PUBLIC_ADSTERRA_LEADERBOARD_LOADER?.trim() ||
    (leaderboardKey
      ? `https://www.highperformanceformat.com/${leaderboardKey}/invoke.js`
      : ""),
  width: 728,
  height: 90,
} as const;

/**
 * Reserved creative formats, as one source of truth.
 *
 * There is exactly one display format on the account — Adsterra's 300×250
 * rectangle — so every in-flow placement reserves that box. Publishing it
 * here (rather than typing 300/250 into each component) keeps
 * `app/globals.css`, the placements and `npm run check:ads` reading the
 * same number.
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
 * Cloudflare's email/JS rewriting cannot touch the request. The consent
 * gate was removed at the owner's request (2026-12-03). It paints its own
 * fixed strip (measured 2026-12-03: 351×150 at `top: 10` on a 390px
 * phone, 527×150 at `top: 10` on desktop); that is the whole unit, so the
 * header measures it and holds its content below it, and the
 * consent bar still lifts itself above a bottom-anchored strip when a
 * network paints one. It is why the site's own `sticky-bottom` house bar
 * is no longer mounted — two strips is a UI conflict, not a second
 * impression. It is labelled by the network, not
 * by us, so `/privacy` names it explicitly instead of implying only the
 * banner and the cards exist. Its src uses the same reachable host as
 * the banner loader (`www.highperformanceformat.com`, `.../<key>/invoke.js`)
 * and for the same measured reason: the assigned `bellnewyork.org` resets
 * the TLS handshake from this network, so a tag pointed there is a script
 * that never arrives and a strip that never paints.
 */
export const ADSTERRA_SOCIAL_BAR = {
  zone:
    process.env.NEXT_PUBLIC_ADSTERRA_SOCIAL_BAR_ZONE?.trim() || "31823106",
  src:
    process.env.NEXT_PUBLIC_ADSTERRA_SOCIAL_BAR_SRC?.trim() ||
    "https://www.highperformanceformat.com/aa5970551494e27bff8ab691d97650ea/invoke.js",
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

/**
 * How long the result panel holds its download buttons after a hand-off.
 *
 * The download itself is never delayed: the hidden same-origin iframe
 * starts at 0 ms, and this window begins afterwards. What it gates is the
 * SECOND click — the "next video" loop every competitor monetizes —
 * rendered as an in-flow countdown in `components/result-panel.tsx` with a
 * labelled partner button beside it. Ten seconds, because that is the
 * shortest window that is still long enough for the confirmation line to be
 * read on a phone.
 */
export const DOWNLOAD_COOLDOWN_MS = 10_000;
