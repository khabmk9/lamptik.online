import { coreRevisions } from "@/lib/core-revisions";
import { SUB_TOOLS } from "@/lib/content/sub-tools";
import { GUIDE_LIST } from "@/lib/content/guides";
import { siteUrl } from "@/lib/site";

/**
 * `sitemap-priority.xml` — the pages worth fetching first.
 *
 * The inventory at `/sitemap.xml` is the right shape for coverage and the wrong
 * shape for priority: it says every URL exists and never which one to fetch
 * next. This file says only that, and is additive — the inventory still
 * declares every URL, so a crawler that reads only the inventory loses nothing,
 * and Search Console measures this file separately.
 *
 * `lastmod` is a content edit date, never the build date. Tool pages carry the
 * newest date already published for that URL by `/sitemap.xml` or
 * `/sitemap-en-core.xml`, so this file never calls a page older than another
 * sitemap does; guide dates are read from the guides themselves, which is the
 * only way they cannot drift.
 */
const PRIORITY_PAGES = [
  // Money pages, in search-demand order: the home tool carries the brand
  // query, the four network pages carry the commercial ones.
  { path: "/", lastModified: coreRevisions["/"], changefreq: "daily" },
  { path: "/instagram-reels-downloader", lastModified: coreRevisions["/instagram-reels-downloader"], changefreq: "daily" },
  { path: "/facebook-video-downloader", lastModified: coreRevisions["/facebook-video-downloader"], changefreq: "daily" },
  { path: "/youtube-downloader", lastModified: coreRevisions["/youtube-downloader"], changefreq: "daily" },
  { path: "/twitter-video-downloader", lastModified: coreRevisions["/twitter-video-downloader"], changefreq: "daily" },
  // Keep edit dates in sync with the main sitemap.
  ...SUB_TOOLS.filter(({ slug }) => [
    "tiktok-mp3-downloader", "tiktok-photo-downloader", "vt-tiktok-com-downloader",
    "youtube-to-mp3", "tiktok-video-download-iphone", "instagram-reels-audio",
    "facebook-reels-downloader",
  ].includes(slug)).map((tool) => ({
    path: `/${tool.slug}`,
    lastModified: tool.updatedAt ?? "2026-11-14",
    changefreq: "weekly",
  })),
  // Every guide hub: the editorial cluster that links into the pages above.
  // Mapped rather than listed, so a new guide cannot be left out of the
  // priority file while its URL sits in the inventory.
  ...GUIDE_LIST.map((guide) => ({
    path: `/guides/${guide.slug}`,
    lastModified: guide.updatedAt,
    changefreq: "weekly",
  })),
] as const;

export function GET() {
  const urls = PRIORITY_PAGES.map(
    (page) =>
      "  <url>\n" +
      `    <loc>${siteUrl}${page.path}</loc>\n` +
      `    <lastmod>${page.lastModified}</lastmod>\n` +
      `    <changefreq>${page.changefreq}</changefreq>\n` +
      "    <priority>1.0</priority>\n" +
      "  </url>",
  ).join("\n");

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      // A sitemap may be re-read at any time; a long CDN TTL would keep serving
      // a stale URL list hours after a deploy that changed it.
      "cache-control": "public, max-age=0, must-revalidate",
    },
  });
}
