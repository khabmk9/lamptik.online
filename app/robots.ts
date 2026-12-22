import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/site";

/**
 * Robots policy.
 *
 * Every crawler we want reachable is named explicitly. The marketing pages
 * are the product, so AI answer engines are welcome — being cited is the
 * point. Only `/api/*` is closed, because those endpoints are stateful,
 * rate-limited, and would answer a crawler with an error anyway.
 */
const ALLOWED_CRAWLERS = [
  // Search
  "*",
  "Googlebot",
  "Googlebot-Image",
  "Bingbot",
  "DuckDuckBot",
  "Yandex",
  "Applebot",
  // AI answer engines / training
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "meta-externalagent",
  // Added for Generative Engine Optimization: the assistants that actually
  // cite tool pages. Every one of them is named explicitly rather than left
  // to the wildcard, because a crawler that is only matched by `*` is the
  // first thing a future policy change breaks silently.
  "DeepSeekBot",
  "MistralAI-User",
  "cohere-ai",
  "YouBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: ALLOWED_CRAWLERS.map((userAgent) => ({
      userAgent,
      // Public pages are allowed by default, including for first-match parsers.
      disallow: ["/api/", "/internal/"],
    })),
    // Three sitemaps, three jobs: `/sitemap.xml` is the full inventory,
    // `/sitemap-priority.xml` the money pages, their sub-tools and the guide
    // hubs, `/sitemap-en-core.xml` the English money pages and the tools hub.
    // All three are also submitted through the Search Console API, but this
    // entry is what Bing, Yandex, DuckDuckBot and the AI crawlers above read.
    sitemap: [
      `${siteUrl}/sitemap.xml`,
      `${siteUrl}/sitemap-priority.xml`,
      `${siteUrl}/sitemap-en-core.xml`,
    ],
    // No `Host:` directive. It is a Yandex-only hint, and naming the host in
    // robots.txt is one more place a crawler can read the apex domain as the
    // canonical site — Ahrefs already lists the bare-apex root as an internal
    // URL that 308s, because the project target there is the apex. The
    // canonical origin is declared where it matters: the `<link
    // rel="canonical">` tag and every absolute URL in the sitemap and schema.
  };
}
