/**
 * Build-time feature switches.
 *
 * Every entry here defaults to OFF in production. A switch is flipped only by
 * an explicit `NEXT_PUBLIC_*` value, and any new transport that depends on it
 * must also keep its own runtime guard so a stray flag can never change
 * production behaviour on its own.
 */

/**
 * Segmented (multi-range) downloads. The prototype in `.scratch` measured a
 * ~2.76x speedup on identical files, but the client transport is not yet
 * wired into the page: downloads still go through the browser's own download
 * manager. The switch exists so the opt-in can be tested without touching
 * production. Defaults to OFF.
 */
export function segmentedDownloadsEnabled(): boolean {
  const raw = process.env.NEXT_PUBLIC_SEGMENTED_DOWNLOADS?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on" || raw === "yes";
}