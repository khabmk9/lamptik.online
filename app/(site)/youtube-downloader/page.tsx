import { paused, notice } from "@/lib/provider-status";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Youtube } from "lucide-react";
import { Glyph } from "@/components/glyph";

import { AmbientBackground } from "@/components/ambient-background";
import { CreatorToolkitBar } from "@/components/creator-toolkit-bar";
import { Breadcrumb } from "@/components/seo/breadcrumb";
import { ToolBridge } from "@/components/seo/tool-bridge";
import { PlatformLanguages } from "@/components/seo/language-links";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  breadcrumbNode,
  faqPageNode,
  howToNode,
  JsonLd,
  webApplicationNode,
} from "@/components/seo/JsonLd";
import { DesktopLeaderboard } from "@/components/ads/visual-ad-slot";
import { YouTubeMobileAdExperiment, LayoutFooterAd } from "@/components/ads/ad-experiment";
import { Downloader } from "@/components/downloader";
import { YouTubeDownloaderWithPrefill } from "@/components/youtube-downloader-prefill";
import { PLATFORMS } from "@/lib/platforms";
import { platformLanguageAlternates } from "@/lib/i18n/platform-landings";
import { siteUrl } from "@/lib/site";

/** ≤60 chars, keyword first. */
const offline = paused("youtube");
const TITLE = offline ? "YouTube Downloads — Status and File Guide" : "YouTube Video Downloader — Check MP4 Availability";
const SOCIAL_TITLE = offline ? TITLE : "YouTube and Shorts Downloader — Check Available Files";
const DESCRIPTION = offline ? notice("youtube") + " Open the original on YouTube. You can still use the creator tools below." :
  notice("youtube") ? notice("youtube") :
  "Paste a public YouTube or Shorts link to check for a downloadable MP4. Some videos have no available file. You can still open the original on YouTube.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [
    "YouTube Shorts downloader",
    "download YouTube video MP4",
    "YouTube to MP3 converter",
    "youtu.be downloader online",
    "download long YouTube video",
  ],
  // Only the languages that actually carry this page — see the Reels page.
  alternates: {
    canonical: "/youtube-downloader",
    languages: platformLanguageAlternates("youtube"),
  },
  openGraph: {
    type: "website",
    url: `${siteUrl}/youtube-downloader`,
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

const STEPS = [
  {
    title: "Paste any YouTube link",
    body: "Copy the video in the YouTube app (Share → Copy link) and paste it above. Nothing to install and no account: paste a public watch, share or Shorts link. Availability depends on the source.",
  },
  {
    title: "Take the file it actually returns",
    body: "There is no quality list, because the resolver returns one file: YouTube's muxed H.264/AAC MP4, the only stream that already carries its own audio. Above 720p YouTube publishes video-only tracks, which would need a merge this site does not run, so the height you get is stated rather than renamed.",
  },
  {
    title: "Save with resume support",
    body: "Use your browser’s download manager to save the file. Resume depends on the upstream server accepting range requests and the media link remaining valid.",
  },
] as const;

const FAQS = [
  {
    question: "Is the YouTube downloader really free?",
    answer:
      "The tool is free. The result shows the formats available for that video. Provider limits may prevent a download.",
  },
  {
    question: "Do I need to install anything to download YouTube videos?",
    answer:
      "No installation is required. When a file is available, the browser handles the transfer. Check its Downloads list to confirm that it finished.",
  },
  {
    question: "Do Shorts and long videos both work?",
    answer:
      "Paste a Shorts or watch link. Long videos can take longer to save and a source link can expire before the transfer completes.",
  },
  {
    question: "What quality do I get?",
    answer:
      "Availability is limited. A public link may return a single MP4 with sound, an audio option, or no file. Check the format and resolution shown before downloading. If no file appears, open the original on YouTube.",
  },
  {
    question: "Why is the file 640×360 instead of 1080p?",
    answer:
      "Because YouTube does not serve 1080p as one downloadable file. High resolutions are published as a video-only DASH track with the audio separate, so a link-based downloader either merges them server-side — a remux when codecs match, or a transcode when they do not — or returns the muxed stream that already plays with sound. This site does the second and says so: every test on 2026-11-13, from a 240p clip to a 4K upload, came back at 640×360.",
  },
  {
    question: "Does it work with YouTube Music and playlists?",
    answer:
      "Yes for public music tracks and playlists. A music.youtube.com watch link resolves like any other video, and the playlist page lists the first 50 public entries so you can open each one in this downloader. Private or region-locked playlists cannot be read anonymously.",
  },
  {
    question: "Why did the download stop near the end?",
    answer:
      "Long files can lose a connection on mobile data or when a browser suspends a background tab. The proxy supports Range resume, so retrying continues from the last byte instead of starting over. If the browser still refuses, use the direct stream link in the result panel — it comes from a real click, so no activation restriction blocks it.",
  },
  {
    question: "Is downloading YouTube videos legal?",
    answer:
      "For your own uploads, or content you have permission to use, yes. For other people's videos, YouTube's terms restrict downloading outside the app, and copyright stays with the creator. Keep personal copies personal, never re-upload someone else's video, and check the licence before using a clip commercially.",
  },
];

/**
 * Static: the `?url=` prefill (a playlist item links here with the chosen video)
 * is read in the browser by `YouTubeDownloaderWithPrefill`, so nothing on this
 * route touches request data. It used to be `ƒ Dynamic` because of
 * `searchParams`, which meant a function invocation and `Cache: MISS` on every
 * visit while every other tool page was served prerendered.
 */
export const dynamic = "force-static";

/**
 * Cross-links to the two tool pages Search Console still lists as uncrawled.
 *
 * This route is the most-linked English page on the site, and it only reached
 * Facebook — through the `PLATFORMS` grid further down — so
 * `/twitter-video-downloader` had no contextual inbound link from it at all.
 * The strip is the same component the three platform pages render, in flow and
 * above the fold, where a crawler meets it on the same pass.
 */
const CRAWL_BRIDGE = [
  { href: "/download-videos-germany", label: "Check YouTube format availability in Germany" },
  { href: "/facebook-video-downloader", label: "Facebook video downloader (HD, fb.watch)" },
  { href: "/twitter-video-downloader", label: "X / Twitter video downloader (MP4)" },
];

export default function YouTubeDownloaderPage() {
  const pageUrl = `${siteUrl}/youtube-downloader`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      webApplicationNode({
        id: `${pageUrl}/#app`,
        name: "LAMP TIK YouTube Video Downloader",
        url: pageUrl,
        description: DESCRIPTION,
        features: offline ? ["File format guide", "Provider status"] : [
          "YouTube videos as one muxed MP4 — 640×360 measured 2026-11-13",
          "Audio options when supplied by a provider",
          "YouTube Shorts downloader",
          "Public YouTube link availability check",
          "Partial downloads when the media server supports byte ranges",
          "Free to use, no sign-up or app required",
        ],
      }),
      howToNode({
        id: `${pageUrl}/#howto`,
        name: "How to download a YouTube video as MP4",
        description:
          "Paste a public YouTube link to check for a downloadable MP4. Available formats depend on the video and provider.",
        steps: STEPS,
        url: pageUrl,
        anchor: "how",
      }),
      faqPageNode(`${pageUrl}/#faq`, FAQS, pageUrl),
      // Mirrors the visible trail in the hero: Home → /tools → this page.
      breadcrumbNode(`${pageUrl}/#breadcrumb`, [
        { name: "Home", url: siteUrl },
        { name: "Tools", url: `${siteUrl}/tools` },
        { name: "YouTube Downloader", url: pageUrl },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AmbientBackground />

      <div className="flex min-h-dvh flex-col" data-platform-theme="youtube">
        <SiteHeader />

        <main className="flex-1">
          <section className="pb-12 pt-10 sm:pb-16 sm:pt-14 lg:pt-20">
            <div className="hero-stage shell grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
              <div className="hero-copy min-w-0 lg:col-span-5">
                <Breadcrumb
                  trail={[
                    { name: "Home", href: "/" },
                    { name: "Tools", href: "/tools" },
                    { name: "YouTube Downloader" },
                  ]}
                />

                <p className="eyebrow mt-6">
                  <Youtube className="size-3.5 text-[#ff5c7a]" />
                  YouTube · Free · No app required
                </p>

                <h1 className="balance mt-4 text-4xl font-semibold leading-[1.02] tracking-headline sm:mt-5 sm:text-5xl">
                  YouTube videos.
                  <span className="text-gradient mt-1 block">{offline ? "Download status" : "Check available downloads."}</span>
                </h1>

                <p className="pretty mt-4 max-w-lg text-base leading-relaxed text-[var(--text-2)] sm:mt-5 sm:text-base">
                  {DESCRIPTION}
                </p>

                {/* Facts, not controls — plain text, not pills (Clarity dead
                    clicks landed on these). */}
                <ul className="mt-6 hidden flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--text-3)] sm:flex">
                  {(offline ? [] : ["Limited availability", "Public videos and Shorts", "Audio when available"]).map((chip) => (
                    <li key={chip} className="inline-flex items-center gap-1.5">
                      <Glyph name="check" aria-hidden="true" className="size-3 text-[var(--accent-text)]/80" />
                      {chip}
                    </li>
                  ))}
                </ul>

                {/* Result mode only (lg+): fills the column beside the result
                    card with the sponsor showcase instead of empty space. */}
                <div className="hero-ads mt-8 space-y-3">
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                {offline ? <p className="text-sm" role="status">No download is available here right now. Retrying the same link will not help.</p> : <Suspense fallback={<Downloader platform="youtube" />}>
                  <YouTubeDownloaderWithPrefill />
                </Suspense>}
                <YouTubeMobileAdExperiment />
                <CreatorToolkitBar className="mt-3" />
              </div>
            </div>

            <div className="shell mt-8 sm:mt-10">
            </div>

            <div className="shell mt-8">
              <ToolBridge heading="Related guides and tools" links={CRAWL_BRIDGE} />
            </div>

            <div className="shell mt-10 sm:mt-12">
              <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  ["Price", "Free"],
                  ["Account", "Not required"],
                  ["Delivered file", offline ? "Unavailable" : "Check result"],
                  ["Videos", "Shorts + long"],
                ].map(([term, value]) => (
                  <div
                    key={term}
                    className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3 backdrop-blur-md"
                  >
                    <dt className="micro text-xs text-[var(--text-3)]">{term}</dt>
                    <dd className="mt-1 text-sm font-medium leading-snug tracking-tight">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <DesktopLeaderboard />
          <LayoutFooterAd />

          {/* Formats and limits. This is the part a generic "downloader" page
              never explains: YouTube publishes several renditions per upload,
              and some of them are video-only. Naming that honestly is what
              makes the page different from a doorway. */}
          <section className="section-pad border-t border-[var(--line)]">
            <div className="shell max-w-3xl">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                Formats &amp; limits
              </p>
              <h2 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                What the file actually is.
              </h2>
              <p className="pretty mt-4 text-base leading-relaxed text-[var(--text-2)]">
                YouTube never stores one universal video file. Every upload is a
                set of renditions — different resolutions, codecs and bitrates —
                and some high-resolution renditions are published as video-only
                streams with the audio in a separate file. A downloader that
                grabs a video-only stream gives you a silent MP4. A previous test on 2026-11-13 returned a 640×360 file with both tracks.
                The service does not merge separate tracks. Availability and quality vary.
              </p>

              <div className="mt-7 overflow-x-auto rounded-2xl border border-[var(--glass-border)]">
                <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                  <thead className="bg-[var(--field)] text-[var(--text-2)]">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">Format</th>
                      <th scope="col" className="px-4 py-3 font-medium">Container</th>
                      <th scope="col" className="px-4 py-3 font-medium">Best for</th>
                      <th scope="col" className="px-4 py-3 font-medium">What to expect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      [
                        "Muxed MP4 (what you get)",
                        "MP4 · H.264 + AAC",
                        "Any playback, editing",
                        "The single stream the resolver returns. Measured 640×360 on 2026-11-13 for 240p, 1080p and 4K sources alike.",
                      ],
                      [
                        "1080p (not offered)",
                        "DASH · video-only track",
                        "—",
                        "YouTube publishes it without audio. Merging it needs server-side muxing (a remux or a transcode) that this site does not run, so it is not sold as a button here.",
                      ],
                      [
                        "M4A / MP3",
                        "M4A or MP3 when available",
                        "Music, podcasts, samples",
                        "Check the format shown beside the audio button before saving.",
                      ],
                    ].map(([format, container, bestFor, expect]) => (
                      <tr key={format} className="border-t border-[var(--glass-border)] align-top">
                        <td className="px-4 py-3 font-medium text-[var(--text)]">{format}</td>
                        <td className="px-4 py-3 text-[var(--text-2)]">{container}</td>
                        <td className="px-4 py-3 text-[var(--text-2)]">{bestFor}</td>
                        <td className="px-4 py-3 text-[var(--text-2)]">{expect}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="mt-9 text-xl font-semibold tracking-tight">
                Why 1080p is not offered
              </h3>
              <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                Above 720p YouTube stores a video-only track and an audio track
                separately. Merging them needs server-side muxing — a remux
                when the codecs match, or a transcode when they do not. This
                site does not run a merge step, so 1080p and 4K files are not
                offered; the file that arrives is the muxed stream YouTube
                still serves. Every test on 2026-11-13, from a 240p clip to a
                4K upload, returned it at 640×360, and the page says 640×360.
              </p>

              <h3 className="mt-7 text-xl font-semibold tracking-tight">
                Long videos, Shorts and live streams
              </h3>
              <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                Shorts are vertical uploads and resolve like any watch link. Long
                videos stream through the proxy with Range requests, so a
                dropped connection resumes from the last byte instead of
                restarting the file. A live stream is different: until the
                broadcast ends and YouTube finishes processing it, there is no
                fixed file to save.
              </p>
            </div>
          </section>

          {/* More YouTube tools: every link is a real page with its own copy,
              and it keeps a visitor who wanted MP3 or a playlist from bouncing
              back to Google. */}
          <section className="section-pad border-t border-[var(--line)]">
            <div className="shell">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                More YouTube tools
              </p>
              <h2 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                One video, every format.
              </h2>
              <div className="mt-8 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  [
                    "/youtube-to-mp3",
                    "YouTube to MP3",
                    "Highest-bitrate audio without a video download.",
                  ],
                  [
                    "/youtube-playlist-downloader",
                    "Playlist downloader",
                    "List a public playlist in order, then save each video.",
                  ],
                  [
                    "/youtube-shorts-downloader",
                    "Shorts downloader",
                    "Vertical Shorts saved as the original MP4.",
                  ],
                  [
                    "/youtube-music-to-mp3",
                    "YouTube Music to MP3",
                    "Public music tracks and long DJ sets to audio.",
                  ],
                  [
                    "/youtube-to-mp4-1080p",
                    "MP4 resolution guide",
                    "What YouTube actually serves, measured on 2026-11-13.",
                  ],
                  [
                    "/youtube-shorts-to-mp3",
                    "Shorts to MP3",
                    "Just the audio from a vertical Short.",
                  ],
                  // The same page in the three languages that carry it. Kept in
                  // this grid rather than only in the language strip below, so
                  // the localized URLs are reached by a contextual anchor from
                  // the body of the page that actually answers the query.
                  [
                    "/hi/youtube-downloader",
                    "YouTube downloader in Hindi",
                    "यही टूल हिंदी में — MP4 और MP3, बिना ऐप।",
                  ],
                  [
                    "/tl/youtube-downloader",
                    "YouTube downloader sa Filipino",
                    "Parehong tool, MP4 at MP3 — walang app na kailangan.",
                  ],
                  [
                    "/ur/youtube-downloader",
                    "YouTube downloader in Urdu",
                    "وہی ٹول اردو میں — MP4 اور MP3، بغیر ایپ کے۔",
                  ],
                ].map(([href, title, note]) => (
                  <Link key={href} href={href} className="bento-card group flex items-start gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-base font-semibold tracking-tight">{title}</span>
                        <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--tool-ink)]" />
                      </span>
                      <span className="pretty mt-1.5 block text-sm leading-relaxed text-[var(--text-2)]">
                        {note}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          {/* Cross-links to the other downloaders */}
          <section className="section-pad border-t border-[var(--line)]">
            <div className="shell">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                More downloaders
              </p>
              <h2 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                Save from anywhere
              </h2>
              <div className="mt-8 grid gap-3.5 sm:grid-cols-3">
                {(["tiktok", "instagram", "facebook"] as const).map((id) => (
                  <Link
                    key={id}
                    href={PLATFORMS[id].path}
                    prefetch={true}
                    className="bento-card group flex items-start gap-4"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-base font-semibold tracking-tight">
                          {PLATFORMS[id].switcherLabel}
                        </span>
                        <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--tool-ink)]" />
                      </span>
                      <span className="pretty mt-1.5 block text-sm leading-relaxed text-[var(--text-2)]">
                        {PLATFORMS[id].blurb}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          {/* The same page in every language that carries it. */}
          <PlatformLanguages platform="youtube" />

          {/* How + FAQ (mirrors the JSON-LD) */}
          <section id="how" className="seo-section section-pad scroll-mt-24 border-t border-[var(--line)]">
            <div className="shell mb-10">
            </div>
            <div className="shell max-w-3xl">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                How it works
              </p>
              <h2 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                {offline ? "How it works when available" : "YouTube MP4 in three steps"}
              </h2>
              <ol className="mt-6 space-y-3">
                {STEPS.map((step, i) => (
                  <li
                    key={step.title}
                    className="flex gap-3.5 rounded-xl border border-[var(--glass-border)] bg-[var(--field)] p-4"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] font-mono text-sm font-bold text-[var(--accent-text)]"
                    >
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold tracking-tight">{step.title}</p>
                      <p className="pretty mt-1 text-sm leading-relaxed text-[var(--text-2)]">
                        {step.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <h2 className="mt-10 text-2xl font-semibold tracking-headline">
                YouTube downloader FAQ
              </h2>
              <div className="mt-4 space-y-3">
                {FAQS.map((faq) => (
                  <details
                    key={faq.question}
                    className="rounded-xl border border-[var(--glass-border)] bg-[var(--field)] p-4"
                  >
                    <summary className="cursor-pointer list-none text-sm font-semibold tracking-tight">
                      {faq.question}
                    </summary>
                    <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </>
  );
}
