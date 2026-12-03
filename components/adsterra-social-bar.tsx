import { ADSTERRA_SOCIAL_BAR } from "@/lib/monetization";

/**
 * Adsterra Social Bar (zone 31823106) — one script tag, in the document head.
 *
 * Rendered by `RootDocument` inside `<head>`, so the browser parses the tag
 * with the rest of the document and the network's strip mounts on load. The
 * previous mount was a `next/script` element with
 * `strategy="afterInteractive"`, held back until the visitor pressed Accept:
 * on a cold visit that meant hydration had to finish and a consent decision
 * had to be stored before the script was even requested, so the site could
 * show no ad at all.
 *
 * Everything else about the script is unchanged: one copy per document,
 * `data-cfasync="false"` so Cloudflare's email/JS rewriting cannot serve a
 * broken request, and nothing at all when the src is not configured.
 * `async` on purpose: the tag sits in the head, but its fetch and execute
 * never block the parser, the font or the first paint.
 *
 * The strip it paints is a fixed element of strip height, not a
 * viewport-sized layer: `components/ad-overlay-guard.tsx` still hides and
 * disarms any `inset: 0` layer that accepts pointer events, from whichever
 * script painted it.
 */
export function SocialBarAd() {
  if (!ADSTERRA_SOCIAL_BAR.src) return null;

  return (
    <script
      src={ADSTERRA_SOCIAL_BAR.src}
      data-cfasync="false"
      async
    />
  );
}
