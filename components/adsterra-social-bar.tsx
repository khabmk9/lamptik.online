"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

import {
  CONSENT_EVENT,
  readConsent,
  type ConsentDecision,
} from "@/components/consent-mode";
import { ADSTERRA_SOCIAL_BAR } from "@/lib/monetization";

/**
 * Adsterra Social Bar (zone 31823106) — mounted only once the visitor
 * has answered the consent bar.
 *
 * The Social Bar paints its own fixed strip at the bottom of the viewport,
 * and the consent bar is fixed in the same corner on a first visit. Loading
 * this script at document level left the visitor answering a privacy
 * question through an ad strip: two fixed bottom elements, one on top of
 * the other. Holding the mount until the decision is stored means the
 * consent bar is the only fixed strip before the answer, and the ad strip
 * is the only one after it — the two can never share the viewport.
 *
 * Everything else about the script is unchanged: one copy per document,
 * `afterInteractive` so it starts only after the page is interactive,
 * `data-cfasync="false"` so Cloudflare's email/JS rewriting cannot serve
 * a broken request, and nothing at all when storage is blocked
 * (`readConsent` returns `null`, so the visitor gets no ad script).
 */
export function SocialBarAd() {
  const [granted, setGranted] = useState(false);

  useEffect(() => {
    if (readConsent() === "granted") setGranted(true);

    function onConsent(event: Event) {
      const decision = (event as CustomEvent<ConsentDecision>).detail;
      setGranted(decision === "granted");
    }

    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, []);

  if (!granted || !ADSTERRA_SOCIAL_BAR.src) return null;

  return (
    <Script
      id="adsterra-social-bar"
      src={ADSTERRA_SOCIAL_BAR.src}
      strategy="afterInteractive"
      data-cfasync="false"
    />
  );
}
