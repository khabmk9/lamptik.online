/**
 * Staging-only advertisement experiments.
 *
 * Every placement here is new and stays off unless BOTH:
 *   1. its own build-time switch is enabled (each defaults to OFF);
 *   2. the page is served from localhost, 127.0.0.1 or the explicit
 *      NEXT_PUBLIC_STAGING_HOST value (never www.lamptik.online).
 *
 * Switches are independent so one placement can be evaluated without
 * enabling the others:
 *   NEXT_PUBLIC_AD_EXPERIMENT_RESULT=1
 *   NEXT_PUBLIC_AD_EXPERIMENT_MOBILE_STICKY=1
 *   NEXT_PUBLIC_AD_EXPERIMENT_GUIDE_CONTEXTUAL=1
 *   NEXT_PUBLIC_AD_EXPERIMENT_SPONSOR_SECTION=1
 *   NEXT_PUBLIC_AD_EXPERIMENT_YOUTUBE_MOBILE=1
 *   NEXT_PUBLIC_AD_EXPERIMENT_TWITTER_INLINE=1
 *   NEXT_PUBLIC_AD_EXPERIMENT_TOOLS_CONTEXTUAL=1
 *   NEXT_PUBLIC_AD_EXPERIMENT_LEADERBOARD_RELIABILITY=1
 *   NEXT_PUBLIC_AD_EXPERIMENT_LAYOUT=1
 *
 * Production builds unset all of them, so the default is OFF. The legacy
 * single-id NEXT_PUBLIC_AD_EXPERIMENT variable is accepted only for exact
 * known ids and is still subject to the staging-host guard.
 */
export const AD_EXPERIMENTS = [
  "off",
  "result",
  "mobile-sticky",
  "guide-contextual",
  "sponsor-section",
  "youtube-mobile",
  "twitter-inline",
  "tools-contextual",
  "leaderboard-reliability",
  "layout",
  "native-cards",
] as const;

export type AdExperiment = (typeof AD_EXPERIMENTS)[number];

type ExperimentId = Exclude<AdExperiment, "off">;

// Every env read is a static NEXT_PUBLIC_* member expression so Next.js can
// inline it in the client bundle.
const FLAGS: Record<ExperimentId, string | undefined> = {
  result: process.env.NEXT_PUBLIC_AD_EXPERIMENT_RESULT,
  "mobile-sticky": process.env.NEXT_PUBLIC_AD_EXPERIMENT_MOBILE_STICKY,
  "guide-contextual": process.env.NEXT_PUBLIC_AD_EXPERIMENT_GUIDE_CONTEXTUAL,
  "sponsor-section": process.env.NEXT_PUBLIC_AD_EXPERIMENT_SPONSOR_SECTION,
  "youtube-mobile": process.env.NEXT_PUBLIC_AD_EXPERIMENT_YOUTUBE_MOBILE,
  "twitter-inline": process.env.NEXT_PUBLIC_AD_EXPERIMENT_TWITTER_INLINE,
  "tools-contextual": process.env.NEXT_PUBLIC_AD_EXPERIMENT_TOOLS_CONTEXTUAL,
  "leaderboard-reliability":
    process.env.NEXT_PUBLIC_AD_EXPERIMENT_LEADERBOARD_RELIABILITY,
  layout: process.env.NEXT_PUBLIC_AD_EXPERIMENT_LAYOUT,
  "native-cards": process.env.NEXT_PUBLIC_AD_EXPERIMENT_NATIVE_CARDS,
};

function switchOn(raw: string | undefined): boolean {
  return ["1", "true", "on", "yes"].includes(raw?.trim().toLowerCase() ?? "");
}

/** Staging page gate: build switch must be on AND the request host must be local/private. */
export function adLayoutStagingEnabled(): boolean {
  return switchOn(process.env.NEXT_PUBLIC_AD_EXPERIMENT_LAYOUT);
}

export function adNativeCardsStagingEnabled(): boolean {
  return switchOn(process.env.NEXT_PUBLIC_AD_EXPERIMENT_NATIVE_CARDS);
}

const legacy = process.env.NEXT_PUBLIC_AD_EXPERIMENT?.trim().toLowerCase();
const legacySelected: ExperimentId[] = AD_EXPERIMENTS.filter(
  (entry): entry is ExperimentId => entry !== "off" && entry === legacy,
);

/** Build-time enabled experiment ids. Unset switches stay OFF. */
export const enabledAdExperiments: readonly ExperimentId[] = (() => {
  const selected = new Set<ExperimentId>(legacySelected);
  for (const id of AD_EXPERIMENTS) {
    if (id === "off") continue;
    if (switchOn(FLAGS[id])) selected.add(id);
  }
  return [...selected];
})();

/** Backwards-compatible summary: first enabled id, or "off". */
export const adExperiment: AdExperiment = enabledAdExperiments[0] ?? "off";

/** The one hostname allowed to show experiments, besides localhost. */
export const stagingHost = (process.env.NEXT_PUBLIC_STAGING_HOST ?? "").trim().toLowerCase();

export function adExperimentEnabled(id: ExperimentId): boolean {
  return enabledAdExperiments.includes(id);
}

/** True only on localhost or the explicitly configured private staging host. */
export function isStagingHost(hostname: string, configuredHost: string = stagingHost): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return true;
  const allowed = configuredHost.replace(/^\[|\]$/g, "");
  return Boolean(allowed) && host === allowed;
}
