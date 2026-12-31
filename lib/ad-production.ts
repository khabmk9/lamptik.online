/**
 * Production activation configuration for advertising placements.
 *
 * Separate from the staging experiments in `lib/ad-experiments.ts`. Each
 * placement below is NEW and stays OFF in production unless its own
 * build-time switch is set to a truthy value. Switches are independent so
 * one placement can be evaluated without enabling the others.
 *
 * Staging protections (host gate, staging flags) are untouched: a staging
 * experiment still only renders on localhost / 127.0.0.1 / ::1 / the
 * configured NEXT_PUBLIC_STAGING_HOST. Production placements render when
 * their switch is ON, on any host, so a production build can enable them
 * without weakening the staging guard.
 *
 * Emergency disable: set the relevant switch to an empty/false value and
 * rebuild. No placement renders without its own switch.
 *
 *   NEXT_PUBLIC_AD_PRODUCTION_UNDER_TOOL=1
 *   NEXT_PUBLIC_AD_PRODUCTION_RESPONSIVE_FOOTER=1
 *   NEXT_PUBLIC_AD_PRODUCTION_DESKTOP_SIDEBAR=1
 *   NEXT_PUBLIC_AD_PRODUCTION_CONTEXTUAL_NATIVE_CARDS=1
 *   NEXT_PUBLIC_AD_PRODUCTION_NON_OBSTRUCTIVE_MOBILE=1
 */
export const PRODUCTION_AD_PLACEMENTS = [
  "under-tool",
  "responsive-footer",
  "desktop-sidebar",
  "contextual-native-cards",
  "non-obstructive-mobile",
] as const;

export type ProductionAdPlacement = (typeof PRODUCTION_AD_PLACEMENTS)[number];

const FLAGS: Record<ProductionAdPlacement, string | undefined> = {
  "under-tool": process.env.NEXT_PUBLIC_AD_PRODUCTION_UNDER_TOOL,
  "responsive-footer": process.env.NEXT_PUBLIC_AD_PRODUCTION_RESPONSIVE_FOOTER,
  "desktop-sidebar": process.env.NEXT_PUBLIC_AD_PRODUCTION_DESKTOP_SIDEBAR,
  "contextual-native-cards":
    process.env.NEXT_PUBLIC_AD_PRODUCTION_CONTEXTUAL_NATIVE_CARDS,
  "non-obstructive-mobile":
    process.env.NEXT_PUBLIC_AD_PRODUCTION_NON_OBSTRUCTIVE_MOBILE,
};

function switchOn(raw: string | undefined): boolean {
  return ["1", "true", "on", "yes"].includes(raw?.trim().toLowerCase() ?? "");
}

/** Build-time enabled production placements. Unset switches stay OFF. */
export const enabledProductionAdPlacements: readonly ProductionAdPlacement[] =
  PRODUCTION_AD_PLACEMENTS.filter((id) => switchOn(FLAGS[id]));

export function productionAdEnabled(id: ProductionAdPlacement): boolean {
  return enabledProductionAdPlacements.includes(id);
}

/**
 * Client-side gate: true only when the production switch for this placement
 * is ON in the build. No host restriction — production placements are meant
 * for production hosts. Defaults to false on first paint.
 */
export function useProductionAdPlacement(id: ProductionAdPlacement): boolean {
  // Static env read is inlined at build time; safe to evaluate directly.
  return switchOn(FLAGS[id]);
}
