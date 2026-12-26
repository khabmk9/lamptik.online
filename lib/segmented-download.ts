/**
 * Segmented (multi-range) download engine.
 *
 * Gated by `NEXT_PUBLIC_SEGMENTED_DOWNLOADS` (see `lib/feature-flags.ts`).
 * Production stays disabled: this module is only invoked from the private
 * staging route, never from the production download flow.
 *
 * Compliance notes:
 *   - No media bytes are buffered in page memory. Chunks are written straight
 *     to disk through the File System Access API (`FileSystemWritableFileStream`).
 *   - At most 3 concurrent segments.
 *   - Strong ETag validation, exact Content-Range, byte counts, no gaps/overlaps.
 *   - Sequential (single-stream) fallback when ranges/ETag/API are unavailable.
 *   - Cancellation aborts every worker and removes the partial file.
 */

import { segmentedDownloadsEnabled } from "@/lib/feature-flags";

export const MAX_SEGMENTS = 3;

export interface ProbeResult {
  status: number;
  etag: string | null;
  contentType: string | null;
  contentEncoding?: string | null;
  contentLength?: string | null;
  contentRange: string | null;
  acceptRanges: string | null;
  total: number | null;
}

export interface SegmentResult {
  fallback: boolean;
  reason?: string;
  bytes?: number;
  segments?: number;
  sha256?: string;
  intervals?: Array<[number, number]>;
}

export function parseContentRange(value: string | null): { start: number; end: number; total: number } | null {
  const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(value || "");
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  const total = Number(m[3]);
  if (![start, end, total].every(Number.isSafeInteger) || start > end || end >= total) return null;
  return { start, end, total };
}

export function canSegment(probe: ProbeResult): boolean {
  const total = probe.total;
  const etag = probe.etag;
  return (
    probe.status === 206 &&
    probe.acceptRanges === "bytes" &&
    (!probe.contentEncoding || probe.contentEncoding.toLowerCase() === "identity") &&
    (probe.contentLength == null || probe.contentLength === "1") &&
    typeof etag === "string" &&
    /^"[^"\r\n]{8,512}"$/.test(etag) &&
    Number.isSafeInteger(total) &&
    (total as number) > 0 &&
    (total as number) <= 1_000_000_000 &&
    probe.contentRange === `bytes 0-0/${total}`
  );
}

export async function probeRange(url: string, signal?: AbortSignal): Promise<ProbeResult> {
  const res = await fetch(url, { headers: { Range: "bytes=0-0" }, signal, cache: "no-store" });
  const contentRange = res.headers.get("content-range");
  const parsed = parseContentRange(contentRange);
  const total = parsed?.total ?? null;
  const out: ProbeResult = {
    status: res.status,
    etag: res.headers.get("etag"),
    contentType: res.headers.get("content-type"),
    contentEncoding: res.headers.get("content-encoding"),
    contentLength: res.headers.get("content-length"),
    contentRange,
    acceptRanges: res.headers.get("accept-ranges"),
    total,
  };
  await res.body?.cancel().catch(() => undefined);
  return out;
}

function splitBounds(total: number, segments: number): Array<{ start: number; end: number }> {
  const bounds: Array<{ start: number; end: number }> = [];
  let start = 0;
  for (let i = 0; i < segments; i += 1) {
    const end =
      i === segments - 1
        ? total - 1
        : Math.min(total - 1, start + Math.ceil((total - start) / (segments - i)) - 1);
    bounds.push({ start, end });
    start = end + 1;
  }
  if (start !== total) throw new Error("segment bounds do not cover the file");
  return bounds;
}

export interface SegmentedDownloadOptions {
  signal?: AbortSignal;
  onProgress?: (received: number, total: number) => void;
}

/**
 * Attempt a segmented download. Returns `{ fallback: true }` when ranges/ETag
 * are unavailable so the caller can fall back to a normal single-stream
 * download link. Throws on hard failure or cancellation.
 *
 * Requires the File System Access API. When it is missing, returns fallback.
 */
