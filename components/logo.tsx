import Link from "next/link";
import { Zap } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * Brand mark: one molten gradient tile (cyan → violet) with a white bolt
 * inside, next to a tight wordmark and a one-line descriptor. The tile is the
 * only saturated solid shape in the header, which is what makes it read as a
 * logo instead of a button.
 */
export function Logo({
  className,
  href = "/",
  homeLabel = "LAMP TIK — home",
}: {
  className?: string;
  href?: string;
  homeLabel?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={homeLabel}
      className={cn("group inline-flex shrink-0 items-center gap-2.5", className)}
    >
      <span
        aria-hidden="true"
        className="relative grid size-9 place-items-center rounded-lg bg-[image:var(--grad-site)] text-white shadow-[0_8px_24px_-8px_var(--glow-cyan),inset_0_1px_0_0_rgba(255,255,255,0.4)] ring-1 ring-white/20 transition-transform duration-200 group-hover:-rotate-3 group-active:scale-95"
      >
        <Zap className="h-[18px] w-[18px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]" fill="currentColor" strokeWidth={0} />
        <span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-white shadow-[0_0_8px_1px_rgba(255,255,255,0.7)]" />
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
