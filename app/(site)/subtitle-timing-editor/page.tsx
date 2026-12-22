import type { Metadata } from "next";

import { CreatorToolPage } from "@/components/seo/creator-tool-page";
import { SubtitleTimingEditor } from "@/components/tools/subtitle-timing-editor";
import { CREATOR_TOOL_MAP } from "@/lib/creator-tools";
import { pageAlternates, siteUrl } from "@/lib/site";

export const dynamic = "force-static";

const tool = CREATOR_TOOL_MAP["subtitle-timing-editor"];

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

export default function SubtitleTimingEditorPage() {
  return (
    <CreatorToolPage tool={tool}>
      <SubtitleTimingEditor />
      <p className="mt-4 text-sm text-[var(--text-2)]">
        Shift once, then play the video from the first cue to check sync before uploading the subtitle file.
      </p>
    </CreatorToolPage>
  );
}
