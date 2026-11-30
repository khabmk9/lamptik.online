"use client";

import { Fragment, useEffect, useMemo, useRef } from "react";

import { cn } from "@/lib/cn";

interface TaglineRevealProps {
  /** One or two sentences. Split into words; every word is observed alone. */
  text: string;
  className?: string;
}

/**
 * The one place on the page that addresses the visitor in large type.
 *
 * Every word starts dim and rises to full ink as it crosses the middle band
 * of the viewport — one word at a time, in reading order, not the block
 * flipping at once. Each word owns a small IntersectionObserver with a
 * `-45%` top and bottom margin, so the trigger line is the middle of the
 * screen; the observer disconnects the moment a word lights up.
 *
 * Words are inline blocks separated by real spaces, so the line still breaks
 * normally at every word boundary. The text is in one paragraph, selectable
 * and searchable, and `prefers-reduced-motion` renders it fully lit.
 */
export function TaglineReveal({ text, className }: TaglineRevealProps) {
  const rootRef = useRef<HTMLParagraphElement | null>(null);
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-word]"));
    if (!nodes.length) return;

    if (typeof IntersectionObserver === "undefined") {
      nodes.forEach((node) => node.setAttribute("data-on", "true"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-on", "true");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return (
    <p ref={rootRef} className={cn("display-1 text-[var(--text)]", className)}>
      {words.map((word, index) => (
        <Fragment key={`${word}-${index}`}>
          <span className="tag-word" data-word>
            {word}
          </span>
          {index < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </p>
  );
}
