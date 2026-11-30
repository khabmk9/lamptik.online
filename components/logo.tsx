import Link from "next/link";
import { Zap } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * Brand mark: a bone tile with an ink bolt, next to a tight wordmark and a
 * one-line descriptor. No gradient, no glow — the tile is the only solid
 * shape in the header, which is what makes it read as a logo instead of a
 * button.
 */
export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      aria-label="LAMP TIK — home"
      className={cn("group inline-flex shrink-0 items-center gap-2.5", className)}
    >
      <span
        aria-hidden="true"
        className="relative grid size-9 place-items-center rounded-lg bg-[var(--text)] text-[var(--bg)] transition-transform duration-200 group-hover:-rotate-3 group-active:scale-95"
      >
        <Zap className="h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} />
        <span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-[var(--accent)]" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-base font-semibold tracking-tightest">
          LAMP<span className="ml-1 text-[var(--text-2)]">TIK</span>
        </span>
        <span className="mt-1 hidden text-xs font-medium tracking-[0.16em] text-[var(--text-3)] sm:block">
          VIDEO DOWNLOADER
        </span>
      </span>
    </Link>
  );
}
