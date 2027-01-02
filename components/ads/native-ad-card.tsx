"use client";

import { useEffect, useRef, useState } from "react";
import { useProductionAdPlacement } from "@/lib/ad-production";
import Link from "next/link";

import { allowAds, CONSENT_EVENT } from "@/components/consent-mode";
import { ADSTERRA_NATIVE } from "@/lib/monetization";

/**
 * Adsterra Native Banner (zone 33122017) — contextual cards.
 *
 * Consent flow (one consistent handler, advertising consent only):
 *   - `allowAds()` is the only gate. Analytics permission is never required.
 *   - The script is injected only after ads consent is granted.
 *   - On consent withdrawal the script, timer, observer and container content
 *     are removed immediately, without a page reload.
 *
 * Rendering (genuine conditional states):
 *   - "idle" / "loading" / "empty" / "blocked": compact first-party LampTik
 *     tools card. No "Sponsored" label, no reserved min-height box.
 *   - "filled": the network creative exists in the container; the first-party
 *     fallback is hidden and an honest "Sponsored" label is shown.
 *   - A late creative after the timeout still fills the slot. A blocked or
 *     empty loader keeps the compact fallback and never retries in a loop.
 *   - Unmount removes the loader script and clears injected content.
 */
type AdState = "idle" | "loading" | "filled" | "empty" | "blocked";

const CREATIVE_TIMEOUT_MS = 8000;
const LOADER_ID = "adsterra-native-loader";

const SESSION_KEY = "lamptik:native-engagement:v1";

// Qualify the existing inline placement before requesting its original tag.
// Do not preload, refresh or transplant a creative. The page can accumulate
// activity while editing, but the placement itself must be on screen to load.
function useEngagement(engaged: boolean, allowed: boolean) {
  const slot = useRef<HTMLElement>(null);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!engaged || !allowed || !slot.current || !window.IntersectionObserver) {
      setArmed(false);
      return;
    }
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
    } catch { return; }
    let activeUntil = 0;
    let previous = performance.now();
    let remaining = 18_000;
    let visible = false;
    function pause() { activeUntil = 0; }
    function tick() {
      const now = performance.now();
      if (!document.hidden && document.hasFocus()) {
        remaining -= Math.max(0, Math.min(activeUntil, now) - previous);
        if (remaining <= 0 && visible && allowAds() && !document.getElementById(LOADER_ID)) {
          stop();
          try {
            if (sessionStorage.getItem(SESSION_KEY)) return;
            sessionStorage.setItem(SESSION_KEY, "requested");
            setArmed(true);
          } catch { /* No reliable session cap, no request. */ }
        }
      }
      previous = now;
    }
    function engage(event: Event) {
      if (!event.isTrusted || document.hidden || !document.hasFocus()) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable=true]")) return;
      if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.ctrlKey || event.altKey)) return;
      tick();
      activeUntil = previous + 4_000;
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
    }, { threshold: [0, 0.5] });
    observer.observe(slot.current);
    const events = ["pointerdown", "wheel", "touchmove", "keydown"];
    for (const type of events) window.addEventListener(type, engage, { passive: true });
    document.addEventListener("visibilitychange", pause);
    window.addEventListener("blur", pause);
    const timer = window.setInterval(tick, 250);
    function stop() {
      observer.disconnect();
      window.clearInterval(timer);
      for (const type of events) window.removeEventListener(type, engage);
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("blur", pause);
    }
    return stop;
  }, [engaged, allowed]);
  return { slot, armed };
}

// One inline request after a continuous reading pause. No refresh or overlay.
function useReadingPause(enabled: boolean, slot: React.RefObject<HTMLElement | null>) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const node = slot.current;
    if (!enabled || !node || !window.IntersectionObserver) return;
    try { if (sessionStorage.getItem(SESSION_KEY)) return; } catch { return; }
    let visible = false;
    let stopped = false;
    let timer: number | undefined;
    const canShow = () => !stopped && visible && !document.hidden && document.hasFocus()
      && !document.activeElement?.closest("input, textarea, [contenteditable=true]")
      && !document.querySelector('dialog[open], [aria-modal="true"]')
      && !document.getElementById(LOADER_ID) && allowAds();
    function reset() {
      window.clearTimeout(timer);
      if (!canShow()) return;
      timer = window.setTimeout(() => {
        if (!canShow()) return;
        try {
          if (sessionStorage.getItem(SESSION_KEY)) return;
          sessionStorage.setItem(SESSION_KEY, "requested");
        } catch { return; }
        stop();
        setReady(true);
      }, 10_000);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      reset();
    }, { threshold: [0, 0.5] });
    const events = ["pointerdown", "pointermove", "keydown", "scroll", "touchmove", "focus", "blur", "focusin", "focusout"];
    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      observer.disconnect();
      for (const name of events) window.removeEventListener(name, reset, true);
      document.removeEventListener("visibilitychange", reset);
    }
    observer.observe(node);
    for (const name of events) window.addEventListener(name, reset, { capture: true, passive: true });
    document.addEventListener("visibilitychange", reset);
    return stop;
  }, [enabled, slot]);
  return ready;
}

export function HomeReadingCard() {
  const enabled = useProductionAdPlacement("contextual-native-cards");
  return enabled ? <NativeAdCard readingPause className="shell" /> : null;
}

