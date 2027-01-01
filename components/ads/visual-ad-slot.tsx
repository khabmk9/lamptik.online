"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Glyph } from "@/components/glyph";
import type { LocaleCode } from "@/lib/i18n/types";
import { allowAds, CONSENT_EVENT, readConsent } from "@/components/consent-mode";
import { adExperimentEnabled, isStagingHost, type AdExperiment } from "@/lib/ad-experiments";
import { trackEvent } from "@/lib/analytics";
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
 * rectangle, or the desktop-only 728×90 leaderboard in the page — in a
 * box pinned to that ratio at every width, and the
 * Adsterra loader runs inside `app/ad-frame`, a same-origin page framed in that
 * box after the page has painted. The framed page has to be a real URL: an
 * about:blank frame has no referer and only ever showed the fallback card.
 * The house partner card stays underneath as the fallback: it is the whole
 * unit while the script is loading or if an ad-blocker blocks it, and it is
 * replaced by the creative once one paints. Three rules keep that honest:
 *
 *   - every unit says "Sponsored · Ad" at 12px, and the card anchor
 *     carries `rel="sponsored nofollow noopener noreferrer"`;
 *   - the card never claims to be this site's download. A click opens the
 *     Adsterra Direct Smartlink in a new tab; no file exists behind it;
 *   - only the labelled sponsor link is clickable while the slot is empty.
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
  | "footer"
  | "in-content"
  | "in-article"
  | "sticky-bottom"
  | "result";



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
  if (variant === "under-tool-desktop") return "leaderboard";
  return "rectangle";
}

/** Client-side staging gate, matching the ad-experiment hook. */
function useLeaderboardExperiment(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (adExperimentEnabled("leaderboard-reliability" as Exclude<AdExperiment, "off">) && isStagingHost(window.location.hostname)) {
      setEnabled(true);
    }
  }, []);
  return enabled;
}

