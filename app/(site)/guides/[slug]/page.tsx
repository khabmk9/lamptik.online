import { ExportBitrate } from "@/components/export-bitrate";
import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, Sparkles } from "lucide-react";
import { Glyph } from "@/components/glyph";

import { GuideContextualSponsor, SponsorSectionExperiment, LayoutFooterAd, LayoutSidebarAd, ContextualNativeCards } from "@/components/ads/ad-experiment";
import { VisualAdSlot } from "@/components/ads/visual-ad-slot";
import { AmbientBackground } from "@/components/ambient-background";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { faqPageNode } from "@/components/seo/JsonLd";
import { PlatformBridge } from "@/components/seo/platform-bridge";
import { guideTool } from "@/lib/content/guide-tool";
import { getGuide, GUIDE_LIST } from "@/lib/content/guides";
import { siteConfig, siteUrl } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDE_LIST.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) return {};

  // Compact title in the tab/SERP, full editorial title on the page itself.
  const title = guide.metaTitle ?? guide.title;

  return {
    title,
    description: guide.description,
    alternates: { canonical: `/guides/${guide.slug}` },
    openGraph: {
      images: ["/opengraph-image"],
      title: `${title} · ${siteConfig.name}`,
      description: guide.description,
      url: `/guides/${guide.slug}`,
      type: "article",
      publishedTime: guide.updatedAt,
      modifiedTime: guide.updatedAt,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: guide.description,
    },
  };
}

