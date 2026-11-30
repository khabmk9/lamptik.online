import { cn } from "@/lib/cn";

/**
 * Seamless marquee band. The list is rendered twice and translated by exactly
 * 50%, so the loop has no gap; the mask fades both ends into the canvas. It is
 * `aria-hidden` because it only repeats claims already stated in the hero —
 * a screen reader should not hear the same list twice.
 *
 * CSS pauses the animation on hover and removes it under reduced motion
 * (`app/globals.css`).
 */
export function Marquee({ items, className }: { items: string[]; className?: string }) {
  const row = (ariaHidden: boolean) => (
    <ul
      aria-hidden={ariaHidden || undefined}
      className="flex shrink-0 items-center"
    >
      {items.map((item) => (
        <li
          key={`${ariaHidden ? "b" : "a"}-${item}`}
          className="flex items-center gap-8 whitespace-nowrap pr-8 text-sm font-medium tracking-wide text-[var(--text-2)]"
        >
          <span aria-hidden="true" className="size-1 rounded-full bg-[var(--accent)]" />
          {item}
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className={cn(
        "marquee-mask relative overflow-hidden border-y border-[var(--line)] py-3.5",
        className,
      )}
    >
      <div className="marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
