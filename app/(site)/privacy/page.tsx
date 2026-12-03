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
        dateModified: "2026-12-02",
      },
      // Legal pages are long-form documents; Ahrefs' article classifier can
      // treat them as articles, so they carry a complete Article node too.
      articleNode({
        url: `${siteUrl}/privacy`,
        headline: "LAMP TIK privacy policy",
        description:
          "What LAMP TIK processes, why it stores almost nothing, how analytics and advertising consent work, and the rights EEA and UK visitors have.",
        updatedAt: "2026-12-02",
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
              Last updated: December 2, 2026
            </p>

            <div className="mt-10 space-y-9 text-base leading-relaxed text-[var(--text-2)]">
              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  The short version
                </h2>
                <p className="mt-2">
                  LAMP TIK does not require an account, does not store the links
                  you download, and keeps no activity log. The one thing written
                  per download is an anonymous counter — which platform, and
                  whether the transfer started — never the link, the file name
                  or your IP. The only data stored about you lives in your own
                  browser (theme and privacy choices). Our own advertising is
                  labelled Adsterra: one inline 300×250 banner in a reserved
                  frame, a Social Bar strip and rate-limited partner links.
                  The links are ordinary anchors, the banner runs in its own
                  frame, and Adsterra only receives data through those three
                  surfaces, under its own policy; this site writes no
                  advertising cookie of its own. Google Analytics 4 and Ahrefs load on every visit;
                  pressing Accept also starts a Google Tag Manager container,
                  which carries Clarity and can carry advertising tags. All of
                  them are listed below.
                  Google Analytics 4 counts page views under your consent
                  choice, cookieless until you accept, and is never told which
                  links you download.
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
                      browser&apos;s local storage on your device, never on our
                      servers.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Aggregate page views.</strong>{" "}
                      Google Analytics 4 (measurement IDs G-TLNZNDJD4J and G-8YQHV877RV) records
                      which pages are visited, the referring site, approximate
                      location and device type. Ahrefs Web Analytics counts
                      page views alongside it, without cookies and without
                      storing personal data. Microsoft Clarity reaches the page
                      through a Google Tag Manager container (GTM-PF5KDMW4),
                      which loads only after an Accept. If heatmaps are enabled,
                      Microsoft Clarity then records which parts of a page get
                      clicked and scrolled. None of these
                      services receives the video links you paste, and none
                      receives a file you download.
                    </span>
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Advertising and cookies
                </h2>
                <p className="mt-2">
                  Advertising on this site comes from Adsterra, a third-party
                  advertising network, in three labelled places: one inline
                  300×250 banner inside its reserved frame, the Social Bar
                  strip at the bottom of the viewport, and sponsor cards
                  (&ldquo;Sponsored · Ad&rdquo;). The first focus or click on
                  the link field, a paste, submit or download click can open
                  a partner page in a background tab (one per 90 seconds and
                  ten per day; the field&apos;s own offer is once per
                  browser). A started download is handed to the browser
                  immediately; the next one unlocks after a ten-second countdown
                  shown in the result panel.
                </p>
                <ul className="mt-3 space-y-2.5">
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Two ad scripts, both Adsterra.</strong>{" "}
                      The 300×250 loader is requested inside a same-origin
                      frame in each reserved box after first paint — under the
                      tool and in a guide&apos;s opening section — plus, at
                      desktop widths, a 728×90 leaderboard below the tool
                      from its own zone; none of them can shift the layout or
                      cover the tool, and blocking one leaves the sponsor card
                      in its place. The Social Bar script is in the document
                      head, so it is requested on every visit and does not
                      wait for an Accept. It paints its own fixed strip (351×150
                      at the top of a 390px phone), so the header holds its
                      content below it, and the privacy bar still lifts itself
                      above a strip a network paints on the bottom edge, so the
                      two never overlap; while it runs, the site&apos;s own
                      bottom partner bar is not mounted. Their creatives run in their own cross-origin
                      frames, and only those frames and a partner page you
                      open send anything to Adsterra, which may set its own
                      cookie or identifier there under its own policy; this
                      site writes none and cannot read it. No service worker
                      is served or registered. Your Accept choice does not
                      change the banner or the partner links: it sets Google
                      Consent Mode to granted for analytics and advertising
                      storage on the Google tags, and Decline keeps it denied,
                      so Google Analytics 4 runs cookieless. It is also the
                      switch for Clarity, whose container does not load until
                      you press Accept. The Social Bar is not gated by it: that
                      script is in the document head and loads on every visit.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">What loads without a choice.</strong>{" "}
                      The GA4 tag loads two measurement IDs and Ahrefs counts
                      page views; before an Accept, GA4 runs cookieless.
                      Accepting also starts a Google Tag Manager container
                      (GTM-PF5KDMW4), which is where the Clarity tag lives. GTM
                      is a tag manager: the tags it fires are configured in
                      Google&apos;s dashboard, not in this codebase, and it can
                      carry advertising or remarketing tags, so accepting can
                      start those too.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">A sponsor click opens a partner page.</strong>{" "}
                      The same partner link opens it, without a click on a
                      sponsor card. It loads in a new tab on
                      Adsterra&apos;s own domain, which
                      is a different site: it may set its own cookies or
                      identifiers, under its own privacy policy. We neither see
                      nor receive that data, and no file exists behind it.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">You can decline it entirely.</strong>{" "}
                      The downloader is fully functional whether or not you
                      open a sponsor card, and blocking third-party cookies in
                      your browser does not affect a download. You can opt out
                      of interest-based advertising at{" "}
                      <a
                        href="https://www.aboutads.info/choices/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--accent-text)] underline underline-offset-4"
                      >
                        aboutads.info
                      </a>
                      .
                    </span>
                  </li>                </ul>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Cookie policy (detailed)
                </h2>
                <p className="mt-2">
                  A cookie is a small text file placed on your device by a
                  website. LAMP TIK itself only uses local storage — a browser
                  feature with the same purpose — and only for two choices you
                  make: your theme (dark/light) and your advertising consent.
                  Neither is sent to our servers.
                </p>
                <ul className="mt-3 space-y-2.5">
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Strictly necessary.</strong>{" "}
                      The theme and consent values in your browser&apos;s
                      local storage, and nothing else.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Advertising cookies: none written by this site.</strong>{" "}
                      The banner is a cross-origin frame and the sponsor
                      cards are ordinary links; Adsterra may set its own cookie
                      or identifier only inside that frame or after you follow
                      one to its page, under its own policy; this site writes
                      no advertising cookie and cannot read Adsterra&apos;s.
                      Cookies only enter the picture there, and that
                      page&apos;s own policy governs them from then on. The Google Tag Manager
                      container can also run advertising or remarketing tags,
                      configured in Google&apos;s dashboard; those would write
                      their own cookies under Google&apos;s policies.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>
                      <strong className="text-[var(--text)]">Analytics cookies.</strong>{" "}
                      Google Analytics 4 may set the <code className="text-[var(--text)]">_ga</code>{" "}
                      cookie once you press Accept, so a returning visit is not
                      counted as a new person. Until then it runs in Google
                      Consent Mode with storage denied: no cookie is set and the
                      hit carries no identifier that could tie it to a returning
                      device. Declining keeps that cookieless mode permanently.
                      Microsoft Clarity arrives through our Google Tag Manager
                      container, which does not load before an Accept, and from
                      then on sets the{" "}
                      <code className="text-[var(--text)]">_clck</code> and{" "}
                      <code className="text-[var(--text)]">_clsk</code> cookies.
                      There is no fingerprinting and no tracking
                      pixel beyond these tags; the sponsor cards themselves are
                      links.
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
