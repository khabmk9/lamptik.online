import { CreatorBench } from "@/components/tools/creator-bench";
import type { Metadata } from "next";
import { Glyph } from "@/components/glyph";
import Link from "next/link";

import { AmbientBackground } from "@/components/ambient-background";
import { ToolsContextualAdExperiment } from "@/components/ads/ad-experiment";
import { PlatformIcon } from "@/components/platform-icons";
import { AllPagesIndex } from "@/components/seo/all-pages-index";
import { Breadcrumb } from "@/components/seo/breadcrumb";
import { breadcrumbNode, JsonLd } from "@/components/seo/JsonLd";
import { HubLanguages } from "@/components/seo/language-links";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  GROUPED_TOOL_COUNT,
  GROUPED_TOOLS,
  toolLabel,
} from "@/lib/content/sub-tools/groups";
import { CREATOR_TOOLS } from "@/lib/creator-tools";
import { PLATFORMS, PLATFORM_LIST } from "@/lib/platforms";
import { pageAlternates, siteUrl } from "@/lib/site";

/**
 * /tools — the index for every programmatic sub-tool.
 *
 * Two jobs. For a visitor, it answers "which of these eighteen pages do I
 * actually want?" by grouping them by task instead of by platform. For a
 * crawler, it turns eighteen leaf pages into one hop from the home page, which
 * is the difference between pages that get discovered and pages that sit in
 * the sitemap waiting.
 *
 * Content comes from `GROUPED_TOOLS`, so a tool added to the sub-tool index
 * appears here — and in the schema's ItemList — without touching this file.
 */
const TITLE = "Free Video Tools – Bitrate, Aspect Ratio & Captions | LampTik";
const DESCRIPTION =
  "Estimate video file size and bitrate, check aspect ratio and captions, inspect a local file or plan posts. Free browser tools and downloaders without sign-up.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: pageAlternates("/tools"),
  openGraph: {
    type: "website",
    url: `${siteUrl}/tools`,
    siteName: "LAMP TIK",
    title: TITLE,
    description: DESCRIPTION,
    locale: "en_US",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/opengraph-image"],
  },
};

