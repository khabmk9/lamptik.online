"use client";

import { useEffect, useRef, useState } from "react";

import { Glyph } from "@/components/glyph";
import {
  AD_FORMATS,
  ADSTERRA_BANNER,
  adAspect,
  smartlinkUrl,
  type AdFormatId,
} from "@/lib/monetization";
import { notePartnerClick } from "@/lib/smartlink";

/**
 * Visual partner placements — one Adsterra 300×250, in flow.
 *
 * Every tagged placement reserves the network's only display format (a
 * 300×250 rectangle) in a box pinned to that ratio at every width, and the
 * Adsterra loader runs inside a same-origin frame created in that box after
 * the page has painted.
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
 * The loader is never mounted in our own document: `adHostRef` holds a
 * same-origin about:blank frame and the loader is appended to that frame's
 * document — never at document level, never from a layout `<Script>`, never
 * on page load. The box keeps
 * `--ad-ratio` / `--ad-ratio-mobile` so `app/globals.css` pins it before
 * paint (0 CLS), and `npm run check:ads` measures the rendered box against
 * it. The sticky bar is a 320×50-class bar and is deliberately not tagged
 * as a display slot — the audit measures display units, and a fixed bar
 * cannot honour the rectangle pin.
 */
export type VisualAdVariant = "under-tool" | "in-content" | "sticky-bottom" | "result";

const COPY = {
  "under-tool": {
    eyebrow: "Sponsored · Ad",
    headline: "Fast stream partner",
    body: "Same public link, a partner player with its own queue — opens in a new tab.",
    cta: "Watch / Open Fast Stream Partner",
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
 * Reserved format for each tagged placement. There is one display format on
 * the account (a 300×250 rectangle), so every in-flow unit reserves it and
 * publishes the same ratio on the box root. The sticky bar is not a display
 * slot and reserves nothing.
 */
const FORMAT = "rectangle" satisfies AdFormatId;

/**
 * Adsterra's iframe loader reads `window.atOptions` when it runs, so the
 * shape is declared once here instead of casting at the call site.
 */
declare global {
  interface Window {
    atOptions?: {
      key: string;
      format: string;
      height: number;
      width: number;
      params: Record<string, unknown>;
    };
  }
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
  const [dismissed, setDismissed] = useState(false);
  const [guardVisible, setGuardVisible] = useState(true);
  /** True once Adsterra's creative exists in the reserved box. */
  const [filled, setFilled] = useState(false);
  const adHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (variant === "sticky-bottom") return;
    const host = adHostRef.current;
    if (!host) return;
    setFilled(false);

    // Adsterra's loader is an invoke script: it reads `atOptions` from the
    // window of the document it runs in, then writes the 300×250 creative
    // into that same document. Appending it straight into our page is what
    // left the reserved box on its fallback card — in a document that has
    // already been parsed the loader's own write does not reliably mount the
    // creative.
    //
    // So the loader gets a document it owns: a same-origin about:blank
    // frame, created here and sized exactly like the reserved box.
    // `atOptions` is attached to that frame's window and the loader
    // `<script>` is appended to that frame's document — everything the
    // network's panel prints, attached directly to the frame's own document
    // object, and nothing in our document.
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

    const frameWindow = frame.contentWindow;
    const frameDoc = frame.contentDocument;
    if (!frameWindow || !frameDoc) {
      // about:blank is same-origin, so this is a document that refused the
      // frame; the house card stays the unit.
      frame.remove();
      return;
    }

    // Flush, transparent, no scrollbars: the creative sits exactly in the
    // reserved box instead of inset by the frame document's body margin.
    frameDoc.documentElement.style.cssText =
      "margin:0;padding:0;overflow:hidden;background:transparent";
    if (frameDoc.body) {
      frameDoc.body.style.cssText =
        "margin:0;padding:0;overflow:hidden;background:transparent";
    }

    // The whole configuration the network's panel prints, on the window the
    // loader reads it from.
    frameWindow.atOptions = {
      key: ADSTERRA_BANNER.key,
      format: "iframe",
      height: ADSTERRA_BANNER.height,
      width: ADSTERRA_BANNER.width,
      params: {},
    };

    // The box is "filled" only when a creative exists in the frame: until
    // then (or when an ad-blocker stops the loader) the house card is the
    // unit and stays tappable. Watching the frame's document is the only
    // honest signal — the loader does not call back into our code, and our
    // own wrapper frame is not itself a creative.
    const observer = new MutationObserver(() => {
      if (frameDoc.querySelector("iframe, img, ins, a[href], div")) setFilled(true);
    });
    observer.observe(frameDoc, { childList: true, subtree: true });

    const script = frameDoc.createElement("script");
    script.type = "text/javascript";
    script.async = true;
    // Adsterra's own attribute: Cloudflare's email/JS rewriting must not
    // touch this request.
    script.setAttribute("data-cfasync", "false");
    script.src = ADSTERRA_BANNER.loader;
    (frameDoc.body ?? frameDoc.head ?? frameDoc.documentElement).appendChild(
      script,
    );

    return () => {
      observer.disconnect();
      // StrictMode's dev double-mount must not leave two creatives in one
      // box; production mounts once. Removing the frame tears the loader's
      // own document and timers down with it.
      host.replaceChildren();
    };
  }, [variant]);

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
      data-ad-format={AD_FORMATS[FORMAT].label}
      style={
        {
          "--ad-ratio": adAspect(FORMAT),
          "--ad-ratio-mobile": adAspect(FORMAT),
        } as React.CSSProperties
      }
      className={`ad-reserve relative mx-auto w-full max-w-[300px] overflow-hidden rounded-xl border border-white/15 bg-white/[0.03] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_0_35px_-20px_var(--glow-cyan)] backdrop-blur-2xl ${className}`}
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
