"use client";

import { useEffect, useState } from "react";

import { VisualAdSlot } from "@/components/ads/visual-ad-slot";
import { OptionalService } from "@/components/consent-bar";
import { Glyph } from "@/components/glyph";
import {
  adExperimentEnabled,
  isStagingHost,
  type AdExperiment,
} from "@/lib/ad-experiments";
import { smartlinkUrl } from "@/lib/monetization";
import { NativeAdCard } from "@/components/ads/native-ad-card";
import { useProductionAdPlacement } from "@/lib/ad-production";
import { notePartnerClick } from "@/lib/smartlink";

type ExperimentId = Exclude<AdExperiment, "off">;

/**
 * Client-side gate: the build flag must select this experiment AND the page
 * must run on localhost or the private staging host. Starting false keeps
 * server and client markup identical; experiments never mount on the public
 * production hostname even if a flag was set by mistake.
 */
export function useStagingAdExperiment(id: ExperimentId): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (adExperimentEnabled(id) && isStagingHost(window.location.hostname)) {
      setEnabled(true);
    }
  }, [id]);
  return enabled;
}

/** Experiment 3: responsive unit after a successful result, away from file buttons. */
export function ResultAdExperiment({ className = "" }: { className?: string }) {
  const enabled = useStagingAdExperiment("result");
  if (!enabled) return null;
  return <VisualAdSlot variant="result" className={className} />;
}

/** Experiment: mobile-only 300×250 below the YouTube tool. */
export function YouTubeMobileAdExperiment() {
  const enabled = useStagingAdExperiment("youtube-mobile");
  if (!enabled) return null;
  return (
    <div className="mt-5 flex justify-center sm:hidden" data-ad-experiment="youtube-mobile">
      <VisualAdSlot variant="in-content" />
    </div>
  );
}

/** Experiment: below-tool 300×250 on the Twitter/X downloader page. */
export function TwitterInlineAdExperiment() {
  const enabled = useStagingAdExperiment("twitter-inline");
  if (!enabled) return null;
  return (
    <aside aria-label="Advertisement" className="mt-5 flex justify-center" data-ad-experiment="twitter-inline">
      <VisualAdSlot variant="in-content" />
    </aside>
  );
}

/** Experiment: contextual 300×250 after the Tools hub "pick by job" section. */
export function ToolsContextualAdExperiment() {
  const enabled = useStagingAdExperiment("tools-contextual");
  if (!enabled) return null;
  return (
    <aside aria-label="Advertisement" className="mt-8 flex justify-center" data-ad-experiment="tools-contextual">
      <VisualAdSlot variant="in-content" />
    </aside>
  );
}

/** Experiment 4: dismissible mobile-only bar, hidden while tool/result is in view. */
export function MobileStickyAdExperiment() {
  const staging = useStagingAdExperiment("mobile-sticky");
  const production = useProductionAdPlacement("non-obstructive-mobile");
  if (!staging && !production) return null;
  return (
    <div className="sm:hidden" data-ad-experiment="mobile-sticky">
      <OptionalService purpose="ads">
        <VisualAdSlot variant="sticky-bottom" />
      </OptionalService>
    </div>
  );
}

function SponsorLink({ label = "Open sponsor offer" }: { label?: string }) {
  if (!smartlinkUrl) return null;
  return (
    <a
      href={smartlinkUrl}
      target="_blank"
      rel="sponsored nofollow noopener noreferrer"
      onClick={() => notePartnerClick(smartlinkUrl)}
      className="btn btn-secondary h-10 shrink-0 px-3 text-sm"
    >
      {label}
      <Glyph name="arrow-up-right" aria-hidden="true" className="size-3.5" />
    </a>
  );
}

/**
 * Experiment 5: contextual partner card inside guide prose. It uses the
 * confirmed Smartlink inventory and is not a network native creative (no new
 * ad zone is created here). Shown only with ads consent and the staging flag.
 */
