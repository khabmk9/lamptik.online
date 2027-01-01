"use client";

import { useEffect, useRef, useState } from "react";
import { allowAds, CONSENT_EVENT } from "@/components/consent-mode";
import { adLayoutStagingEnabled, isStagingHost } from "@/lib/ad-experiments";
import { smartlinkUrl } from "@/lib/monetization";

const SESSION = "lamptik:staging-offer:v1";
const TARGET_MS = 18_000;
const ACTIVE_MS = 4_000;
type Phase = "ready" | "counting" | "contextual" | "completion" | "done";

// Private fixtures only. Never send a network request, trigger a vendor
// impression, or infer that a download succeeded from a browser hand-off.
export function SponsorPreview({ handedOff }: { handedOff: boolean }) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [eligible, setEligible] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function check() {
      const permitted = adLayoutStagingEnabled() && isStagingHost(location.hostname) && allowAds();
      setEligible(permitted);
      if (!permitted) {
        setPhase("ready");
        return;
      }
      try {
        if (sessionStorage.getItem(SESSION)) setPhase("done");
      } catch {
        setEligible(false);
      }
    }
    check();
    window.addEventListener(CONSENT_EVENT, check);
    window.addEventListener("storage", check);
    return () => {
      window.removeEventListener(CONSENT_EVENT, check);
      window.removeEventListener("storage", check);
    };
  }, []);

  function show(kind: "contextual" | "completion") {
    if (!allowAds() || document.hidden || !document.hasFocus()) return;
    try {
      if (sessionStorage.getItem(SESSION)) return;
      sessionStorage.setItem(SESSION, kind);
      setPhase(kind);
    } catch {
      setEligible(false);
    }
  }

  useEffect(() => {
    const panel = container.current;
    if (!eligible || phase !== "counting" || !panel) return;
    let remaining = TARGET_MS;
    let activeUntil = 0;
    let previous = performance.now();
    let inView = false;
    function pause() {
      activeUntil = 0;
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.5;
      if (!inView) pause();
    }, { threshold: 0.5 });
    observer.observe(panel);

    function tick() {
      const now = performance.now();
      if (inView && !document.hidden && document.hasFocus()) {
        remaining -= Math.max(0, Math.min(activeUntil, now) - previous);
        if (remaining <= 0) show("contextual");
      }
      previous = now;
    }
    function engage(event: Event) {
      if (!event.isTrusted || !inView || document.hidden || !document.hasFocus()) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable=true]")) return;
      if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.ctrlKey || event.altKey)) return;
      tick();
      activeUntil = previous + ACTIVE_MS;
    }
    const events = ["pointerdown", "wheel", "touchmove", "keydown"];
    for (const type of events) window.addEventListener(type, engage, { passive: true });
    document.addEventListener("visibilitychange", pause);
    window.addEventListener("blur", pause);
    const timer = window.setInterval(tick, 250);
    return () => {
      window.clearInterval(timer);
      for (const type of events) window.removeEventListener(type, engage);
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("blur", pause);
      observer.disconnect();
    };
  }, [eligible, phase]);

  useEffect(() => {
    if (phase !== "completion") return;
    const timer = window.setTimeout(() => setPhase("done"), 8000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  function dismiss() {
    setPhase("done");
    try {
      sessionStorage.setItem(SESSION, "dismissed");
    } catch {
      // The first display already consumed this tab's single preview.
    }
  }

  if (!eligible || phase === "done") return null;
  const visible = phase === "contextual" || phase === "completion";
  return (
    <div ref={container} className="mt-4" data-ad-guard="offer" data-offer-phase={phase}>
      {visible ? (
        <aside
          aria-label="Sponsored offer preview"
          className="rounded-2xl border border-[var(--glass-border)] bg-[var(--field)] p-4"
          onKeyDown={(event) => { if (event.key === "Escape") dismiss(); }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-2)]">
              Sponsored · Preview
            </span>
            <button type="button" aria-label="Dismiss sponsored offer" onClick={dismiss}
              className="grid size-11 shrink-0 place-items-center rounded-full border border-[var(--glass-border)] text-xl">
              ×
            </button>
          </div>
          <p className="text-sm font-semibold">
            {phase === "completion" ? "Organise saved clips by project" : "Keep captions clear of video controls"}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
            Sample creative. No purchase or visit is required.
          </p>
          <details className="mt-3 text-sm">
            <summary className="btn btn-secondary min-h-11 cursor-pointer px-3">Preview sponsored offer</summary>
            <p className="mt-2 text-xs">
              {smartlinkUrl ? "Partner link configured but disabled in this preview." : "No approved partner link configured."}
            </p>
          </details>
        </aside>
      ) : (
        <div className="rounded-2xl border border-[var(--glass-border)] p-3 text-xs text-[var(--text-2)]">
          <p>One optional preview per tab. The timer counts 18 seconds of interaction with this section in view. It pauses after four idle seconds.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {phase === "ready" ? (
              <button type="button" className="btn btn-secondary min-h-11 px-3" onClick={() => setPhase("counting")}>
                Start timed preview
              </button>
            ) : (
              <button type="button" className="btn btn-secondary min-h-11 px-3" onClick={dismiss}>
                Cancel timed preview
              </button>
            )}
            {handedOff && (
              <button type="button" className="btn btn-secondary min-h-11 px-3" onClick={() => show("completion")}>
                Simulate completed save
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

