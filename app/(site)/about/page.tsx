import type { Metadata } from "next";
import Link from "next/link";

import { AmbientBackground } from "@/components/ambient-background";
import { articleNode } from "@/components/seo/JsonLd";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { siteConfig, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "About LAMP TIK — Free Video Downloader",
  description:
    "LampTik (lamptik.online) is a free browser-based downloader for TikTok, YouTube, Instagram and Facebook. Not a store: no products, accounts or payments.",
  alternates: { canonical: "/about" },
  openGraph: {
    images: ["/opengraph-image"],
    title: `About ${siteConfig.name}`,
    description:
      "The mission behind LAMP TIK: fast, privacy-first, watermark-free stream resolution for creators — with zero download logging and strict copyright respect.",
    url: "/about",
    type: "website",
  },
};

export default function AboutPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "AboutPage",
        name: "About LAMP TIK",
        url: `${siteUrl}/about`,
        dateModified: "2026-11-27",
        about: { "@id": `${siteUrl}/#organization` },
      },
      // The page is also a long-form story, which Ahrefs' classifier reads as
      // an article. The Article node uses the same complete shape as a guide.
      articleNode({
        url: `${siteUrl}/about`,
        headline: "About LAMP TIK — a free downloader, not a store",
        description:
          "What LampTik is, what it explicitly is not, how the resolver works, and why the site stores nothing about your downloads.",
        updatedAt: "2026-11-27",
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
            <nav aria-label="Breadcrumb" className="micro text-[var(--text-3)]">
              <Link href="/" className="hover:text-[var(--text-2)]">
                Home
              </Link>
              <span aria-hidden="true" className="mx-2">
                /
              </span>
              <span>About</span>
            </nav>

            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-headline sm:text-5xl">
              About LAMP TIK
            </h1>
            <p className="mt-3 text-sm text-[var(--text-3)]">
              Last updated: November 27, 2026
            </p>

            <div className="mt-10 space-y-9 text-base leading-relaxed text-[var(--text-2)]">
              {/* Entity disambiguation, stated in plain text as well as in
                  schema: a brand that reads like a product category is what
                  got this site summarised as a lamp shop. */}
              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  What LampTik is — and what it is not
                </h2>
                <p className="mt-2">
                  <strong className="text-[var(--text)]">LampTik</strong>{" "}
                  (lamptik.online) is a 100% free online video and audio
                  downloader utility for TikTok, YouTube, Instagram and
                  Facebook. You paste a public link, the site resolves the
                  original stream, and your browser saves the MP4 or MP3. There
                  is nothing to install and nothing to sign up for.
                </p>
                <p className="mt-3">
                  It is <strong className="text-[var(--text)]">not</strong> an
                  e-commerce store. We never sell physical products, we do not
                  sell lamps or lighting, there is no shopping cart, no
                  checkout, no subscription and no delivery address. The name is
                  a brand, not an inventory. We also never ask for an account,
                  a password, or payment information of any kind — a page that
                  does and claims to be us is not us.
                </p>
                <p className="mt-3">
                  If you met this domain through a search summary or a trust
                  score: lamptik.online is a young, single-purpose utility. The
                  fastest way to judge it is to use it once — the whole product
                  is one input field — or to write to{" "}
                  <a
                    href="mailto:support@lamptik.online"
                    className="text-[var(--accent-text)] underline underline-offset-4"
                  >
                    support@lamptik.online
                  </a>{" "}
                  and get a human answer.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Our mission
                </h2>
                <p className="mt-2">
                  LAMP TIK exists for one reason: creators and viewers should be
                  able to keep a copy of a public video they already have rights
                  to — in the quality it was made, without a watermark painted
                  over it, and without handing over an account to do it. Every
                  design decision on this site follows from that: a single
                  paste-and-save flow, no sign-up wall, no app install, and no
                  dashboard collecting dust around the tool.
                </p>
                <p className="mt-3">
                  The people we build for are creators archiving their own
                  work before a ban, takedown, or region lock takes it down;
                  editors pulling a clean reference clip; and everyday viewers
                  saving something meaningful for offline watching. That
                  audience deserves a fast, honest tool — not a maze of fake
                  download buttons.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  How the technology works
                </h2>
                <p className="mt-2">
                  When you paste a TikTok link, our server resolves the public
                  video ID, follows any vt/vm short-link redirect, and asks
                  TikTok&apos;s CDN for the original source stream — the same
                  file the TikTok app itself plays. We then proxy that file
                  back to you with an attachment header, so your browser saves
                  it directly to your device instead of opening a player tab.
                </p>
                <p className="mt-3">
                  Crucially, all of this happens <strong className="text-[var(--text)]">server-side</strong>.
                  Your device never runs extraction code, never installs
                  anything, and never needs to be logged in to TikTok. Media
                  requests are restricted to TikTok-owned CDN domains, so the
                  tool cannot be repurposed as a general proxy, and rate
                  limiting keeps one user from degrading the service for
                  everyone else.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Privacy by architecture, not by policy
                </h2>
                <p className="mt-2">
                  The strongest privacy claim a tool can make is structural:
                  there is nothing to leak. LAMP TIK keeps no account system,
                  no download history, and no database of the links you
                  process. Links are handled in memory for the few seconds it
                  takes to resolve a stream, short-lived caches expire on their
                  own, and IP addresses are used only to rate-limit abuse.
                </p>
                <p className="mt-3">
                  Your theme choice and advertising consent live in your own
                  browser&apos;s storage, never on our servers. If we never
                  hold your download history, no subpoena, breach, or mistake
                  can hand it over. The full details are in our{" "}
                  <Link
                    href="/privacy"
                    className="text-[var(--accent-text)] underline underline-offset-4"
                  >
                    privacy policy
                  </Link>
                  .
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Copyright comes first
                </h2>
                <p className="mt-2">
                  Uploading to TikTok doesn&apos;t transfer copyright — the
                  creator keeps it. LAMP TIK respects that: we publish clear{" "}
                  <Link
                    href="/terms"
                    className="text-[var(--accent-text)] underline underline-offset-4"
                  >
                    terms
                  </Link>{" "}
                  restricting use to content you have the right to handle, we
                  operate a{" "}
                  <Link
                    href="/contact"
                    className="text-[var(--accent-text)] underline underline-offset-4"
                  >
                    DMCA takedown process
                  </Link>{" "}
                  for rights holders, and we act on valid notices promptly. Our
                  own{" "}
                  <Link
                    href="/guides/is-downloading-tiktok-videos-legal"
                    className="text-[var(--accent-text)] underline underline-offset-4"
                  >
                    legality guide
                  </Link>{" "}
                  explains the landscape in plain language rather than pretending
                  the question doesn&apos;t exist.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  How we&apos;re funded
                </h2>
                <p className="mt-2">
                  LAMP TIK is free and stays free. Advertising comes from
                  Monetag through clearly labelled sponsor cards inside the
                  page, plus a rate-limited offer on a download or paste click —
                  never
                  a fake download button, never a forced redirect, and the only
                  ad script is a Monetag banner that lives inside a fixed-size
                  frame in the page body — and our{" "}
                  <Link
                    href="/privacy"
                    className="text-[var(--accent-text)] underline underline-offset-4"
                  >
                    cookie policy
                  </Link>{" "}
                  explains exactly what does and does not run here. Direct
                  sponsor placements, when sold, carry a{" "}
                  <code className="font-mono text-sm">rel=&quot;sponsored&quot;</code>{" "}
                  link and a visible “Sponsor” label.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Contact
                </h2>
                <p className="mt-2">
                  Questions, feedback, or a copyright concern? Reach us at{" "}
                  <a
                    href="mailto:support@lamptik.online"
                    className="text-[var(--accent-text)] underline underline-offset-4"
                  >
                    support@lamptik.online
                  </a>{" "}
                  or use the{" "}
                  <Link
                    href="/contact"
                    className="text-[var(--accent-text)] underline underline-offset-4"
                  >
                    contact page
                  </Link>
                  . We read everything.
                </p>
              </section>
            </div>

            <div className="panel mt-12 p-5 sm:p-6">
              <p className="text-base font-medium tracking-tight">
                Ready to save your video in HD?
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-2)]">
                Paste a link, get the watermark-free original stream — no
                account, nothing stored.
              </p>
              <Link
                href="/#tool"
                className="btn btn-primary mt-4 h-11 px-5 text-sm font-semibold"
              >
                Try the LAMP TIK Downloader →
              </Link>
            </div>
          </article>
        </main>

        <SiteFooter />
      </div>
    </>
  );
}
