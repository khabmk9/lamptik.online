---
name: monetization-integrity
description: Ad placement, click-handler timing, download flow and CDN referrer invariants.
globs: ["components/ads/**", "components/result-panel.tsx", "app/api/download/**", "lib/monetization.ts"]
alwaysApply: true
---

# monetization-integrity

Adapted from ECC's monetization rules. This site pays for itself with ONE
network: Adsterra — one inline 300×250 iframe banner (zone `31840967`,
mounted by `components/ads/visual-ad-slot.tsx`), the Social Bar (zone
`31823106`, one `<script>` in the document head rendered by
`components/adsterra-social-bar.tsx`, mounted inside `<OptionalService
purpose="ads">` after the visitor grants ads consent) and the
click-triggered Direct Smartlink (zone `32636242`) behind the link field,
the partner cards and the paste / submit / download triggers. No Monetag
script or worker, no Ezoic route, no AdSense, no HilltopAds, no Vignette
(state as of 2026-12-03; see `lib/monetization.ts`). Every one of these invariants was learned from a
production failure — a blocked button, a lost impression, a download that died
or a page that froze on a phone.

## 1. The ad never blocks the tool

- The Download CTA is always reachable with a plain tap while the visitor is
  working. No full-screen layer, no `backdrop-blur` bar, no fixed footer, no
  ad-network modal — not even after a download. 2026-11-12: the post-download
  dialog, the submit-time video gate (10 s on the first three videos of a
  session, 30 s on every one after) and the auto-opened sponsor tab were all
  removed. A completed hand-off is one in-flow line in `result-panel.tsx`.
  2026-12-02 (owner request, competitor parity): the NEXT download is held for
  `DOWNLOAD_COOLDOWN_MS` (10 s) after a hand-off, shown as an in-flow countdown
  with a labelled partner button. The hold starts only after the iframe/anchor
  has been dispatched — the current file is never delayed — and it covers
  nothing.
