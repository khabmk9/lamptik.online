import { AhrefsAnalytics } from "@/components/ahrefs-analytics";
import { VisualAdSlot } from "@/components/ads/visual-ad-slot";
import { ConsentBar } from "@/components/consent-bar";
import { FirstClickSmartlink } from "@/components/first-click-smartlink";
import { ConsentModeScript } from "@/components/consent-mode";
import { GoogleAnalytics } from "@/components/google-analytics";
import { GoogleTagManager } from "@/components/google-tag-manager";
import { JsonLd, siteEntityGraph } from "@/components/seo/JsonLd";
import { GlyphSprite } from "@/components/glyph";
import { WebVitals } from "@/components/web-vitals";

import "@/app/globals.css";

/**
 * ONE primary font (Manrope, latin subset) is vendored in /public/fonts and
 * declared in globals.css with font-display: optional. Next 15.x stopped
 * injecting the font preload tag for next/font (vercel/next.js#62332), so the
 * stable public path is preloaded explicitly below — one woff2, one preload,
 * no render blocking. Display/mono styles are system stacks
 * (tailwind.config.ts): zero extra downloads.
 */
const FONT_PRELOAD_URL = "/fonts/manrope-latin.woff2";

/**
 * Theme boot script. Runs before first paint so a returning visitor never sees
 * the default dark document flash to light. The storage KEY is versioned on
 * purpose: older builds stored a `lamptik-theme=light` choice that kept
 * returning visitors in light mode forever, so a fresh key means every
 * existing browser starts in Obsidian dark once.
 */
const bootScript = `(function(){try{var s=localStorage.getItem("lamptik_theme_v3");var light=s==="light";var r=document.documentElement;r.classList.toggle("dark",!light);r.setAttribute("data-theme",light?"light":"dark");r.style.colorScheme=light?"light":"dark";}catch(e){var r=document.documentElement;r.classList.add("dark");r.setAttribute("data-theme","dark");r.style.colorScheme="dark";}})();`;

/**
 * The whole `<html>` document, shared by the two root layouts.
 *
 * Next requires every `<html>`/`<body>` to come from a root layout, and `<html
 * lang>` has to be decided there — which is why the site has two: `(site)`
 * passes `lang="en"`, and `(i18n)/[lang]` passes the landing's own BCP-47 tag
 * and direction. Both call this component, so the analytics, consent order,
 * entity graph and ad rails exist exactly once per document in both cases.
 *
 * The consent bar is rendered here, next to the tags it gates, so every
 * document offers the choice — /privacy, /about, /terms, /contact, the guides
 * and the 404 included. It used to be mounted by individual tool pages, so
 * those routes had no Accept control and the GTM container (with Clarity
 * inside it) could never start there. One copy here makes a second one
 * impossible.
 */
export function RootDocument({
  lang,
  dir = "ltr",
  children,
}: {
  lang: string;
  dir?: "ltr" | "rtl";
  children: React.ReactNode;
}) {
  return (
    <html
      lang={lang}
      dir={dir}
      className="dark"
      data-theme="dark"
      suppressHydrationWarning
    >
      {/* `@next/next/no-head-element` points at `next/head`, which is the
          Pages Router API and cannot be used from an App Router root layout.
          A shared `<head>` is exactly what this component is for: both root
          layouts must emit the same document head, and Next only allows the
          element inside a layout file, which a shared component is not. */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        {/* No ad origin is warmed any more. The Adsterra preconnect to
            `bellnewyork.org` opened a socket to a network that serves nothing
            on this site; with the display stack gone, the document ships with
            zero third-party hints and the first connection a visitor makes is
            to our own font. */}
        {/* No `manifest.json` link and no install-prompt code: the PWA shell
            was retired when the real Chrome extension and Android app landed
            (/apps). The one service worker, `/sw.js`, is Monetag's Web Push /
            MultiTag worker — not a PWA stub. */}
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-title" content="LAMP TIK" />
        <link
          rel="preload"
          href={FONT_PRELOAD_URL}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <meta name="color-scheme" content="dark" />
        {/* One entity graph for the whole site: Organization + WebSite +
            SoftwareApplication, stated once here and referenced by `@id` from
            every page's own schema. This is the disambiguation that stops
            "LAMP TIK" being summarised as a lamp shop. */}
        <JsonLd data={siteEntityGraph()} />
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
        {/* Consent Mode v2 defaults must run before any Google script. */}
        <ConsentModeScript />
        {/* Google Tag Manager (GTM-PF5KDMW4), after the consent defaults and
            gated on an Accept: the container is where Clarity's tag lives. */}
        <GoogleTagManager />
        {/* Ahrefs Web Analytics: cookieless page counts, verified by the
            data-key attribute on this tag. Loaded once per document. */}
        <AhrefsAnalytics />
      </head>
      <body className="min-h-dvh">
        {/* Symbol table for the repeated check/✕/plus/arrow/Instagram marks.
            Before {children} on purpose: a <use> resolves only against
            symbols already parsed. */}
        <GlyphSprite />
        {/* The one site-wide Smartlink claim: the visitor's first click anywhere
            opens a single partner tab in the background (passive capture
            listener, cancellable by nothing) and spends the automatic-trigger
            budget so the same gesture cannot open a second one. */}
        <FirstClickSmartlink />
        <ConsentBar />
        {children}
        {/* No ad script is rendered here — deliberately. The Monetag MultiTag
            (quge5.com, zone 312113) was removed because its 105 KB loader and
            its ad hosts competed with first paint and froze the UI on mobile
            while a creative hung. `VisualAdSlot` now carries only the house
            partner card (a Smartlink anchor) — Monetag's only "banner" format
            is In-Page Push, a self-placed notification, so no third-party
            script is mounted in the reserved frame. `public/sw.js` (Web Push,
            zone 12293328) is still served for a future push client, but nothing
            on this page requests it. */}
        {/* Dismissible partner bar. In flow at the bottom of the document, not
            over a control: it is one 9px-radius strip, remembers a dismissal
            for the session, and the audit checks it cannot cover the CTA. */}
        <VisualAdSlot variant="sticky-bottom" />
        {/* One Google tag for the whole site, configured for both GA4
            destinations (G-TLNZNDJD4J and G-8YQHV877RV). Rendered here so it
            exists exactly once per document, after the Consent Mode defaults
            in <head>. */}
        <GoogleAnalytics />
        {/* Field LCP / CLS / INP per pageview, flushed on page hide into the
            same GA4 events as everything else (see components/web-vitals.tsx).
            Rendered here so both root layouts report exactly once. */}
        <WebVitals />
      </body>
    </html>
  );
}
