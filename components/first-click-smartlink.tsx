"use client";

import { useEffect } from "react";

import { claimFirstClickSmartlink } from "@/lib/smartlink";

/**
 * One background partner tab on a visit's first interaction, anywhere.
 *
 * The listener is on `document` in the CAPTURE phase and is passive: it runs
 * before the page's own handlers, cancels nothing, and never delays the tap that
 * triggered it. `claimFirstClickSmartlink` is what limits it to once per browser
 * and what spends the automatic-trigger budget, so the paste / submit / download
 * trigger fired by that same click does not open a second tab.
 *
 * The consent bar is excluded on purpose: the Accept/Decline pair is where the
 * visitor decides whether advertising may track them at all, and answering it
 * must never be the click that opens an ad. `[data-consent-bar]` on that panel
 * keeps the two apart.
 */
export function FirstClickSmartlink() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-consent-bar]")) return;
      claimFirstClickSmartlink();
    }
    document.addEventListener("click", onClick, { capture: true, passive: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