- **No viewport-covering ad layer — enforced, not only banned.** The old
  Monetag Vignette injected an invisible `position: fixed; inset: 0;
  z-index: 2147483647` layer whose tap-through depended on a remote
  creative rendering; when it hung, the layer swallowed every tap and
  scroll on mobile (the "site frozen" production failure). Do not re-add
  it, and do not add any other `inset: 0` overlay. A fixed layer is
  permitted only as the Social Bar's own strip (strip height, not
  viewport height); the ban is the shape, not the network, so it covers
  the Social Bar's own script as well. `components/ad-overlay-guard.tsx`
  runs in every document and hides and disarms any `fixed` layer covering
  90%+ of the viewport that accepts pointer events — whichever script
  painted it. A layer rooted at `pointer-events: none` is left alone
  (the ambient backdrop, and a network's container-plus-strip pattern).
  It is neutralised with `display: none` / `pointer-events: none`, never
  removed: removing a node the network owns makes it paint another.
- **Exactly two Adsterra scripts.** The 300×250 loader runs in a
  frame that `VisualAdSlot` creates inside its own reserved box and points at
  `app/ad-frame`, a same-origin page carrying `atOptions` and the loader. The
  invoke script writes its creative into the document it runs in, and Adsterra
  answers an about:blank frame with an empty script, so the framed document has
  to be a real URL of ours — never at document level, never on page load,
  never as a second unit in one box. The Social Bar is mounted
  once by `components/adsterra-social-bar.tsx` with
  `data-cfasync="false"` and `async`, in the document head, inside
  `<OptionalService purpose="ads">`; it is requested only after the visitor
  grants ads consent — it paints its own fixed strip (measured
  2026-12-03: 351×150 at `top: 10` on a 390px phone, 527×150 at `top: 10` on
  desktop), and the header measures it and holds its content below it,
  while the consent bar measures a bottom-anchored strip and lifts above one
  if a network paints it there; the two never overlap (checked at 390px). The legacy
  Monetag MultiTag and its `/sw.js` Web Push worker were removed
  (2026-12-03) and must not return.
- The sanctioned monetization surfaces are the `VisualAdSlot` in-flow
  placements (`under-tool`, `under-tool-desktop`, `in-content`,
  `in-article`, `result`) — each reserves its own creative (the Adsterra
  300×250 rectangle, or the 728×90 leaderboard below the tool at 1024px+,
  enabled with the official default and disabled when its key is set empty) and keeps a
  labelled "Sponsored · Ad" house card as the fallback while the script
  loads or when an ad-blocker stops it — plus the Social Bar strip, and the
  click-triggered Smartlink on the link field's first focus, the partner
  cards and the paste / submit / download buttons. Every placement sits in
  its own section, spaced from the next; never two tagged units in one
  container. Nothing
  timed, nothing that has to be waited out. `sticky-bottom` is not mounted
  while the Social Bar runs.
- Ads are visible DURING the one natural wait — CDN resolving
  (`LoadingConsole`, `downloader.tsx`) — and while the post-hand-off hold
  counts down. Neither the resolve nor the file hand-off is ever gated,
  awaited or delayed by an ad, and there is no gate in front of a submission.
- `data-ad-guard="tool"` / `data-ad-guard="result"` mark the protected regions;
  keep them on the downloader and result panel.

## 2. Ads live in the document flow

- One `AdSlot` per section, inside `role="complementary"` with a single
  `Sponsored` disclosure. Never two unspaced slots in the same container, never
  a duplicate "Sponsored" pill. The result panel has exactly ONE banner, above
  the button stack (2026-11-12): the second rectangle below the audio buttons
  made the panel read as an ad page with a downloader attached.
- Never serve a creative behind an opaque backdrop, and never mount one inside
  a dialog: no overlay is left that could hide an impression.
- Reserve space, don't shift it: every tagged slot carries `data-ad-slot`,
  `data-ad-reserve` and both `--ad-ratio` / `--ad-ratio-mobile` (300 / 250 on
  every placement, because the account has one display format), and
  `.ad-reserve` in `app/globals.css` pins `aspect-ratio`. CLS from the
  placements must stay 0 — never remove the class or the ratio, and never let
  the box size itself from the creative.
- Never render an ad above the tool card on mobile; the below-tool, in-content
  and result units are the sanctioned positions. The Social Bar's own fixed
  strip is the only fixed element advertising paints; the header holds
  its content below it (`components/site-header.tsx`), and while it runs the
  `sticky-bottom` house card is not mounted (two strips would be a UI
  conflict); the card must stay hidden while any `[data-ad-guard]` region is
  on screen.
- Rendering is env-gated: no Smartlink URL → `VisualAdSlot` returns `null` and
  reserves nothing. Keep that behaviour.

## 3. The click handler stays synchronous

- `triggerDownloadDirectLink()` (in `lib/monetization.ts`) must be called at the
  top of the download click handler, **before any `await`** — popup blockers
  only honour `window.open` while the user activation is alive
  (`components/result-panel.tsx`, `startDownload`).
- It is fire-and-forget and capped (`lamptik:smartlink:v1`, one open per
  90 s, ten per day; the link field's first focus has its own
  once-per-browser claim, `lamptik:input-focus:v1`, which does not spend
  that budget). Never `await` it.
- **The unified click flow (all 4 platforms, identical) — download FIRST,
  theater SECOND:**
  1. *t = 0ms:* `triggerDownloadDirectLink()` fires synchronously, and IN THE
     SAME GESTURE a hidden **same-origin `<iframe src="/api/download?…">`**
     starts the attachment stream — Chrome's native download manager begins at
     ~0s. This is the only sanctioned file hand-off. The hand-off happens at
     0ms, never behind a countdown: a post-10s hand-off died to Chrome twice
     (transient user activation expiry + cross-origin CDN iframe refusal).
     Chromium ignores the `download` attribute on cross-origin anchors, a
     `target="_blank"` CDN URL inline-plays Instagram/Meta CDN video instead of
     downloading, and a `window.open` sponsor tab in the same tick cancels an
     anchor navigation — the hidden same-origin iframe avoids all three, keeps
     the page put, and starts Chrome's native download manager 100% of the time
     when fired inside the gesture. Do NOT reintroduce cross-origin
     `<a download>`, `window.location`/`_self` navigation, delayed
     `setTimeout` hand-offs, or in-page `fetch()`/Blob/IndexedDB buffering.
     The iframe must stay mounted ≥300 s (removing it aborts a still-streaming
     transfer).
  2. *t = 0ms+:* one in-flow line confirms the hand-off ("✅ … is in your
     Downloads tray") with the raw-CDN fallback link and a re-resolve action, so
     a silent bodyless 502 never impersonates a successful download.
  3. *t = 0ms+:* `DOWNLOAD_COOLDOWN_MS` (10 s) holds the download buttons —
     the next-download loop — with the countdown and a labelled partner button
     in flow. Keep it AFTER the hand-off, keep it out of an overlay, and let
     the timer itself re-enable the buttons: a hold that never releases is the
     failure mode to avoid.
- A real user gesture must exist for the initial click; do not auto-start
  downloads on mount.

## 4. Server-side CDN referrers and headers

`app/api/download/route.ts` is the reason most downloads work at all:

- `PLATFORM_PROFILES` supplies the platform `Referer`; `profileFor()` overrides
  it to `https://loader.to/` for `loader.to` / `savenow.to` / `oceansaver.in`
  hosts and to `https://www.tikwm.com/` for TikWM. Never drop these.
- Keep `Accept: */*`, `Accept-Encoding: identity` and the desktop User-Agent —
  several CDNs return gzip error pages without them.
- **Failure contract — never a savable junk file.** A download navigation must
  NEVER receive HTML or JSON, and never a 302 to an HTML page — Chrome saves
  any 2xx navigation body as the file, and the old 302-to-`/?dl=…` fallback got
  saved as `download.html`. Every failure is therefore:
  1. TikTok (video or audio): one self-heal INSIDE the route — re-resolve a
     fresh stream via TikWM using the id already tagged on the link, retry once
     (`freshTikTokStreams` + `recoverFromFailure`).
  2. Anything else: `verifiedBinaryHandoff` — probe the CDN hop with a ranged
     fetch and 302 the visitor's browser to it ONLY if the final hop serves a
     real media content type (a dead Loader.to job answers `text/html` to every
     IP — redirecting there used to save that page as `download.html`).
  3. Otherwise a **bodyless 502** (`failDownload`): a failed download, nothing
     saved. Accept BOTH `u` and `url` query params (`parseRequest`) so a param
     mismatch can never invalidate a real download link.
- Direct hand-off above `DOWNLOAD_DIRECT_HANDOFF_MB` (default 200) also passes
  through `verifiedBinaryHandoff` — never a blind 302.
- The result panel's Server 01 / Server 02 / MP3 links are all same-origin
  `/api/download` URLs (direct CDN upstreams ride along via the `u` param), so
  the proxy referers/validation always apply and the click handler has exactly
  one attachment transport.
- `Content-Disposition: attachment` only after validation; `nosniff` always.

## 5. Keys, caps, and measurement

- Zone ids, the banner key/loader and the Smartlink come from
  `lib/monetization.ts` env values; no new hardcoded vendor ids in components.
- `data-cfasync="false"` on the Adsterra loader stays.
- Don't change cap windows (`SMARTLINK_WINDOW_MS` 90 s, day cap 10,
  `DOWNLOAD_COOLDOWN_MS` 10 s) or the ad script load strategy without a
  measurement showing the trade — the current numbers exist to stop tab spam
  and invalid traffic while keeping repeat downloads monetizable and LCP clean.
