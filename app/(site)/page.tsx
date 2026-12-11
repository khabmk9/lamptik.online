import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MonitorPlay, Music2, ShieldCheck } from "lucide-react";

import { Glyph } from "@/components/glyph";

import { AmbientBackground } from "@/components/ambient-background";
import { CreatorToolkitBar } from "@/components/creator-toolkit-bar";
import { DesktopLeaderboard } from "@/components/ads/visual-ad-slot";
import { Downloader } from "@/components/downloader";
import { Marquee } from "@/components/marquee";
import { PlatformGrid } from "@/components/platform-grid";
import { Reveal } from "@/components/reveal";
import { Breadcrumb } from "@/components/seo/breadcrumb";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TaglineReveal } from "@/components/tagline-reveal";
import {
  breadcrumbNode,
  faqPageNode,
  howToNode,
  JsonLd,
  ORG_ID,
  SITE_ID,
  webApplicationNode,
} from "@/components/seo/JsonLd";
import { ToolSeoContent } from "@/components/seo/ToolSeoContent";
import { TOOL_SEO } from "@/lib/content/tool-seo";
import { GUIDE_LIST } from "@/lib/content/guides";
import { LANDING_LANGUAGES, siteConfig, siteUrl } from "@/lib/site";

/**
 * Brand first, keyword phrase intact: 51 chars, no truncation in a SERP.
 *
 * The brand query is the only query the site ranks for at all, so the
 * brand-led wording is the one that has to answer it.
 */
const TITLE = "LAMP TIK — TikTok Video Downloader, No Watermark MP4";
/** Social cards have room; keep the richer, benefit-led version there. */
const SOCIAL_TITLE =
  "TikTok Video Downloader Without Watermark — Direct MP4 & MP3 (Free, Fast)";
const DESCRIPTION =
  "Save TikTok videos as the MP4 file TikTok serves — no watermark, plus MP3 of the original sound. vt/vm short links work too; free, no app, no sign-up.";

export const metadata: Metadata = {
  // `absolute` bypasses the layout template: this is the exact SERP title.
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [...siteConfig.keywords],
  // Home is the English member of the translated landing cluster.
  alternates: { canonical: "/", languages: LANDING_LANGUAGES },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: siteConfig.name,
    title: SOCIAL_TITLE,
    description: DESCRIPTION,
    locale: "en_US",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: SOCIAL_TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: SOCIAL_TITLE,
    description: DESCRIPTION,
    images: ["/opengraph-image"],
  },
};

const MARQUEE_ITEMS = [
  "TikTok",
  "Instagram Reels",
  "Facebook HD",
  "YouTube",
  "Shorts",
  "X / Twitter",
  "MP4 downloads",
  "MP3 audio",
  "No watermark",
  "No account",
];

const CAPABILITIES = [
  {
    index: "01",
    title: "The file the platform serves",
    body: "Not a screen recording, not a re-upload with a logo burned in. The resolver follows the share link to the original stream and hands that exact file to your browser's download manager.",
  },
  {
    index: "02",
    title: "Video and audio, separated",
    body: "Every result carries a video track and, where the platform published one, the original sound as its own MP3. Pick the file you actually need instead of downloading a bundle.",
  },
  {
    index: "03",
    title: "Nothing kept on our side",
    body: "No account, no history, no copy of your link. The resolve happens in front of you and the file goes straight from the platform's CDN to your device.",
  },
] as const;

