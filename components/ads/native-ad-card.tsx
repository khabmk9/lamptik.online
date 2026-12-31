"use client";

import { useEffect, useRef, useState } from "react";
import { allowAds, readConsent, CONSENT_EVENT } from "@/components/consent-mode";
import { ADSTERRA_NATIVE } from "@/lib/monetization";
import Link from "next/link";

/**
 * Adsterra Native Banner (zone 33122017) — contextual cards.
 *
 * Consent flow:
 *   - The script is injected ONLY after the visitor grants ads consent.
 *   - Listens for window.lamptik:consent so a third-party script is never
 *     loaded on initial render.
 *   - On consent withdrawal the script element is removed and the container
 *     is cleared, so no stale creative stays mounted.
 *
 * Rendering invariants:
 *   - No overlay, no full-viewport layer, no redirect.
 *   - House fallback (LampTik tools) is always visible when the network
 *     script is blocked or has not yet painted.
 *   - The component always unmounts cleanly: script removed, refs cleared,
 *     event listeners removed.
 */
export function NativeAdCard({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scriptRef = useRef<HTMLScriptElement | null>(null);
  const injectedRef = useRef(false);
  const warnedRef = useRef(false);
  const [allowed, setAllowed] = useState(false);

  // ---- consent gate -------------------------------------------------------
  useEffect(() => {
    const check = () => setAllowed(allowAds() && readConsent() === "granted");
    check();
    window.addEventListener(CONSENT_EVENT, check);
    return () => window.removeEventListener(CONSENT_EVENT, check);
  }, []);

  // ---- script injection, idempotent, clean unmount ------------------------
  useEffect(() => {
    if (!allowed) {
      cleanupScript();
      return;
    }

    // idempotent: only inject once
    if (injectedRef.current) return;

    const container = containerRef.current;
    if (!container) return;

    const script = document.createElement("script");
    script.async = true;
    script.setAttribute("data-cfasync", "false");
    script.src = ADSTERRA_NATIVE.src;
    script.id = "adsterra-native-loader";

    script.onerror = () => {
      cleanupScript();
      if (!warnedRef.current) {
        warnedRef.current = true;
        console.warn("Adsterra native banner script failed to load");
      }
    };

    container.appendChild(script);
    scriptRef.current = script;
    injectedRef.current = true;

    // clean on unmount or re-consent
    return () => {
      cleanupScript();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  // ---- consent withdrawal cleanup -----------------------------------------
  useEffect(() => {
    const withdrawal = () => {
      setAllowed(false);
      cleanupScript();
      injectedRef.current = false;
    };
    window.addEventListener(CONSENT_EVENT, withdrawal);
    return () => window.removeEventListener(CONSENT_EVENT, withdrawal);
  }, []);

  function cleanupScript() {
    const existing = document.getElementById("adsterra-native-loader");
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    scriptRef.current = null;
    injectedRef.current = false;
    // clear any injected creative so the house fallback stays visible
    const container = containerRef.current;
    if (container) {
      container.innerHTML = "";
    }
  }

  return (
    <aside
      aria-label="Sponsored"
      data-ad-placement="contextual-native-cards"
      className={className}
    >
      <p className="micro text-xs uppercase tracking-wider text-[var(--text-3)]">
        Sponsored · Ad
      </p>
      <div
        ref={containerRef}
        id={ADSTERRA_NATIVE.containerId}
        className="mt-2 min-h-[120px]"
      />
      <p className="mt-2 text-xs text-[var(--text-3)]">
        <Link
          href="/tools"
          className="underline-offset-2 hover:underline"
          rel="sponsored nofollow"
        >
          Free LampTik tools
        </Link>
      </p>
    </aside>
  );
}