export async function segmentedDownload(
  url: string,
  probe: ProbeResult,
  options: SegmentedDownloadOptions = {},
): Promise<SegmentResult> {
  if (!segmentedDownloadsEnabled()) {
    return { fallback: true, reason: "switch-disabled" };
  }
  if (typeof window === "undefined" || !("showSaveFilePicker" in window)) {
    return { fallback: true, reason: "no-file-system-access-api" };
  }
  if (!canSegment(probe)) {
    return { fallback: true, reason: "no-stable-range-representation" };
  }

  const total = probe.total as number;
  const etag = probe.etag as string;
  const segments = Math.min(MAX_SEGMENTS, Math.max(1, Math.ceil(total / (256 * 1024))));
  const bounds = splitBounds(total, segments);

  const externalSignal = options.signal;
  const controller = new AbortController();
  const onAbort = () => controller.abort(externalSignal?.reason ?? new Error("cancelled"));
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else externalSignal.addEventListener("abort", onAbort, { once: true });
  }

  if (controller.signal.aborted) {
    if (externalSignal) externalSignal.removeEventListener("abort", onAbort);
    throw (controller.signal.reason ?? new Error("cancelled"));
  }

  type WritableStreamLike = {
    truncate: (size: number) => Promise<void>;
    write: (data: { type: "write"; position: number; data: Uint8Array }) => Promise<void>;
    close: () => Promise<void>;
    abort: () => Promise<void>;
  };
  type FileHandleLike = { createWritable: () => Promise<WritableStreamLike> };
  const picker = (window as { showSaveFilePicker?: (options?: { suggestedName?: string }) => Promise<FileHandleLike> })
    .showSaveFilePicker;
  if (!picker) {
    if (externalSignal) externalSignal.removeEventListener("abort", onAbort);
    return { fallback: true, reason: "no-file-system-access-api" };
  }

  let writable: WritableStreamLike | undefined;
  try {
    const handle = await picker.call(window, { suggestedName: "download" });
    if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));

    writable = await handle.createWritable();
    if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));

    const seen: Array<{ from: number; to: number; bytes: number }> = [];
    let received = 0;

    await writable.truncate(total);
    if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));

    await Promise.all(
      bounds.map(async ({ start: from, end: to }) => {
        if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));

        const expectedRange = `bytes ${from}-${to}/${total}`;
        const res = await fetch(url, {
          headers: { Range: `bytes=${from}-${to}`, "If-Range": etag },
          signal: controller.signal,
          cache: "no-store",
        });
        const cr = res.headers.get("content-range");
        const bodyEtag = res.headers.get("etag");
        const type = res.headers.get("content-type");
        const len = res.headers.get("content-length");
        if (
          res.status !== 206 ||
          cr !== expectedRange ||
          bodyEtag !== etag ||
          type !== probe.contentType ||
          (res.headers.get("content-encoding") ?? "identity").toLowerCase() !== "identity" ||
          (len !== null && len !== String(to - from + 1))
        ) {
          await res.body?.cancel().catch(() => undefined);
          throw new Error(`segment validation failed: status=${res.status}`);
        }
        const reader = res.body?.getReader();
        if (!reader) throw new Error("no body");
        let written = 0;
        const chunkSize = to - from + 1;
        for (;;) {
          if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));
          const { value, done } = await reader.read();
          if (done) break;
          written += value.byteLength;
          if (written > chunkSize) {
            throw new Error("segment produced excess bytes");
          }
          if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));
          await writable!.write({ type: "write", position: from + (written - value.byteLength), data: value });
          if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));
          received += value.byteLength;
          options.onProgress?.(received, total);
        }
        if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));
        if (written !== chunkSize) throw new Error(`segment byte count mismatch ${written}/${chunkSize}`);
        seen.push({ from, to, bytes: written });
      }),
    );

    if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));

    seen.sort((a, b) => a.from - b.from);
    let cursor = 0;
    for (const seg of seen) {
      if (seg.from !== cursor) throw new Error("duplicate or missing byte interval");
      cursor = seg.to + 1;
    }
    if (cursor !== total) throw new Error("incomplete segmented file");

    if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));

    await writable.close();
    writable = undefined;
    if (controller.signal.aborted) throw (controller.signal.reason ?? new Error("cancelled"));

    return { fallback: false, bytes: total, segments, intervals: seen.map((s) => [s.from, s.to]) };
  } catch (error) {
    controller.abort(error);
    if (writable) {
      try {
        await writable.abort();
      } catch {
        // ignore
      }
      writable = undefined;
    }
    throw error;
  } finally {
    if (externalSignal) externalSignal.removeEventListener("abort", onAbort);
  }
}
