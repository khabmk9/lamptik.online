"use client";

import { useCallback, useRef, type ReactNode } from "react";

/**
 * Delegated pointer glow.
 *
 * One `pointermove` listener on the grid writes `--mx` / `--my` on whichever
 * `.bento-card` the pointer is over, and the wash itself is a CSS radial
 * gradient keyed to those two custom properties — no per-card listeners, no
 * React state, no re-render. Writes are collapsed into one animation frame, so
 * a fast pointer produces at most one style write per frame.
 *
 * Coarse pointers (touch) never fire this; `pointerdown` on a phone is a tap,
 * not a hover, so nothing is attached there.
 */
export function SpotlightArea({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const frame = useRef<number | null>(null);
  const pending = useRef<{ node: HTMLElement; x: number; y: number } | null>(null);

  const flush = useCallback(() => {
    frame.current = null;
    const next = pending.current;
    if (!next) return;
    next.node.style.setProperty("--mx", `${next.x}px`);
    next.node.style.setProperty("--my", `${next.y}px`);
  }, []);

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== "mouse") return;
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        ".bento-card",
      );
      if (!target) return;
      const rect = target.getBoundingClientRect();
      pending.current = {
        node: target,
        x: Math.round(event.clientX - rect.left),
        y: Math.round(event.clientY - rect.top),
      };
      if (frame.current === null) {
        frame.current = window.requestAnimationFrame(flush);
      }
    },
    [flush],
  );

  return (
    <div className={className} onPointerMove={onPointerMove}>
      {children}
    </div>
  );
}