export function GuideContextualSponsor() {
  const enabled = useStagingAdExperiment("guide-contextual");
  if (!enabled || !smartlinkUrl) return null;
  return (
    <OptionalService purpose="ads">
      <aside
        aria-label="Sponsored"
        data-ad-experiment="guide-contextual"
        className="my-8 rounded-2xl border border-[var(--glass-border)] bg-[var(--field)] p-4"
      >
        <p className="micro text-xs uppercase tracking-wider text-[var(--text-3)]">Sponsored</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <p className="pretty min-w-0 text-sm leading-relaxed text-[var(--text-2)]">
            A paid partner offer, separate from the guide and its download buttons.
          </p>
          <SponsorLink />
        </div>
      </aside>
    </OptionalService>
  );
}

/**
 * Experiment 6: clearly labelled dedicated sponsor section at the end of a
 * creator tool or guide. Never looks like a download button; no automatic
 * redirects or popups. Shown only with ads consent and the staging flag.
 */
export function SponsorSectionExperiment() {
  const enabled = useStagingAdExperiment("sponsor-section");
  if (!enabled || !smartlinkUrl) return null;
  return (
    <OptionalService purpose="ads">
      <section
        aria-label="Sponsor"
        data-ad-experiment="sponsor-section"
        className="mt-8 rounded-2xl border border-[var(--glass-border)] bg-[var(--field)] p-4 sm:p-5"
      >
        <p className="micro text-xs uppercase tracking-wider text-[var(--text-3)]">Sponsor</p>
        <h3 className="mt-1 text-base font-semibold tracking-tight">Partner offer</h3>
        <p className="pretty mt-1 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">
          This is a paid sponsor placement. It is not a download button and does not save a file.
          The tools on this page stay free.
        </p>
        <div className="mt-3">
          <SponsorLink label="Visit sponsor site" />
        </div>
      </section>
    </OptionalService>
  );
}

/**
 * Experiment 7 (layout): responsive footer leaderboard on real pages, gated by
 * the layout flag and the staging host. Uses the real 728×90 leaderboard zone;
 * on localhost it renders the house fallback because Adsterra returns no fill.
 */
export function LayoutFooterAd() {
  const staging = useStagingAdExperiment("layout");
  const production = useProductionAdPlacement("responsive-footer");
  if (!staging && !production) return null;
  return (
    <div data-ad-experiment="layout-footer" className="mx-auto w-full max-w-6xl px-1 py-6 sm:px-4 lg:px-8">
      <VisualAdSlot variant="footer" />
    </div>
  );
}

/**
 * Experiment 8 (layout): desktop sidebar 300×250 on wide screens, gated by
 * the layout flag and the staging host.
 */
export function LayoutSidebarAd() {
  const staging = useStagingAdExperiment("layout");
  const production = useProductionAdPlacement("desktop-sidebar");
  if (!staging && !production) return null;
  return (
    <aside
      data-ad-experiment="layout-sidebar"
      className="hidden w-[300px] shrink-0 xl:block"
      aria-label="Sidebar advertisement"
    >
      <div className="sticky top-24 w-[300px]">
        <VisualAdSlot variant="in-content" />
      </div>
    </aside>
  );
}

/**
 * Contextual native cards (Adsterra Native Banner, zone 33122017).
 * Production-gated by NEXT_PUBLIC_AD_PRODUCTION_CONTEXTUAL_NATIVE_CARDS,
 * staging-gated by NEXT_PUBLIC_AD_EXPERIMENT_NATIVE_CARDS + staging host.
 */
export function ContextualNativeCards({ className = "", engaged = false }: { className?: string; engaged?: boolean }) {
  const staging = useStagingAdExperiment("native-cards");
  const production = useProductionAdPlacement("contextual-native-cards");
  if (!staging && !production) return null;
  return <NativeAdCard className={className} engaged={engaged} />;
}
