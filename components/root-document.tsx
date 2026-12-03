import Script from "next/script";

import { AhrefsAnalytics } from "@/components/ahrefs-analytics";
import { ConsentBar } from "@/components/consent-bar";
import { ConsentModeScript } from "@/components/consent-mode";
import { GoogleAnalytics } from "@/components/google-analytics";
import { GoogleTagManager } from "@/components/google-tag-manager";
import { JsonLd, siteEntityGraph } from "@/components/seo/JsonLd";
import { GlyphSprite } from "@/components/glyph";
import { WebVitals } from "@/components/web-vitals";
import { ADSTERRA_SOCIAL_BAR } from "@/lib/monetization";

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
        {/* No ad origin is warmed and no service worker is registered. The
            Adsterra 300×250 loader is appended by `VisualAdSlot` inside its
            reserved frame after paint, so the document ships with zero
            third-party hints and the first connection a visitor makes is to
            our own font. No `manifest.json` link and no install-prompt code
            either: the PWA shell was retired when the real Chrome extension
            and Android app landed (/apps). */}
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
        {/* Adsterra Social Bar (zone 31823106). One script, once per
            document: `afterInteractive` starts it only after hydration, and
            `data-cfasync="false"` keeps Cloudflare's JS rewriting off the
            request (a rewritten src serves a broken script). It paints its
            own fixed strip at the bottom of the viewport — which is why the
            site's own `sticky-bottom` house bar is no longer mounted
            below: two bottom strips would overlap. */}
        {ADSTERRA_SOCIAL_BAR.src ? (
          <Script
            id="adsterra-social-bar"
            src={ADSTERRA_SOCIAL_BAR.src}
            strategy="afterInteractive"
            data-cfasync="false"
          />
        ) : null}
      </head>
      <body className="min-h-dvh">
        {/* Symbol table for the repeated check/✕/plus/arrow/Instagram marks.
            Before {children} on purpose: a <use> resolves only against
            symbols already parsed. */}
        <GlyphSprite />
        <ConsentBar />
        {children}
        {/* The one ad script on the page is mounted by `VisualAdSlot` inside
            its reserved 300×250 frame after paint — never here, never at
            document level. The legacy Monetag MultiTag (105 KB) and its Web
            Push worker are gone: they competed with first paint and froze the
            UI on mobile while a creative hung. Nothing third-party loads from
            this document. */}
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
