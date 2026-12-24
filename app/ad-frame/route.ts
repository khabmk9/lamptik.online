import { ADSTERRA_BANNER, ADSTERRA_LEADERBOARD } from "@/lib/monetization";

/**
 * The document Adsterra's 300×250 invoke loader runs in.
 *
 * `/ad-frame` is loaded into an iframe that `components/ads/visual-ad-slot.tsx`
 * places inside its reserved box. The loader needs a real document URL: an
 * `about:blank` frame has no referer and only showed the fallback card. A frame
 * pointed at this route has a real URL of ours, so the loader fetches inside a
 * lamptik.online document and writes its creative there. The 2026-12-23
 * dashboard snippets use `https://bellnewyork.org/22/<unit-key>` for the
 * 300×250 and 728×90 banners. A real-browser check on 2026-12-24 showed the
 * official bellnewyork.org host resetting the banner and Social Bar requests,
 * while `www.highperformanceformat.com/<key>/invoke.js` returned 200 and
 * painted a real creative; the 728×90 bellnewyork.org leaderboard also painted
 * on production. `lib/monetization.ts` therefore keeps the working
 * highperformanceformat.com defaults for the banner and Social Bar, the
 * verified bellnewyork.org default for the leaderboard, and build-time
 * `NEXT_PUBLIC_ADSTERRA_*_LOADER` / `_SRC` overrides for all of them.
 *
 * Everything about the placement follows the network's own snippet:
 * `atOptions` with the key, format and size from `lib/monetization.ts`, then
 * the loader. It is inline (not appended by script) so it runs while this
 * document is parsed, which is how the loader expects to be mounted.
 *
 * `?unit=leaderboard` serves the desktop 728×90 zone instead of the 300×250
 * rectangle; each placement frames this route with its own unit, so the
 * `atOptions` size always matches the box that frames it.
 *
 * No content is cached and nothing is indexed: it is a frame document, not a
 * page. The site-wide security headers still apply to it (`script-src` allows
 * this loader, framing stays same-origin), and the frame is only ever mounted
 * inside the reserved box.
 */
export const dynamic = "force-dynamic";

/** A dev-only CSP nonce is not needed: the site allows inline scripts. */
export function GET(request: Request) {
  const unit =
    new URL(request.url).searchParams.get("unit") === "leaderboard"
      ? ADSTERRA_LEADERBOARD
      : ADSTERRA_BANNER;

  // No key, no document: an unconfigured zone is never framed, so this
  // route can never print an empty creative.
  if (!unit.key) {
    return new Response("", {
      status: 404,
      headers: { "cache-control": "no-store", "x-robots-tag": "noindex" },
    });
  }

  const atOptions = JSON.stringify({
    key: unit.key,
    format: "iframe",
    height: unit.height,
    width: unit.width,
    params: {},
  });

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Sponsored advertisement</title>
<style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style>
</head>
<body>
<script type="text/javascript">atOptions = ${atOptions};</script>
<script>
try {
  if (window.parent !== window && localStorage.getItem("lamptik-ad-choice-v2") === "granted") {
    document.write('<script data-cfasync="false" src=' + JSON.stringify(${JSON.stringify(unit.loader)}) + '><' + '/script>');
  }
} catch {}
</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
