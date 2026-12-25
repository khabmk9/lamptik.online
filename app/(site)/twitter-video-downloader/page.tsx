import type { Metadata } from "next";
import Link from "next/link";

import { AmbientBackground } from "@/components/ambient-background";
import { TwitterInlineAdExperiment } from "@/components/ads/ad-experiment";
import { CreatorToolkitBar } from "@/components/creator-toolkit-bar";
import { Breadcrumb } from "@/components/seo/breadcrumb";
import { howToNode } from "@/components/seo/JsonLd";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TwitterDownloader } from "@/components/twitter-downloader";
import { pageAlternates, siteUrl } from "@/lib/site";

/**
 * /twitter-video-downloader — the fifth platform page.
 *
 * Built after the Tier-1 keyword pull: "twitter video downloader" and
 * "x video downloader" show up in all six target markets (US, GB, CA, AU, DE,
 * NL), and the four existing platform pages had no surface for either. See
 * docs/tier-1-keyword-map.md.
 *
 * It is a standalone route rather than a fifth `PlatformPage` because X has no
 * audio track to offer and returns several renditions instead of one video —
 * the shared panel is built for the other shape.
 */

/** ≤60 chars, keyword first. */
// Intent-matched, not generic: the query this page answers is «save x video gif
// to mp4» — an X GIF is already an MP4 variant, so the title names both the
// object and the output instead of repeating "video downloader".
const TITLE = "Twitter (X) Video Downloader — MP4 up to 4K";
const SOCIAL_TITLE = "Save Twitter (X) Videos and GIFs as MP4 — up to 4K";
const DESCRIPTION =
  "Save X (Twitter) videos and GIFs as MP4 up to 3840×2160. Pick the rendition you want and download it — free, no login, no app, no watermark.";

const FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    // Live SERP check (`npm run seo:radar`): every "without watermark" variant
    // of this query lands in the LOW-KD GAP set — the top ten match the phrase
    // in their titles but none of them explains *why* there is nothing to
    // remove, which is the one thing we can answer honestly.
    question: "Is there a Twitter video downloader without a watermark in HD?",
    answer:
      "X never stamps a watermark onto the MP4s it serves, so \"no watermark\" here is a property of the source rather than something removed afterwards — no crop, no blur, no re-encode. The quality list is ordered best-first, and the panel prints the exact resolution and bitrate beside each option, so a 720p fallback is never labelled HD. When the account uploaded a 4K master, the 3840×2160 file is the one at the top of that list — measured on a public post on 2026-11-13 and re-verified on 2026-12-23.",
  },
  {
    question: "Do I need a Twitter video downloader APK or an app?",
    answer:
      "No, and the APKs advertising themselves as a \"twitter video downloader without watermark\" are the riskiest way to get the file. They request storage and network permissions, cannot be audited, and several are wrappers around the same public endpoints with injected ads. This page runs in Safari or Chrome, needs no install and no X login, and hands the MP4 to the browser's own download manager.",
  },
  {
    question: "How do I download a video from X (Twitter)?",
    answer:
      "Copy the link to the post — not the profile — and paste it above. The page resolves the post, lists every MP4 rendition X published, and hands the one you pick to your browser's download manager.",
  },
  {
    question: "Can I download a video from a private or protected X account?",
    answer:
      "No. A protected account's media is only served to its approved followers, so there is nothing public for the resolver to read. Public posts from any account work, including posts that quote another video.",
  },
  {
    question: "What quality is available?",
    answer:
      "Whatever X published for that post. X keeps every rendition it encoded and the panel lists them best-first, so a 4K upload offers a 3840×2160 file (measured on a public post on 2026-11-13 and re-verified on 2026-12-23) while a clip uploaded at 480p offers only 480p — there is no higher stream to invent.",
  },
  {
    // Wording follows the query ("save x video gif to mp4") rather than the
    // format question someone would only ask after they already knew the answer.
    question: "Why does X save GIFs as MP4 instead of GIF?",
    answer:
      "Because X re-encodes every uploaded GIF to a looping H.264 MP4 before it stores it — a real GIF repeats whole frames with no inter-frame compression, so a five-second loop could weigh more than the whole page. What you save here is that exact MP4: it loops silently in QuickTime, VLC, Photos and every editor, and it uploads to platforms that reject .gif. Asking for a real .gif would mean decoding the MP4 and re-palettising it, which is a lossy round trip for a larger file.",
  },
  {
    question: "Is there a watermark or do I need an account?",
    answer:
      "No watermark and no account. The file is the rendition X itself serves to its own player, straight from video.twimg.com.",
  },
];

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [
    "Twitter video downloader",
    "twitter gif saver",
    "twitter gif converter",
    "twitter gif downloader iphone",
    "twitter gif to mp4",
    "X video downloader",
    "download Twitter video MP4",
    "twitter video download 1080p",
    "X video download HD",
    "download Twitter GIF",
    "save X video without login",
    "twitter video downloader no watermark",
  ],
  alternates: pageAlternates("/twitter-video-downloader", {
    es: "/es/twitter-video-downloader",
  }),
  openGraph: {
    type: "website",
    url: `${siteUrl}/twitter-video-downloader`,
    siteName: "LAMP TIK",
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

const RELATED_TOOLS = [
  {
    href: "/facebook-video-downloader",
    title: "Facebook video downloader",
    body: "Save public Facebook Reels and videos as MP4, with HD when Facebook publishes it.",
    cta: "Open Facebook downloader",
  },
  {
    href: "/instagram-reels-downloader",
    title: "Instagram Reels downloader",
    body: "Save the MP4 Instagram serves, with its audio, no login and no app.",
    cta: "Open Reels downloader",
  },
  {
    href: "/youtube-downloader",
    title: "YouTube downloader",
    body: "Pick a video rendition or extract the audio from a public YouTube link.",
    cta: "Open YouTube downloader",
  },
  {
    href: "/",
    title: "TikTok downloader",
    body: "Save the TikTok MP4 without a watermark, extract MP3 audio, or resolve short links.",
    cta: "Open TikTok downloader",
  },
  {
    href: "/tools",
    title: "All tools",
    body: "Every downloader, format tool and creator utility on LAMP TIK in one list.",
    cta: "Browse all tools",
  },
  {
    href: "/guides",
    title: "Download guides",
    body: "How platform downloads, quality labels and file formats actually work.",
    cta: "Read the guides",
  },
] as const;

const STEPS: ReadonlyArray<[string, string]> = [
  [
    "Copy the post link",
    "Open the post on x.com or in the app, tap Share → Copy link. The URL contains /status/ followed by the post id.",
  ],
  [
    "Paste it above",
    "The resolver reads the post, not the page HTML — so it works the same on a phone and on a desktop.",
  ],
  [
    "Pick a quality",
    "Every MP4 X published is listed best-first. Tap the one you want and your browser downloads it.",
  ],
];

export default function TwitterVideoDownloaderPage() {
  const pageUrl = `${siteUrl}/twitter-video-downloader`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${pageUrl}/#app`,
        name: "Twitter (X) Video Downloader",
        url: pageUrl,
        applicationCategory: "MultimediaApplication",
        operatingSystem: "Any",
        inLanguage: "en",
        isPartOf: { "@id": `${siteUrl}/#website` },
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        description: DESCRIPTION,
      },
      // HowTo for parity with the other money pages. Every step below is the
      // visible "Three taps, no account" list — the node describes exactly the
      // content a visitor reads, which is what the structured-data policy asks.
      howToNode({
        id: `${pageUrl}/#howto`,
        name: "How to download an X (Twitter) video or GIF",
        description:
          "Copy the post link, paste it into the field, and pick the rendition X published.",
        steps: STEPS.map(([title, body]) => ({ title, body })),
        url: pageUrl,
        anchor: "how",
      }),
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}/#faq`,
        mainEntity: FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}/#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
          { "@type": "ListItem", position: 2, name: "Tools", item: `${siteUrl}/tools` },
          {
            "@type": "ListItem",
            position: 3,
            name: "Twitter / X video",
            item: pageUrl,
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="relative min-h-dvh overflow-x-clip">
        <AmbientBackground />
        <SiteHeader />

        <main id="main">
          <section className="section-pad">
            <div className="shell">
              <Breadcrumb
                trail={[
                  { name: "Home", href: "/" },
                  { name: "Tools", href: "/tools" },
                  { name: "Twitter / X video" },
                ]}
              />

              <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
                <div className="min-w-0">
                  <p className="eyebrow">
                    <span aria-hidden="true" className="eyebrow-dot" />
                    Twitter / X downloader
                  </p>
                  <h1 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                    Twitter (X) videos and GIFs,{" "}
                    <span className="text-[var(--accent-text)]">straight to the MP4 X served.</span>
                  </h1>
                  <p className="pretty mt-4 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">
                    Paste a link to any x.com or twitter.com post and download its video or
                    GIF at the resolution X published it — 4K when the account uploaded 4K — no
                    watermark, no account, no app. The file goes straight to your
                    browser&apos;s download manager.
                  </p>

                  <ul className="mt-6 flex flex-wrap gap-2">
                    {["x.com + twitter.com", "X's own renditions", "GIFs as MP4", "no login"].map(
                      (chip) => (
                        <li key={chip} className="tool-pill">
                          {chip}
                        </li>
                      ),
                    )}
                  </ul>
                </div>

                <div className="min-w-0">
                  <TwitterDownloader />
                  <TwitterInlineAdExperiment />
                  <CreatorToolkitBar className="mt-3" />
                </div>
              </div>

              <div className="mt-10">
              </div>
            </div>
          </section>

          <section id="how" className="section-pad scroll-mt-24 border-t border-[var(--line)]">
            <div className="shell">
              <h2 className="balance text-3xl font-semibold leading-tight tracking-headline">
                Three taps, no account.
              </h2>
              <ol className="mt-8 grid gap-3.5 sm:grid-cols-3">
                {STEPS.map(([title, body], index) => (
                  <li key={title} className="bento-card flex flex-col">
                    <span className="font-mono text-xs tabular-nums text-[var(--text-3)]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <h3 className="mt-3 text-base font-semibold tracking-tight">{title}</h3>
                    <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                      {body}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section id="verified-example" className="border-t border-[var(--line)] py-8 sm:py-10">
            <div className="shell">
              <div className="bento-card">
                <p className="eyebrow">
                  <span aria-hidden="true" className="eyebrow-dot" />
                  Verified example · 2026-12-23
                </p>
                <h2 className="balance mt-3 text-2xl font-semibold leading-tight tracking-headline">
                  A 3840×2160 X post, read from the actual file.
                </h2>
                <p className="pretty mt-2 max-w-3xl text-sm leading-relaxed text-[var(--text-2)]">
                  On 2026-12-23 the resolver streamed the MP4 for this public NASA post and
                  measured its 3840×2160 rendition from the file header. The result panel lists
                  every MP4 X published for a post, best-first; if a post only has a smaller
                  source, no 4K option is invented.
                </p>
                <a
                  href="https://x.com/NASA/status/2042791040516845925"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block break-all text-sm text-[var(--accent-text)] underline decoration-[var(--accent-soft)] underline-offset-4 transition-colors hover:decoration-[var(--accent)]"
                >
                  https://x.com/NASA/status/2042791040516845925
                </a>
              </div>
            </div>
          </section>

          <section id="faq" className="section-pad border-t border-[var(--line)]">
            <div className="shell">
              <h2 className="balance text-3xl font-semibold leading-tight tracking-headline">
                Questions about X downloads.
              </h2>
              <div className="mt-8 grid gap-3.5 sm:grid-cols-2">
                {FAQS.map((faq) => (
                  <div key={faq.question} className="bento-card">
                    <h3 className="text-base font-semibold leading-snug tracking-tight">
                      {faq.question}
                    </h3>
                    <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section id="more-tools" className="section-pad border-t border-[var(--line)]">
            <div className="shell">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                More free tools
              </p>
              <h2 className="balance mt-4 text-3xl font-semibold leading-tight tracking-headline">
                Save from the other platforms too.
              </h2>
              <p className="pretty mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">
                Same resolver, same browser download manager, no account.
              </p>

              <ul className="mt-8 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {RELATED_TOOLS.map((tool) => (
                  <li key={tool.href} className="flex">
                    <Link
                      href={tool.href}
                      className="bento-card group flex w-full flex-col justify-between gap-3"
                    >
                      <span>
                        <span className="block text-base font-semibold tracking-tight">
                          {tool.title}
                        </span>
                        <span className="pretty mt-1.5 block text-sm leading-relaxed text-[var(--text-2)]">
                          {tool.body}
                        </span>
                      </span>
                      <span className="micro text-xs text-[var(--accent-text)]">{tool.cta} →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </>
  );
}
