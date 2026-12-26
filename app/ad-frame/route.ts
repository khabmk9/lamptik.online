import { adExperimentEnabled, isStagingHost } from "@/lib/ad-experiments";
import { ADSTERRA_BANNER, ADSTERRA_LEADERBOARD, ADSTERRA_NATIVE } from "@/lib/monetization";

/**
 * The document Adsterra's 300×250 and 728×90 invoke loaders run in.
 *
 * `/ad-frame` is loaded into an iframe that `components/ads/visual-ad-slot.tsx`
 * places inside its reserved box. The loader needs a real document URL: an
 * `about:blank` frame has no referer and only showed the fallback card. A frame
 * pointed at this route has a real URL of ours, so the loader fetches inside a
 * lamptik.online document and writes its creative there.
 *
 * Loader delivery (diagnosed 2026-12-24): Adsterra's dashboard snippets use
 * `bellnewyork.org/22/<unit-key>`, while the long-lived Adsterra delivery host
 * `www.highperformanceformat.com/<key>/invoke.js` answered 200 for the same
 * keys and set the matching zone cookie. Production Chrome occasionally failed
 * the leaderboard auction with `ERR_QUIC_PROTOCOL_ERROR.QUIC_NETWORK_IDLE_TIMEOUT`
 * toward the dashboard host. Each unit therefore tries its primary
 * publisher-authorized loader and falls back ONCE to the other authorized
 * host only on a script load error. A slow creative can still arrive. No
 * third-party loader is added.
 *
 * Everything about the placement follows the network's own snippet:
 * `atOptions` with the key, format and size from `lib/monetization.ts`, then
 * the loader.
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
  const requested = new URL(request.url).searchParams.get("unit");
  if (requested === "native") {
    const host = request.headers.get("host")?.replace(/:\d+$/, "") ?? "";
    const headers = { "cache-control": "no-store", "x-robots-tag": "noindex" };
    if (!adExperimentEnabled("native") || !isStagingHost(host) ||
        request.headers.get("sec-fetch-dest") !== "iframe" ||
        request.headers.get("sec-fetch-site") !== "same-origin") {
      return new Response(null, { status: 404, headers });
    }
    // A native widget needs its own container, without display atOptions or retries.
    // The consent check lives inside the frame as well as in the parent slot.
    return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Sponsored</title><style>
body{margin:0;color:#888;font:12px/20px system-ui;text-align:center}
</style></head><body>
<div>Sponsored</div>
<div id="container-${ADSTERRA_NATIVE.key}"></div>
<script>
(function () {
  try {
    if (window.parent === window) return;
    if (localStorage.getItem("lamptik-ad-choice-v2") !== "granted") return;
  } catch (e) { return; }
  var tag = document.createElement("script");
  tag.async = true;
  tag.setAttribute("fetchpriority", "high");
  tag.setAttribute("data-cfasync", "false");
  tag.src = ${JSON.stringify(ADSTERRA_NATIVE.loader)};
  document.body.appendChild(tag);
})();
</script>
</body></html>`, { headers: { ...headers, "content-type": "text/html; charset=utf-8" } });
  }
  const unit =
    requested === "leaderboard"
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
(function () {
  try {
    if (window.parent === window) return;
    if (localStorage.getItem("lamptik-ad-choice-v2") !== "granted") return;
  } catch (e) {
    return;
  }
  var primary = ${JSON.stringify(unit.loader)};
  var fallback = ${JSON.stringify(unit.fallbackLoader)};
  // A slow script can still execute even after its tag is removed. Only
  // try the alternate host after a definite load failure, never on no-fill.
  function inject(src, canRetry) {
    if (!src) return;
    try {
      if (localStorage.getItem("lamptik-ad-choice-v2") !== "granted") return;
    } catch (e) { return; }
    var tag = document.createElement("script");
    tag.type = "text/javascript";
    tag.setAttribute("data-cfasync", "false");
    tag.async = true;
    tag.src = src;
    if (canRetry && fallback && fallback !== primary) {
      tag.addEventListener("error", function () {
        if (!tag.isConnected) return;
        tag.remove();
        inject(fallback, false);
      }, { once: true });
    }
    document.body.appendChild(tag);
  }
  inject(primary, true);
})();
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
