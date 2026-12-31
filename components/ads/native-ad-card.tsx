"use client";

import { useEffect, useRef, useState } from "react";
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

export function NativeAdCard({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [state, setState] = useState<AdState>("idle");
  const [evidence, setEvidence] = useState("idle");
  const [inView, setInView] = useState(false);

  // ---- single consent handler ---------------------------------------------
  useEffect(() => {
    const sync = () => setAllowed(allowAds());
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  // ---- script injection, observation, cleanup ------------------------------
  useEffect(() => {
    if (!allowed) {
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
  }, [allowed]);

  const filled = allowed && state === "filled";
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
      aria-label={filled ? "Sponsored" : "LampTik tools"}
      data-ad-placement="contextual-native-cards"
      data-ad-state={state}
      data-ad-evidence={allowed ? evidence : "idle"}
      data-ad-in-view={filled && inView}
      className={className}
    >
      {filled ? (
        <p className="micro mb-2 text-xs uppercase tracking-wider text-[var(--text-3)]">
          Sponsored
        </p>
      ) : null}
      <div
        ref={containerRef}
        id={ADSTERRA_NATIVE.containerId}
        data-native-ad-container=""
        inert={!filled}
        style={filled ? undefined : { height: 0, overflow: "hidden", pointerEvents: "none" }}
      />
      {!filled ? (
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
