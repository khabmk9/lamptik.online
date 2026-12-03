"use client";

import { useEffect, useRef, useState } from "react";

import { Glyph } from "@/components/glyph";
import {
  AD_FORMATS,
  ADSTERRA_LEADERBOARD,
  adAspect,
  smartlinkUrl,
  type AdFormatId,
} from "@/lib/monetization";
import { notePartnerClick } from "@/lib/smartlink";

/**
 * Visual partner placements — Adsterra display banners, in flow.
 *
 * Each tagged placement reserves its own creative — the account's 300×250
 * rectangle, or the desktop-only 728×90 leaderboard below the tool — in a
 * box pinned to that ratio at every width, and the
 * Adsterra loader runs inside `app/ad-frame`, a same-origin page framed in that
 * box after the page has painted. The framed page has to be a real URL:
 * Adsterra answers a request with no referer (an about:blank frame) with an
 * empty script, so such a box only ever showed the fallback card.
 * The house partner card stays underneath as the fallback: it is the whole
 * unit while the script is loading or if an ad-blocker blocks it, and it is
 * replaced by the creative once one paints. Three rules keep that honest:
 *
 *   - every unit says "Sponsored · Ad" at 12px, and the card anchor
 *     carries `rel="sponsored nofollow noopener noreferrer"`;
 *   - the card never claims to be this site's download. A click opens the
 *     Adsterra Direct Smartlink in a new tab; no file exists behind it;
 *   - the whole frame is the anchor, so a tap anywhere on the "player"
 *     opens the partner page. The cooldown in `lib/smartlink.ts` never
 *     applies here: an explicit click on a labelled partner unit is not an
 *     automatic trigger.
 *
 * The loader is never mounted in our own document: `adHostRef` holds a frame
 * pointed at `/ad-frame`, and the loader runs in that page's document — never
 * at document level, never from a layout `<Script>`, never on page load. The
 * box keeps
 * `--ad-ratio` / `--ad-ratio-mobile` so `app/globals.css` pins it before
 * paint (0 CLS), and `npm run check:ads` measures the rendered box against
 * it. The sticky bar is a 320×50-class bar and is deliberately not tagged
 * as a display slot — the audit measures display units, and a fixed bar
 * cannot honour the rectangle pin.
 */
export type VisualAdVariant =
  | "under-tool"
  | "under-tool-desktop"
  | "in-content"
  | "in-article"
  | "sticky-bottom"
  | "result";

const COPY = {
  "under-tool": {
    eyebrow: "Sponsored · Ad",
    headline: "Fast stream partner",
    body: "Same public link, a partner player with its own queue — opens in a new tab.",
    cta: "Watch / Open Fast Stream Partner",
  },
  "under-tool-desktop": {
    eyebrow: "Sponsored · Ad",
    headline: "Fast stream partner",
    body: "Same public link, a partner player with its own queue — opens in a new tab.",
    cta: "Watch / Open Fast Stream Partner",
  },
  "in-article": {
    eyebrow: "Sponsored · Ad",
    headline: "One partner player for the same link",
    body: "The partner tool runs its own queue on the link this guide is about.",
    cta: "Open partner player",
  },
  "in-content": {
    eyebrow: "Sponsored · Ad",
    headline: "One server is never enough",
    body: "The partner tool runs its own pipeline: separate queue, separate player, same link.",
    cta: "Open partner player",
  },
  "sticky-bottom": {
    eyebrow: "Sponsored · Ad",
    headline: "Partner stream server",
    body: "One tap, new tab.",
    cta: "Open now",
  },
  result: {
    eyebrow: "Sponsored · Ad",
    headline: "Watch it on the partner player",
    body: "Your file above is already downloading. This opens a partner stream for the same link.",
    cta: "Watch / Open Partner",
  },
} as const;

/**
 * Reserved format for a tagged placement.
 *
 * Every in-flow unit reserves a real creative's ratio on its box root, so the
 * page cannot be shifted when the ad paints. The account's display zone is a
 * 300×250 rectangle; the desktop leaderboard is a second zone (728×90), so it
 * reserves its own ratio instead of stretching the rectangle. The sticky bar
 * is not a display slot and reserves nothing.
 */
function formatFor(variant: VisualAdVariant): AdFormatId {
  return variant === "under-tool-desktop" ? "leaderboard" : "rectangle";
}

/** Four bars that read as a live stream, not a static icon. */
function StreamBars({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`flex items-end gap-[3px] ${className}`}>
      {[10, 16, 7, 13].map((height, index) => (
        <span
          key={height + index}
          className="w-[3px] rounded-full bg-[var(--accent-text)]/80 animate-pulse"
          style={{ height, animationDelay: `${index * 180}ms`, animationDuration: "1200ms" }}
        />
      ))}
    </span>
  );
}

