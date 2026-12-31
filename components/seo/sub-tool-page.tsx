import { notice, paused } from "@/lib/provider-status";
import Link from "next/link";
import { Glyph } from "@/components/glyph";
import { ReelStorage } from "@/components/tools/reel-storage";

import { AmbientBackground } from "@/components/ambient-background";
import { VisualAdSlot } from "@/components/ads/visual-ad-slot";
import { Downloader } from "@/components/downloader";
import { PhotoDownloader } from "@/components/photo-downloader";
import { PlaylistBrowser } from "@/components/playlist-browser";
import { PlatformIcon } from "@/components/platform-icons";
import { Breadcrumb } from "@/components/seo/breadcrumb";
import { DownloaderGuides } from "@/components/seo/DownloaderGuides";
import { PlatformBridge } from "@/components/seo/platform-bridge";
import {
  articleNode,
  breadcrumbNode,
  faqPageNode,
  howToNode,
  JsonLd,
  webApplicationNode,
} from "@/components/seo/JsonLd";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getGuide } from "@/lib/content/guides";
import { getSubTool } from "@/lib/content/sub-tools";
import { toolLabel } from "@/lib/content/sub-tools/groups";
import { SUB_TOOL_ANSWERS } from "@/lib/content/sub-tools/quick-answers";
import type { SubTool } from "@/lib/content/sub-tool-types";
import { PLATFORMS } from "@/lib/platforms";
import { siteUrl } from "@/lib/site";

/**
 * One programmatic sub-tool page: a single high-intent query, the shared
 * resolver for its platform, and copy written only for that query.
 *
 * The page owns no state — `Downloader` does — so it stays a server component
 * and ships no extra JavaScript beyond what the tool already needs.
 */
