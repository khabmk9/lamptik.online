import { ADSTERRA_BANNER, ADSTERRA_LEADERBOARD } from "@/lib/monetization";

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
 * host when the script errors or paints no creative within 5 seconds. No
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
(function () {
  try {
    if (window.parent === window) return;
    if (localStorage.getItem("lamptik-ad-choice-v2") !== "granted") return;
  } catch (e) {
    return;
  }
  var primary = ${JSON.stringify(unit.loader)};
  var fallback = ${JSON.stringify(unit.fallbackLoader)};
  var triedFallback = false;
  var settled = false;
  var timer = null;
  var generation = 0;
  var activeTag = null;

  function creativePainted() {
    try {
      var nodes = document.querySelectorAll("iframe, img, video, canvas, object, embed");
      for (var i = 0; i < nodes.length; i += 1) {
        var node = nodes[i];
        if (node.tagName === "IFRAME") {
          var src = node.getAttribute("src") || "";
          if (!src || src === "about:blank") continue;
        }
        var box = node.getBoundingClientRect();
        if (box.width >= 100 && box.height >= 50) return true;
      }
    } catch (e) {}
    return false;
  }

  function done() {
    settled = true;
    if (timer) {
      window.clearTimeout(timer);
      timer = null;
    }
  }

  function removeActiveTag() {
    if (activeTag && activeTag.parentNode) {
      activeTag.parentNode.removeChild(activeTag);
    }
    activeTag = null;
  }

  function inject(src, isFallback) {
    if (settled || !src) return;
    var gen = ++generation;
    // A fallback replaces the primary document: remove any tag and creative
    // the primary may have inserted before it is allowed to execute.
    removeActiveTag();
    if (isFallback) {
      try {
        while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
      } catch (e) {}
    }
    var tag = document.createElement("script");
    tag.type = "text/javascript";
    tag.setAttribute("data-cfasync", "false");
    tag.async = true;
    tag.src = src;
    tag.onerror = function () {
      if (settled || gen !== generation) return;
      if (!isFallback) useFallback();
    };
    tag.onload = function () {
      window.setTimeout(function () {
        if (settled || gen !== generation) return;
        if (creativePainted()) done();
      }, 1200);
    };
    activeTag = tag;
    document.body.appendChild(tag);
  }

  function useFallback() {
    if (settled || triedFallback || !fallback || fallback === primary) return;
    triedFallback = true;
    inject(fallback, true);
  }

  inject(primary, false);
  timer = window.setTimeout(function () {
    if (settled || triedFallback) return;
    if (!creativePainted()) useFallback();
  }, 5000);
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