export function VisualAdSlot({
  variant,
  className = "",
}: {
  variant: VisualAdVariant;
  className?: string;
}) {
  const copy = COPY[variant];
  const format = formatFor(variant);
  /** True while the viewport is wide enough to paint the desktop placement. */
  const [desktop, setDesktop] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [guardVisible, setGuardVisible] = useState(true);
  /** True once Adsterra's creative exists in the reserved box. */
  const [filled, setFilled] = useState(false);
  const adHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (variant !== "under-tool-desktop") return;
    const query = window.matchMedia("(min-width: 1024px)");
    const sync = () => setDesktop(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [variant]);

  useEffect(() => {
    if (variant === "sticky-bottom") return;
    // A frame that is `display: none` still fetches the loader, so the
    // desktop placement mounts nothing on a phone, where its box is hidden.
    if (variant === "under-tool-desktop" && !desktop) return;
    const host = adHostRef.current;
    if (!host) return;
    setFilled(false);

    // Adsterra's loader is an invoke script: it reads `atOptions` from the
    // window of the document it runs in, then writes the 300×250 creative
    // into that same document. It also answers by referer — measured
    // 2026-12-03, the same loader URL returned the full 50 KB script to a
    // request carrying this site's URL and a zero-byte body to a request
    // without one, which is what a document with no URL (an about:blank
    // frame) sends. An empty script is why the reserved box only ever showed
    // the fallback card.
    //
    // So the frame points at `/ad-frame`: a same-origin page of ours that
    // carries `atOptions` and the loader inline, parsed as a document. The
    // loader sees a lamptik.online referer and writes its creative there.
    const frame = document.createElement("iframe");
    frame.title = "Sponsored advertisement";
    frame.setAttribute("scrolling", "no");
    frame.setAttribute("frameborder", "0");
    frame.style.border = "0";
    frame.style.display = "block";
    frame.style.width = "100%";
    frame.style.height = "100%";
    frame.style.background = "transparent";
    host.appendChild(frame);

    // The box is "filled" only when a creative exists in the frame: until
    // then (or when an ad-blocker stops the loader) the house card is the
    // unit and stays tappable. The creative is written while `/ad-frame`
    // parses, so it can already be there when `load` fires.
    let observer: MutationObserver | null = null;

    const lookForCreative = () => {
      const frameDoc = frame.contentDocument;
      if (frameDoc?.querySelector("iframe, img, ins")) setFilled(true);
    };

    const onLoad = () => {
      const frameDoc = frame.contentDocument;
      if (!frameDoc) return;
      observer?.disconnect();
      observer = new MutationObserver(lookForCreative);
      observer.observe(frameDoc, { childList: true, subtree: true });
      lookForCreative();
    };

    frame.addEventListener("load", onLoad);
    frame.src =
      format === "leaderboard" ? "/ad-frame?unit=leaderboard" : "/ad-frame";

    return () => {
      frame.removeEventListener("load", onLoad);
      observer?.disconnect();
      // StrictMode's dev double-mount must not leave two creatives in one
      // box; production mounts once. Removing the frame tears the loader's
      // own document and timers down with it.
      host.replaceChildren();
    };
  }, [desktop, format, variant]);

  useEffect(() => {
    if (variant !== "sticky-bottom") return;
    try {
      if (window.sessionStorage.getItem("lamptik:sticky-ad:v1") === "hidden") {
        setDismissed(true);
      }
    } catch {
      // Storage blocked: show the bar; the × still works for this pageview.
    }

    // A bottom bar must never sit over the tool. While any ad-guard region
    // (tool or result panel) is on screen the bar stays out of the way; it
    // appears once the visitor has scrolled into the reading part of the page.
    const guards = Array.from(document.querySelectorAll("[data-ad-guard]"));
    if (!guards.length) {
      setGuardVisible(false);
      return;
    }
    const visible = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target);
          else visible.delete(entry.target);
        }
        setGuardVisible(visible.size > 0);
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0 },
    );
    for (const guard of guards) observer.observe(guard);
    return () => observer.disconnect();
  }, [variant]);

  if (!smartlinkUrl) return null;
  // A leaderboard needs its own zone key: until that zone exists, the
  // placement returns null and reserves nothing rather than framing a size
  // the account cannot fill.
  if (format === "leaderboard" && !ADSTERRA_LEADERBOARD.key) return null;
  if (variant === "sticky-bottom" && (dismissed || guardVisible)) return null;

  // No preventDefault anywhere: the anchor opens the tab. Recording the
  // click only stamps the automatic-trigger budget and can never cancel it.
  const onPartnerClick = () => notePartnerClick(smartlinkUrl);

  const dismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem("lamptik:sticky-ad:v1", "hidden");
    } catch {
      // Ignore: dismissal still applies to this render.
    }
  };

  if (variant === "sticky-bottom") {
    return (
      <div
        role="complementary"
        aria-label="Sponsored partner"
        className="fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(8px+env(safe-area-inset-bottom))] sm:px-4"
        data-ad-unit="sticky-bottom"
        data-ad-format="320×50"
      >
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 rounded-xl border border-white/15 bg-[var(--glass-bg)] px-3 shadow-[0_10px_40px_rgba(0,0,0,0.35),0_0_35px_-18px_var(--glow-cyan)] backdrop-blur-2xl">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <Glyph name="arrow-up-right" className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-3)]">
              {copy.eyebrow}
            </p>
            <p className="truncate text-sm font-medium text-[var(--text)]">{copy.headline}</p>
          </div>
          <a
            href={smartlinkUrl}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer"
            onClick={onPartnerClick}
            className="btn btn-primary h-9 shrink-0 px-3 text-xs font-semibold"
          >
            {copy.cta}
          </a>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close sponsored bar"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  const videoFrame = variant === "under-tool" || variant === "result";
  return (
    <div
      data-ad-slot={variant}
      data-ad-reserve={variant}
      data-ad-unit={variant}
      data-ad-state={filled ? "filled" : "pending"}
      data-ad-format={AD_FORMATS[format].label}
      style={
        {
          "--ad-ratio": adAspect(format),
          "--ad-ratio-mobile": adAspect(format),
        } as React.CSSProperties
      }
      className={`ad-reserve relative mx-auto w-full overflow-hidden rounded-xl border border-white/15 bg-white/[0.03] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_0_35px_-20px_var(--glow-cyan)] backdrop-blur-2xl ${
        format === "leaderboard" ? "hidden max-w-[728px] lg:block" : "max-w-[300px]"
      } ${className}`}
      aria-label="Sponsored partner"
    >
      {/* Adsterra's 300×250 creative mounts here. It stays
          `pointer-events-none` (and empty) until a creative exists, so the
          fallback card below is the control that answers a tap; once the
          creative paints it is hidden and this layer takes the tap. */}
      <div
        ref={adHostRef}
        className={`absolute inset-0 z-10 flex items-center justify-center overflow-hidden ${
          filled ? "pointer-events-auto" : "pointer-events-none"
        }`}
      />

      {!filled ? (
        <a
          href={smartlinkUrl}
          target="_blank"
          rel="sponsored nofollow noopener noreferrer"
          onClick={onPartnerClick}
          className="group absolute inset-0 z-0 flex flex-row items-center justify-center gap-2 p-2 text-left sm:gap-3 sm:p-3"
        >
          {videoFrame ? (
            <>
              {/* Poster: a dim two-tone gradient so the white play glyph
                  reads as a video surface in both themes, no image request. */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,var(--accent-soft),transparent_60%),linear-gradient(120deg,rgba(0,0,0,0.28),transparent)]"
              />
              <span className="absolute left-2 top-2 z-10 hidden items-center gap-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-xs font-medium text-white/90 sm:flex">
                <span className="size-1.5 animate-pulse rounded-full bg-red-500" />
                Ad · 0:05
              </span>
              {/* Scrubber along the bottom edge: the one cue that says
                  "video". */}
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 z-10 h-[3px] bg-white/15">
                <span className="block h-full w-2/3 animate-pulse bg-[var(--accent)]" />
              </span>

              <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full border border-white/25 bg-black/45 text-white shadow-lg sm:size-11">
                <span
                  className="absolute inset-0 hidden animate-ping rounded-full bg-white/10 sm:block"
                  style={{ animationDuration: "2600ms" }}
                />
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="relative ml-0.5 size-4 fill-current sm:size-5"
                >
                  <path d="M8 5.5v13l11-6.5-11-6.5Z" />
                </svg>
              </span>

              <span className="relative z-10 min-w-0 flex-1">
                <span className="hidden items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-3)] sm:flex">
                  {copy.eyebrow}
                  <StreamBars />
                </span>
                <span className="block truncate text-sm font-semibold leading-snug text-[var(--text)] sm:mt-0.5 sm:whitespace-normal sm:text-base">
                  {copy.headline}
                </span>
              </span>

              <span className="btn btn-primary relative z-10 h-8 shrink-0 gap-1.5 rounded-full px-2.5 text-xs font-semibold sm:h-9 sm:px-3">
                <Glyph name="arrow-up-right" className="size-3.5" />
                <span className="sr-only">{copy.cta}</span>
              </span>
            </>
          ) : (
            <>
              {/* In-content: a compact promo card. */}
              <span className="hidden shrink-0 items-center gap-1.5 sm:flex">
                <span className="grid size-8 place-items-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 fill-current">
                    <path d="M8 5.5v13l11-6.5-11-6.5Z" />
                  </svg>
                </span>
                <span className="grid size-8 place-items-center rounded-lg border border-[var(--glass-border)] text-[var(--accent-text)]">
                  <Glyph name="arrow-up-right" className="size-4" />
                </span>
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-3)]">
                    {copy.eyebrow}
                  </span>
                  <StreamBars />
                </span>
                <span className="mt-0.5 block text-sm font-semibold leading-snug text-[var(--text)]">
                  {copy.headline}
                </span>
              </span>

              <span className="btn btn-primary h-8 shrink-0 gap-1.5 rounded-full px-2.5 text-xs font-semibold">
                <Glyph name="arrow-up-right" className="size-3.5" />
                <span className="sr-only">{copy.cta}</span>
              </span>
            </>
          )}
        </a>
      ) : null}
    </div>
  );
}
