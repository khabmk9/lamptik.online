import { ADSTERRA_BANNER, ADSTERRA_LEADERBOARD } from "@/lib/monetization";

/**
 * The document Adsterra's 300×250 invoke loader runs in.
 *
 * `/ad-frame` is loaded into an iframe that `components/ads/visual-ad-slot.tsx`
 * places inside its reserved box. It exists because the loader's response
 * depends on the Referer of the request that fetches it: measured on
 * 2026-12-03, the same loader URL answered `200` with the full 50 KB script to
 * a request carrying `https://www.lamptik.online/` and `200` with a zero-byte
 * body to the same request with no referer — which is exactly what an
 * `about:blank` frame sends. A frame pointed at this route has a real URL of
 * ours, so the loader it fetches gets a lamptik.online referer and writes its
 * creative into this document.
 *
 * Everything about the placement is the network's own snippet: `atOptions`
 * with the key, format and size from `lib/monetization.ts`, then the
 * loader. It is inline (not appended by script) so it runs while this document
 * is parsed, which is how the invoke script expects to be mounted.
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
