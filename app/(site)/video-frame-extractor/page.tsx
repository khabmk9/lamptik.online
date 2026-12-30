import type { Metadata } from "next";
import Link from "next/link";

import { CreatorToolPage } from "@/components/seo/creator-tool-page";
import { FrameExtractor } from "@/components/tools/frame-extractor";
import { CREATOR_TOOL_MAP } from "@/lib/creator-tools";
import { pageAlternates, siteUrl } from "@/lib/site";

export const dynamic = "force-static";

const tool = CREATOR_TOOL_MAP["video-frame-extractor"];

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

export default function VideoFrameExtractorPage() {
  return (
    <CreatorToolPage tool={tool}>
      <FrameExtractor />
      <p className="mt-4 text-sm text-[var(--text-2)]">
        Capture a frame as a PNG poster or thumbnail. For the cover image a platform publishes, use the{" "}
        <Link href="/video-thumbnail-downloader" className="font-semibold text-[var(--accent-text)] underline underline-offset-4">
          thumbnail downloader
        </Link>
        . Working from a YouTube link? Save the video with the{" "}
        <Link href="/youtube-downloader" className="font-semibold text-[var(--accent-text)] underline underline-offset-4">
          YouTube downloader
        </Link>{" "}
        first, then open the saved file here.
      </p>
    </CreatorToolPage>
  );
}
