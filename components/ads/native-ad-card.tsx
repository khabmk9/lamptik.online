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
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let timer: number | undefined;
    let observer: MutationObserver | null = null;

    const creativeVisible = () => {
      const nodes = Array.from(container.querySelectorAll("a, img, iframe, ins, div, span"));
      return nodes.some((node) => {
        const box = node.getBoundingClientRect();
        return box.width >= 40 && box.height >= 20;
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

    const markFilled = () => {
      if (cancelled) return;
      stopWatching();
      setState("filled");
    };

    const cleanup = () => {
      cancelled = true;
      stopWatching();
      const loader = document.getElementById(LOADER_ID);
      if (loader && loader.parentNode) loader.parentNode.removeChild(loader);
      container.innerHTML = "";
    };

    // A creative may already be present after a re-grant with cached nodes.
    if (creativeVisible()) {
      markFilled();
      return cleanup;
    }

    const startObserving = () => {
      if (observer || typeof MutationObserver === "undefined") return;
      observer = new MutationObserver(() => {
        if (cancelled) return;
        if (creativeVisible()) markFilled();
      });
      observer.observe(container, { childList: true, subtree: true, attributes: true });
    };

    const armTimeout = () => {
      if (timer !== undefined || cancelled) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        if (cancelled) return;
        // Keep the observer alive: a late creative can still fill the slot.
        setState((current) => (current === "filled" || current === "blocked" ? current : "empty"));
      }, CREATIVE_TIMEOUT_MS);
    };

    setState("loading");
    startObserving();

    const existing = document.getElementById(LOADER_ID) as HTMLScriptElement | null;
    if (existing) {
      // Never inject a second loader for the same document.
      armTimeout();
      return cleanup;
    }

    const script = document.createElement("script");
    script.async = true;
    script.setAttribute("data-cfasync", "false");
    script.src = ADSTERRA_NATIVE.src;
    script.id = LOADER_ID;
    script.onload = () => {
      if (cancelled) return;
      armTimeout();
    };
    script.onerror = () => {
      if (cancelled) return;
      stopWatching();
      if (script.parentNode) script.parentNode.removeChild(script);
      setState("blocked");
    };
    container.appendChild(script);
    armTimeout();

    return cleanup;
  }, [allowed]);

  const filled = state === "filled";

  return (
    <aside
      aria-label={filled ? "Sponsored" : "LampTik tools"}
      data-ad-placement="contextual-native-cards"
      data-ad-state={state}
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
