import type { Metadata } from "next";
import Link from "next/link";

import { CreatorToolPage } from "@/components/seo/creator-tool-page";
import { SubtitleTimingEditor } from "@/components/tools/subtitle-timing-editor";
import { CREATOR_TOOL_MAP } from "@/lib/creator-tools";
import { pageAlternates, siteUrl } from "@/lib/site";

export const dynamic = "force-static";

const tool = {
  ...CREATOR_TOOL_MAP["subtitle-timing-editor"],
  description: "Compare two lines to check for subtitle drift, test with original practice files, fix a constant delay and export SRT or WebVTT in your browser.",
};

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
      <section className="mt-4 text-sm leading-relaxed text-[var(--text-2)]">
        <h2 className="font-semibold text-[var(--text)]">How to check two subtitle lines</h2>
        <p className="my-2">
          Reset any delay in your player. Subtract the subtitle start from the speech start for each line.
          If both need the same shift, preview it in the editor and replay the saved copy.
        </p>
        <p className="my-2">
          Cutting your own Reel before syncing the SRT? Save the Reel with its original sound on the{" "}
          <Link href="/instagram-reels-audio" className="font-semibold text-[var(--accent-text)] underline underline-offset-4">
            Instagram Reels audio page
          </Link>
          , then shift the captions here by the amount you trimmed. The{" "}
          <Link href="/guides/instagram-reels-audio-download" className="font-semibold text-[var(--accent-text)] underline underline-offset-4">
            Reels audio guide
          </Link>{" "}
          walks through an 800 ms trim example.
        </p>
        <div className="divide-y divide-[var(--glass-border)]">
          <details lang="de">
            <summary className="cursor-pointer py-3 font-medium">Deutsch · SRT-Untertitel verschieben</summary>
            <p className="pb-3">
              Beginnt der Satz bei 12,000 Sekunden und erscheint der Untertitel bei 12,800, kommt er 800 ms zu spät.
              Prüfe eine zweite Stelle am Ende. Ist der Versatz gleich, gib im Feld <span lang="en">Shift all cues</span> −0,8 Sekunden ein.
              Wird der Abstand größer, reicht eine einzige Verschiebung nicht aus.
            </p>
          </details>
          <details lang="fr">
            <summary className="cursor-pointer py-3 font-medium">Français · Décaler des sous-titres SRT</summary>
            <p className="pb-3">
              Si la voix commence à 12,000 secondes et le sous-titre à 12,800, le texte a 800 ms de retard.
              Comparez avec une réplique vers la fin. Si le retard reste identique, avancez les sous-titres de 0,8 seconde
              en appliquant −0,8. Un décalage progressif nécessite une autre correction.
            </p>
          </details>
          <details lang="nl">
            <summary className="cursor-pointer py-3 font-medium">Nederlands · Ondertitels verschuiven</summary>
            <p className="pb-3">
              Begint de spreker op 12,000 seconden en verschijnt de tekst op 12,800? Dan is de ondertiteling 800 ms te laat.
              Controleer ook een zin aan het einde. Is het verschil gelijk, verschuif dan alle regels met −0,8 seconde.
              Loopt de vertraging op, dan kun je die niet met één vaste verschuiving oplossen.
            </p>
          </details>
        </div>
      </section>
      <section className="mt-4 text-sm leading-relaxed text-[var(--text-2)]">
        <h2 className="font-semibold text-[var(--text)]">Practice files</h2>
        <p className="my-2">
          Download an original practice file and load it with Load .srt or .vtt. Open Check for subtitle delay or drift, then use the speech start for the first and last lines below.
        </p>
        <ul className="my-3 list-disc space-y-2 pl-5">
          <li>
            <a className="font-medium text-[var(--accent-text)] underline" href="/practice/subtitle-fixed-delay.srt" download>
              subtitle-fixed-delay.srt
            </a>{" "}
            (or the{" "}
            <a className="font-medium text-[var(--accent-text)] underline" href="/practice/subtitle-fixed-delay.vtt" download>
              WebVTT version
            </a>
            ). Every cue is 0.8 seconds late. Enter first speech 2.0, first subtitle 2.8, later speech 58.0 and later subtitle 58.8. The result should ask for a shift of −0.8 s.
          </li>
          <li>
            <a className="font-medium text-[var(--accent-text)] underline" href="/practice/subtitle-growing-drift.srt" download>
              subtitle-growing-drift.srt
            </a>{" "}
            (or the{" "}
            <a className="font-medium text-[var(--accent-text)] underline" href="/practice/subtitle-growing-drift.vtt" download>
              WebVTT version
            </a>
            ). The delay grows by 0.2 seconds per line. Enter first speech 2.0, first subtitle 2.8, later speech 58.0 and later subtitle 60.6. The result should show that one shift cannot align both lines.
          </li>
        </ul>
        <details>
          <summary className="cursor-pointer py-3 font-medium">Speech starts for both practice files</summary>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--glass-border)]">
                  <th scope="col" className="py-2 pr-3 font-semibold">Line</th>
                  {Array.from({ length: 10 }, (_, index) => (
                    <th key={index} scope="col" className="py-2 pr-3 text-right font-semibold">{index + 1}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="py-2 pr-3 font-normal">Speech start (s)</th>
                  {["2.0", "7.5", "12.25", "17.9", "24.0", "30.4", "37.1", "43.8", "50.5", "58.0"].map((time) => (
                    <td key={time} className="py-2 pr-3 text-right tabular-nums">{time}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </details>
        <p className="my-2">
          These files are original test material written for LampTik. They contain no dialogue from a film, show or video.
        </p>
      </section>
    </CreatorToolPage>
  );
}
