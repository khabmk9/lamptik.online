import { notice, paused } from "@/lib/provider-status";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MonitorPlay, Music2, ShieldCheck } from "lucide-react";

import { Glyph } from "@/components/glyph";

import { AmbientBackground } from "@/components/ambient-background";
import { CreatorToolkitBar } from "@/components/creator-toolkit-bar";
import { DesktopLeaderboard } from "@/components/ads/visual-ad-slot";
import { Downloader } from "@/components/downloader";
import { PlatformGrid } from "@/components/platform-grid";
import { Reveal } from "@/components/reveal";
import { Breadcrumb } from "@/components/seo/breadcrumb";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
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

const TITLE = paused("tiktok") ? "TikTok Downloader | Status" : "TikTok Video Downloader – Save MP4 or MP3 | LampTik";
const SOCIAL_TITLE = paused("tiktok") ? TITLE : TITLE;
const DESCRIPTION = notice("tiktok") ||
  "Paste a public TikTok link to find available MP4 video and MP3 audio options. Try the full video address if a short link fails. No app required.";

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

const CAPABILITIES = [
  {
    index: "01",
    href: "/vt-tiktok-com-downloader",
    label: "Open a TikTok short link",
    title: "Why does a TikTok short link fail?",
    body: "A vm.tiktok.com or vt.tiktok.com link redirects to the post. If the redirect fails, open the link in your browser and copy the full tiktok.com/@creator/video/… address. Check that the post is still public.",
  },
  {
    index: "02",
    href: "/tiktok-mp3-downloader",
    label: "Save TikTok audio as MP3 or M4A",
    title: "Should I choose MP4 or MP3?",
    body: "Choose MP4 to keep the video and its sound. Choose MP3 for sound alone when the post offers an audio file. Renaming an MP4 to .mp3 does not convert it.",
  },
  {
    index: "03",
    href: "/tiktok-video-download-iphone",
    label: "Move a TikTok from Files to Photos on iPhone",
    title: "Where did my download go?",
    body: "Check Downloads in your browser first. On iPhone, open Files and look in Downloads under iCloud Drive or On My iPhone. On Android, open Files and choose Downloads. A saved MP4 may take time to appear in Photos.",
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
        name: "TikTok Video Downloader – Save MP4 or MP3 | LampTik",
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
          "Check public TikTok links for available MP4 files",
          "MP4 downloads at the size TikTok serves (measured 576×1024)",
          "TikTok to MP3 — original sound audio",
          "Fast SD MP4 for slow connections",
          "Short link support (vt.tiktok.com, vm.tiktok.com)",
          "No app or account required",
        ],
      }),
      howToNode({
        id: `${siteUrl}/#howto`,
        name: "How to save a public TikTok video as MP4",
        description:
          "Three steps to check a public TikTok link and save available MP4 or MP3 files — no app, no sign-up.",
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
    ["Video", "MP4"],
    ["Audio", "When available"],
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
          <section className="relative pb-8 pt-2 sm:pb-14 sm:pt-5 lg:pt-9">
            <div className="shell grid items-start gap-1 sm:gap-5 lg:grid-cols-12 lg:gap-10">
              <div className="min-w-0 lg:col-span-5">
                {/* Mobile fold: the breadcrumb costs ~20px above the CTA and
                    the sticky header already carries the navigation, so it is
                    hidden below `sm` rather than removed from the page. */}
                <div className="hidden sm:block">
                  <Breadcrumb
                    trail={[{ name: "Tools", href: "/tools" }, { name: "TikTok Downloader" }]}
                  />
                </div>

                <p className="eyebrow hidden lg:mt-6 lg:inline-flex">
                  <span aria-hidden="true" className="eyebrow-dot" />
                  Free · No app or account required
                </p>

                <h1 className="display-1 mt-1 max-sm:!text-2xl sm:max-lg:!text-4xl lg:!text-5xl text-[var(--text)] sm:mt-4">
                  TikTok <span className="text-gradient">video downloader</span>
                </h1>

                <p className="mt-1 text-sm text-[var(--text-2)] sm:mt-4 sm:text-base">
                  Paste a public link for MP4 or MP3.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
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
                <ul className="mt-7 hidden flex-wrap items-center gap-x-4 gap-y-2 text-xs lg:flex text-[var(--text-3)]">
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
                    Facebook video downloader
                    <Glyph name="arrow-up-right" className="size-3" />
                  </Link>
                  <Link
                    href="/instagram-reels-downloader"
                    className="lift inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text)]"
                  >
                    Instagram Reels downloader
                    <Glyph name="arrow-up-right" className="size-3" />
                  </Link>
                  <Link
                    href="/twitter-video-downloader"
                    className="lift inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text)]"
                  >
                    X / Twitter video
                    <Glyph name="arrow-up-right" className="size-3" />
                  </Link>
                  <Link
                    href="/tiktok-photo-downloader"
                    className="lift inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text)]"
                  >
                    TikTok photo posts
                    <Glyph name="arrow-up-right" className="size-3" />
                  </Link>
                  <Link
                    href="/download-videos-australia"
                    className="lift inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text)]"
                  >
                    Australia downloader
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
                href="/tools#studio"
                className="text-[var(--text-2)] underline underline-offset-4"
              >
                Free video size and bitrate calculator
              </Link>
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
                Save TikTok videos in the US
              </Link>
              <Link
                href="/download-videos-united-kingdom"
                className="text-[var(--text-2)] underline decoration-[var(--line-strong)] underline-offset-4 transition-colors duration-300 hover:text-[var(--text)]"
              >
                Save Instagram Reels in the UK
              </Link>
              <Link
                href="/download-videos-germany"
                className="text-[var(--text-2)] underline decoration-[var(--line-strong)] underline-offset-4 transition-colors duration-300 hover:text-[var(--text)]"
              >
                YouTube availability in Germany
              </Link>
              <Link
                href="/download-videos-canada"
                className="text-[var(--text-2)] underline decoration-[var(--line-strong)] underline-offset-4 transition-colors duration-300 hover:text-[var(--text)]"
              >
                Facebook video quality in Canada
              </Link>
              <Link
                href="/download-videos-australia"
                className="text-[var(--text-2)] underline decoration-[var(--line-strong)] underline-offset-4 transition-colors duration-300 hover:text-[var(--text)]"
              >
                TikTok short links in Australia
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

          <section className="section-pad border-t border-[var(--line)]">
            <div className="shell">
              <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)] lg:gap-16">
                <Reveal>
                  <p className="eyebrow">
                    <span aria-hidden="true" className="eyebrow-dot" />
                    TikTok help
                  </p>
                  <h2 className="heading-3 mt-5 max-w-sm">
                    How do I save a TikTok video?
                  </h2>
                  <p className="body-6 mt-4 max-w-sm">
                    In TikTok, tap Share, then Copy link. Paste the link into LampTik and choose an available file. Save only posts you have permission to use. Any watermark already in the source file may remain.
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
                        <Link href={item.href} className="mt-2 inline-block text-sm text-[var(--accent-text)] underline underline-offset-4">
                          {item.label}
                        </Link>
                      </div>
                    </Reveal>
                  ))}
                </ol>
              </div>
            </div>
          </section>

          <DesktopLeaderboard />

          <PlatformGrid />

          <aside aria-label="LampTik build services" className="shell my-8">
            <div className="glass flex flex-col items-start gap-5 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 max-w-2xl">
                <p className="eyebrow">LampTik studio · Paid services</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">Need a video tool for your own site?</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                  Work with the developer behind LampTik on a custom media workflow, browser extension or web app. Get the source code and deployment instructions.
                </p>
              </div>
              <Link href="/services" className="btn btn-secondary min-h-11 shrink-0 px-5 text-sm">Explore build services</Link>
            </div>
          </aside>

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
                {GUIDE_LIST.filter((guide) => ["download-tiktok-video-without-watermark", "instagram-reels-audio-download", "measured-video-files-vs-1080p-labels"].includes(guide.slug)).map((guide, index) => (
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