export function NativeAdCard({ className = "", engaged = false, readingPause = false }: { className?: string; engaged?: boolean; readingPause?: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [state, setState] = useState<AdState>("idle");
  const [evidence, setEvidence] = useState("idle");
  const [inView, setInView] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const { slot, armed } = useEngagement(engaged, allowed);
  const paused = useReadingPause(readingPause && allowed && !dismissed, slot);
  const eligible = allowed && !dismissed && (readingPause ? paused : !engaged || armed);

  // ---- single consent handler ---------------------------------------------
  useEffect(() => {
    const sync = () => setAllowed(allowAds());
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CONSENT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // ---- script injection, observation, cleanup ------------------------------
  useEffect(() => {
    if (!eligible || !allowAds()) {
      setState("idle");
      setEvidence("idle");
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let timer: number | undefined;
    let observer: MutationObserver | null = null;

    const creativeVisible = () => {
      // The loader also inserts empty, full-size wrappers and tracking pixels.
      // Keep their layout measurable while the outer container is collapsed.
      // An iframe URL or load event cannot prove that its document painted an ad.
      const nodes = container.querySelectorAll("a[href], img");
      return Array.from(nodes).some((node) => {
        const box = node.getBoundingClientRect();
        if (box.width < 40 || box.height < 20) return false;
        for (let el: Element | null = node; el && el !== container; el = el.parentElement) {
          const style = getComputedStyle(el);
          if (style.visibility !== "visible" || Number(style.opacity) === 0) return false;
        }
        if (node instanceof HTMLImageElement) {
          return node.complete && node.naturalWidth > 1 && node.naturalHeight > 1;
        }
        return Boolean((node as HTMLElement).innerText.trim());
      });
    };

    const stopWatching = () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    };

    let phase = "requested";
    const refresh = () => {
      if (cancelled) return;
      if (creativeVisible()) {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = undefined;
        setState("filled");
        phase = "confirmed";
        setEvidence(phase);
      } else {
        if (phase === "confirmed") phase = "removed";
        setEvidence(container.querySelector("iframe") ? "unverified" : phase);
        setState((current) => current === "filled" ? "empty" : current);
      }
    };

    if (document.getElementById(LOADER_ID)) {
      setEvidence("eligible");
      return;
    }
    const script = document.createElement("script");
    const cleanup = () => {
      cancelled = true;
      stopWatching();
      container.removeEventListener("load", refresh, true);
      container.removeEventListener("error", refresh, true);
      script.onload = script.onerror = null;
      script.remove();
      container.replaceChildren();
    };

    const armTimeout = () => {
      if (timer !== undefined || cancelled) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        if (cancelled) return;
        // Keep the observer alive: a late creative can still fill the slot.
        phase = "timeout";
        refresh();
        setState((current) => (current === "filled" || current === "blocked" ? current : "empty"));
      }, CREATIVE_TIMEOUT_MS);
    };

    setState("loading");
    setEvidence(phase);
    observer = new MutationObserver(refresh);
    observer.observe(container, { childList: true, subtree: true, attributes: true, characterData: true });
    container.addEventListener("load", refresh, true);
    container.addEventListener("error", refresh, true);
    script.async = true;
    script.setAttribute("data-cfasync", "false");
    script.src = ADSTERRA_NATIVE.src;
    script.id = LOADER_ID;
    script.onload = () => {
      if (phase === "requested") phase = "loader-loaded";
      refresh();
    };
    script.onerror = () => {
      if (cancelled) return;
      cleanup();
      setState("blocked");
      setEvidence("blocked");
    };
    container.appendChild(script);
    armTimeout();

    return cleanup;
  }, [eligible]);

  const filled = eligible && state === "filled";
  // Geometry is diagnostic only. Never emit a network impression or click.
  useEffect(() => {
    const node = containerRef.current;
    if (!filled || !node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting && entry.intersectionRatio >= 0.5);
    }, { threshold: [0, 0.5] });
    observer.observe(node);
    return () => {
      observer.disconnect();
      setInView(false);
    };
  }, [filled]);

  return (
    <aside
      ref={slot}
      aria-hidden={readingPause && !filled ? true : undefined}
      data-reading-pause={readingPause || undefined}
      style={readingPause && !filled ? { height: 1, overflow: "hidden" } : undefined}
      aria-label={filled ? "Sponsored" : "LampTik tools"}
      data-ad-placement="contextual-native-cards"
      data-ad-state={state}
      data-ad-evidence={allowed ? evidence : "idle"}
      data-ad-in-view={filled && inView}
      className={className}
    >
      {filled ? (
        <div className="micro mb-2 flex items-center justify-between text-xs uppercase tracking-wider text-[var(--text-3)]">
          Sponsored
          {engaged || readingPause ? (
            <button
              type="button"
              aria-label="Dismiss sponsored cards"
              className="min-h-11 rounded-lg px-3 text-xs normal-case text-[var(--text)] hover:bg-[var(--field)]"
              onClick={() => {
                setDismissed(true);
                try { sessionStorage.setItem(SESSION_KEY, "dismissed"); } catch { /* capped at request */ }
              }}
            >
              Dismiss
            </button>
          ) : null}
        </div>
      ) : null}
      <div
        ref={containerRef}
        id={ADSTERRA_NATIVE.containerId}
        data-native-ad-container=""
        inert={!filled}
        style={filled ? undefined : { height: 0, overflow: "hidden", pointerEvents: "none" }}
      />
      {!filled && !readingPause ? (
        <Link
          href="/tools"
          data-native-ad-fallback=""
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--field)] px-3 py-2 transition-colors hover:border-[var(--glass-border-hover)]"
        >
          <span
            aria-hidden="true"
            className="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent-text)]"
          >
            ↗
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-[var(--text)]">
              Free LampTik tools
            </span>
            <span className="block text-[11px] leading-tight text-[var(--text-3)]">
              Audio, frames, subtitle timing and more
            </span>
          </span>
        </Link>
      ) : null}
    </aside>
  );
}
