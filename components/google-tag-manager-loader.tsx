"use client";

import { useEffect } from "react";

import { CONSENT_EVENT, readConsent, type ConsentDecision } from "@/components/consent-mode";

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

const SNIPPET = (id: string) =>
  `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});` +
  `var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';` +
  `j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;` +
  `f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${JSON.stringify(id)});`;

/** Inject once: immediately if the document is already loaded, else on `load`
 *  with a 6s cap so a slow third-party resource cannot strand the container. */
function start(containerId: string) {
  if (started) return;
  started = true;

  const inject = () => {
    try {
      // eslint-disable-next-line no-new-func -- the container bootstrap is
      // Google's own snippet, and running it as a function keeps this file
      // free of a second inline <script> the parser would execute at once.
      new Function(SNIPPET(containerId))();
    } catch {
      // Analytics must never break the tool.
    }
  };

  if (document.readyState === "complete") {
    window.setTimeout(inject, 0);
    return;
  }

  window.addEventListener("load", inject, { once: true });
  window.setTimeout(inject, 6_000);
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
