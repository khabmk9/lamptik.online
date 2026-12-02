import type { NextConfig } from "next";

/**
 * Ad-network Content-Security-Policy.
 *
 * Adsterra and Monetag rotate hundreds of real-time-bidding creative domains
 * (`bellnewyork.org`, `n6wxm.com`, `uplcm.com`, `quge5.com`, `5gvci.com`, plus per-auction
 * CDNs) that cannot be enumerated ahead of time — a tight origin whitelist
 * silently kills live creatives in production. The page policy is therefore
 * deliberately permissive on the five ad-carrying directives (`https:` +
 * `unsafe-inline`/`unsafe-eval` + `data:`/`blob:`), while the hardening that
 * actually matters stays strict: `object-src 'none'`, `base-uri 'self'`,
 * `form-action 'self'`, and same-origin framing only (`frame-ancestors 'self'`
 * + `X-Frame-Options: SAMEORIGIN`) — plus COOP / CORP below. Framing is
 * SAMEORIGIN rather than DENY because our own pages embed `/api/ad-frame` in
 * an <iframe>: `DENY` / `frame-ancestors 'none'` blocked that frame and every
 * inline ad slot fell back to the house card.
 *
 * The isolated `/api/ad-frame` route carries its own frame-scoped policy so
 * the eval-heavy creative loader runs there, not in the page.
 */

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // ESLint runs as its own gate (npm run lint + CI); it must not be able to
  // fail a production deployment after typecheck and compilation pass.
  eslint: { ignoreDuringBuilds: true },
  // Performance & optimization
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
    // Required by `app/global-not-found.tsx`: the app has two root layouts
    // ((site) and (i18n)/[lang]), so an unmatched URL has no layout to give
    // it a document, and Next's built-in bare 404 would replace the branded
    // page that the single-root-layout build used to serve.
    globalNotFound: true,
  },
  /**
   * Tool-shaped URLs that visitors and old backlinks use. The TikTok downloader
   * is the home page, so `/tiktok-downloader` is a permanent redirect to it
   * rather than a 404: a keyword URL that answers (even by redirecting) is a
   * trust signal, and listing the 404 in the sitemap would be a quality
   * penalty instead.
   */
  async redirects() {
    return [
      { source: "/tiktok-downloader", destination: "/", permanent: true },
      // The same keyword URL without the short form; both are used by
      // backlinks and neither should answer 404 when the home page is the
      // TikTok downloader.
      { source: "/tiktok-video-downloader", destination: "/", permanent: true },
      // Two guides covered the same repurposing query with near-identical copy,
      // so Google had to pick one and the other competed with it. The weaker
      // duplicate was retired and folded into the survivor: a 301 keeps every
      // existing backlink and hover-preview pointing at a live page instead of
      // handing crawlers a 404.
      {
        source: "/guides/repurpose-short-videos-across-tiktok-reels-shorts",
        destination: "/guides/why-tiktok-video-quality-drops-after-upload",
        permanent: true,
      },
      // Four sub-tool pages restated a platform page with a modifier attached.
      // At DR 0 every one of those URLs split the internal links and the crawl
      // budget of the page it duplicated, and none of them could outrank it.
      // Each question worth keeping moved onto the survivor, so these are 301s
      // rather than 404s: the links still land somewhere that answers.
      {
        source: "/instagram-reels-download-iphone",
        destination: "/instagram-reels-downloader",
        permanent: true,
      },
      // /instagram-story-downloader promised stories and highlight albums, but
      // `parseInstagramUrl` accepts only /reel/, /p/ and /tv/ — the live API
      // answered INVALID_URL for a real story link. That is a doorway page by
      // definition, so the URL 301s to the Instagram tool that does work
      // rather than staying indexed while saying it cannot deliver.
      // Search Console, 30 days: 3 impressions, 0 clicks, position 28.3, and
      // the destination has no rows at all — nothing is being taken away here.
      {
        source: "/instagram-story-downloader",
        destination: "/instagram-reels-downloader",
        permanent: true,
      },
      // /tiktok-story-downloader, retired for the same measured reason. The
      // resolver reads /video/ and /photo/ ids only, so the live API answers
      // INVALID_URL for `/@user/story/<id>`; tiktok.com itself 302s that path
      // to /foryou because Stories have no web view, and TikTok's own support
      // pages list the app's profile, inbox and feeds as the only surfaces.
      // A story link therefore cannot be resolved by anything on this site.
      // The TikTok downloader is the home page, so that is where the URL goes.
      // Search Console, 30 days: 21 impressions, 0 clicks, position 5.7.
      {
        source: "/tiktok-story-downloader",
        destination: "/",
        permanent: true,
      },
      {
        source: "/instagram-reels-download-without-login",
        destination: "/instagram-reels-downloader",
        permanent: true,
      },
      {
        source: "/facebook-video-download-without-app",
        destination: "/facebook-video-downloader",
        permanent: true,
      },
      {
        source: "/fb-watch-downloader",
        destination: "/facebook-video-downloader",
        permanent: true,
      },
      // Fourteen guides earned 26 impressions and zero clicks in 28 days, and
      // no single one of their queries reached two impressions. They were
      // consolidated by intent into four hubs (see lib/content/guides.ts); the
      // retired URLs 301 to the hub that absorbed their copy, and the two
      // platform-specific ones go straight to the tool page their readers were
      // looking for.
      {
        source: "/guides/download-tiktok-without-logo-iphone-android",
        destination: "/guides/download-tiktok-video-without-watermark",
        permanent: true,
      },
      {
        source: "/guides/tiktok-short-links-not-working",
        destination: "/guides/download-tiktok-video-without-watermark",
        permanent: true,
      },
      {
        source: "/guides/iphone-safari-downloads-to-files-and-photos",
        destination: "/guides/download-tiktok-video-without-watermark",
        permanent: true,
      },
      {
        source: "/guides/tiktok-audio-bitrate-and-sound-quality",
        destination: "/guides/download-tiktok-audio-as-mp3",
        permanent: true,
      },
      {
        source: "/guides/repurpose-tiktok-videos-for-youtube-shorts-instagram-reels",
        destination: "/guides/why-tiktok-video-quality-drops-after-upload",
        permanent: true,
      },
      {
        source: "/guides/mp4-wont-import-capcut-premiere-pro",
        destination: "/guides/why-tiktok-video-quality-drops-after-upload",
        permanent: true,
      },
      {
        source: "/guides/1080p-60fps-download-edit-upload-workflow",
        destination: "/guides/why-tiktok-video-quality-drops-after-upload",
        permanent: true,
      },
      {
        source: "/guides/browser-vs-app-tiktok-downloaders-safety",
        destination: "/guides/is-downloading-tiktok-videos-legal",
        permanent: true,
      },
      {
        source: "/guides/how-to-download-instagram-reels-in-hd",
        destination: "/instagram-reels-downloader",
        permanent: true,
      },
      {
        source: "/guides/how-to-download-large-facebook-videos-in-1080p-hd",
        destination: "/facebook-video-downloader",
        permanent: true,
      },
    ];
  },
  // Security headers + cache policy
  async headers() {
    return [
      {
        // Apply to every HTML route. API routes are excluded on purpose: the
        // blanket `Cache-Control` below would otherwise override the
        // download proxy's `no-store` and let a CDN cache signed media.
        // `sw.js` is excluded: a service worker inherits the CSP of the
        // response that served it, and Monetag's worker importScripts from
        // 5gvci.com. The page policy would block that import and the worker
        // would fail to install with a bare "evaluation failed" error.
        source: "/((?!api/|ads\\.txt$|sw\\.js$).*)",
        headers: [
          // Content Security Policy — permissive on ad-carrying directives
          // (see the module header), strict everywhere else. 'unsafe-inline'
          // is additionally required by the inline theme boot script and
          // Framer Motion's injected styles.
          {
            key: "Content-Security-Policy",
            value: [
              // Auto-upgrade stray http:// subresources (some ad creatives
              // request http assets): https-capable hosts load cleanly
              // instead of spamming console violations; the rest stay blocked.
              "upgrade-insecure-requests",
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https: data: blob:",
              "style-src 'self' 'unsafe-inline' https:",
              "img-src 'self' data: https: blob:",
              "connect-src 'self' https: data: blob:",
              "font-src 'self' data: https:",
              "media-src 'self' https: blob:",
              "frame-src 'self' https: blob:",
              // The Social Bar renders its strip in a cross-origin frame.
              "child-src 'self' https: blob:",
              "worker-src 'self' blob:",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              // Same-origin framing only: our own pages embed /api/ad-frame.
              "frame-ancestors 'self'",
            ].join("; "),
          },
          // Prevent MIME-type sniffing
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          // Legacy XSS mitigation (defense-in-depth)
          {
            key: "X-XSS-Protection",
            value: "1; mode=block",
          },
          // Referrer policy - no leaks, preserves origin when crossing
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          // Restrict browser features (camera, mic, geolocation)
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // HTML: revalidate every visit but let the CDN cache it (speed).
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
          // Clickjacking guard that still allows our own /api/ad-frame embeds
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          // Modern isolation: no cross-origin window/credential leakage, and
          // our own documents/images can't be embedded or framed by others.
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          {
            key: "Cross-Origin-Resource-Policy",
            value: "same-origin",
          },
          {
            key: "X-Permitted-Cross-Domain-Policies",
            value: "none",
          },
          // HSTS: browsers that have ever seen this over HTTPS keep it, and
          // `preload` makes the domain eligible for browser-baked HTTPS-only
          // enforcement (Lighthouse "Ensure HSTS is enabled").
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
      {
        // API routes: hardening headers without any cache policy (the
        // download proxy sets its own `no-store`). Framing is SAMEORIGIN /
        // `frame-ancestors 'self'`: `/api/ad-frame` must stay embeddable by
        // our own pages while third-party sites still cannot frame it.
        source: "/api/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
      {
        // `ads.txt` is a machine-read declaration, not a page: none of the
        // document hardening above applies, and its own day-long `s-maxage`
        // must survive (the blanket rule's `max-age=0, must-revalidate` would
        // override it and make every ad buyer's crawl a cold read). Only the
        // anti-sniffing header is kept.
        source: "/ads.txt",
        headers: [{ key: "X-Content-Type-Options", value: "nosniff" }],
      },
      {
        // Hashed build assets: safe to cache forever. This was the mobile
        // "slow loading" bug — a blanket no-store header disabled browser
        // caching of JS/CSS, so every visit re-downloaded the whole bundle.
        source: "/_next/static/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // Monetag service worker. It MUST be revalidated on every request
        // (a stale worker keeps serving an expired ad config) and it needs
        // `Service-Worker-Allowed: /` so the worker can claim the whole site
        // scope instead of just /sw.js.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          // Worker-scoped policy: exactly what Monetag's push worker needs,
          // and nothing inherited from the page (no 'unsafe-eval', no frames).
          { key: "Content-Security-Policy", value: "script-src 'self' https://5gvci.com" },
        ],
      },
      {
        // Self-hosted font: long-lived cache, revalidate in background.
        source: "/fonts/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, stale-while-revalidate=604800",
          },
        ],
      },
      {
        // Raster/vector brand assets.
        source: "/:file(icon.svg|favicon.ico|icon.png|apple-icon.png)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
