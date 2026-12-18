"use client";

import { useEffect } from "react";

import { CONSENT_EVENT, allowAds, readConsent, type ConsentDecision } from "@/components/consent-mode";

/**
 * Loads the GTM container after `load` — and only once the visitor accepts.
 *
 * Consent comes first because this container is where the Microsoft Clarity
 * tag lives. Clarity's "All Pages" trigger ignored the consent bar and recorded
 * every session, so the fix that does not depend on a dashboard setting is to
 * leave `gtm.js` unrequested until there is an Accept. Events already pushed to
 * `dataLayer` survive the wait: gtm.js replays the queue when it loads.
 *
 * Why not `next/script`: `strategy="lazyOnload"` only delays a script Next
 * injects itself. An INLINE container bootstrap is part of the document/RSC
 * payload, so it executes at parse time regardless of strategy — measured on
 * production, `gtm.js` still started at 792ms while `load` had not fired.
 *
 * The post-`load` deferral stays for performance: the measurement path (page
 * views, download_start, platform_switch) is the direct GA4 tag in
 * `google-analytics.tsx` and does not depend on this file.
 */
let started = false;

function start(containerId: string) {
  if (started || !allowAds() || readConsent() !== "granted") return;
  started = true;
  function inject() {
    window.clearTimeout(timer);
    window.removeEventListener("load", inject);
    if (!allowAds() || readConsent() !== "granted") {
      started = false;
      return;
    }
    if (document.getElementById("lamptik-gtm")) return;
    const tag = document.createElement("script");
    tag.id = "lamptik-gtm";
    tag.async = true;
    tag.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(containerId);
    const target = window as Window & { dataLayer?: unknown[] };
    (target.dataLayer ??= []).push({ "gtm.start": Date.now(), event: "gtm.js" });
    document.head.appendChild(tag);
  }
  if (document.readyState !== "complete") window.addEventListener("load", inject, { once: true });
  const timer = window.setTimeout(inject, document.readyState === "complete" ? 0 : 6000);
}

export function GoogleTagManagerLoader({ containerId }: { containerId: string }) {
  useEffect(() => {
    if (started) return;

    if (readConsent() === "granted") {
      start(containerId);
      return;
    }

    // Declined visitors never load it; undecided ones get it on Accept,
    // without a reload. Neither branch injects anything before the choice.
    const onConsent = (event: Event) => {
      if ((event as CustomEvent<ConsentDecision>).detail === "granted") start(containerId);
    };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, [containerId]);

  return null;
}
