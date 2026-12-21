interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_ENTRIES = 300;

/**
 * Small in-memory TTL cache. It is intentionally best-effort: on serverless
 * hosts each instance keeps its own copy, which is fine for short-lived
 * metadata. CDN URLs are signed and expire, so entries are kept brief.
 */
const store: Map<string, CacheEntry<unknown>> =
  (globalThis as typeof globalThis & { __lamptikCache?: Map<string, CacheEntry<unknown>> })
    .__lamptikCache ?? new Map<string, CacheEntry<unknown>>();

(globalThis as typeof globalThis & { __lamptikCache?: Map<string, CacheEntry<unknown>> })
  .__lamptikCache = store;

export function cacheGet<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }

  return entry.value as T;
}

export function cacheDelete(key: string): void {
  store.delete(key);
}

export function cacheSet<T>(key: string, value: T, ttlMs: number): void {
  if (store.size >= MAX_ENTRIES) {
    const now = Date.now();
    for (const [entryKey, entry] of store) {
      if (entry.expiresAt <= now || store.size >= MAX_ENTRIES) {
        store.delete(entryKey);
      }
      if (store.size < MAX_ENTRIES / 2) break;
    }
  }

  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

/**
 * Shared in-flight work with independent subscriber cancellation.
 *
 * One upstream operation runs per key. Each caller owns its own cancellation
 * signal: cancelling one caller detaches only that caller and never aborts the
 * shared work while another caller still waits. The upstream operation owns a
 * separate AbortController, aborted only when the last subscriber leaves or a
 * bounded deadline expires. A cancelled entry is removed from tracking at once,
 * so a new caller starts fresh work instead of joining cancelled work.
 */
interface SharedSubscriber {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  detach: () => void;
}

interface SharedJob {
  controller: AbortController;
  subscribers: Set<SharedSubscriber>;
  timer: ReturnType<typeof setTimeout> | null;
  done: boolean;
}

const inFlight: Map<string, SharedJob> =
  (globalThis as typeof globalThis & { __lamptikInFlight?: Map<string, SharedJob> })
    .__lamptikInFlight ?? new Map<string, SharedJob>();

(globalThis as typeof globalThis & { __lamptikInFlight?: Map<string, SharedJob> })
  .__lamptikInFlight = inFlight;

function abortError(): Error {
  const error = new Error("Resolution cancelled");
  error.name = "AbortError";
  return error;
}

export interface RunOnceOptions {
  /** The calling client's own cancellation signal. */
  signal?: AbortSignal;
  /** Bounded deadline for the shared upstream work (ms). */
  deadlineMs?: number;
}

export function runOnce<T>(
  key: string,
  task: (signal: AbortSignal) => Promise<T>,
  options: RunOnceOptions = {},
): Promise<T> {
  const clientSignal = options.signal;
  if (clientSignal?.aborted) return Promise.reject(abortError());

  let entry = inFlight.get(key);
  if (!entry) {
    const controller = new AbortController();
    const subscribers = new Set<SharedSubscriber>();
    const job: SharedJob = { controller, subscribers, timer: null, done: false };
    entry = job;

    const finish = () => {
      job.done = true;
      if (job.timer) {
        clearTimeout(job.timer);
        job.timer = null;
      }
      if (inFlight.get(key) === job) inFlight.delete(key);
    };

    if (typeof options.deadlineMs === "number" && options.deadlineMs > 0) {
      job.timer = setTimeout(() => {
        // An upstream can ignore AbortSignal. Release subscribers and the
        // in-flight key even if its promise never settles.
        finish();
        controller.abort();
        for (const sub of [...subscribers]) sub.reject(abortError());
      }, options.deadlineMs);
      (job.timer as unknown as { unref?: () => void }).unref?.();
    }

    let work: Promise<T>;
    try {
      work = Promise.resolve(task(controller.signal));
    } catch (error) {
      work = Promise.reject(error);
    }

    const settled = work.then(
      (value) => {
        finish();
        // Cancelled upstream work never resolves a subscriber.
        if (controller.signal.aborted) {
          const error = abortError();
          for (const sub of [...subscribers]) {
            subscribers.delete(sub);
            sub.reject(error);
          }
          return;
        }
        for (const sub of [...subscribers]) {
          subscribers.delete(sub);
          sub.resolve(value);
        }
      },
      (error) => {
        finish();
        for (const sub of [...subscribers]) {
          subscribers.delete(sub);
          sub.reject(error);
        }
      },
    );
    // A job whose subscribers all left can still settle; keep that handled.
    settled.catch(() => undefined);

    inFlight.set(key, job);
  }

  const job = entry;
  return new Promise<T>((resolve, reject) => {
    let detached = false;
    const sub: SharedSubscriber = {
      resolve: (value) => finishSub(undefined, value),
      reject: (error) => finishSub(error, undefined, false, true),
      detach: () => finishSub(undefined, undefined, true),
    };

    function removeAbortListener() {
      if (clientSignal && onAbort) clientSignal.removeEventListener("abort", onAbort);
    }

    function finishSub(error?: unknown, value?: unknown, silent = false, failed = false) {
      if (detached) return;
      detached = true;
      job.subscribers.delete(sub);
      removeAbortListener();
      if (silent) return;
      if (failed) reject(error);
      else resolve(value as T);
    }

    function onAbort() {
      if (detached) return;
      detached = true;
      job.subscribers.delete(sub);
      removeAbortListener();
      // Cancel upstream work only when no subscriber remains. A cancelled job
      // is dropped from tracking at once, so a new caller starts fresh work
      // rather than joining an aborted job.
      if (job.subscribers.size === 0 && !job.done) {
        job.done = true;
        if (job.timer) {
          clearTimeout(job.timer);
          job.timer = null;
        }
        if (inFlight.get(key) === job) inFlight.delete(key);
        job.controller.abort();
      }
      reject(abortError());
    }

    job.subscribers.add(sub);
    if (clientSignal?.aborted) onAbort();
    else if (clientSignal) clientSignal.addEventListener("abort", onAbort, { once: true });
  });
}

// A late, older lookup must not overwrite a refreshed signed link.
const writers = new Map<string, symbol>();
export function cacheWriter(key: string, signal: AbortSignal) {
  const id = Symbol();
  writers.set(key, id);
  const close = () => {
    if (writers.get(key) === id) writers.delete(key);
    signal.removeEventListener("abort", close);
  };
  signal.addEventListener("abort", close, { once: true });
  return { current: () => !signal.aborted && writers.get(key) === id, close };
}
