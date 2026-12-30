import Link from "next/link";
import { TOOL_SEO, type ToolId } from "@/lib/content/tool-seo";

// Native disclosures keep instructions and schema answers available without JavaScript.
export function ToolSeoContent({ platform }: { platform: ToolId }) {
  const seo = TOOL_SEO[platform];
  return (
    <div className="shell grid gap-7 border-t border-[var(--line)] py-8 lg:grid-cols-2 lg:gap-14">
      <section id="how" className="min-w-0 scroll-mt-5">
        <h2 className="mb-4 text-xl font-semibold tracking-tight">{seo.heading}</h2>
        <ol className="divide-y divide-[var(--line)]">
          {seo.steps.map((step, index) => (
            <li key={step.title} className="flex items-baseline gap-3">
              <span className="text-sm tabular-nums text-[var(--accent-text)]">{String(index + 1).padStart(2, "0")}</span>
              <details className="min-w-0 flex-1">
                <summary className="cursor-pointer py-3 text-sm font-medium">{step.title}</summary>
                <p className="pb-4 text-sm leading-relaxed text-[var(--text-2)]">{step.body}</p>
              </details>
            </li>
          ))}
        </ol>
        {seo.example && (
          <details className="border-t border-[var(--line)]">
            <summary className="cursor-pointer py-3 text-sm font-medium">Example from {seo.example.date}</summary>
            <p className="text-sm text-[var(--text-2)]">{seo.example.observed}</p>
            <a className="inline-block py-2 text-sm underline" href={seo.example.url} target="_blank" rel="noopener noreferrer">{seo.example.label}</a>
          </details>
        )}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--accent-text)]">
          {seo.links.map(link => <Link key={link.href} href={link.href} className="hover:underline">{link.anchor}</Link>)}
        </div>
      </section>
      <section id="faq" className="min-w-0 scroll-mt-5">
        <h2 className="mb-4 text-xl font-semibold tracking-tight">Common questions</h2>
        <div className="divide-y divide-[var(--line)]">
          {seo.faqs.map(item => (
            <details key={item.question}>
              <summary className="cursor-pointer py-3 text-sm font-medium">{item.question}</summary>
              <p className="pb-4 text-sm leading-relaxed text-[var(--text-2)]">{item.answer}</p>
            </details>
          ))}
        </div>
        <Link href="/contact" className="mt-3 inline-block text-sm text-[var(--accent-text)] hover:underline">Contact support</Link>
      </section>
    </div>
  );
}
