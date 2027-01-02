"use client";

import { useEffect, useRef, useState } from "react";
import { allowAds, CONSENT_EVENT } from "@/components/consent-mode";
import { VisualAdSlot } from "@/components/ads/visual-ad-slot";
import { useProductionAdPlacement } from "@/lib/ad-production";

const CAP = "lamptik:video-result:v1";

// Only a browser handoff is observable. Never delay, retry or replace the file.
export function PostVideoCard() {
  const enabled = useProductionAdPlacement("under-tool");
  const host = useRef<HTMLDivElement>(null);
  const [requested, request] = useState(false);
  const [closed, close] = useState(false);
  const [seconds, show] = useState<number | null>(null);

  useEffect(() => {
    const node = host.current;
    if (!enabled || !node || closed || !window.IntersectionObserver || !allowAds()) return;
    let cancelled = false;
    let visible = false;
    const start = () => {
      if (cancelled || !visible || document.hidden || !allowAds() || node.clientWidth < 300) return;
      try {
        if (sessionStorage.getItem(CAP)) return;
        sessionStorage.setItem(CAP, "requested");
      } catch { return; }
      request(true);
    };
    const check = () => {
      if (!allowAds()) { cancelled = true; close(true); }
    };
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    });
    view.observe(node);
    document.addEventListener("visibilitychange", start);
    window.addEventListener(CONSENT_EVENT, check);
    window.addEventListener("storage", check);
    return () => {
      cancelled = true;
      view.disconnect();
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener(CONSENT_EVENT, check);
      window.removeEventListener("storage", check);
    };
  }, [enabled, closed]);

  useEffect(() => {
    const node = host.current;
    if (!requested || closed || !node) return;
    let remaining = 10_000;
    let last = performance.now();
    let visible = false;
    let painted = false;
    let running = false;
    const deadline = window.setTimeout(() => close(true), 12_000);
    const tick = () => {
      const now = performance.now();
      if (running) remaining -= now - last;
      last = now;
      running = painted && visible && !document.hidden;
      if (remaining <= 0) close(true);
      else if (painted) show(Math.ceil(remaining / 1000));
    };
    const inspect = () => {
      // Presentation only. VisualAdSlot still reports only confirmed impressions.
      const displayed = !!node.querySelector('[data-ad-state="filled"]');
      if (painted && !displayed) close(true);
      if (!displayed || painted) return;
      painted = true;
      window.clearTimeout(deadline);
      tick();
    };
    const changes = new MutationObserver(inspect);
    changes.observe(node, { subtree: true, attributes: true, attributeFilter: ["data-ad-creative", "data-ad-state"] });
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      tick();
    }, { threshold: [0, 0.5] });
    view.observe(node);
    document.addEventListener("visibilitychange", tick);
    const timer = window.setInterval(tick, 250);
    inspect();
    return () => {
      changes.disconnect();
      view.disconnect();
      document.removeEventListener("visibilitychange", tick);
      window.clearInterval(timer);
      window.clearTimeout(deadline);
    };
  }, [requested, closed]);

  if (!enabled || closed) return null;
  return (
    <div ref={host} data-post-video="" className="min-h-px min-w-0 w-full">
      {requested && (
        <div className="mx-auto flex max-w-[300px] items-center justify-between text-xs text-[var(--text-2)]">
          <span>{seconds !== null ? `Sponsored · ${seconds}s` : null}</span>
          <button type="button" aria-label="Close sponsored card" onClick={() => close(true)}
            className="min-h-11 min-w-11 rounded-xl px-3 text-sm hover:bg-[var(--field)]">Close ×</button>
        </div>
      )}
      {requested && <VisualAdSlot variant="result" />}
    </div>
  );
}
