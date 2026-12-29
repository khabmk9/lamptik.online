import type { Metadata } from "next";
import Link from "next/link";

import { AmbientBackground } from "@/components/ambient-background";
import { articleNode } from "@/components/seo/JsonLd";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "What LAMP TIK stores (almost nothing), how advertising cookies work, and how to control them. Privacy-first by design.",
  alternates: { canonical: "/privacy" },
  // De-indexed on purpose. `/privacy` ranked 3.3 for the brand query while `/`
  // sat at 34.8 — a legal document was answering "LAMP TIK" better than the
  // tool did. The page stays public and 200 for visitors and ad reviews; it
  // just no longer competes with the homepage for the brand entity.
  robots: { index: false, follow: true },
  openGraph: {
    images: ["/opengraph-image"],
    title: "Privacy Policy · LAMP TIK",
    description:
      "What LAMP TIK stores (almost nothing), how advertising cookies work, and how to control them. Privacy-first by design.",
    url: "/privacy",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy · LAMP TIK",
    description:
      "What LAMP TIK stores (almost nothing), how advertising cookies work, and how to control them.",
  },
};

export default function PrivacyPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: "Privacy Policy — LAMP TIK",
        url: `${siteUrl}/privacy`,
        dateModified: "2026-12-29",
      },
      // Legal pages are long-form documents; Ahrefs' article classifier can
      // treat them as articles, so they carry a complete Article node too.
      articleNode({
        url: `${siteUrl}/privacy`,
        headline: "LAMP TIK privacy policy",
        description:
          "What LAMP TIK processes, why it stores almost nothing, how analytics and advertising consent work, and the rights EEA and UK visitors have.",
        updatedAt: "2026-12-29",
      }),
    ],
  };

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
          <article className="mx-auto max-w-3xl px-5 pb-20 pt-12 sm:px-6 sm:pt-16">
            {/* The way back is the brand line, not a bare "Home": a legal page
                is a dead end for a visitor who arrived from a search snippet. */}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-text)] underline-offset-4 hover:underline"
            >
              <span aria-hidden="true">←</span> LAMP TIK Video Downloader
            </Link>

            <nav aria-label="Breadcrumb" className="micro mt-3 text-[var(--text-3)]">
              <Link href="/" className="hover:text-[var(--text-2)]">
                Home
              </Link>
              <span aria-hidden="true" className="mx-2">
                /
              </span>
              <span>Privacy</span>
            </nav>

            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-headline sm:text-5xl">
              Privacy policy
            </h1>
            <p className="mt-3 text-sm text-[var(--text-3)]">
              Last updated: December 29, 2026
            </p>

            <div className="mt-10 space-y-9 text-base leading-relaxed text-[var(--text-2)]">
              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  The short version
                </h2>
                <p className="mt-2">
                  LampTik tools are free and require no account. We process links to find files.
                  Transfer diagnostics include the platform, response status, timing and byte counts.
                  After a result appears you can opt in to saving its link and file addresses
                  in this tab for reload recovery. Uncheck it or start another download to clear it.
                  Analytics and third-party ads are optional. Use Privacy settings in the footer to change either choice.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  What we process
                </h2>
                <ul className="mt-3 space-y-2.5">
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">TikTok links you submit.</strong>{" "}
                      They are processed in memory to resolve the video stream
                      and are not written to any database or log.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Rate-limiting identifiers.</strong>{" "}
                      Your IP address is held in memory only long enough to
                      rate-limit abuse, then discarded.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Local preferences.</strong>{" "}
                      Your theme and ad-consent choices are stored in your
                      browser&apos;s local storage on your device. With analytics consent,
                      we also store the last UTC visit date locally to count visits on a later day.
                      Withdrawing consent removes that date.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Aggregate page views.</strong>{" "}
                      Google Analytics 4 (measurement ID G-8YQHV877RV) records
                      which pages are visited, the referring site, approximate
                      location and device type. Ahrefs Web Analytics counts
                      page views alongside it, without cookies and without
                      storing personal data. With analytics permission, WeBotApp Signal
                      loads a third-party script to measure page visits and how visitors
                      interact with the site. Microsoft Clarity reaches the page
                      through a Google Tag Manager container (GTM-PF5KDMW4),
                      which loads only after an Accept. If heatmaps are enabled,
                      Microsoft Clarity then records which parts of a page get
                      clicked and scrolled. We do not include pasted links or downloaded files
                      in the analytics events we send.
                    </span>
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Advertising and cookies
                </h2>
                <p className="mt-2">
                  Adsterra display banners and the Social Bar only load with advertising permission.
                  These services may use cookies and receive device and network information.
                  Labelled sponsored links are separate and open the partner’s site only when selected.
                  Its own privacy policy then applies.
                </p>
                <p className="mt-3">
                  Analytics permission enables Google Analytics, Ahrefs and WeBotApp Signal. Google Tag Manager, which can
                  load Clarity or advertising tags, requires both permissions. Google advertising storage
                  remains disabled. You can decline optional services without losing any tools.
                  Withdrawing permission reloads this page to stop running scripts. Clear prior cookies
                  through your browser settings.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Cookie policy (detailed)
                </h2>
                <p className="mt-2">
                  A cookie is a small text file placed on your device by a
                  website. We use local storage for preferences and optional tab storage for
                  result recovery. We discard expired results on the next check after ten minutes.
                  Close the tab to end the session.
                </p>
                <ul className="mt-3 space-y-2.5">
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Strictly necessary.</strong>{" "}
                      The theme and consent values in your browser&apos;s
                      local storage.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Advertising cookies.</strong>{" "}
                      With permission, Adsterra scripts can load in the page or a banner frame.
                      A sponsor site can set its own cookies when you follow a link.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Analytics cookies.</strong>{" "}
                      Google Analytics 4 may set the <code className="text-[var(--text)]">_ga</code>{" "}
                      cookie after analytics permission. Third-party tags may set their own cookies
                      if activated. Declining both options prevents these scripts from loading.
                    </span>
                  </li>
                </ul>
                <p className="mt-3">
                  You can delete or block cookies in your browser settings at
                  any time; blocking them does not affect the downloader.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Your GDPR / EEA rights
                </h2>
                <p className="mt-2">
                  If you are in the European Economic Area or the UK, you have
                  rights under the General Data Protection Regulation:
                  access to your data, correction, erasure, restriction of
                  processing, data portability, and the right to withdraw
                  consent at any time (without affecting earlier processing).
                </p>
                <p className="mt-3">
                  The legal basis for processing the TikTok links you submit is
                  our legitimate interest in operating the tool you asked to
                  use; analytics cookies rely on your consent,
                  which you can withdraw by clearing this site&apos;s data in
                  your browser. Withdrawing it never affects a download.
                  Because we store essentially nothing about you, most requests
                  can be answered by simply confirming the absence of records.
                  Contact us through the project repository to exercise any of
                  these rights.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Third-party links
                </h2>
                <p className="mt-2">
                  This site links to TikTok and other external sites. We are not
                  responsible for their privacy practices. Review the privacy
                  policy of any site you visit.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Children&apos;s privacy
                </h2>
                <p className="mt-2">
                  LAMP TIK is not directed at children under 13 and does not
                  knowingly collect information from them.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Changes
                </h2>
                <p className="mt-2">
                  We may update this policy. The &ldquo;last updated&rdquo;
                  date at the top reflects the latest revision.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Contact
                </h2>
                <p className="mt-2">
                  Questions? Open an issue on the project repository or use the
                  contact method listed there.
                </p>
              </section>
            </div>
          </article>
        </main>

        <SiteFooter />
      </div>
    </>
  );
}
