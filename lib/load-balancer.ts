/**
 * Multi-engine waterfall load balancer with per-provider timeout and a
 * lightweight in-memory circuit breaker.
 *
 * Goal: a valid TikTok / Instagram / Facebook link must NEVER hit a dead
 * end because one upstream is slow or down. Providers run in priority
 * order; the first success wins. A provider that fails 3 times in a row is
 * deprioritized for 60 seconds so subsequent users don't wait on a dead
 * upstream.
 *
 * In-memory only (per isolate): no storage, no logging, zero PII.
 */

export interface WaterfallProvider<T> {
  /** Stable id used for health tracking (e.g. "tiktok:page"). */
  name: string;
  /** Per-provider timeout, covering the provider's whole work. */
  timeoutMs: number;
  /**
   * Provider work. `signal` aborts when `timeoutMs` expires, so a losing
   * provider stops its own network work instead of running on in the
   * background and holding sockets open.
   */
  fn: (signal: AbortSignal) => Promise<T>;
}

export const WATERFALL_TIMEOUT_MS = 4_500;
const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 60_000;

interface HealthRecord {
  consecutiveFailures: number;
  coolDownUntil: number;
}

const health = new Map<string, HealthRecord>();

function getHealth(name: string): HealthRecord {
  let record = health.get(name);
  if (!record) {
    record = { consecutiveFailures: 0, coolDownUntil: 0 };
    health.set(name, record);
  }
  return record;
}

function recordSuccess(name: string): void {
  const record = getHealth(name);
  record.consecutiveFailures = 0;
  record.coolDownUntil = 0;
}

function recordFailure(name: string): void {
  const record = getHealth(name);
  record.consecutiveFailures += 1;
  if (record.consecutiveFailures >= FAILURE_THRESHOLD) {
    record.coolDownUntil = Date.now() + COOLDOWN_MS;
  }
}

/**
 * Read one provider's breaker without touching it.
 *
 * Exposed for waterfalls that have to *order* their attempts before running
 * any of them (the X/Twitter resolver has to distinguish a dead mirror from a
 * healthy mirror with nothing to serve, which `runWaterfall`'s success/failure
 * contract cannot express).
 */
export function isCoolingDown(name: string): boolean {
  const record = health.get(name);
  return record !== undefined && record.coolDownUntil > Date.now();
}

/**
 * Record the outcome of one attempt for a caller running its own loop. Same
 * counters `runWaterfall` uses, so both paths share a single breaker instead
 * of drifting apart.
 */
export function recordOutcome(name: string, ok: boolean): void {
  if (ok) recordSuccess(name);
  else recordFailure(name);
}

/** For tests / health endpoints: snapshot of current breaker state. */
export function waterfallHealthSnapshot(): Record<string, { failures: number; coolingDown: boolean }> {
  const out: Record<string, { failures: number; coolingDown: boolean }> = {};
  for (const [name, record] of health) {
    out[name] = {
      failures: record.consecutiveFailures,
      coolingDown: Date.now() < record.coolDownUntil,
    };
  }
  return out;
}

/** Error name used when the caller's own deadline/disconnect cancels work. */
function abortError(): Error {
  const error = new Error("Resolution cancelled");
  error.name = "AbortError";
  return error;
}

function runProvider<T>(provider: WaterfallProvider<T>, external?: AbortSignal): Promise<T> {
  if (external?.aborted) return Promise.reject(abortError());
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let onExternalAbort: (() => void) | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => {
        controller.abort();
        reject(new Error(`Provider "${provider.name}" timed out after ${provider.timeoutMs}ms`));
      },
      provider.timeoutMs,
    );
  });
  // The caller's overall deadline or a browser disconnect cancels the
  // provider's own network work immediately, instead of letting it finish in
  // the background after the request already lost.
  const cancelled = new Promise<never>((_, reject) => {
    if (!external) return;
    onExternalAbort = () => {
      controller.abort();
      reject(abortError());
    };
    external.addEventListener("abort", onExternalAbort, { once: true });
  });
  const cleanup = () => {
    if (timer) clearTimeout(timer);
    if (external && onExternalAbort) external.removeEventListener("abort", onExternalAbort);
  };
  let work: Promise<T>;
  try {
    work = provider.fn(controller.signal);
  } catch (error) {
    cleanup();
    return Promise.reject(error);
  }
  // A provider that ignores its signal still loses the race at timeoutMs;
  // swallowing its late rejection keeps an unhandled-rejection free log.
  work.catch(() => undefined);
  return Promise.race([work, timeout, cancelled]).finally(cleanup) as Promise<T>;
}

/**
 * Run providers in order; first success wins. Cooling-down providers are
 * tried last (not skipped outright) so a recovered upstream rejoins
 * without ever blocking a fresh one.
 *
 * `signal` is the caller's overall deadline or client-disconnect signal. It
 * cancels the provider currently running and stops the loop before any next
 * provider starts; the aborted provider is not recorded as an upstream
 * failure, so a visitor leaving the page never trips the circuit breaker.
 */
export async function runWaterfall<T>(
  providers: Array<WaterfallProvider<T>>,
  options: { signal?: AbortSignal } = {},
): Promise<T> {
  const external = options.signal;
  // Stable sort: providers with an equal breaker state keep their declared
  // priority, so the normal order is also the order callers wrote down.
  const ordered = [...providers].sort(
    (a, b) => Number(isCoolingDown(a.name)) - Number(isCoolingDown(b.name)),
  );

  let lastError: unknown = null;
  for (const provider of ordered) {
    if (external?.aborted) throw abortError();
    try {
      const result = await runProvider(provider, external);
      recordSuccess(provider.name);
      return result;
    } catch (error) {
      if (external?.aborted) throw abortError();
      recordFailure(provider.name);
      lastError = error;
    }
  }
  throw lastError ?? new Error("All waterfall providers failed without an error.");
}
