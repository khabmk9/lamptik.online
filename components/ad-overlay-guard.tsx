"use client";

import { useEffect } from "react";

/**
 * Ad-overlay guard — the Social Bar is allowed as its own strip, never as a
 * viewport layer.
 *
 * The permission this site gives the Social Bar is narrow: its own fixed
 * strip (it paints at the top edge of a phone). What froze taps and scrolls on mobile
 * (the removed Monetag Vignette) was a different shape: `position: fixed;
 * inset: 0` with the page underneath still accepting pointer events, so a
 * creative that never rendered left an invisible layer swallowing every
 * gesture. A network can paint that shape at any time — including from the
 * Social Bar's own script — so the rule is enforced per document here
 * instead of being trusted to prose.
 *
 * A layer is: `position: fixed`, covering at least 90% of the viewport in
 * both directions, that accepts pointer events. A wrapper that passes taps
 * through (`pointer-events: none`) is exempt: the site's own ambient
 * backdrop is exactly that, and so is a network's container-plus-strip
 * pattern, whose strip stays interactive while the wrapper does not catch
 * taps. A strip of strip height fails the height test, so the Social Bar's
 * real unit survives.
 *
 * Neutralised, never removed: removing a node a network script owns makes
 * it paint another, which turns a hung creative into a loop. `display: none`
 * and `pointer-events: none` (both `!important`) leave the node in the DOM
 * with no visible area and no tap target.
 *
 * Cost: one `MutationObserver` on `body` (childList + subtree, batched per
 * frame so a page's own render costs one sweep), plus a 2s rescan of `body`'s
 * children, paused while the tab is hidden. The rescan exists because a
 * wrapper can be appended empty and sized later.
 */
const LAYER_COVERAGE = 0.9;

/** The layer this node is, or `null` when it is a legitimate strip. */
function bannedLayer(element: Element): HTMLElement | null {
  if (!(element instanceof HTMLElement)) return null;
  if (element.hasAttribute("data-ad-layer-killed")) return null;

  const style = window.getComputedStyle(element);
  if (style.position !== "fixed" || style.pointerEvents === "none") return null;
  if (style.display === "none" || style.visibility === "hidden") return null;

  const rect = element.getBoundingClientRect();
  const covers =
    rect.width >= window.innerWidth * LAYER_COVERAGE &&
    rect.height >= window.innerHeight * LAYER_COVERAGE;
  return covers ? element : null;
}

function sweep(elements: Iterable<Element>) {
  for (const element of elements) {
    const layer = bannedLayer(element);
    if (!layer) continue;
    layer.style.setProperty("display", "none", "important");
    layer.style.setProperty("pointer-events", "none", "important");
    layer.setAttribute("data-ad-layer-killed", "");
  }
}

function sweepBody() {
  const htmlChildren = Array.from(document.documentElement.children).filter(
    (el) => el !== document.head && el !== document.body,
  );
  sweep([...htmlChildren, ...Array.from(document.body.children)]);
}

export function AdOverlayGuard() {
  useEffect(() => {
    // A script that ran before hydration may already have painted one.
    sweepBody();

    const pending = new Set<Element>();
    let queued = false;

    const flush = () => {
      queued = false;
      const batch = Array.from(pending);
      pending.clear();
      sweep(batch);
    };

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          pending.add(node);
          for (const child of Array.from(node.children)) pending.add(child);
        }
      }
      if (!pending.size || queued) return;
      queued = true;
      window.setTimeout(flush, 120);
    });
    observer.observe(document.documentElement, { childList: true });
    observer.observe(document.body, { childList: true, subtree: true });

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") sweepBody();
    }, 2000);

    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
