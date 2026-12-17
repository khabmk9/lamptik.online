"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  AD_KEY, allowAds, CONSENT_EVENT, readConsent,
  writeConsent,
  type ConsentDecision,
} from "@/components/consent-mode";

/**
 * First-visit consent bar. Keeps every visitor in Consent Mode "denied"
 * until they explicitly choose; stores the decision locally and never
 * blocks the page. Styling follows the design system (hairline panel).
 *
 * It is server-rendered on purpose and it lifts itself above a bottom-anchored
 * ad strip (the Adsterra Social Bar paints its own fixed unit; see the measure
 * effect below), so the privacy question is never answered through an ad.
 *
 * Mounting it from an effect made it the
 * largest paint of the whole cold load: at 390px wide its paragraph covers
 * ~28,400px², twice the hero paragraph, and it only appeared when hydration
 * finished — measured 11.0s (and up to 27.8s) after navigation, which is the
 * 7.7s-19.9s LCP this page was reporting. Rendering it in the HTML means it
 * paints with the first screen, so the hero stays the LCP candidate.
 *
 * Returning visitors must not see it flash before hydration, so a tiny inline
 * script (below, parsed before this markup) flags the document and CSS hides
 * the bar. It also keeps working when storage is blocked: nothing is hidden.
 *
 * Rendered once per document from `RootDocument`, not per page: it used to be
 * mounted by individual tool pages, so /privacy, /about, /terms, /contact, the
 * guides and the 404 offered no Accept control at all — and the GTM container
 * (with the Clarity tag inside it) only starts after an Accept.
 */
export function ConsentBar() {
  const [hidden, setHidden] = useState(false);
  /** Pixels to lift the bar by, so it never sits under a bottom ad strip. */
  const [lift, setLift] = useState(0);

  const [custom, setCustom] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [ads, setAds] = useState(false);
  useEffect(() => {
    if (readConsent()) setHidden(true);
    function show() {
      document.documentElement.removeAttribute("data-consent");
      setHidden(false);
      setAnalytics(readConsent() === "granted");
      setAds(allowAds());
      setCustom(true);
    }
    function sync(e: StorageEvent) {
      if (e.key === null || e.key === AD_KEY || e.key === "lamptik-consent-v2") location.reload();
    }
    window.addEventListener("lamptik:settings", show);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("lamptik:settings", show);
      window.removeEventListener("storage", sync);
    };
  }, []);

  /**
   * Keep this bar clear of a bottom-anchored network strip.
   *
   * The Adsterra Social Bar is not ours to move: its script appends a fixed
   * iframe to `<html>` and decides the corner (measured 2026-12-03: 351×150
   * at `top: 10` on a 390px phone, 527×150 at `top: 10` on desktop). A
   * bottom-anchored placement would land on this bar, so the bar measures any
   * bottom-anchored fixed element that is a strip rather than a viewport
   * layer and lifts itself above it. With no such strip it stays at
   * `bottom-3` exactly as before; the strip can paint late, so the measure
   * also runs on document mutations, on resize and once a second for the
   * first 20 s.
   */
  useEffect(() => {
    const measure = () => {
      const vh = window.innerHeight;
      let clearance = 0;
      for (const el of Array.from(document.documentElement.children)) {
        if (!(el instanceof HTMLElement)) continue;
        if (el === document.body || el === document.head) continue;
        const style = getComputedStyle(el);
        if (style.position !== "fixed" || style.visibility === "hidden") continue;
        const box = el.getBoundingClientRect();
        // A strip, not a layer: taller than a hairline, shorter than half the
        // screen, and touching the bottom edge.
        if (box.height < 24 || box.height > vh / 2) continue;
        if (box.bottom < vh - 8) continue;
        clearance = Math.max(clearance, Math.round(vh - box.top) + 8);
      }
      setLift(clearance);
    };

    measure();
    const observer = new MutationObserver(measure);
    observer.observe(document.documentElement, { childList: true });
    window.addEventListener("resize", measure);
    const scan = window.setInterval(measure, 1000);
    const stop = window.setTimeout(() => window.clearInterval(scan), 20_000);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.clearTimeout(stop);
      window.clearInterval(scan);
    };
  }, []);

  function decide(decision: ConsentDecision, adChoice: ConsentDecision = decision) {
    const revoke = (readConsent() === "granted" && decision === "denied") ||
      (allowAds() && adChoice === "denied");
    writeConsent(decision, adChoice);
    if (revoke) location.reload();
    try {
      document.documentElement.setAttribute("data-consent", "1");
    } catch {
      // Storage/attribute blocked — hiding below still applies this view.
    }
    setHidden(true);
  }

  if (hidden) return null;

  return (
    <>
      <script
        // Runs during HTML parsing, before the panel below is painted.
        dangerouslySetInnerHTML={{
          __html:
            'try{if(localStorage.getItem("lamptik-consent-v2"))document.documentElement.setAttribute("data-consent","1")}catch(e){}',
        }}
      />
      <div
        role="region"
        aria-label="Privacy choices"
        className="consent-bar fixed inset-x-3 bottom-3 z-50 mx-auto max-w-sm sm:inset-x-auto sm:bottom-5 sm:right-5"
        style={
          lift ? { bottom: `calc(${lift}px + env(safe-area-inset-bottom))` } : undefined
        }
      >
        <div className="panel p-2.5 sm:p-3.5">
          <p className="text-xs leading-relaxed text-[var(--text-2)]">
            Allow optional analytics and Adsterra ads? Tools work either way.{" "}
            <Link href="/privacy" className="underline">Privacy</Link>
          </p>
          {custom && (
            <div className="flex flex-wrap gap-x-4 text-sm">
              <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={analytics} onChange={e=>setAnalytics(e.target.checked)} /> Analytics</label>
              <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={ads} onChange={e=>setAds(e.target.checked)} /> Adsterra ads</label>
            </div>
          )}
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => decide("granted")}
              className="btn btn-secondary min-h-10 flex-1 px-3 text-xs font-semibold sm:h-8 sm:text-sm"
            >
              Accept all
            </button>
            <button
              type="button"
              onClick={() => decide("denied")}
              className="btn btn-secondary min-h-10 flex-1 px-3 text-xs sm:h-8 sm:text-sm"
            >
              Decline
            </button>
            <button type="button" className="btn btn-ghost min-h-10 px-2 text-xs" onClick={() => custom ? decide(analytics ? "granted" : "denied", ads ? "granted" : "denied") : setCustom(true)}>
              {custom ? "Save choices" : "Manage"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

export function PrivacySettings() {
  return <button type="button" className="min-h-10 underline" onClick={()=>window.dispatchEvent(new Event("lamptik:settings"))}>Privacy settings</button>;
}

export function OptionalService({ purpose, children }: {
  purpose: "analytics" | "ads" | "both"; children: React.ReactNode;
}) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    function check() {
      const analytics = readConsent() === "granted";
      setEnabled(purpose === "analytics" ? analytics : purpose === "ads" ? allowAds() : analytics && allowAds());
    }
    check();
    window.addEventListener(CONSENT_EVENT, check);
    return () => window.removeEventListener(CONSENT_EVENT, check);
  }, [purpose]);
  return enabled ? <>{children}</> : null;
}
