"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  readConsent,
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

  useEffect(() => {
    if (readConsent()) setHidden(true);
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

  function decide(decision: ConsentDecision) {
    writeConsent(decision);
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
            'try{if(localStorage.getItem("lamptik-consent"))document.documentElement.setAttribute("data-consent","1")}catch(e){}',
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
          {/* Phones get one line so the bar stays short enough to clear the
              Download CTA on a 600px-tall viewport. */}
          <p className="text-xs leading-relaxed text-[var(--text-2)] sm:hidden">
            Ads: Adsterra links.{" "}
            <Link
              href="/privacy"
              className="text-[var(--accent-text)] underline decoration-[var(--accent-soft)] underline-offset-2"
            >
              Policy
            </Link>
          </p>
          <p className="hidden text-sm leading-relaxed text-[var(--text-2)] sm:block">
            <span className="micro mr-1.5 text-xs text-[var(--text-3)]">Privacy</span>
            Ads are labelled Adsterra sponsor links and a partner tab that can
            open on a tap you make. Accept to allow
            analytics cookies; decline keeps the site cookieless. Stored on this
            device.{" "}
            <Link
              href="/privacy"
              className="text-[var(--accent-text)] underline decoration-[var(--accent-soft)] underline-offset-2"
            >
              Policy
            </Link>
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => decide("granted")}
              className="btn btn-primary h-7 flex-1 px-3 text-xs font-semibold sm:h-8 sm:text-sm"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => decide("denied")}
              className="btn btn-ghost h-7 flex-1 px-3 text-xs sm:h-8 sm:text-sm"
            >
              Decline
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
