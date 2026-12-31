# AGENTS.md — LAMP TIK

Guidance for coding agents working in this repository. Keep it short, keep it
true; the four rule files in [`.claude/rules/`](.claude/rules/) are the
enforceable part of this document.

## What this repo is

A production Next.js 15.5 (App Router, React 19, TypeScript strict, Tailwind
3.4) web downloader for TikTok, Instagram Reels, Facebook and YouTube. The
website is the whole product: no install is required and no browser-only
feature is gated behind one.

There is, separately, an optional sideload shell in [`mobile-app/`](mobile-app/)
(Expo / React Native, built to an APK by `build-apk.yml` and linked from
`/apps`). It is a thin client over the same API routes — it never resolves a
link itself — and editing it does not affect the site build, so treat the web
app as the product and this folder as a convenience.

```
app/                 routes; app/api/{fetch,youtube,download} are the edge/node endpoints and app/ad-frame serves the ad iframe
components/          UI; ads live in components/ads/
lib/                 resolvers, security, monetization, platform config
```

## Commands

```bash
npm run dev            # local dev
npm run typecheck      # tsc --noEmit
npm run lint           # next lint (separate gate; ignoreDuringBuilds is intentional)
npm run build          # next build — the exact thing Vercel runs
npm run verify         # typecheck + lint + build: run this before every commit
```

## The four gates

1. [**build-error-resolver**](.claude/rules/build-error-resolver.md) — nothing
   is committed unless `npm run verify` passes. No `any`, no suppressions, no
   `ignoreBuildErrors` to get green.
2. [**security-shield**](.claude/rules/security-shield.md) — SSRF-guard every
   upstream hop, bound every request body, never commit a secret, keep the
   security headers.
3. [**frontend-ux-consistency**](.claude/rules/frontend-ux-consistency.md) —
   7-step type scale (12px floor), 4 radii, 3 button variants, zero horizontal
   overflow at 390px.
4. [**monetization-integrity**](.claude/rules/monetization-integrity.md) — ads
   never cover the Download CTA and never paint a full-viewport overlay, the
   click handler stays synchronous, the server keeps its CDN referrers.

## Working agreements

- This repo has **no test suite**. Verify behaviour by exercising it: `curl`
  the API routes, drive the page in a browser, check response headers and the
  DOM rather than trusting a build's exit code.
- Prefer editing existing files. A new component is justified only when the
  thing it renders is reusable; the download flow, ad slots and platform pages
  already exist — extend them.
- Downloads are handed to the browser's own download manager. Do not
  reintroduce in-page `fetch()`/Blob/IndexedDB buffering of media bytes.
- Ad scripts: display banners and the Social Bar. Two inline 300×250 units
  (under the tool, and a guide's opening section) plus a desktop-only
  728×90 leaderboard below the tool from a separate zone (enabled with the
  official default; set `NEXT_PUBLIC_ADSTERRA_LEADERBOARD_KEY` to an empty
  value to disable it). Each is mounted by
  `components/ads/visual-ad-slot.tsx` in its own reserved `--ad-ratio`
  frame, after the page has painted, inside a frame that points at
  `app/ad-frame` (a same-origin page carrying `atOptions` and the loader,
  because Adsterra answers an about:blank frame with an empty script, so
  that only ever showed the fallback card), with the key and loader coming
  from `lib/monetization.ts`. Every unit keeps its own section, spaced from
  the next, so two tagged units never share one container. The Social Bar is one `<script>` in the
  document head, rendered by `components/adsterra-social-bar.tsx` with
  `data-cfasync="false"` and `async`, inside `<OptionalService purpose="ads">`;
  it is requested only after the visitor enables third-party ads consent. It
  paints its own fixed strip (measured 2026-12-03: 351×150
  at `top: 10` on a 390px phone, 527×150 at `top: 10` on desktop), so the
  header measures that strip and holds its content below it
  (`components/site-header.tsx`), and the consent bar measures a
  bottom-anchored strip and lifts above one if a network paints it there —
  so the two never overlap (checked at 390px). The site's own
  `sticky-bottom` bar is not mounted while the Social Bar runs. Neither script is added twice, and no third ad
  script is added.
- Monetization never covers the tool while it is being used, and a fixed
  ad layer is not a permission. The Social Bar is allowed only as its own
  strip: a fixed element of strip height, not a viewport-sized one. The
  banned shape is `position: fixed; inset: 0` that accepts
  pointer events — the removed Vignette's layer, which froze taps and
  scrolls on mobile when its creative hung. The ban is the shape, not the
  network, so it covers the Social Bar's own script too and is enforced
  at runtime: `components/ad-overlay-guard.tsx` hides and disarms any
  fixed layer covering 90%+ of the viewport that accepts pointer events
  (`display: none`, `pointer-events: none`), while leaving a
  `pointer-events: none` wrapper alone so a network's container-plus-strip
  pattern keeps its strip. Neutralised, never removed: a removed node a
  network owns gets painted again. Also allowed: the in-flow 300×250
  banner inside its reserved frame, the click-triggered Adsterra Direct
  Smartlink (link-field focus, partner cards, paste/submit/download), and
  a ten-second in-flow hold on the NEXT download after a hand-off — the
  hand-off itself is dispatched at 0 ms and the hold covers nothing.
- Never commit `.env*`, `.next/` or `.scratch/`.

## Browser verification for Freebuff and other coding agents

For every visible fix, open the affected integrated pages yourself on the
exact candidate build. Reproduce the reported issue first. Exercise each
changed interaction at mobile and desktop widths, scroll the full page,
review screenshots and check console errors. Fix regressions and rerun.
For ads, intercept all third-party requests before navigation. Test empty,
blocked, late, visible and removed creatives, consent changes and access
to the primary tool. Never generate commercial test impressions or clicks.
Report the revision, URLs, widths, observed results and missing evidence.
Distinguish a private preview from production and a fixture from paid delivery.
Do not ask the owner to relay prompts or run tests that you can run yourself.