export default function HomePage() {
  const seo = TOOL_SEO.tiktok;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      // The homepage is the brand's landing entity: name it with the brand in
      // front, and point it at the site, organisation and tool nodes by `@id`.
      // `mainEntity` is this page's own TikTok `#app` node, not the sitewide
      // `#software` one — the page itself is the TikTok tool. This is the node
      // a "LAMP TIK" query should resolve to, instead of a legal page that
      // merely repeats the brand in its body text.
      {
        "@type": "WebPage",
        "@id": `${siteUrl}/#webpage`,
        url: siteUrl,
        name: "LAMP TIK Video Downloader — TikTok, Instagram, Facebook & YouTube",
        description: DESCRIPTION,
        isPartOf: { "@id": SITE_ID },
        about: { "@id": ORG_ID },
        mainEntity: { "@id": `${siteUrl}/#app` },
        breadcrumb: { "@id": `${siteUrl}/#breadcrumb` },
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: `${siteUrl}/opengraph-image`,
          width: 1200,
          height: 630,
        },
        inLanguage: "en",
      },
      webApplicationNode({
        id: `${siteUrl}/#app`,
        name: `${siteConfig.name} — TikTok Video Downloader`,
        url: siteUrl,
        description: DESCRIPTION,
        features: [
          "Download TikTok videos without a watermark",
          "MP4 downloads at the size TikTok serves (measured 576×1024)",
          "TikTok to MP3 — original sound audio",
          "Fast SD MP4 for slow connections",
          "Short link support (vt.tiktok.com, vm.tiktok.com)",
          "No app, no login, no download logs",
        ],
      }),
      howToNode({
        id: `${siteUrl}/#howto`,
        name: "How to download a TikTok video without a watermark",
        description:
          "Three steps to save any public TikTok video as a clean MP4 or MP3 — no app, no sign-up.",
        steps: seo.steps,
        url: siteUrl,
        anchor: "how",
      }),
      faqPageNode(`${siteUrl}/#faq`, seo.faqs, siteUrl),
      // The homepage is the TikTok downloader, so its trail starts at the hub
      // rather than at Home: "Home → TikTok" would point both ends at `/`.
      breadcrumbNode(`${siteUrl}/#breadcrumb`, [
        { name: "Tools", url: `${siteUrl}/tools` },
        { name: "TikTok Downloader", url: siteUrl },
      ]),
    ],
  };

  const facts: Array<[string, string]> = [
    ["Price", "Free"],
    ["Account", "Not required"],
    ["Watermark", "Never"],
    ["Download logs", "None kept"],
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <AmbientBackground />

      <div className="flex min-h-dvh flex-col">
        <SiteHeader />

        <main className="flex-1">
          {/* Hero. Copy left, instrument right on desktop; stacked and
              full-width on phones. Everything here paints immediately — the
              entrance motion starts below the fold, where it cannot delay the
              largest contentful paint. */}
          <section className="relative pb-8 pt-6 sm:pb-14 sm:pt-12 lg:pt-16">
            <div className="shell grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
              <div className="min-w-0 lg:col-span-5">
                {/* Mobile fold: the breadcrumb costs ~20px above the CTA and
                    the sticky header already carries the navigation, so it is
                    hidden below `sm` rather than removed from the page. */}
                <div className="hidden sm:block">
                  <Breadcrumb
                    trail={[{ name: "Tools", href: "/tools" }, { name: "TikTok Downloader" }]}
                  />
                </div>

                <p className="eyebrow mt-4 sm:mt-6">
                  <span aria-hidden="true" className="eyebrow-dot" />
                  Free · No account · No watermark
                </p>

                <h1 className="display-1 mt-4 text-[var(--text)] sm:mt-6">
                  TikTok videos.
                  <span className="text-gradient mt-1 block">
                    Without the watermark.
                  </span>
                </h1>

                <p className="body-3 mt-4 max-w-[680px] line-clamp-3 text-[var(--text-2)] sm:mt-6 sm:line-clamp-none">
                  Download TikTok as MP4 — the file TikTok serves, measured 576×1024,
                  no logo, no app — or convert to MP3 with the original sound. Paste
                  any tiktok.com, vt.tiktok.com, or vm.tiktok.com link and the clean
                  file saves straight to your iPhone, Android, or PC.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <Link
                    href="#tool"
                    className="btn btn-primary group h-12 gap-2 px-6 text-base"
                  >
                    Start downloading
                    <ArrowRight className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1" />
                  </Link>
                  <Link
                    href="#how"
                    className="group inline-flex items-center gap-1.5 py-2 text-sm font-medium text-[var(--text-2)] transition-colors duration-300 hover:text-[var(--text)]"
                  >
                    <span className="underline-sweep">How it works</span>
                    <Glyph
                      name="arrow-up-right"
                      className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    />
                  </Link>
                </div>

                {/* Fact row, NOT chips. These used to be bordered pills that
                    read as buttons — Clarity showed 27% of mobile sessions
                    tapping them and getting nothing, because they are facts
                    about the file, not controls. Plain text with an icon
                    removes the affordance instead of faking a target. */}
                <ul className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--text-3)]">
                  {[
                    { label: "TikTok's own file", Icon: MonitorPlay },
                    { label: "H.264 compatible", Icon: ShieldCheck },
                    { label: "MP3 audio", Icon: Music2 },
                  ].map(({ label, Icon }) => (
                    <li key={label} className="inline-flex items-center gap-1.5">
                      <Icon aria-hidden="true" className="size-3.5 text-[var(--accent-text)]" />
                      {label}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <Downloader />
                <CreatorToolkitBar className="mt-3" />

                {/* The two URLs Search Console still reports as unknown to
                    Google, linked in the first crawlable block under the tool
                    instead of only through the sitemap. */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="micro text-xs text-[var(--text-3)]">More tools</span>
                  <Link
                    href="/facebook-video-downloader"
                    className="lift inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text)]"
                  >
                    Facebook video, HD
                    <Glyph name="arrow-up-right" className="size-3" />
                  </Link>
                  <Link
                    href="/twitter-video-downloader"
                    className="lift inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text)]"
                  >
                    X / Twitter video
                    <Glyph name="arrow-up-right" className="size-3" />
                  </Link>
                </div>
              </div>
            </div>

            <nav
              aria-label="Popular pages"
              className="shell mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm sm:mt-11"
            >
              <span className="micro text-xs text-[var(--text-3)]">Popular</span>
              <Link
                href="/apps"
                className="text-[var(--text-2)] underline decoration-[var(--line-strong)] underline-offset-4 transition-colors duration-300 hover:text-[var(--text)]"
              >
                Chrome extension &amp; Android app
              </Link>
              <Link
                href="/download-videos-united-states"
                className="text-[var(--text-2)] underline decoration-[var(--line-strong)] underline-offset-4 transition-colors duration-300 hover:text-[var(--text)]"
              >
                US video downloader
              </Link>
              <Link
                href="/download-videos-united-kingdom"
                className="text-[var(--text-2)] underline decoration-[var(--line-strong)] underline-offset-4 transition-colors duration-300 hover:text-[var(--text)]"
              >
                UK video downloader
              </Link>
              <Link
                href="/download-videos-germany"
                className="text-[var(--text-2)] underline decoration-[var(--line-strong)] underline-offset-4 transition-colors duration-300 hover:text-[var(--text)]"
              >
                Downloader für Deutschland
              </Link>
            </nav>

            {/* Trust strip — the four facts people actually check. */}
            <div className="shell mt-10">
              <dl className="grid grid-cols-2 divide-[var(--line)] border-y border-[var(--line)] sm:grid-cols-4 sm:divide-x">
                {facts.map(([term, value]) => (
                  <div key={term} className="px-1 py-4 sm:px-5 sm:first:pl-0">
                    <dt className="micro text-xs text-[var(--text-3)]">{term}</dt>
                    <dd className="mt-1 text-base font-medium tracking-tight">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <DesktopLeaderboard />

          <Marquee items={MARQUEE_ITEMS} />

          {/* The one large-type moment on the page: the offer in a sentence,
              lighting up word by word as it crosses the reading line. */}
          <section className="section-pad">
            <div className="shell">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                What this is
              </p>
              <TaglineReveal
                className="mt-6 max-w-[16ch] sm:max-w-[22ch] lg:max-w-[26ch]"
                text="Save the file the platform actually serves, not a re-encoded copy with somebody else's logo on it."
              />
              <Reveal className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <p className="body-6 max-w-lg">
                  One paste resolves the link, picks the stream the platform published,
                  and hands it to your browser. No install, no sign-up, no queue.
                </p>
                <Link
                  href="#tool"
                  className="group inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-[var(--text)]"
                >
                  <span className="underline-sweep">Paste a link</span>
                  <span
                    aria-hidden="true"
                    className="grid size-8 place-items-center rounded-full border border-[var(--glass-border)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                  >
                    <ArrowRight className="size-3.5" />
                  </span>
                </Link>
              </Reveal>
            </div>
          </section>

          {/* The argument, in three beats. Numbers are labels, not claims. */}
          <section className="section-pad border-t border-[var(--line)]">
            <div className="shell">
              <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)] lg:gap-16">
                <Reveal>
                  <p className="eyebrow">
                    <span aria-hidden="true" className="eyebrow-dot" />
                    Why this one
                  </p>
                  <h2 className="heading-3 mt-5 max-w-sm">
                    A downloader that behaves like a utility.
                  </h2>
                  <p className="body-6 mt-4 max-w-sm">
                    No dashboard, no upsell after the resolve, no second file you did
                    not ask for. Three things have to be true, and they are.
                  </p>
                </Reveal>

                <ol className="grid gap-0 border-t border-[var(--line)]">
                  {CAPABILITIES.map((item, index) => (
                    <Reveal
                      as="li"
                      key={item.index}
                      delay={index * 80}
                      className="group grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 border-b border-[var(--line)] py-7 sm:gap-x-8"
                    >
                      <span className="font-mono text-xs tabular-nums text-[var(--text-3)] transition-colors duration-300 group-hover:text-[var(--accent-text)]">
                        {item.index}
                      </span>
                      <div className="min-w-0">
                        <h3 className="title-2 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1">
                          {item.title}
                        </h3>
                        <p className="body-6 mt-2 max-w-xl">{item.body}</p>
                      </div>
                    </Reveal>
                  ))}
                </ol>
              </div>
            </div>
          </section>

          <PlatformGrid />

          {/* Guides teaser: real content, internal links for SEO. */}
          <section className="seo-section section-pad border-t border-[var(--line)]">
            <div className="shell">
              <Reveal className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow">
                    <span aria-hidden="true" className="eyebrow-dot" />
                    Guides
                  </p>
                  <h2 className="heading-3 mt-5">Learn the details</h2>
                </div>
                <Link
                  href="/guides"
                  className="group inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-2)] transition-colors duration-300 hover:text-[var(--text)]"
                >
                  <span className="underline-sweep">All guides</span>
                  <Glyph
                    name="arrow-up-right"
                    className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </Link>
              </Reveal>

              <div className="mt-8 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {GUIDE_LIST.slice(0, 3).map((guide, index) => (
                  <Reveal key={guide.slug} delay={index * 70}>
                    <Link
                      href={`/guides/${guide.slug}`}
                      className="bento-card group flex h-full flex-col justify-between gap-6"
                    >
                      <div>
                        <h3 className="body-5 text-[var(--text)] transition-colors duration-300 group-hover:text-[var(--accent-text)]">
                          {guide.title}
                        </h3>
                        <p className="body-6 mt-2">{guide.description}</p>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <time
                          dateTime={guide.updatedAt}
                          className="micro tabular-nums text-[var(--text-3)]"
                        >
                          {guide.updatedAt}
                        </time>
                        <span
                          aria-hidden="true"
                          className="grid size-7 place-items-center rounded-full border border-[var(--glass-border)] text-[var(--text-3)] transition-[transform,color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-[var(--accent-text)]"
                        >
                          <Glyph name="arrow-up-right" className="size-3.5" />
                        </span>
                      </div>
                    </Link>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* How-to steps, comparison table, FAQ (same array as the JSON-LD)
              and the internal-link matrix. */}
          <ToolSeoContent platform="tiktok" />
        </main>

        <SiteFooter />
      </div>
    </>
  );
}
