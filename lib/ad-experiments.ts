/**
 * Staging-only advertisement experiments.
 *
 * Baseline placements that already exist in production (300×250 in-flow
 * units and the desktop 728×90 leaderboard) are not controlled here. Every
 * placement in this list is new and stays off unless BOTH:
 *   1. the build sets NEXT_PUBLIC_AD_EXPERIMENT to exactly one experiment id;
 *   2. the page is served from localhost, 127.0.0.1 or the explicit
 *      NEXT_PUBLIC_STAGING_HOST value (never www.lamptik.online).
 *
 * One id at a time is deliberate: experiments are evaluated individually.
 * Production builds do not set NEXT_PUBLIC_AD_EXPERIMENT, so the default and
 * only production value is "off".
 */
export const AD_EXPERIMENTS = [
  "off",
  "result",
  "mobile-sticky",
  "guide-contextual",
  "sponsor-section",
] as const;

export type AdExperiment = (typeof AD_EXPERIMENTS)[number];

function parseExperiment(raw: string | undefined): AdExperiment {
  const value = raw?.trim().toLowerCase();
  return AD_EXPERIMENTS.find((entry) => entry !== "off" && entry === value) ?? "off";
}

/** Build-time selection. Invalid or unset values safely become "off". */
export const adExperiment: AdExperiment = parseExperiment(process.env.NEXT_PUBLIC_AD_EXPERIMENT);

/** The one hostname allowed to show experiments, besides localhost. */
export const stagingHost = (process.env.NEXT_PUBLIC_STAGING_HOST ?? "").trim().toLowerCase();

export function adExperimentEnabled(id: Exclude<AdExperiment, "off">): boolean {
  return adExperiment === id;
}

/** True only on localhost or the explicitly configured private staging host. */
export function isStagingHost(hostname: string, configuredHost: string = stagingHost): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return true;
  const allowed = configuredHost.replace(/^\[|\]$/g, "");
  return Boolean(allowed) && host === allowed;
}