/** Place outside the narrow tool column so the 728px creative fits. */
export function DesktopLeaderboard() {
  const reliable = useLeaderboardExperiment();
  const [attempt, setAttempt] = useState(0);
  const boxRef = useRef<HTMLDivElement | null>(null);

  // Staging-only reliability experiment: if a visible leaderboard is still
  // pending after 7s, remount its frame once. It never fires offscreen and it
  // never runs in production because the switch + staging-host guard are off.
  useEffect(() => {
    if (!reliable || attempt >= 1) return;
    const timer = window.setTimeout(() => {
      const slot = boxRef.current?.querySelector('[data-ad-slot="under-tool-desktop"]');
      if (!slot || slot.getAttribute("data-ad-state") === "filled") return;
      const rect = slot.getBoundingClientRect();
      if (document.visibilityState !== "visible" || rect.bottom <= 0 || rect.top >= window.innerHeight) return;
      setAttempt(1);
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [reliable, attempt]);

  if (!ADSTERRA_LEADERBOARD.key) return null;
  return (
    <aside className="hidden py-8 lg:block">
      <div ref={boxRef} data-ad-experiment={reliable ? "leaderboard-reliability" : undefined}>
        <VisualAdSlot key={attempt} variant="under-tool-desktop" />
      </div>
    </aside>
  );
}


/** Keep the reading break usable at phone widths too. */
export function ContentBanner() {
  return (
    <>
      <DesktopLeaderboard />
      <aside className="py-8 lg:hidden">
        <VisualAdSlot variant="in-content" />
      </aside>
    </>
  );
}

export function VisualAdSlot({
  variant,
  className = "",
  locale,
}: {
  variant: VisualAdVariant;
  className?: string;
  /** Localized fallback copy; only the Arabic landing passes this today. */
  locale?: LocaleCode;
}) {

  const format = formatFor(variant);
  const fb = locale === "ar"
    ? { sponsored: "شريك مُعلن", tools: "أدوات LampTik", title: "أدوات LampTik", body: "الصوت والصور وتوقيت الترجمة والمزيد" }
    : { sponsored: "Sponsored partner", tools: "LampTik tools", title: "LampTik tools", body: "Audio, frames, subtitle timing and more" };
  /** True when the full creative fits inside the reserved box. */
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const check = () => setAllowed(allowAds());
    check();
    window.addEventListener(CONSENT_EVENT, check);
    return () => window.removeEventListener(CONSENT_EVENT, check);
  }, []);
  const [fits, setFits] = useState<boolean | null>(null);
  const [expired, setExpired] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [guardVisible, setGuardVisible] = useState(true);
  /** True once Adsterra's creative exists in the reserved box. */
  const [filled, setFilled] = useState(false);
  /** Whether the creative we found is a confirmed render or only an
   *  unverified cross-origin frame. Never report the latter as a fill. */
  const [creativeStatus, setCreativeStatus] = useState<"none" | "confirmed" | "unverified">("none");
  /** Coarse lifecycle stage for diagnostics (eligible → requested → mounted → loaded → creative/timeout → visible). */
  const [stage, setStage] = useState<"idle" | "eligible" | "requested" | "mounted" | "loaded" | "confirmed" | "unverified" | "timeout" | "visible">("idle");
  const adHostRef = useRef<HTMLDivElement | null>(null);
  const reported = useRef(false);
  const creativeRef = useRef<"none" | "confirmed" | "unverified">("none");

  // Measure the slot, not a billable impression inside the network frame.
  // Only a confirmed creative counts as visible: an unverified cross-origin
  // frame may paint, but it must never emit ad_slot_visible.
  useEffect(() => {
    const host = adHostRef.current;
    if (!host || creativeStatus !== "confirmed" || reported.current || !window.IntersectionObserver) return;
    let timer: number | undefined;
    let inView = false;
    const update = () => {
      window.clearTimeout(timer);
      if (reported.current || !inView || document.hidden || readConsent() !== "granted") return;
      timer = window.setTimeout(() => {
        if (document.hidden || readConsent() !== "granted") return;
        reported.current = true;
        setStage("visible");
        trackEvent("ad_slot_visible", { placement: variant, format });
      }, 1000);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.5;
      update();
    }, { threshold: 0.5 });
    observer.observe(host);
    document.addEventListener("visibilitychange", update);
    window.addEventListener(CONSENT_EVENT, update);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener(CONSENT_EVENT, update);
    };
  }, [creativeStatus, format, variant]);

  useEffect(() => {
    const host = adHostRef.current;
    if (!host || variant === "sticky-bottom") return;
    // Never request a fixed-size unit inside a hidden or narrower container.
    const measure = () => setFits(host.clientWidth >= (format === "leaderboard" ? 728 : 300));
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [format, variant]);

  useEffect(() => {
    if (variant === "sticky-bottom") return;
    // A frame that is `display: none` still fetches the loader, so the
    // desktop placement mounts nothing on a phone, where its box is hidden.
    if (!fits || !allowed) return;
    const host = adHostRef.current;
    if (!host) return;
    setExpired(false);
    reported.current = false;
    setFilled(false);
    setCreativeStatus("none");
    creativeRef.current = "none";
    setStage("eligible");
    if (readConsent() === "granted") trackEvent("ad_slot_eligible", { placement: variant, format });

    // Adsterra's loader reads `atOptions` from the window of the document it
    // runs in, then writes the creative into that same document. The
    // 2026-12-23 dashboard snippets use `bellnewyork.org/22/<unit-key>` for
    // both banners, but real-browser checks on 2026-12-24 measured the
    // bellnewyork.org banner host resetting the request. `lib/monetization.ts`
    // keeps the working highperformanceformat.com banner default, the
    // verified bellnewyork.org leaderboard default, and the build-time loader
    // overrides.
    //
    // The frame points at `/ad-frame`, a same-origin page carrying `atOptions`
    // and the loader inline so it has a real lamptik.online URL and referer.
    const frame = document.createElement("iframe");
    frame.loading = "lazy";
    frame.title = "Sponsored advertisement";
    frame.setAttribute("scrolling", "no");
    frame.setAttribute("frameborder", "0");
    frame.style.border = "0";
    frame.style.display = "block";
    frame.style.width = "100%";
    frame.style.height = "100%";
    frame.style.background = "transparent";
    // Hidden until a creative actually exists in it. An unfilled frame paints
    // its own white document, which read as a broken white box on the dark
    // page while the house card sat on top of it.
    frame.style.opacity = "0";
    frame.inert = true;
    frame.style.transition = "opacity 180ms ease-out";

    // The box is "filled" only when a creative exists in the frame: until
    // then (or when an ad-blocker stops the loader) the house card is the
    // unit and stays tappable. The creative is written while `/ad-frame`
    // parses, so it can already be there when `load` fires.
    let observer: MutationObserver | null = null;

    let resize: ResizeObserver | undefined;
    let paint: number | undefined;
    let deadline: number | undefined;
    let started = 0;
    let outcome: "filled" | "timeout" | undefined;
    let waitMs = 0;
    let sent = false;
    let lateReported = false;

    // A local rendering signal only. Never transmit publisher keys or URLs.
    // Exactly one `ad_slot_result` per mounted request.
    const report = () => {
      if (!outcome || sent || readConsent() !== "granted") return;
      sent = true;
      trackEvent("ad_slot_result", {
        zone_key: format, slot: variant, outcome, wait_ms: waitMs,
        creative: creativeRef.current,
      });
    };
    const settle = (result: "filled" | "timeout") => {
      if (outcome === "filled" || outcome === result) return;
      // A creative can arrive after the 10s deadline: the observer stays live
      // so the slot still fills visually. It must not send a second
      // `ad_slot_result` for the same request after a timeout was reported;
      // emit the separate `ad_slot_late_fill` diagnostic once instead.
      if (outcome === "timeout") {
        if (result !== "filled") return;
        waitMs = Math.round(performance.now() - started);
        window.clearTimeout(deadline);
        if (!lateReported && readConsent() === "granted") {
          lateReported = true;
          trackEvent("ad_slot_late_fill", {
            placement: variant, format, wait_ms: waitMs,
          });
        }
        return;
      }
      if (result === "timeout") { setExpired(true); setStage("timeout"); }
      outcome = result;
      waitMs = Math.round(performance.now() - started);
      if (result === "filled") window.clearTimeout(deadline);
      report();
    };
    const childDocs = new Set<Document>();
    const mediaEvents = ["load", "error", "loadeddata", "emptied"];
    const stopObserving = () => {
      observer?.disconnect();
      resize?.disconnect();
      for (const doc of childDocs) {
        for (const event of mediaEvents) doc.removeEventListener(event, scheduleCheck, true);
      }
      childDocs.clear();
    };
    const watch = (doc: Document) => {
      if (childDocs.has(doc)) return;
      childDocs.add(doc);
      observer?.observe(doc, { childList: true, subtree: true, attributes: true, characterData: true });
      for (const event of mediaEvents) doc.addEventListener(event, scheduleCheck, true);
    };
    const rendered = (node: Element, doc: Document, minWidth = 100, minHeight = 50) => {
      const box = node.getBoundingClientRect();
      const view = doc.defaultView;
      if (box.width < minWidth || box.height < minHeight || box.right <= 0 || box.bottom <= 0) return false;
      if (view && (box.left >= view.innerWidth || box.top >= view.innerHeight)) return false;
      for (let el: Element | null = node; el; el = el.parentElement) {
        const style = view?.getComputedStyle(el);
        if (style?.visibility === "hidden" || style?.opacity === "0" || style?.display === "none") return false;
      }
      return true;
    };
    const lookForCreative = () => {
      const doc = frame.contentDocument;
      // Distinguish a confirmed creative from an unverified cross-origin frame.
      // A cross-origin iframe with a non-blank URL and visible dimensions is
      // only evidence that something loaded — never proof that a creative
      // rendered. Never report that case as a confirmed fill.
      let hasConfirmed = false;
      let hasUnverified = false;
      const inspect = (root: Document, depth: number) => {
        for (const node of root.querySelectorAll("iframe, img, video, object, embed")) {
          resize?.observe(node);
          if (!rendered(node, root)) continue;
          if (node.tagName === "IFRAME") {
            const child = node as HTMLIFrameElement;
            const nested = child.contentDocument;
            if (nested) {
              // A loader script or a full-size empty wrapper is not an ad.
              const body = nested.body;
              const text = body?.innerText ?? child.srcdoc;
              if (body && text.trim() && (!nested.documentElement || rendered(body, nested, 40, 12))) {
                hasConfirmed = true;
              }
              if (depth < 3 && nested.documentElement) {
                watch(nested);
                inspect(nested, depth + 1);
              }
            } else if (/^(https?:)?\/\//i.test(child.src || child.getAttribute("src")?.trim() || "")) {
              hasUnverified = true;
            }
          } else if (node.tagName === "IMG") {
            const image = node as HTMLImageElement;
            if (image.complete === false || image.naturalHeight <= 1) continue;
            if (image.naturalWidth > 1) hasConfirmed = true;
          } else if (node.tagName === "VIDEO") {
            const video = node as HTMLVideoElement;
            if (video.readyState >= 2 && video.videoWidth > 1 && video.videoHeight > 1) hasConfirmed = true;
          } else if (node.getAttribute("data") || node.getAttribute("src")) {
            hasUnverified = true;
          }
        }
      };
      if (doc) inspect(doc, 0);
      const status: "none" | "confirmed" | "unverified" =
        hasConfirmed ? "confirmed" : hasUnverified ? "unverified" : "none";
      const visible = status !== "none";
      if (!visible && creativeRef.current !== "none") {
        // A confirmed fill cancelled the timeout. Collapse if it disappears.
        setExpired(true);
        setStage("loaded");
      }
      frame.style.opacity = visible ? "1" : "0";
      frame.inert = !visible;
      setFilled(visible);
      setCreativeStatus(status);
      creativeRef.current = status;
      if (status === "confirmed") setStage("confirmed");
      else if (status === "unverified") setStage("unverified");
      // Visual presentation (setFilled) follows `visible`, so an unverified
      // cross-origin frame can still paint. Measurement (settle) follows
      // confirmed delivery only: an unverified frame must never report a fill.
      if (status === "confirmed") settle("filled");
    };

    // Group ad DOM changes into at most one layout read per frame.
    const scheduleCheck = () => {
      if (paint !== undefined) return;
      paint = window.requestAnimationFrame(() => {
        paint = undefined;
        lookForCreative();
      });
    };
    const startDeadline = () => {
      if (deadline === undefined) {
        started = performance.now();
        deadline = window.setTimeout(() => settle("timeout"), 10000);
      }
    };
    // A blocked loader may never fire load. Only start the fallback clock
    // when a lazy unit approaches the viewport or its document has loaded.
    const near = window.IntersectionObserver && new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) startDeadline();
    }, { rootMargin: "300px" });
    near?.observe(host);
    const onLoad = () => {
      setStage("loaded");
      startDeadline();
      stopObserving();
      if (window.ResizeObserver) resize = new ResizeObserver(scheduleCheck);
      observer = new MutationObserver(scheduleCheck);
      if (frame.contentDocument) watch(frame.contentDocument);
      lookForCreative();
    };
    window.addEventListener(CONSENT_EVENT, report);
    frame.addEventListener("load", onLoad);
    frame.src =
      format === "leaderboard" ? "/ad-frame?unit=leaderboard" : "/ad-frame";

    host.appendChild(frame);
    setStage("mounted");
    if (readConsent() === "granted") {
      setStage("requested");
      trackEvent("ad_slot_requested", { placement: variant, format });
    }

    return () => {
      setFilled(false);
      near?.disconnect();
      window.removeEventListener(CONSENT_EVENT, report);
      window.clearTimeout(deadline);
      stopObserving();
      if (paint !== undefined) window.cancelAnimationFrame(paint);
      frame.removeEventListener("load", onLoad);
      // StrictMode's dev double-mount must not leave two creatives in one
      // box; production mounts once. Removing the frame tears the loader's
      // own document and timers down with it.
      host.replaceChildren();
    };
  }, [fits, format, variant, allowed]);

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

  if (variant === "sticky-bottom" && !smartlinkUrl) return null;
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
              Advertisement
            </p>
            <p className="truncate text-sm font-medium text-[var(--text)]">Optional sponsor offer</p>
          </div>
          <a
            href={smartlinkUrl}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer"
            onClick={onPartnerClick}
            className="btn btn-primary h-9 shrink-0 px-3 text-xs font-semibold"
          >
            Visit sponsor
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


  return (
    <div
      data-ad-slot={variant}
      role="group"
      data-ad-reserve={variant}
      data-ad-unit={variant}
      data-ad-state={filled ? "filled" : expired || fits === false ? "unfilled" : "pending"}
      data-ad-creative={creativeStatus}
      data-ad-stage={stage}
      data-ad-format={AD_FORMATS[format].label}
      style={
        {
          "--ad-ratio": adAspect(format),
          "--ad-ratio-mobile": adAspect(format),
        } as React.CSSProperties
      }
      className={`ad-reserve relative mx-auto w-full overflow-hidden ring-1 ring-white/15 bg-white/[0.03] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_0_35px_-20px_var(--glow-cyan)] ${
        format === "leaderboard" ? "hidden max-w-[728px] lg:block" : "max-w-[300px]"
      } ${className}`}
      aria-label={filled ? fb.sponsored : fb.tools}
    >
      {/* Adsterra's 300×250 creative mounts here. It stays
          `pointer-events-none` (and empty) until a creative exists, so the
          fallback card below is the control that answers a tap; once the
          creative paints it is hidden and this layer takes the tap. */}
      <div
        ref={adHostRef}
        style={{ height: format === "leaderboard" ? 90 : 250 }}
        className={`absolute inset-0 z-10 flex items-center justify-center overflow-hidden ${
          filled ? "pointer-events-auto" : "pointer-events-none"
        }`}
      />

      {!filled ? (
        <Link
          href="/tools"
          className="group absolute left-1/2 top-1/2 z-20 inline-flex w-max max-w-[92%] -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-sunken)] px-4 py-2.5 text-left transition-colors hover:border-[var(--glass-border-hover)]"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent-text)]">
            ↗
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-[var(--text)]">{fb.title}</span>
            <span className="block text-[11px] leading-tight text-[var(--text-3)]">
              {fb.body}
            </span>
          </span>
        </Link>
      ) : null}
    </div>
  );
}