export default function ToolsPage() {
  const pageUrl = `${siteUrl}/tools`;

  // One ItemList in group order: the same fifteen links the page renders, so
  // the structured data can never advertise a tool the visitor cannot click.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${pageUrl}/#collection`,
        url: pageUrl,
        name: TITLE,
        description: DESCRIPTION,
        inLanguage: "en",
        isPartOf: { "@id": `${siteUrl}/#website` },
        about: { "@id": `${siteUrl}/#software` },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: GROUPED_TOOL_COUNT,
          itemListElement: GROUPED_TOOLS.flatMap((group) => group.tools).map(
            (tool, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: toolLabel(tool),
              description: tool.description,
              url: `${siteUrl}/${tool.slug}`,
            }),
          ),
        },
      },
      breadcrumbNode(`${pageUrl}/#breadcrumb`, [
        { name: "Home", url: siteUrl },
        { name: "Tools", url: pageUrl },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AmbientBackground />

      <div className="flex min-h-dvh flex-col">
        <SiteHeader />

        <main className="flex-1">
          <section className="pb-12 pt-10 sm:pb-14 sm:pt-14 lg:pt-20">
            <div className="shell">
              <Breadcrumb trail={[{ name: "Home", href: "/" }, { name: "Tools" }]} />

              <p className="eyebrow mt-6">
                <span aria-hidden="true" className="eyebrow-dot" />
                The index
              </p>
              <h1 className="balance mt-4 max-w-2xl text-4xl font-semibold leading-[1.03] tracking-headline sm:text-5xl">
                Free video tools.
                <span className="text-gradient mt-1 block">Sorted by what you need.</span>
              </h1>
              <p className="pretty mt-4 max-w-xl text-base leading-relaxed text-[var(--text-2)]">
                <Link className="underline" href="#studio">Open the free creator tools</Link> to check an export. For example, a 60-second video at 8 Mbps plus 128 kbps audio is about 60.96 MB before container overhead.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-2">
                {[
                  `${GROUPED_TOOL_COUNT} tools`,
                  "Browser tools",
                  "No account",
                  "No payment",
                ].map((chip) => (
                  <span
                    key={chip}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs text-[var(--text-2)]"
                  >
                    <Glyph name="check" className="size-3 text-[var(--accent-text)]" />
                    {chip}
                  </span>
                ))}
              </div>

              {/* Exact-match links to the platform money pages. /tools is the
                  highest-authority hub a crawler reaches from the home page,
                  so the English downloader anchors sit here rather than only
                  inside the group cards below. */}
              <nav aria-label="Core downloaders" className="mt-5 flex flex-wrap gap-2">
                {[
                  { href: "/facebook-video-downloader", label: "Facebook Video Downloader" },
                  { href: "/instagram-reels-downloader", label: "Instagram Reels Downloader" },
                  { href: "/youtube-downloader", label: "YouTube Video Downloader" },
                  { href: "/twitter-video-downloader", label: "X (Twitter) Video Downloader" },
                  { href: "/tiktok-mp3-downloader", label: "TikTok MP3 Downloader" },
                  { href: "/instagram-reels-audio", label: "Instagram Reels Audio" },
                ].map((entry) => (
                  <Link
                    key={entry.href}
                    href={entry.href}
                    className="text-sm font-medium text-[var(--accent-text)] underline decoration-[var(--accent-soft)] underline-offset-4 transition-colors hover:decoration-[var(--accent)]"
                  >
                    {entry.label}
                  </Link>
                ))}
              </nav>

              {/* Jump links: four anchors, so the page is navigable without
                  scrolling through all fifteen cards first. */}
              <nav aria-label="Tool categories" className="mt-7 flex flex-wrap gap-2">
                {GROUPED_TOOLS.map((group) => (
                  <a
                    key={group.id}
                    href={`#${group.id}`}
                    className="group inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--field)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] transition-colors duration-200 hover:border-[var(--glass-border-hover)] hover:text-[var(--text)]"
                  >
                    {group.title}
                    <span className="tabular-nums text-[var(--text-3)]">
                      {group.tools.length}
                    </span>
                  </a>
                ))}
              </nav>
            </div>

            <div className="shell mt-9">
            </div>
          </section>

          <section
            id="quick-start"
            aria-labelledby="quick-start-title"
            className="section-pad scroll-mt-24 border-t border-[var(--line)]"
          >
            <div className="shell">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                Pick by job
              </p>
              <h2
                id="quick-start-title"
                className="balance mt-4 max-w-2xl text-4xl font-semibold leading-tight tracking-headline"
              >
                Start with what you want to save.
              </h2>
              <p className="pretty mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">
                Most visitors arrive with one link or one file. These three routes go straight to the
                right tool without scrolling the full index.
              </p>

              <div className="mt-8 grid gap-3.5 lg:grid-cols-3">
                <article className="bento-card flex flex-col">
                  <h3 className="text-base font-semibold tracking-tight">
                    Save a video from a social post
                  </h3>
                  <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                    Paste a public link and choose the MP4 the platform serves. No login, no app.
                  </p>
                  <ul className="mt-4 space-y-1.5 text-sm">
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/facebook-video-downloader">Facebook video downloader</Link></li>
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/instagram-reels-downloader">Instagram Reels downloader</Link></li>
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/twitter-video-downloader">Twitter (X) video downloader</Link></li>
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/instagram-reels-audio">Instagram Reels audio</Link></li>
                  </ul>
                </article>

                <article className="bento-card flex flex-col">
                  <h3 className="text-base font-semibold tracking-tight">
                    Save a TikTok on a phone or from a share link
                  </h3>
                  <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                    Device-specific instructions and link shapes: iPhone saves, vt.tiktok.com
                    redirects, and photo-mode slideshows.
                  </p>
                  <ul className="mt-4 space-y-1.5 text-sm">
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/tiktok-video-download-iphone">TikTok download on iPhone</Link></li>
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/vt-tiktok-com-downloader">vt.tiktok.com downloader</Link></li>
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/tiktok-photo-downloader">TikTok photo downloader</Link></li>
                  </ul>
                </article>

                <article className="bento-card flex flex-col">
                  <h3 className="text-base font-semibold tracking-tight">
                    Check or prep a clip before posting
                  </h3>
                  <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                    Browser-only utilities for captions, safe zones, subtitle timing and frames —
                    files stay on your device where noted.
                  </p>
                  <ul className="mt-4 space-y-1.5 text-sm">
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/tiktok-safe-zone-checker">9:16 safe zone checker</Link></li>
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/subtitle-timing-editor">Subtitle timing editor</Link></li>
                    <li><Link className="text-[var(--accent-text)] underline underline-offset-4" href="/video-frame-extractor">Video frame extractor</Link></li>
                  </ul>
                </article>
              </div>
            </div>
          </section>

          <ToolsContextualAdExperiment />

          {/* Creator micro-tools, above the downloader groups: these are the
              queries the DR 80+ download giants do not answer, so they lead. */}
          <CreatorBench />
          <section id="creator-tools" className="section-pad scroll-mt-24 border-t border-[var(--line)]">
            <div className="shell">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                For creators · {CREATOR_TOOLS.length} tools
              </p>
              <h2 className="balance mt-4 max-w-2xl text-4xl font-semibold leading-tight tracking-headline">
                Tools for the people making the videos.
              </h2>
              <p className="pretty mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">
                What the platform pays, where its interface hides your caption, what the
                cover image is, what the caption actually says, and tools for subtitles,
                local audio and video frames — no login. Five run entirely in your browser;
                two look up a public post.
              </p>

              <ul className="mt-8 grid gap-3.5 sm:grid-cols-2">
                {CREATOR_TOOLS.map((tool) => (
                  <li key={tool.slug} className="flex">
                    <Link href={`/${tool.slug}`} className="bento-card group flex w-full flex-col">
                      <span className="flex items-start justify-between gap-3">
                        <span className="text-base font-semibold leading-snug tracking-tight">
                          {tool.name}
                        </span>
                        <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--tool-ink)]" />
                      </span>
                      <span className="pretty mt-2 block text-sm leading-relaxed text-[var(--text-2)]">
                        {tool.description}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {GROUPED_TOOLS.map((group, groupIndex) => (
            <section
              key={group.id}
              id={group.id}
              className="section-pad scroll-mt-24 border-t border-[var(--line)]"
            >
              <div className="shell">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className="eyebrow">
                      <span aria-hidden="true" className="eyebrow-dot" />
                      {String(groupIndex + 1).padStart(2, "0")} · {group.tools.length} tools
                    </p>
                    <h2 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                      {group.title}
                    </h2>
                    <p className="pretty mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">
                      {group.intent}
                    </p>
                  </div>
                </div>

                <ul className="mt-8 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {group.tools.map((tool) => {
                    const platform = PLATFORMS[tool.platform];
                    return (
                      <li key={tool.slug} className="flex">
                        <Link
                          href={`/${tool.slug}`}
                          data-platform={tool.platform}
                          data-accent={tool.platform}
                          className="bento-card group flex w-full flex-col"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-3)]">
                              <PlatformIcon
                                platform={tool.platform}
                                className="size-3.5"
                              />
                              {platform.name}
                            </span>
                            <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--tool-ink)]" />
                          </div>
                          <h3 className="mt-4 text-base font-semibold leading-snug tracking-tight">
                            {toolLabel(tool)}
                          </h3>
                          <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                            {tool.description}
                          </p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>

                {/* One in-flow banner after the second group: between groups
                    it never sits over a card or a CTA. */}
                {groupIndex === 1 ? (
                  <div className="mt-10">
                  </div>
                ) : null}
              </div>
            </section>
          ))}

          <section className="section-pad border-t border-[var(--line)]">
            <div className="shell">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                Not on the list?
              </p>
              <h2 className="balance mt-4 max-w-2xl text-4xl font-semibold leading-tight tracking-headline">
                Start with the platform itself.
              </h2>
              <p className="pretty mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">
                Every sub-tool above is a shortcut into one of these four pages. If your link
                is not a Short, a Story, a Reel or a Shorts URL, the platform downloader
                handles it directly — same resolver, same limits.
              </p>

              <div className="mt-8 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                {PLATFORM_LIST.map((id) => {
                  const platform = PLATFORMS[id];
                  return (
                    <Link
                      key={id}
                      href={platform.path}
                      data-platform={id}
                      data-accent={id}
                      className="bento-card group flex flex-col"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="bento-icon">
                          <PlatformIcon platform={id} className="size-5" />
                        </span>
                        <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--tool-ink)]" />
                      </div>
                      <h3 className="mt-6 text-base font-semibold tracking-tight">
                        {platform.switcherLabel}
                      </h3>
                      <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                        {platform.blurb}
                      </p>
                    </Link>
                  );
                })}

                {/* The fifth surface. It is not in `PLATFORM_LIST` on purpose:
                    that union drives the shared downloader, its detection badge
                    and the per-platform hero copy, and X resolves through its
                    own endpoint rather than the multi-platform one. */}
                <Link
                  href="/twitter-video-downloader"
                  className="bento-card group flex flex-col"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="bento-icon">
                      <span aria-hidden="true" className="text-sm font-semibold">
                        X
                      </span>
                    </span>
                    <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--tool-ink)]" />
                  </div>
                  <h3 className="mt-6 text-base font-semibold tracking-tight">
                    Twitter / X
                  </h3>
                  <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                    Videos and GIFs from any x.com or twitter.com post — MP4 at the
                    resolution X published, no login.
                  </p>
                </Link>
              </div>

              <p className="mt-10 text-sm text-[var(--text-2)]">
                Want the mechanics rather than the links?{" "}
                <Link
                  href="/guides"
                  className="text-[var(--accent-text)] underline decoration-[var(--accent-soft)] underline-offset-4 transition-colors hover:decoration-[var(--accent)]"
                >
                  Read the guides
                </Link>{" "}
                on bitrates, broken links and what each platform actually publishes.
              </p>
            </div>
          </section>

          {/* Every sitemap URL, one hop from the home page: this is the fix for
              the 157 uncrawled internal links Ahrefs measured. */}
          <AllPagesIndex />

          {/* The 27 non-English platform landings, indexed by language. */}
          <HubLanguages />
        </main>

        {/* The hub is a reading page, not a tool: arm on scroll depth after a
            real dwell (lib/ad-intent.ts). */}
        <SiteFooter />
      </div>
    </>
  );
}
