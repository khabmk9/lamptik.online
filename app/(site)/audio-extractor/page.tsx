import type { Metadata } from "next";
import Link from "next/link";

import { CreatorToolPage } from "@/components/seo/creator-tool-page";
import { AudioExtractor } from "@/components/tools/audio-extractor";
import { CREATOR_TOOL_MAP } from "@/lib/creator-tools";
import { pageAlternates, siteUrl } from "@/lib/site";

export const dynamic = "force-static";

const tool = CREATOR_TOOL_MAP["audio-extractor"];

export const metadata: Metadata = {
  title: { absolute: tool.title },
  description: tool.description,
  alternates: pageAlternates(`/${tool.slug}`),
  openGraph: {
    type: "website",
    url: `${siteUrl}/${tool.slug}`,
    siteName: "LAMP TIK",
    title: tool.title,
    description: tool.description,
    locale: "en_US",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: tool.title }],
  },
  twitter: {
    card: "summary_large_image",
    title: tool.title,
    description: tool.description,
    images: ["/opengraph-image"],
  },
};

export default function AudioExtractorPage() {
  return (
    <CreatorToolPage tool={tool}>
      <AudioExtractor />
      <p className="mt-4 text-sm text-[var(--text-2)]">
        Use this only on media you own or have permission to edit. The WAV is created in your browser and is not stored by LampTik.{" "}
        Working from a YouTube link? Save the video with the{" "}
        <Link href="/youtube-downloader" className="font-semibold text-[var(--accent-text)] underline underline-offset-4">
          YouTube downloader
        </Link>{" "}
        first, then open the saved file here. Working from a public Instagram Reel? Save the Reel with
        its original sound on the{" "}
        <Link href="/instagram-reels-audio" className="font-semibold text-[var(--accent-text)] underline underline-offset-4">
          Instagram Reels audio page
        </Link>{" "}
        first, then extract the WAV from that MP4 here.
      </p>
    </CreatorToolPage>
  );
}
