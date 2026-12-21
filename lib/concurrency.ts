import { AppError } from "@/lib/errors";

/**
 * Process-level bounded concurrency for resolver jobs and proxied transfers.
 *
 * One Ubuntu host has 1 vCPU and 1 GB RAM. Unbounded upstream work can pile
 * up behind slow providers; these queues cap active work and queue depth so
 * extra requests fail quickly and honestly instead of exhausting memory.
 * Cancellation removes queued work immediately.
 */
function envInt(name: string, fallback: number, min: number, max: number): number {
  const parsed = Number(process.env[name]);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(parsed)));
}

interface Waiter {
  resolve: () => void;
  reject: (error: unknown) => void;
  signal?: AbortSignal;
  onAbort?: () => void;
}

interface QueueState {
  active: number;
  waiters: Waiter[];
}

interface GlobalWithQueues {
  __lamptikResolveQueue?: QueueState;
  __lamptikTransferCount?: { active: number };
}

const globalState = globalThis as typeof globalThis & GlobalWithQueues;

function state(): QueueState {
  if (!globalState.__lamptikResolveQueue) {
    globalState.__lamptikResolveQueue = { active: 0, waiters: [] };
  }
  return globalState.__lamptikResolveQueue;
}

function abortError(): Error {
  const error = new Error("Resolution cancelled");
  error.name = "AbortError";
  return error;
}

function next(): void {
  const queue = state();
  while (queue.waiters.length > 0) {
    const waiter = queue.waiters.shift();
    if (!waiter) return;
    if (waiter.signal?.aborted) {
      if (waiter.signal && waiter.onAbort) {
        waiter.signal.removeEventListener("abort", waiter.onAbort);
      }
      waiter.reject(abortError());
      continue;
    }
    if (waiter.signal && waiter.onAbort) {
      waiter.signal.removeEventListener("abort", waiter.onAbort);
    }
    queue.active += 1;
    waiter.resolve();
    return;
  }
}

/**
 * Run one resolver job inside the bounded queue. The caller's AbortSignal is
 * respected before, during queue wait and inside the task (the task receives
 * the same signal it already passes to providers).
 */
export async function withResolveSlot<T>(
  signal: AbortSignal | undefined,
  task: () => Promise<T>,
): Promise<T> {
  if (signal?.aborted) throw abortError();
  const queue = state();
  const maxActive = envInt("RESOLVE_CONCURRENCY", 8, 1, 32);
  const maxQueue = envInt("RESOLVE_QUEUE_MAX", 64, 0, 512);

  if (queue.active >= maxActive) {
    if (queue.waiters.length >= maxQueue) {
      throw new AppError(
        "RATE_LIMITED",
        "The resolver is busy right now.",
        "Please try again in a moment.",
      );
    }
    await new Promise<void>((resolve, reject) => {
      const waiter: Waiter = { resolve, reject, signal };
      if (signal) {
        const onAbort = () => {
          const index = queue.waiters.indexOf(waiter);
          if (index >= 0) queue.waiters.splice(index, 1);
          reject(abortError());
        };
        waiter.onAbort = onAbort;
        signal.addEventListener("abort", onAbort, { once: true });
      }
      queue.waiters.push(waiter);
    });
  } else {
    queue.active += 1;
  }

  try {
    if (signal?.aborted) throw abortError();
    return await task();
  } finally {
    queue.active = Math.max(0, queue.active - 1);
    next();
  }
}

/**
 * Bounded active proxied transfers. Hand-offs (302) are not held: the
 * browser's own connection carries those bytes, not this server.
 */
function transferState(): { active: number } {
  if (!globalState.__lamptikTransferCount) {
    globalState.__lamptikTransferCount = { active: 0 };
  }
  return globalState.__lamptikTransferCount;
}

export function tryAcquireTransferSlot(): (() => void) | null {
  const limit = envInt("DOWNLOAD_CONCURRENCY", 32, 1, 128);
  const stateRef = transferState();
  if (stateRef.active >= limit) return null;
  stateRef.active += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    stateRef.active = Math.max(0, stateRef.active - 1);
  };
}