export function SubToolPage({ tool }: { tool: SubTool }) {
  const pageUrl = `${siteUrl}/${tool.slug}`;
  const platform = PLATFORMS[tool.platform];
  /** Same label the /tools hub prints on this page's card. */
  const label = toolLabel(tool);
  /** Snippet block + comparison rows, keyed by slug (see quick-answers.ts). */
  const answer = paused(tool.platform) ? null : SUB_TOOL_ANSWERS[tool.slug];
  const tips: Record<string, string> = {
    "tiktok-video-download-iphone": "Missing from Photos? In Safari open Downloads, tap the file, then Share → Save Video if offered. Look in Files under iCloud Drive or On My iPhone if the list is empty.",
    "vt-tiktok-com-downloader": "If a short link opens the app instead of the post, open it in a browser and copy the final public post address. Remove extra chat text before pasting.",
    "instagram-reels-audio": "Play the original Reel with sound on first. If the track is missing there too, check your original recording. Changing an MP4 extension to MP3 cannot recover sound.",
    "tiktok-photo-downloader": "Keep your slides in sequence. For example, rename the first three images 01, 02 and 03 before importing them into an editor. Saving the pictures does not save the soundtrack.",
  };

  const regionalHelp: Record<string, [string, string, string]> = {
    "tiktok-video-download-iphone": ["united-states", "Safari’s list is empty?", "Find the folder Safari uses on your iPhone in the US guide"],
    "tiktok-video-for-capcut": ["united-states", "Importing into CapCut on a PC?", "Locate your saved MP4 in Windows with the US guide"],
    "instagram-reels-audio": ["united-kingdom", "The original Reel plays but the saved file seems silent?", "Check the MP4 before extracting audio with the UK guide"],
    "instagram-reels-to-mp4": ["united-kingdom", "Before you import the clip into an editor,", "follow the UK guide to test a saved Reel for sound"],
    "facebook-reels-downloader": ["canada", "Saving on mobile data?", "Compare HD and SD sizes for the same Reel in the Canada guide"],
    "download-facebook-live-video": ["canada", "A replay link opens the whole page?", "Find the individual Facebook post link in the Canada guide"],
    "tiktok-photo-downloader": ["australia", "Unsure whether a shared post is a slideshow?", "Identify photo and video links with the Australia guide"],
    "vt-tiktok-com-downloader": ["australia", "A short link keeps opening the app?", "Find the full TikTok post address in the Australia guide"],
    "youtube-shorts-downloader": ["germany", "No download option for a Short?", "See why an authorised archive match matters in the Germany guide"],
    "youtube-to-mp4-1080p": ["germany", "Before choosing a resolution,", "check which YouTube formats are available in the Germany guide"],
  };
  const help = regionalHelp[tool.slug];

  /**
   * Content revision date for the Article node.
   *
   * Ahrefs' page classifier reads these pages as articles (their copy is a
   * full how-to), so it expects Article markup alongside the tool schema. The
   * date is the last content edit, not the build time — an invented `now()`
   * would make every crawl look like a rewrite.
   */
  const SUB_TOOL_UPDATED_AT = "2026-11-03";
  const updatedAt = tool.updatedAt ?? SUB_TOOL_UPDATED_AT;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      webApplicationNode({
        id: `${pageUrl}/#app`,
        name: tool.appName,
        url: pageUrl,
        description: tool.description,
        features: tool.features,
      }),
      howToNode({
        id: `${pageUrl}/#howto`,
        name: tool.h1Lead + " " + tool.h1Accent,
        description: tool.description,
        steps: tool.steps,
        url: pageUrl,
        anchor: "how",
      }),
      faqPageNode(`${pageUrl}/#faq`, tool.faqs, pageUrl),
      // The article view of the same page: the H1, the instant answer and the
      // steps are long-form content, so the Article node describes them for
      // the crawlers that classify this route as an article rather than a
      // tool form.
      articleNode({
        url: pageUrl,
        headline: `${tool.h1Lead} ${tool.h1Accent}`,
        description: tool.description,
        updatedAt,
      }),
      // Mirrors the visible trail in the hero exactly: Home → Tools → this
      // tool. The middle hop is the hub, which is where a reader arriving
      // from search can find the other fourteen without going back to home.
      breadcrumbNode(`${pageUrl}/#breadcrumb`, [
        { name: "Home", url: siteUrl },
        { name: "Tools", url: `${siteUrl}/tools` },
        { name: label, url: pageUrl },
      ]),
    ],
  };

  const related = tool.related
    .map((slug) => getSubTool(slug))
    .filter((entry): entry is SubTool => Boolean(entry));

  // Titles and summaries come from the guide itself, never duplicated here.
  const guideLinks = (tool.guides ?? []).flatMap((link) => {
    const guide = getGuide(link.slug);
    return guide ? [{ guide, anchor: link.anchor ?? guide.metaTitle ?? guide.title }] : [];
  });

  return (
    <>
      <JsonLd data={jsonLd} />
      <AmbientBackground />

      <div className="flex min-h-dvh flex-col" data-platform-theme={tool.platform}>
        <SiteHeader />

        <main className="flex-1">
          <section className="pb-6 pt-3 sm:py-8">
            <div className="shell grid items-start gap-3 lg:grid-cols-12 lg:gap-8">
              <div className="min-w-0 lg:col-span-5">
                <div className="hidden sm:block">
                  <Breadcrumb
                  trail={[
                    { name: "Home", href: "/" },
                    { name: "Tools", href: "/tools" },
                    { name: label },
                  ]}
                />
                </div>

                <p className="eyebrow mt-5 max-sm:!hidden">
                  <PlatformIcon platform={tool.platform} className="size-3.5" />
                  {tool.eyebrow}
                </p>

                <h1 className="balance mt-1 text-2xl font-semibold leading-[1.02] tracking-headline sm:mt-5 sm:text-5xl">
                  {tool.h1Lead}{" "}
                  <span className="text-gradient sm:mt-1 sm:block">{tool.h1Accent}</span>
                </h1>

                {tool.slug === "instagram-reels-audio" && (
                  <Link href="/audio-extractor" className="mt-3 block text-sm font-semibold text-[var(--accent-text)] underline underline-offset-4">
                    Already have the MP4? Extract WAV audio
                  </Link>
                )}
                <p className="pretty mt-3 max-w-lg text-sm leading-relaxed text-[var(--text-2)] sm:text-base">
                  {tool.lede}
                </p>

                {/* Facts, not controls: plain text, no pill, no button look.
                    Clarity counted these as dead clicks on phones. */}
                <ul className="mt-6 hidden flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--text-3)] sm:flex">
                  {!paused(tool.platform) && tool.chips.map((chip) => (
                    <li key={chip} className="inline-flex items-center gap-1.5">
                      <Glyph name="check" aria-hidden="true" className="size-3 text-[var(--accent-text)]/80" />
                      {chip}
                    </li>
                  ))}
                </ul>

                <Link
                  href={platform.path}
                  className="group mt-7 hidden items-center gap-1.5 text-sm text-[var(--text-2)] transition-colors duration-200 hover:text-[var(--text)] sm:inline-flex"
                >
                  {platform.name} video downloader
                  <Glyph name="arrow-up-right" className="size-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </div>

              <div className="min-w-0 lg:col-span-7">
                {paused(tool.platform) ? <p role="status">{notice(tool.platform)}</p> : tool.toolKind === "photo" ? (
                  <PhotoDownloader />
                ) : tool.toolKind === "playlist" ? (
                  <PlaylistBrowser />
                ) : (
                  <Downloader platform={tool.platform} />
                )}
              </div>
            </div>

            {tool.slug === "download-videos-canada" && <ReelStorage />}
            {tool.slug === "download-videos-united-kingdom" && (
              <aside className="shell mt-6 space-y-2 text-sm leading-relaxed">
                <h2 className="font-semibold">No sound on Instagram Reels?</h2>
                <p>Play a second Reel with speech. If both are silent, raise media volume during playback and disconnect Bluetooth headphones. Listen again before saving another copy.</p>
                <p>If only the saved MP4 is silent, play it outside your editor. If you can hear speech but the music is missing, the file already has audio. Converting it cannot restore that song. For your own edit, use your original recording or a licensed replacement.</p>
                <Link className="underline" href="/guides/instagram-reels-audio-download">Check the audio track before extracting it</Link>
              </aside>
            )}
            {tool.slug === "download-videos-germany" && (
              <aside className="shell mt-6 space-y-2 text-sm leading-relaxed" lang="de">
                <h2 className="font-semibold">Warum fehlt der Download?</h2>
                <p>Öffne das einzelne Video im Browser. Steht dort „In deinem Land nicht verfügbar“, kann ein anderes Dateiformat die Sperre nicht aufheben. Ist das Video abspielbar, aber hier fehlt eine Datei, liegt möglicherweise keine freigegebene Archivkopie vor.</p>
                <p>Bei eigenen Videos kannst du in YouTube Studio unter „Inhalte“ im Menü des Videos nach „Herunterladen“ suchen. Prüfe danach in der Downloadliste des Browsers, ob die Datei vollständig gespeichert wurde.</p>
              </aside>
            )}
            {tool.slug === "download-videos-australia" && (
              <aside className="shell mt-6 space-y-2 text-sm leading-relaxed">
                <h2 className="font-semibold">Save a slideshow on mobile data</h2>
                <p>For stills, open the full photo post and select the slides you need. Eight photos at 1.5 MB each use about 12 MB before previews. Saving a separate 20 MB video as well brings that example to 32 MB.</p>
                <Link className="underline" href="/tiktok-photo-downloader">Save individual photos in slide order</Link>
              </aside>
            )}
            {tool.slug === "download-videos-united-states" && (
              <aside className="shell mt-6 space-y-2 text-sm leading-relaxed">
                <h2 className="font-semibold">Which copy should you import?</h2>
                <p>On Windows, press Ctrl+J in Chrome or Edge, find the latest completed MP4 and choose Show in folder. Compare its size and play the last second before importing it. This helps distinguish a finished export from an older copy with the same name.</p>
                <p>On iPhone, open Files, then Browse and Downloads under iCloud Drive or On My iPhone. If the clip plays there, you can import it from Files directly in editors that support it.</p>
                <Link className="underline" href="/tiktok-video-download-iphone">Move a saved MP4 to Photos on iPhone</Link>
              </aside>
            )}
            {answer && (
              <details className="shell mt-5 border-t border-[var(--line)]">
                <summary className="cursor-pointer py-3 text-sm font-semibold">{answer.query}</summary>
                <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-2)]">{answer.answer}</p>
              </details>
            )}

            <div className="shell mt-10 sm:mt-12">
              <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {!paused(tool.platform) && tool.facts.map(([term, value]) => (
                  <div
                    key={term}
                    className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3"
                  >
                    <dt className="micro text-xs text-[var(--text-3)]">{term}</dt>
                    <dd className="mt-1 text-sm font-medium leading-snug tracking-tight">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {/* In flow, directly under the tool: the only in-content path from
              these 22 indexed pages to the two Google has not crawled yet. */}
          <PlatformBridge host={tool.platform} />

          {/* Same-platform + related sub-tools */}
          <section className="py-8 border-t border-[var(--line)]">
            <div className="shell">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                More tools
              </p>                <h2 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                  {tool.relatedHeading ?? `Also save from ${platform.name}`}
                </h2>
              <div className="mt-8 grid gap-3.5 sm:grid-cols-3">
                {related.map((entry) => (
                  <Link key={entry.slug} href={`/${entry.slug}`} className="bento-card group flex items-start gap-4">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-base font-semibold tracking-tight">{entry.h1Accent}</span>
                        <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--tool-ink)]" />
                      </span>
                      <span className="pretty mt-1.5 block text-sm leading-relaxed text-[var(--text-2)]">
                        {/* A sibling country card is a destination, not a
                            summary: its lede is three sentences about another
                            market and would triple the height of this grid. */}
                        {tool.relatedHeading ? `${entry.h1Lead} ${entry.h1Accent}` : `${entry.h1Lead} ${entry.lede}`}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          <section id="how" className="seo-section py-8 scroll-mt-24 border-t border-[var(--line)]">
            {tips[tool.slug] && <p className="shell mb-6 max-w-3xl text-base text-[var(--text-2)]">{tips[tool.slug]}</p>}
            <div className="shell max-w-3xl">
              <p className="eyebrow">
                <span aria-hidden="true" className="eyebrow-dot" />
                How it works
              </p>
              {/* Neutral heading: accents like "Every slide, saved." read as a
                  broken sentence when the template appends "in two steps". */}
              <h2 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                Two steps, start to finish.
              </h2>
              <ol className="mt-6 space-y-3">
                {tool.steps.map((step, index) => (
                  <li
                    key={step.title}
                    className="flex gap-3.5 rounded-xl border border-[var(--glass-border)] bg-[var(--field)] p-4"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] font-mono text-sm font-bold text-[var(--accent-text)]"
                    >
                      {index + 1}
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

              {help && (
                <p className="pretty mt-5 text-base leading-relaxed text-[var(--text-2)]">
                  {help[1]}{" "}
                  <Link href={`/download-videos-${help[0]}`} className="font-semibold text-[var(--accent-text)] underline underline-offset-4">
                    {help[2]}
                  </Link>.
                </p>
              )}

              {tool.notes?.length ? (
                <div className="mt-10">
                  <h2 className="text-2xl font-semibold tracking-headline">
                    Worth knowing before you save.
                  </h2>
                  <div className="mt-4 space-y-3">
                    {tool.notes.map((note) => (
                      <div
                        key={note.title}
                        className="rounded-xl border border-[var(--glass-border)] border-l-2 border-l-[var(--accent)] bg-[var(--field)] p-4"
                      >
                        <p className="text-sm font-semibold tracking-tight">{note.title}</p>
                        <p className="pretty mt-1.5 text-sm leading-relaxed text-[var(--text-2)]">
                          {note.body}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <VisualAdSlot variant="in-content" className="mt-8" />

              <h2 id="faq" className="mt-10 scroll-mt-24 text-2xl font-semibold tracking-headline">
                Frequently asked questions
              </h2>
              <div className="mt-4 space-y-3">
                {tool.faqs.map((faq) => (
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

          {/* Format matrix + four-step list + phone troubleshooting, only on
              the pages whose entry opts in (`guides`). */}
          {tool.formatGuide ? (
            <DownloaderGuides variant={tool.formatGuide} updatedAt="2026-11-13" />
          ) : null}

          {guideLinks.length > 0 ? (
            <section className="py-8 border-t border-[var(--line)]">
              <div className="shell">
                <p className="eyebrow">
                  <span aria-hidden="true" className="eyebrow-dot" />
                  Keep reading
                </p>
                <h2 className="balance mt-4 text-4xl font-semibold leading-tight tracking-headline">
                  The details behind this tool
                </h2>
                <div className="mt-8 grid gap-3.5 sm:grid-cols-3">
                  {guideLinks.map(({ guide, anchor }) => (
                    <Link
                      key={guide.slug}
                      href={`/guides/${guide.slug}`}
                      className="bento-card group flex flex-col"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="text-base font-semibold tracking-tight">{anchor}</span>
                        <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--tool-ink)]" />
                      </span>
                      <span className="pretty mt-2 block text-sm leading-relaxed text-[var(--text-2)]">
                        {guide.description}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          ) : null}
        </main>

        <SiteFooter />
      </div>
    </>
  );
}
