/**
 * Pure helpers for the Facebook resolver's bounded retry policy.
 *
 * Kept dependency-free so they can be unit-tested without loading the
 * heavy resolver modules.
 */

export const DEFAULT_FACEBOOK_RETRY_DELAY_MS = 1_200;
export const MAX_FACEBOOK_RETRY_DELAY_MS = 5_000;

/**
 * Classify whether a Facebook resolver failure is worth a single retry.
 *
 * Definitive content states (private, deleted, unsupported, login-walled,
 * authentication-required) are never retried: a second attempt cannot change
 * the answer and only wastes upstream budget / multiplies load.
 */
export function isRecoverableFacebookError(error: unknown): boolean {
  if (error == null) return true;
  if (typeof error === "object" && "name" in (error as object)) {
    const name = String((error as { name?: unknown }).name ?? "");
    if (name === "AbortError") return false;
  }
  // Network-level throws (TypeError from fetch, timeouts) are recoverable.
  if (!(error instanceof Error) || !("code" in error)) return true;

  const code = String((error as { code?: unknown }).code ?? "");
  if (["INVALID_URL", "BAD_REQUEST", "VIDEO_PRIVATE", "VIDEO_NOT_FOUND", "UNSUPPORTED_URL",
    "RATE_LIMITED"].includes(code)) return false;

  const message = `${(error as { message?: unknown }).message ?? ""} ${(error as { hint?: unknown }).hint ?? ""}`.toLowerCase();
  if (/login page|must log in|authentication required|private video|deleted|not found|age-restricted|friends-only/.test(message)) {
    return false;
  }
  return true;
}

/**
 * Parse a Retry-After header (seconds or HTTP date) into a retry delay.
 *
 * Returns `null` when the requested delay exceeds the available retry budget
 * (MAX_FACEBOOK_RETRY_DELAY_MS): the caller must NOT retry earlier than the
 * provider permits, so it skips the automatic retry and surfaces the upstream
 * rate limit instead. Returns the fallback for a missing/invalid header.
 */
export function retryDelayFromHeader(value: string | null, fallbackMs: number): number | null {
  if (!value) return fallbackMs;
  const trimmed = value.trim();
  let delayMs: number | null = null;
  if (/^\d+$/.test(trimmed)) {
    delayMs = Number(trimmed) * 1000;
  } else if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i.test(trimmed)) {
    const dateMs = Date.parse(trimmed);
    if (Number.isFinite(dateMs)) {
      const delta = dateMs - Date.now();
      if (delta >= 0) delayMs = Math.max(0, delta);
    }
  }
  if (delayMs === null) return fallbackMs;
  if (delayMs > MAX_FACEBOOK_RETRY_DELAY_MS) return null;
  return delayMs;
}

/**
 * Sleep for `ms` milliseconds, rejecting immediately when `signal` aborts.
 */
export function cancellableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error("cancelled"));
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(signal?.reason ?? new Error("cancelled"));
    };
    timer = setTimeout(() => {
      cleanup();
      resolve();
    }, Math.max(0, ms));
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
