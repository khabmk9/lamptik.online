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
app/                 routes; app/api/{fetch,youtube,download,ad-frame} are the edge/node endpoints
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
- Ad scripts are allowed only in flow. The one banner tag the site loads is
  mounted by `components/ads/visual-ad-slot.tsx` inside its own reserved
  `--ad-ratio` frame, after the page has painted, with the zone coming from
  `lib/monetization.ts` — never at document level, never on page load.
- Monetization never covers the tool while it is being used. The Monetag
  Vignette script and the Adsterra Social Bar are banned: both paint invisible
  `position: fixed; inset: 0` layers that freeze taps/scrolls on mobile when
  their creative hangs, and neither is a banner. Any other script that paints a
  viewport-covering layer is equally out. Allowed: in-flow banners inside
  reserved frames, the click-triggered Direct Link, one background partner tab
  on a visit's first interaction, and a ten-second in-flow hold on the NEXT
  download after a hand-off — the hand-off itself is dispatched at 0 ms and the
  hold covers nothing.
- Never commit `.env*`, `.next/` or `.scratch/`.
