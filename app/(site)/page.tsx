import { notice, paused } from "@/lib/provider-status";
import type { Metadata } from "next";
import Link from "next/link";


import { AmbientBackground } from "@/components/ambient-background";
import { HomeReadingCard } from "@/components/ads/native-ad-card";
import { ContentBanner } from "@/components/ads/visual-ad-slot";
import { Downloader } from "@/components/downloader";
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
import { LANDING_LANGUAGES, siteConfig, siteUrl } from "@/lib/site";

const TITLE = paused("tiktok") ? "TikTok Downloader | Status" : "TikTok Video Downloader – Save MP4 or MP3 | LampTik";
const SOCIAL_TITLE = TITLE;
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

const tools = [
  ["/tiktok-photo-downloader", "TikTok slideshow photos"],
  ["/tiktok-mp3-downloader", "TikTok to MP3"],
  ["/instagram-reels-audio", "Instagram Reel audio"],
  ["/facebook-video-downloader", "Facebook video"],
  ["/instagram-reels-downloader", "Instagram Reels"],
  ["/twitter-video-downloader", "X / Twitter video"],
  ["/youtube-downloader", "YouTube availability"],
  ["/vt-tiktok-com-downloader", "TikTok short links"],
] as const;

const resources = [
  ["Editing tools", [
    ["/audio-extractor", "Extract WAV audio"],
    ["/subtitle-timing-editor", "Fix subtitle timing"],
    ["/video-frame-extractor", "Save a frame as PNG"],
    ["/tiktok-safe-zone-checker", "TikTok, Reels and Shorts safe zone PNG"],
    ["/video-thumbnail-downloader", "Save a thumbnail"],
    ["/tiktok-caption-hashtag-extractor", "Copy captions and hashtags"],
    ["/tools#studio", "Estimate video file size"],
    ["/tiktok-money-calculator", "Estimate creator rewards"],
  ]],
  ["Device and country guides", [
    ["/tiktok-video-download-iphone", "Move an MP4 to iPhone Photos"],
    ["/download-videos-united-states", "US · Find a download on Windows or iPhone"],
    ["/download-videos-united-kingdom", "UK · Check a saved Reel for sound"],
    ["/download-videos-canada", "Canada · Compare HD and SD file sizes"],
    ["/download-videos-australia", "Australia · Open shared TikTok links"],
    ["/download-videos-germany", "Germany · Check YouTube availability"],
  ]],
  ["More help", [
    ["/guides/download-tiktok-video-without-watermark", "Watermarks on saved videos"],
    ["/guides/instagram-reels-audio-download", "Separate Reel audio from video"],
    ["/guides/measured-video-files-vs-1080p-labels", "What a 1080p label tells you"],
    ["/guides", "All guides"],
    ["/apps", "Chrome extension and Android app"],
  ]],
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

                <p className="mb-3 mt-2 text-sm text-[var(--text-2)] sm:mt-4 sm:text-base">
                  {notice("tiktok") || "Paste a public link for MP4 video or MP3 audio when available."}
                </p>
                <div className="hidden gap-5 text-sm text-[var(--accent-text)] lg:flex">
                  <Link href="#how" className="hover:underline">How it works</Link>
                  <Link href="/tiktok-video-download-iphone" className="hover:underline">Save to iPhone Photos</Link>
                </div>
              </div>
              <div className="min-w-0 lg:col-span-7">
                <Downloader />
              </div>
            </div>
          </section>

          <nav aria-label="More downloaders" className="shell border-t border-[var(--line)] py-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">More downloaders</h2>
              <Link href="/tools" className="text-sm text-[var(--accent-text)] hover:underline">All tools →</Link>
            </div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {tools.map(([href, label]) => (
                <Link key={href} href={href} className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-3 text-sm font-medium hover:border-[var(--accent)]">
                  {label}<span aria-hidden="true" className="text-[var(--accent-text)]">↗</span>
                </Link>
              ))}
            </div>
            {notice("youtube") && (
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-2)]">
                <Link href="/youtube-downloader" className="underline">{notice("youtube")}</Link>
              </p>
            )}
          </nav>

          <HomeReadingCard />
          <aside className="shell pb-7">
            <Link href="/guides/why-tiktok-video-quality-drops-after-upload" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--glass-border)] p-4 text-sm">
              <strong>TikTok looks blurry after upload?</strong>
              <span className="text-[var(--accent-text)]">Check bitrate and export settings →</span>
            </Link>
          </aside>

          <ToolSeoContent platform="tiktok" />

          <nav aria-label="Creator resources" className="shell grid gap-x-8 border-t border-[var(--line)] py-6 md:grid-cols-3">
            {resources.map(([title, links]) => (
              <details key={title} open={title === "Device and country guides"}>
                <summary className="cursor-pointer py-4 font-semibold">{title}</summary>
                {links.map(([href, label]) => (
                  <Link className="block py-2 text-sm text-[var(--text-2)] hover:underline" key={href} href={href}>{label}</Link>
                ))}
              </details>
            ))}
          </nav>
          <ContentBanner />
        </main>

        <SiteFooter />
      </div>
    </>
  );
}
