import type { Metadata } from "next";

import { CreatorToolPage } from "@/components/seo/creator-tool-page";
import { SafeZoneChecker } from "@/components/tools/safe-zone-checker";
import { CREATOR_TOOL_MAP } from "@/lib/creator-tools";
import { pageAlternates, siteUrl } from "@/lib/site";

export const dynamic = "force-static";

const tool = CREATOR_TOOL_MAP["tiktok-safe-zone-checker"];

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

export default function TiktokSafeZoneCheckerPage() {
  return (
    <CreatorToolPage tool={tool}>
      <SafeZoneChecker />
      <section aria-labelledby="capcut-caption-placement" className="mt-6 text-sm leading-relaxed text-[var(--text-2)]">
        <h2 id="capcut-caption-placement" className="text-lg font-semibold text-[var(--text)]">
          Where to place captions in CapCut
        </h2>
        <p className="mt-2">
          Fit the transparent PNG to all four edges of your 9:16 canvas. If the red bands
          stop short of the edges, resize the guide before moving your text.
        </p>
        <table className="mt-3 w-full text-start tabular-nums">
          <caption className="pb-2 text-start text-xs">
            Approximate start of each bottom band, in pixels from the top of the frame
          </caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 text-start">Canvas</th>
              <th scope="col" className="text-end">TikTok</th>
              <th scope="col" className="text-end">Reels</th>
              <th scope="col" className="text-end">Shorts</th>
            </tr>
          </thead>
          <tbody>
            {[720, 1080, 2160].map((width) => {
              const height = (width * 16) / 9;
              return (
                <tr key={width} className="border-t border-[var(--line)]">
                  <th scope="row" className="py-1 text-start font-medium">{width} × {height}</th>
                  <td className="text-end">{Math.round(height * 0.8)}</td>
                  <td className="text-end">{Math.round(height * 0.76)}</td>
                  <td className="text-end">{Math.round(height * 0.82)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3">
          For one edit across all three apps, check the lowest edge of the subtitle,
          including its outline, against the Reels band. Pause at the largest frame of
          any text animation. Hide the PNG and export a short test clip to check on your phone.
        </p>
      </section>
    </CreatorToolPage>
  );
}
