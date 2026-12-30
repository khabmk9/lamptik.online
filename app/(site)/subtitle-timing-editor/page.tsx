import type { Metadata } from "next";

import { CreatorToolPage } from "@/components/seo/creator-tool-page";
import { SubtitleTimingEditor } from "@/components/tools/subtitle-timing-editor";
import { CREATOR_TOOL_MAP } from "@/lib/creator-tools";
import { pageAlternates, siteUrl } from "@/lib/site";

export const dynamic = "force-static";

const tool = {
  ...CREATOR_TOOL_MAP["subtitle-timing-editor"],
  description: "Compare two lines to check for subtitle drift. Fix a constant delay, preview new timestamps and export SRT or WebVTT in your browser.",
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
    </CreatorToolPage>
  );
}
