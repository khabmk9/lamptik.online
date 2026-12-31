"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { ADSTERRA_NATIVE } from "@/lib/monetization";
import { allowAds, CONSENT_EVENT, readConsent } from "@/components/consent-mode";

/**
 * Adsterra Native Banner (zone 33122017) — contextual cards.
 *
 * Renders the network's container div and injects its loader script only
 * after ads consent is granted. The script paints contextual cards into the
 * container; while it loads (or if it is blocked) a small house fallback
 * link stays visible. No overlay, no full-viewport layer, no redirect.
 */
export function NativeAdCard({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const check = () => setAllowed(allowAds() && readConsent() === "granted");
    check();
    window.addEventListener(CONSENT_EVENT, check);
    return () => window.removeEventListener(CONSENT_EVENT, check);
  }, []);

  useEffect(() => {
    if (!allowed) return;
    const container = containerRef.current;
    if (!container) return;
    if (container.querySelector("script")) return;
    const script = document.createElement("script");
    script.async = true;
    script.setAttribute("data-cfasync", "false");
    script.src = ADSTERRA_NATIVE.src;
    container.appendChild(script);
  }, [allowed]);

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
