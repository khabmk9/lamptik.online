/**
 * Fixed ad-strip measurement shared by the site header and the consent bar.
 *
 * Adsterra's Social Bar appends its own fixed elements to the document and
 * decides where they paint. A live check on 2026-12-24 measured a 150×170
 * widget as well as the taller 351×150 / 527×150 strip, so the old width
 * threshold (160 px) and the direct-children-only scan missed the narrow unit
 * on phones and desktops. This helper walks the whole document (including
 * shadow roots), tracks fixed ancestors so absolute children of a fixed
 * wrapper are covered, and ignores our own chrome through the
 * `data-lamptik-strip-ignore` marker.
 *
 * It only measures; it never removes or neutralises a network node. The
 * overlay guard owns the viewport-layer rule.
 */

export type StripEdge = "top" | "bottom";

const IGNORE_SELECTOR = "[data-lamptik-strip-ignore]";

function looksVisible(style: CSSStyleDeclaration): boolean {
  if (style.display === "none" || style.visibility === "hidden") return false;
  const opacity = Number(style.opacity);
  return !Number.isFinite(opacity) || opacity > 0.05;
}

function collectFixed(
  parent: ParentNode,
  inheritedFixed: boolean,
  out: HTMLElement[],
  depth: number,
): void {
  if (depth > 8) return;
  for (const child of Array.from(parent.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.getAttribute("aria-hidden") === "true") continue;
    if (child.matches(IGNORE_SELECTOR) || child.closest(IGNORE_SELECTOR)) continue;
    const tag = child.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "LINK" || tag === "META") continue;
    const style = getComputedStyle(child);
    const fixed = inheritedFixed || style.position === "fixed";
    if (fixed && looksVisible(style)) out.push(child);
    collectFixed(child, fixed, out, depth + 1);
    if (child.shadowRoot) collectFixed(child.shadowRoot, fixed, out, depth + 1);
  }
}

/**
 * Pixels the header or consent bar must keep clear of a network strip.
 * Returns 0 when no strip is present. A full-viewport layer is ignored here
 * (it is the overlay guard's job) so this can never reserve a whole screen.
 */
export function stripClearance(edge: StripEdge): number {
  if (typeof window === "undefined") return 0;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!vw || !vh) return 0;

  const candidates: HTMLElement[] = [];
  collectFixed(document.documentElement, false, candidates, 0);

  let clearance = 0;
  for (const el of candidates) {
    const box = el.getBoundingClientRect();
    if (box.width < 100 || box.height < 32) continue;
    if (box.width * box.height > vw * vh * 0.6) continue;
    if (edge === "top") {
      if (box.top > 32 || box.top < -8) continue;
      if (box.bottom > vh * 0.65) continue;
      clearance = Math.max(clearance, Math.round(box.bottom) + 8);
    } else {
      if (box.bottom < vh - 32) continue;
      if (box.top < vh * 0.35) continue;
      clearance = Math.max(clearance, Math.round(vh - box.top) + 8);
    }
  }
  return clearance;
}
