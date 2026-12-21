/**
 * Attempt-level reliability helpers shared by API routes, the log drain and
 * the private dashboard. Pure functions only: no link, video id, IP or user
 * agent is stored — just safe categories and bounded numbers.
 */

export type BrowserCategory = "chrome" | "safari" | "firefox" | "edge" | "other";

export type LinkCategory =
  | "short"
  | "photo"
  | "canonical"
  | "unsupported"
  | "invalid";

export type ErrorCategory =
  | "invalid_input"
  | "unsupported"
  | "not_found"
  | "unauthorized"
  | "unavailable"
  | "timeout"
  | "cancelled"
  | "rate_limited"
  | "upstream"
  | "unknown";

/** Anonymous client attempt id: random UUID or similar bounded token. */
export function sanitizeAttemptId(value: unknown): string {
  return typeof value === "string" && /^[A-Za-z0-9-]{8,64}$/.test(value) ? value : "";
}

/** Coarse browser family; the full user agent is never logged. */
export function browserCategory(userAgent: string | null | undefined): BrowserCategory {
  const ua = (userAgent ?? "").toLowerCase();
  if (!ua) return "other";
  if (ua.includes("edg/") || ua.includes("edgios/") || ua.includes("edga/")) return "edge";
  if (ua.includes("firefox/") || ua.includes("fxios/")) return "firefox";
  if (ua.includes("chrome/") || ua.includes("crios/") || ua.includes("chromium/")) return "chrome";
  if (ua.includes("safari/") || ua.includes("applewebkit/")) return "safari";
  return "other";
}

const SHORT_HOSTS = new Set([
  "vm.tiktok.com",
  "vt.tiktok.com",
  "fb.watch",
  "youtu.be",
  "instagr.am",
  "ig.me",
]);

const CANONICAL_SUFFIXES = [
  "tiktok.com",
  "instagram.com",
  "facebook.com",
  "fb.com",
  "youtube.com",
  "youtube-nocookie.com",
  "x.com",
  "twitter.com",
];

function hostMatches(host: string, suffix: string): boolean {
  return host === suffix || host.endsWith(`.${suffix}`);
}

/** Link shape only: never returns the URL or any identifier inside it. */
export function linkCategory(raw: string): LinkCategory {
  const value = raw.trim();
  if (!value) return "invalid";
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return "invalid";
  }
  const host = url.hostname.toLowerCase();
  if (SHORT_HOSTS.has(host)) return "short";
  if (hostMatches(host, "facebook.com") && /^\/share\//i.test(url.pathname)) return "short";
  if (!CANONICAL_SUFFIXES.some((suffix) => hostMatches(host, suffix))) return "unsupported";
  if (hostMatches(host, "tiktok.com") && /^\/@[^/]+\/photo\//i.test(url.pathname)) {
    return "photo";
  }
  return "canonical";
}

/** Map a stable API code or client reason to one closed category. */
export function errorCategory(code: string | undefined | null): ErrorCategory {
  switch ((code ?? "").trim().toUpperCase()) {
    case "INVALID_URL":
    case "BAD_REQUEST":
      return "invalid_input";
    case "UNSUPPORTED_URL":
    case "VIDEO_LIVE":
      return "unsupported";
    case "VIDEO_NOT_FOUND":
      return "not_found";
    case "VIDEO_PRIVATE":
      return "unauthorized";
    case "PROVIDER_UNAVAILABLE":
    case "PROVIDER_PAUSED":
      return "unavailable";
    case "RATE_LIMITED":
      return "rate_limited";
    case "UPSTREAM_ERROR":
      return "upstream";
    case "TIMEOUT":
      return "timeout";
    case "SUPERSEDED":
    case "CANCELLED":
      return "cancelled";
    default:
      return "unknown";
  }
}

/** Client reasons that are not API codes also need a category. */
export function reasonCategory(reason: string | undefined | null): ErrorCategory {
  const lower = (reason ?? "").trim().toLowerCase();
  if (lower === "timeout") return "timeout";
  if (lower === "network") return "upstream";
  if (lower === "superseded") return "cancelled";
  return errorCategory(reason);
}

/**
 * Latency histogram: 250 ms buckets from 0 to 30 s, plus one overflow bucket.
 * Stored as counts, so P50/P95 need no per-attempt rows in the store.
 */
export const LATENCY_BUCKET_MS = 250;
export const LATENCY_BUCKET_COUNT = 121;

export function latencyBucket(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.min(LATENCY_BUCKET_COUNT - 1, Math.floor(ms / LATENCY_BUCKET_MS));
}

export interface Histogram {
  counts: number[];
  total: number;
}

export function emptyHistogram(): Histogram {
  return { counts: Array.from({ length: LATENCY_BUCKET_COUNT }, () => 0), total: 0 };
}

/** Upper bound of the bucket that contains the requested percentile. */
export function percentileMs(histogram: Histogram, percentile: number): number | null {
  if (histogram.total <= 0) return null;
  const target = Math.ceil(histogram.total * percentile);
  let seen = 0;
  for (let index = 0; index < histogram.counts.length; index += 1) {
    seen += histogram.counts[index] ?? 0;
    if (seen >= target) {
      if (index === histogram.counts.length - 1) return 30_000;
      return (index + 1) * LATENCY_BUCKET_MS;
    }
  }
  return 30_000;
}

/** Day key in UTC, matching the existing drain counters. */
export function utcDay(at: number = Date.now()): string {
  return new Date(at).toISOString().slice(0, 10);
}

/** Safe, bounded retry count reported by the browser (0 = first try). */
export function retryCount(value: unknown): number {
  const parsed = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : 0;
  return Math.max(0, Math.min(5, parsed));
}

/** Fixed field names for the Redis hash `rb:{day}`. */
export function fetchField(
  platform: string,
  outcome: "ok" | "fail",
): string {
  return `fetch|${platform}|${outcome}`;
}

export function errorField(category: ErrorCategory): string {
  return `fetch|err|${category}`;
}

export function linkField(category: LinkCategory): string {
  return `fetch|link|${category}`;
}

export function browserField(category: BrowserCategory): string {
  return `fetch|browser|${category}`;
}

export function retryField(retry: number): string {
  return `fetch|retry|${retry}`;
}

export function latencyField(platform: string, bucket: number): string {
  return `fetch|lat|${platform}|${bucket}`;
}

export function latencyTotalField(platform: string): string {
  return `fetch|dur|${platform}`;
}

export function transferField(platform: string, outcome: string): string {
  return `xfer|${platform}|${outcome}`;
}

export function transferBytesField(platform: string): string {
  return `xfer|${platform}|bytes`;
}

export function transferDurationField(platform: string): string {
  return `xfer|${platform}|ms`;
}

export function handoffField(platform: string, format: string, delivery: string): string {
  return `handoff|${platform}|${format}|${delivery}`;
}

export function downloadFailField(platform: string, category: ErrorCategory): string {
  return `xfer|err|${platform}|${category}`;
}