export default async function GuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();
  const tool = guideTool(guide.slug);

  const guideUrl = `${siteUrl}/guides/${guide.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${guideUrl}#article`,
        headline: guide.title,
        url: guideUrl,
        description: guide.description,
        // Full ISO-8601 with a timezone, not the bare `YYYY-MM-DD` the guide
        // stores: Google's validator reads a date-only value as an invalid
        // datetime and warns that the timezone is missing. Midnight UTC is
        // the publication date, asserted honestly rather than invented.
        datePublished: new Date(`${guide.updatedAt}T00:00:00Z`).toISOString(),
        dateModified: new Date(`${guide.updatedAt}T00:00:00Z`).toISOString(),
        inLanguage: "en",
        // `image` is REQUIRED for Google's article rich result, and leaving it
        // off was the one field every guide failed on. These are the real
        // generated brand images the page already ships in its OG tags, at
        // their real dimensions — not a placeholder URL.
        image: {
          "@type": "ImageObject",
          url: `${siteUrl}/opengraph-image`,
          width: 1200,
          height: 630,
        },
        author: {
          "@type": "Organization",
          name: siteConfig.name,
          url: siteUrl,
        },
        // Google also requires publisher.logo, and it must be a raster image,
        // so this points at the generated PNG icon rather than the SVG mark.
        publisher: {
          "@type": "Organization",
          name: siteConfig.name,
          logo: {
            "@type": "ImageObject",
            url: `${siteUrl}/apple-icon`,
            width: 180,
            height: 180,
          },
        },
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": guideUrl,
        },
      },
      // FAQPage only when the guide renders the answers below. The copy is
      // visible on the page (see the Quick answers block), which is what keeps
      // the markup inside Google's structured-data policy.
      ...(guide.faqs?.length
        ? [faqPageNode(`${guideUrl}/#faq`, guide.faqs, guideUrl)]
        : []),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
          { "@type": "ListItem", position: 2, name: "Guides", item: `${siteUrl}/guides` },
          { "@type": "ListItem", position: 3, name: guide.title, item: guideUrl },
        ],
      },
    ],
  };

  const related = guide.related
    .map((relatedSlug) => getGuide(relatedSlug))
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <AmbientBackground />

      <div className="flex min-h-dvh flex-col">
        <SiteHeader />

        <main className="flex-1">
          <div className="flex items-start gap-6">
            <article className="shell min-w-0 flex-1 pb-16 pt-9 sm:pb-24 sm:pt-14">
            <div className="mx-auto max-w-3xl">
              <nav
                aria-label="Breadcrumb"
                className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-3)]"
              >
                <Link href="/" className="transition-colors hover:text-[var(--text-2)]">
                  Home
                </Link>
                <span aria-hidden="true">/</span>
                <Link href="/guides" className="transition-colors hover:text-[var(--text-2)]">
                  Guides
                </Link>
                <span aria-hidden="true">/</span>
                <span className="min-w-0 truncate text-[var(--text-2)]">{guide.title}</span>
              </nav>

              <header className="mt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--field)] px-2.5 py-1 text-xs text-[var(--text-2)]">
                    <BookOpen className="size-3 text-[var(--accent-text)]" />
                    Guide
                  </span>
                  <time dateTime={guide.updatedAt} className="micro text-[var(--text-3)]">
                    Updated {guide.updatedAt}
                  </time>
                </div>

                <h1 className="balance mt-4 text-4xl font-semibold leading-[1.08] tracking-headline sm:text-5xl">
                  {guide.title}
                </h1>

                {/* Short answer, formatted for featured snippets. */}
                <p className="pretty mt-5 rounded-2xl border border-[var(--glass-border)] border-l-2 border-l-[var(--accent)] bg-[var(--glass-bg)] px-4 py-3.5 text-base leading-relaxed text-[var(--text-2)] backdrop-blur-md">
                  {guide.shortAnswer}
                </p>
                {guide.slug === "why-tiktok-video-quality-drops-after-upload" && (
                  <>
                    <ExportBitrate />
                    <section className="mt-4 rounded-2xl border border-[var(--glass-border)] p-4 text-sm leading-relaxed" aria-label="Synthetic export encoding check">
                      <h2 className="font-semibold">Synthetic export check: H.264 and H.265 file size</h2>
                      <p className="mt-2 text-[var(--text-2)]">
                        On 30 December 2026 we encoded a 12-second synthetic 1920×1080, 30 fps test pattern with FFmpeg 6.1.1. Each file is video only, encoded at preset medium with yuv420p in an MP4 container, and compared with the lossless source. SSIM and PSNR are automatic similarity scores against that source; higher is closer.
                      </p>
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[520px] border-collapse text-left text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-[var(--glass-border)]">
                              <th scope="col" className="py-2 pr-3 font-semibold">Encoder setting</th>
                              <th scope="col" className="py-2 pr-3 text-right font-semibold">File size</th>
                              <th scope="col" className="py-2 pr-3 text-right font-semibold">Average bitrate</th>
                              <th scope="col" className="py-2 pr-3 text-right font-semibold">SSIM</th>
                              <th scope="col" className="py-2 text-right font-semibold">PSNR</th>
                            </tr>
                          </thead>
                          <tbody>
                            {([
                              ["H.264 CRF 18", "14.06 MB", "9.38 Mbps", "0.9817", "29.01 dB"],
                              ["H.264 CRF 23", "8.80 MB", "5.87 Mbps", "0.9801", "28.97 dB"],
                              ["H.264 CRF 28", "3.86 MB", "2.57 Mbps", "0.9751", "28.88 dB"],
                              ["H.265 CRF 28", "6.64 MB", "4.43 Mbps", "0.9780", "28.95 dB"],
                            ] as const).map((row) => (
                              <tr key={row[0]} className="border-b border-[var(--glass-border)] last:border-0">
                                <th scope="row" className="py-2 pr-3 font-normal">{row[0]}</th>
                                <td className="py-2 pr-3 text-right tabular-nums">{row[1]}</td>
                                <td className="py-2 pr-3 text-right tabular-nums">{row[2]}</td>
                                <td className="py-2 pr-3 text-right tabular-nums">{row[3]}</td>
                                <td className="py-2 text-right tabular-nums">{row[4]}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-2 text-[var(--text-2)]">
                        H.264 CRF 28 produced a file about 27% the size of CRF 18. CRF is not a like-for-like quality scale across codecs, so compare size and frames with your own footage. This is a synthetic pattern, not camera footage: use the table to see how file size moves with the setting, not to predict the result for your clip. Export a 10-second section from your own video and compare the same frame at 100% zoom before you choose a final setting.
                      </p>
                    </section>
                    <aside className="my-5 space-y-3 text-sm leading-6" aria-label="Check the exported video">
                      <h2 className="font-semibold">Check the copy you actually uploaded</h2>
                      <p>Compare the same frame in the original and the saved file. On iPhone, <Link className="underline" href="/tiktok-video-download-iphone">open the MP4 from Files</Link> before judging the preview in Photos. If the file is missing, <Link className="underline" href="/download-videos-united-states">check the Safari or Windows download folder</Link>.</p>
                      <p>For a photo post, compare an individual image with the exported slideshow. <Link className="underline" href="/download-videos-australia">How to save individual TikTok slides</Link> explains which version to use.</p>
                      <p>If the image looks sharp but captions lag, compare speech at the beginning and end. <Link className="underline" href="/subtitle-timing-editor">Check for subtitle delay or drift</Link> before encoding the video again. The editor also has <a className="underline" href="/practice/subtitle-fixed-delay.srt">original SRT practice files</a>.</p>
                    </aside>
                  </>
                )}

                {/* Contextual inline link to the tool this article is about.
                    Exact-match anchor text, high on the page, one click away. */}
                <p className="mt-3 text-sm leading-relaxed text-[var(--text-2)]">
                  Ready to try it? You can{" "}
                  <Link
                    href={tool.href}
                    className="font-medium text-[var(--accent-text)] underline decoration-[var(--accent-soft)] underline-offset-4 transition-colors hover:decoration-[var(--accent)]"
                  >
                    {tool.anchor}
                  </Link>{" "}
                  right here — {tool.inline}
                </p>
              </header>

              {/* Guide → tool crawl path. Two money pages and two sub-tools the
                  article supports; both groups stack at 390px and truncate
                  their label rather than overflow. */}
              {guide.startHere ? (
                <section
                  aria-labelledby="start-here"
                  className="mt-8 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-4 sm:p-5"
                >
                  <h2 id="start-here" className="text-sm font-semibold tracking-tight">
                    Start here
                  </h2>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--text-3)]">Download</p>
                      <ul className="mt-2 space-y-1.5">
                        {guide.startHere.money.map((link) => (
                          <li key={link.href} className="min-w-0">
                            <Link
                              href={link.href}
                              className="group flex items-center justify-between gap-3 rounded-lg border border-[var(--glass-border)] bg-[var(--field)] px-3 py-2 text-sm font-medium transition-colors duration-200 hover:border-[var(--glass-border-hover)] hover:text-[var(--accent-text)]"
                            >
                              <span className="min-w-0 truncate">{link.label}</span>
                              <Glyph
                                name="arrow-up-right"
                                className="size-3.5 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent-text)]"
                              />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--text-3)]">Tools</p>
                      <ul className="mt-2 space-y-1.5">
                        {guide.startHere.tools.map((link) => (
                          <li key={link.href} className="min-w-0">
                            <Link
                              href={link.href}
                              className="group flex items-center justify-between gap-3 rounded-lg border border-[var(--glass-border)] bg-[var(--field)] px-3 py-2 text-sm font-medium transition-colors duration-200 hover:border-[var(--glass-border-hover)] hover:text-[var(--accent-text)]"
                            >
                              <span className="min-w-0 truncate">{link.label}</span>
                              <Glyph
                                name="arrow-up-right"
                                className="size-3.5 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent-text)]"
                              />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              ) : null}

              {/* Second in-content partner unit — below the intro, above the
                  body. It is spaced from the in-content unit after the last
                  section, so two tagged units never share one container. */}
              <div className="mt-8">
                <VisualAdSlot variant="in-article" />
              </div>

              <div className="mt-11 space-y-11">
                {guide.sections.map((section, index) => (
                  <Fragment key={section.heading}>
                  <section>
                    <div className="flex items-center gap-3">
                      <span className="micro shrink-0 tabular-nums text-[var(--text-3)]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span aria-hidden="true" className="rule flex-1" />
                    </div>
                    <h2 className="balance mt-3 text-2xl font-semibold tracking-tight sm:text-2xl">
                      {section.heading}
                    </h2>
                    {section.paragraphs.map((paragraph) => (
                      <p
                        key={paragraph.slice(0, 48)}
                        className="pretty mt-3 text-base leading-[1.75] text-[var(--text-2)]"
                      >
                        {paragraph}
                      </p>
                    ))}
                    {section.list ? (
                      <ul className="mt-4 space-y-2.5">
                        {section.list.map((item) => (
                          <li
                            key={item.slice(0, 48)}
                            className="flex gap-3 text-sm leading-relaxed text-[var(--text-2)]"
                          >
                            <span
                              aria-hidden="true"
                              className="mt-[9px] size-1.5 shrink-0 rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--glow-cyan)]"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </section>
                  {index === 0 ? <GuideContextualSponsor /> : null}
                  </Fragment>
                ))}
              </div>

              {guide.faqs?.length ? (
                <section aria-labelledby="quick-answers" className="mt-11">
                  <h2 id="quick-answers" className="scroll-mt-24 text-2xl font-semibold tracking-tight">
                    Quick answers
                  </h2>
                  <div className="mt-4 space-y-3">
                    {guide.faqs.map((faq) => (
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
                </section>
              ) : null}

              {/* In-content partner unit between the last section and the
                  related links: the natural break a reader pauses at. */}
              <VisualAdSlot variant="in-content" className="mt-11" />

              {/* Exact-match links to the routes the article measures. */}
              {guide.links?.length ? (
                <nav aria-label="Platform downloaders" className="mt-11">
                  <p className="micro text-[var(--text-3)]">
                    Check the measurements on each platform
                  </p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {guide.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          className="group inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1.5 text-sm font-medium transition-colors duration-200 hover:border-[var(--glass-border-hover)] hover:text-[var(--accent-text)]"
                        >
                          {link.anchor}
                          <Glyph
                            name="arrow-up-right"
                            className="size-3.5 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent-text)]"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}

              {/* Pre-CTA video + multi-slot ad unit — after the last section. */}
              <div className="mt-12">
              </div>

              <div className="panel relative mt-12 overflow-hidden p-5 sm:p-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full opacity-70"
                  style={{
                    background:
                      "radial-gradient(closest-side, var(--mesh-b), transparent 72%)",
                  }}
                />
                <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-base font-semibold tracking-tight">{tool.heading}</p>
                    <p className="pretty mt-1 text-sm leading-relaxed text-[var(--text-2)]">
                      {tool.body}{" "}
                      <Link
                        href={tool.href}
                        className="text-[var(--accent-text)] underline decoration-[var(--accent-soft)] underline-offset-4 hover:decoration-[var(--accent)]"
                      >
                        {tool.anchor}
                      </Link>
                    </p>
                  </div>
                  <Link
                    href={tool.href}
                    className="btn btn-primary group h-10 shrink-0 gap-1.5 px-4 text-sm font-semibold"
                  >
                    <Sparkles className="size-3.5" />
                    {tool.cta}
                    <Glyph name="arrow-up-right" className="size-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>

              <SponsorSectionExperiment />

              <PlatformBridge host="guide" />

              {related.length > 0 ? (
                <nav aria-label="Related guides" className="mt-12">
                  <p className="micro text-[var(--text-3)]">Related guides</p>
                  <ul className="mt-4 grid gap-2.5">
                    {related.map((entry) => (
                      <li key={entry.slug}>
                        <Link
                          href={`/guides/${entry.slug}`}
                          className="group flex items-center justify-between gap-4 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3 transition-colors duration-200 hover:border-[var(--glass-border-hover)] hover:bg-[var(--field)]"
                        >
                          <span className="min-w-0 text-sm font-medium transition-colors duration-200 group-hover:text-[var(--accent-text)]">
                            {entry.title}
                          </span>
                          <Glyph name="arrow-up-right" className="size-4 shrink-0 text-[var(--text-3)] transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent-text)]" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
            </div>
          </article>
            <div className="shell">
              <ContextualNativeCards className="mt-6" />
            </div>
            <LayoutSidebarAd />
          </div>
        </main>
        {/* Reading a third of the guide for four seconds is the engagement
            signal this page has instead of a download click. */}
        <LayoutFooterAd />
        <SiteFooter />
      </div>
    </>
  );
}
