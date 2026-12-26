import { createHash } from "node:crypto";
import { mediaOwner, mediaRequest } from "@/lib/relay-policy";
import { paused, pauseResponse } from "@/lib/provider-status";
import { NextResponse, type NextRequest } from "next/server";

import { isBridgeHost } from "@/lib/bridge-urls";
import { tryAcquireTransferSlot } from "@/lib/concurrency";
import { AppError } from "@/lib/errors";
import { sanitizeAttemptId } from "@/lib/reliability";
import { DESKTOP_UA } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { assertPublicMediaUrl, isPublicMediaUrl } from "@/lib/security";
import { resolveVideo } from "@/lib/tiktok";
import {
  contentDisposition,
  safeFilenamePart,
  safePlatform,
  safeTitlePart,
  type DownloadPlatform,
} from "@/lib/tiktok/allowlist";

/**
 * Next.js can remove Content-Length on the wire. X-Media-Bytes carries the validated size.
 * Each pull reads at most one upstream chunk. Never use arrayBuffer here.
 *
 * Safety: every hop must stay a public https host (private/loopback targets
 * are rejected — SSRF), the upstream payload is validated (content type,
 * size, first bytes) BEFORE `Content-Disposition: attachment` is attached.
 *
 * Failure contract — never a savable junk file:
 * - An invalid input, rate limit, upstream 4xx/5xx, or a sniffed HTML/JSON
 *   error document NEVER answers the download navigation with HTML or JSON:
 *   Chrome saves any 2xx response of a download navigation as a file — a 302
 *   to our own `/?dl=…` page was literally saved as `download.html`. Invalid ranges receive 416. Other
 *   failures use a bodyless 422 (Chrome reports a failed download,
 *   nothing is saved).
 * - A 302 hand-off to the CDN happens ONLY after the target hop is probed
 *   and verified to serve a real media content type — never to an HTML page.
 * - For TikTok a dead/expired signed URL self-heals INSIDE this route: the
 *   video id is re-resolved through TikWM (`/api/?url=…`) and the request is
 *   retried once with a fresh stream instead of failing the visitor.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_REDIRECTS = 3;
const HEADER_TIMEOUT_MS = 10_000;
const SNIFF_TIMEOUT_MS = 8_000;
/** Anything smaller than this is an error page, not media. */
const MIN_MEDIA_BYTES = 5 * 1024;

// This route runs on Node. Preserve attachment semantics and Range support
// through 600 MiB, including sources that require server-side request headers.
// Operators may retain a lower explicit handoff threshold.
const DIRECT_HANDOFF_BYTES = (() => {
  const raw = Number(process.env.DOWNLOAD_DIRECT_HANDOFF_MB ?? "640");
  return (Number.isFinite(raw) && raw >= 0 ? raw : 640) * 1024 * 1024;
})();


type DownloadKind = "video" | "audio";

interface PlatformProfile {
  referer: string;
}

const PLATFORM_PROFILES: Record<DownloadPlatform, PlatformProfile> = {
  tiktok: { referer: "https://www.tiktok.com/" },
  instagram: { referer: "https://www.instagram.com/" },
  facebook: { referer: "https://www.facebook.com/" },
  youtube: { referer: "https://www.youtube.com/" },
  // X serves its MP4 renditions to any request that does not look like a
  // hotlink from a third-party site; x.com is the origin the player uses.
  twitter: { referer: "https://x.com/" },
};

/** Response types that mean "this is an error page / playlist, not media". */
const BLOCKED_TYPES =
  /^(application\/(?:json|problem\+json|xml|xhtml\+xml|javascript)|text\/|audio\/(?:mpegurl|x-mpegurl)|application\/(?:vnd\.apple\.mpegurl|x-mpegurl))/i;
const YOUTUBE_CONVERTER_HOSTS = new Set(["loader.to", "oceansaver.in"]);

/**
 * Platform CDNs whose first byte can be trusted without a probe.
 *
 * Guard #3 (`validateAndReplay`) reads the upstream's first chunk before the
 * response headers are written, so a JSON/HTML error document can never be
 * attached as an `.mp4`. That safety costs a full round trip on EVERY proxied
 * download: the visitor's browser cannot start until the CDN's first byte has
 * already travelled to our function and back.
 *
 * The hosts below are the ones the resolver just read, and they answer with a
 * definite `video/*` (or `audio/*`) type AND a real multi-megabyte
 * `Content-Length` — evidence strictly stronger than the sniff. Only in that
 * exact case is the sniff skipped, so the attachment headers leave together
 * with the CDN's first byte. Unknown hosts, `application/octet-stream`, a
 * missing length and every 206 resume keep the original validated path.
 */
const TRUSTED_MEDIA_HOSTS = [
  /(^|\.)tiktokcdn\.com$/,
  /(^|\.)tiktokcdn-us\.com$/,
  /(^|\.)tiktokv\.com$/,
  /(^|\.)tikwm\.com$/,
  /(^|\.)cdninstagram\.com$/,
  /(^|\.)fbcdn\.net$/,
];

function isTrustedMediaHost(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return TRUSTED_MEDIA_HOSTS.some((pattern) => pattern.test(host));
  } catch {
    return false;
  }
}

/** A content type that names the requested media outright, not a guess. */
function isDefiniteMediaType(contentType: string, kind: DownloadKind): boolean {
  const base = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return kind === "video" ? base.startsWith("video/") : base.startsWith("audio/");
}

function isGooglevideoUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === "googlevideo.com" || host.endsWith(".googlevideo.com");
  } catch {
    return false;
  }
}

function isYouTubeConverterUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return (
      YOUTUBE_CONVERTER_HOSTS.has(host) ||
      host.endsWith(".loader.to") ||
      host.endsWith(".oceansaver.in") ||
      host === "savenow.to" ||
      host.endsWith(".savenow.to") ||
      host === "lto2.affadaffa.com" ||
      host.endsWith(".lto2.affadaffa.com")
    );
  } catch {
    return false;
  }
}

function profileFor(platform: DownloadPlatform, upstreamUrl: string): PlatformProfile {
  try {
    const hostname = new URL(upstreamUrl).hostname.toLowerCase();
    // TikWM serves its own extracted renditions; TikTok's Referer hurts there.
    if (hostname === "tikwm.com" || hostname.endsWith(".tikwm.com")) {
      return { referer: "https://www.tikwm.com/" };
    }
    // Loader.to / OceanSaver proxy renditions (including their rotating
    // download hosts and v2 progress/CDN host) require their own Referer.
    if (isYouTubeConverterUrl(upstreamUrl)) {
      return { referer: "https://loader.to/" };
    }
  } catch {
    // URL validation already rejected malformed inputs.
  }
  return PLATFORM_PROFILES[platform];
}

function upstreamHeadersFor(platform: DownloadPlatform, upstreamUrl: string): Record<string, string> {
  const profile = profileFor(platform, upstreamUrl);
  return {
    Accept: "*/*",
    "Accept-Encoding": "identity",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: profile.referer,
    "User-Agent": DESKTOP_UA,
  };
}

/**
 * Follow redirects manually so every hop stays inside the platform's CDN
 * allowlist. Fetch's automatic redirect mode would connect to the target
 * before we could reject a hop that left the allowlist.
 */
async function fetchAllowedMedia(
  startUrl: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<{ response: Response; url: string }> {
  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await mediaRequest(new URL(currentUrl), headers, signal);

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel().catch(() => undefined);
      try {
        currentUrl = new URL(location, currentUrl).toString();
      } catch {
        throw new AppError("BAD_REQUEST", "The media server returned an invalid redirect.");
      }
      continue;
    }

    return { response, url: currentUrl };
  }

  throw new AppError(
    "UPSTREAM_ERROR",
    "The media server redirected too many times.",
    "Fetch the video again to refresh the stream.",
  );
}

/**
 * Last-resort hand-off: let the VISITOR'S browser fetch the bytes directly
 * from the CDN.
 *
 * Vercel's datacenter egress is blocked or rate-limited by some signed hosts
 * (Loader.to's `*.savenow.to` renditions, selected TikTok/Facebook edges) even
 * while the same URL serves the user's own mobile/residential IP normally. A
 * 302 turns that into a working download instead of a JSON error — and since
 * the target already passed the public-https SSRF gate, the browser can only
 * be sent to a public host.
 */
function handOffToCdn(upstreamUrl: string): Response {
  return new NextResponse(null, {
    status: 302,
    headers: {
      Location: upstreamUrl,
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

/**
 * The self-hosted yt-dlp bridge is a streaming server in its own right: it
 * answers with `Content-Length` + `Content-Disposition` and reads YouTube in
 * 1 MiB byte ranges. Relaying those bytes through the Edge function measured
 * ~15 KB/s and truncated a mid-size music video, while the same signed bridge
 * URL served a browser at ~240 KB/s — so a bridge hop is redirected, never
 * relayed. Every bridge URL is already public https and IP-independent (it
 * proxies the platform itself), so the visitor's own connection is both the
 * fastest and the only reliable transport here.
 */
async function isBridgeStreamUrl(candidate: string): Promise<boolean> {
  // Every configured host counts, not just the primary: a video resolved by the
  // cloud backup must hand off the same way the local bridge does.
  return isBridgeHost(candidate);
}

/** Attach the browser-side filename to a hand-off URL the bridge understands. */
function withDownloadName(url: string, name: string): string {
  try {
    const target = new URL(url);
    target.searchParams.set("name", name);
    return target.toString();
  } catch {
    return url;
  }
}

/**
 * Unattachable failure. Chrome never saves a non-2xx download navigation —
 * no `download.html`, no `download.json`, just the regular failed-download
 * state. This replaces the old 302-to-`/?dl=…` hand-off, which caused Chrome
 * to save OUR OWN HOMEPAGE as `download.html`.
 */
/**
 * Aggregate counter for a transfer that actually started.
 *
 * Why this exists: `download_start` in GA4 is click intent, and the hidden
 * iframe hand-off is invisible to client code — 16 starts once produced 1
 * `file_download`, which was GA4's automatic file-extension event fired by a
 * `.zip` link on /apps, not by this route. The server is the only place that
 * can witness a transfer beginning, so it records exactly that.
 *
 * What it deliberately does not contain: the link, the video id, the
 * filename, the IP, the user agent, or anything else that would identify a
 * person or a file. One structured line per started transfer — platform,
 * kind, delivery path and size — is what "did the file start" needs, and it
 * is the shape the privacy page describes. Vercel's runtime log is the store;
 * there is no database here to grow, corrupt or breach.
 */
type DownloadDelivery = "proxy" | "bridge" | "direct";

interface TransferStarted {
  delivery: DownloadDelivery;
  platform: DownloadPlatform;
  kind: DownloadKind;
  /** 200 for a full relay, 206 for a ranged resume, 302 for a CDN hand-off. */
  status: number;
  /** Upstream Content-Length when known, else null. */
  bytes: number | null;
  /** Anonymous resolve attempt id from the page; never a link or filename. */
  attempt: string;
}

function countTransferStarted(event: TransferStarted): void {
  try {
    const name = event.delivery === "proxy" ? "stream-start" : "handoff";
    console.log(`[download] ${name} ${JSON.stringify(event)}`);
  } catch {
    // A counter must never be able to fail a download.
  }
}

/** One safe failure line so the dashboard can separate failure categories. */
function noteDownloadFailure(
  request: NextRequest,
  platform: string,
  kind: string,
  category: string,
): void {
  try {
    console.log(
      `[download] fail ${JSON.stringify({
        attempt: sanitizeAttemptId(request.nextUrl.searchParams.get("attempt")),
        platform,
        kind,
        errorCategory: category,
      })}`,
    );
  } catch {
    // Logging must never change the failure response.
  }
}

/**
 * Count the first byte of a relayed body.
 *
 * A `TransformStream` only runs when the client pulls the response, so a
 * download that is cancelled before any byte arrives is not counted as
 * started. The chunk is forwarded untouched — this adds no buffering.
 */
/** Re-open the same upstream file at a byte offset after a clean early EOF or a reset upstream read. */
type SuffixResume = (offset: number) => Promise<ReadableStream<Uint8Array>>;

function countOnFirstChunk(
  source: ReadableStream<Uint8Array>,
  event: TransferStarted,
  onFinish?: () => void,
  isClientAborted?: () => boolean,
  resumeSuffix?: SuffixResume,
): ReadableStream<Uint8Array> {
  let reader = source.getReader();
  const start = Date.now();
  let bytes = 0;
  let retries = 0;
  let finished = false;
  function record(outcome: "end" | "cancel" | "error") {
    if (finished) return;
    finished = true;
    try {
      const { platform, kind, status, attempt } = event;
      console.log("[download] transfer " + JSON.stringify({
        platform, kind, status, attempt, outcome, bytes, retries, elapsed_ms: Date.now() - start,
      }));
    } catch {
      // Telemetry is a side channel; the stream owns the result.
    } finally {
      onFinish?.();
    }
  }
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        for (;;) {
          let part: ReadableStreamReadResult<Uint8Array> | null = null;
          try {
            part = await reader.read();
          } catch {
            // A reset upstream read is treated like an early EOF: retry only
            // from the exact byte offset while the object is still identical.
            part = null;
          }
          if (finished) return;
          if (part && !part.done) {
            if (event.bytes != null && bytes + part.value.byteLength > event.bytes) {
              await reader.cancel().catch(() => undefined);
              throw new Error("Excess media bytes");
            }
            if (!bytes && part.value.byteLength) countTransferStarted(event);
            bytes += part.value.byteLength;
            controller.enqueue(part.value);
            return;
          }
          if (part?.done && (event.bytes == null || bytes === event.bytes)) {
            record("end");
            controller.close();
            return;
          }
          if (isClientAborted?.()) {
            record("cancel");
            controller.error(new Error("Media transfer interrupted"));
            return;
          }
          if (!resumeSuffix || !bytes || event.bytes == null || bytes >= event.bytes || retries >= 2) {
            throw new Error("Incomplete media response");
          }
          retries += 1;
          try {
            reader.releaseLock();
          } catch {
            // An errored reader may already have released its lock.
          }
          const next = await resumeSuffix(bytes);
          if (finished) {
            await next.cancel().catch(() => undefined);
            return;
          }
          reader = next.getReader();
        }
      } catch {
        if (!finished) {
          // A visitor who closes the tab or cancels the browser download
          // aborts our upstream request; that is a cancel, not an upstream
          // error, and the dashboard must not count it as a failed transfer.
          record(isClientAborted?.() ? "cancel" : "error");
          controller.error(new Error("Media transfer interrupted"));
        }
      }
    },
    cancel(reason) {
      record("cancel");
      return reader.cancel(reason).catch(() => undefined);
    },
  }, { highWaterMark: 0 });
}

/**
 * Bodyless failure with a machine-readable reason in a response header.
 *
 * The body MUST stay empty: Chrome saves a 2xx navigation body as the file,
 * so even an error explanation in the body would become a junk download. The
 * `X-Lamptik-Error` header is safe because it is metadata, and the result
 * panel's optional HEAD probe reads it to show an actionable message and one
 * bounded re-resolve.
 */
function failDownload(reason = "upstream_unavailable"): Response {
  return new NextResponse(null, {
    // 4xx, not 5xx: a failed download navigation must never land in Vercel's
    // function-error rate, and Chrome treats any non-2xx as "download failed"
    // (nothing is saved) exactly the same way.
    status: 422,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Lamptik-Error": reason,
    "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

/**
 * TikTok self-heal inside the proxy: ONE bounded fresh resolution through the
 * normal TikTok resolver (fresh cache bypass, never the cached signed URL),
 * using the video id and author already tagged on the proxy link. The fresh
 * links are extracted from the resolver's own proxy payload and re-checked
 * against the public-media SSRF gate before use.
 */
function upstreamFromProxyLink(link: string | null | undefined): string | null {
  if (!link || !link.startsWith("/api/download?")) return null;
  const value = new URLSearchParams(link.split("?")[1] ?? "").get("u");
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !isPublicMediaUrl(url.toString())) return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function freshTikTokStreams(request: NextRequest): Promise<{ video: string | null; audio: string | null }> {
  const params = request.nextUrl.searchParams;
  const id = (params.get("id") ?? "").trim();
  const author = (params.get("author") ?? "").trim();
  if (!/^\d{6,25}$/.test(id)) return { video: null, audio: null };

  const canonical = /^[\w.-]{1,32}$/.test(author)
    ? `https://www.tiktok.com/@${author}/video/${id}`
    : `https://www.tiktok.com/video/${id}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const onClientAbort = () => controller.abort();
  request.signal.addEventListener("abort", onClientAbort, { once: true });
  try {
    const { video } = await resolveVideo(canonical, { fresh: true, signal: controller.signal });
    if (controller.signal.aborted) return { video: null, audio: null };
    return {
      video: upstreamFromProxyLink(video.downloads.video),
      audio: upstreamFromProxyLink(video.downloads.audio),
    };
  } catch {
    return { video: null, audio: null };
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", onClientAbort);
  }
}

/**
 * Hand-off guard: a 302 to the CDN is only allowed to a target whose FINAL
 * hop actually serves a real media content type. Loader.to's dead jobs and
 * some platform walls answer text/html to any IP, and a blind redirect would
 * have Chrome save that page (the `download.html` bug). Probing costs one
 * ranged fetch and kills the whole class.
 */
async function verifiedBinaryHandoff(
  upstreamUrl: string,
  platform: DownloadPlatform,
  kind: DownloadKind,
  request: NextRequest,
): Promise<Response> {
  try {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), HEADER_TIMEOUT_MS);
    try {
      const headers = upstreamHeadersFor(platform, upstreamUrl);
      headers.Range = "bytes=0-1";
      const { response, url: finalUrl } = await fetchAllowedMedia(upstreamUrl, headers, abort.signal);
      const contentType = response.headers.get("content-type") ?? "";
      await response.body?.cancel().catch(() => undefined);
      const bridgeHop = await isBridgeStreamUrl(finalUrl);
      const acceptable =
        (response.status === 200 || response.status === 206) &&
        !isUndersizedMedia(response) &&
        isAcceptableType(contentType, kind);
      // A redirect is only ever allowed to a hop that actually serves media
      // (the ranged probe above). No platform exception: a blind redirect is
      // how Chrome used to save an HTML error page as a download.
      if (acceptable) {
        // A bridge fallback still names the file: without it the browser saves
        // "stream" (or `lamptik-audio.m4a`) instead of the platform filename.
        countTransferStarted({
          delivery: bridgeHop ? "bridge" : "direct",
          platform,
          kind,
          status: 302,
          bytes: null,
          attempt: sanitizeAttemptId(request.nextUrl.searchParams.get("attempt")),
        });
        return handOffToCdn(
          bridgeHop
            ? withDownloadName(finalUrl, filenameFor(request, kind, contentType))
            : finalUrl,
        );
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Probe failed — fall through to the unattachable failure below.
  }
  noteDownloadFailure(request, platform, kind, "upstream");
  return failDownload("upstream_unavailable");
}

function toByteCount(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

// A bounded 206 still has a known payload size when the complete object
// length is unknown. matchesRange already validated both inclusive offsets.
function rangePayloadLength(contentRange: string | null): string | null {
  const match = contentRange?.match(/^bytes (\d+)-(\d+)\/(?:\d+|\*)$/i);
  return match ? String(Number(match[2]) - Number(match[1]) + 1) : null;
}

function mediaSize(headers: Headers, status: number): number | null {
  const contentRange = headers.get("content-range");
  const total = contentRange?.match(/\/(\d+)\s*$/)?.[1];
  if (total) return toByteCount(total);
  if (status === 200) return toByteCount(headers.get("content-length"));
  return null;
}

// A 206 may contain just one byte. Only reject a known undersized whole file.
function isUndersizedMedia(response: Response): boolean {
  const size = mediaSize(response.headers, response.status);
  return size !== null && size < MIN_MEDIA_BYTES;
}

/**
 * Guard #0: the upstream must actually describe media. Catches HTML/JSON
 * error documents and HLS playlists before anything is streamed.
 */
function isAcceptableType(contentType: string, kind: DownloadKind): boolean {
  const base = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!base) return true; // Some CDNs omit it; the byte sniff still runs.
  if (BLOCKED_TYPES.test(base)) return false;
  if (base === "application/octet-stream" || base === "binary/octet-stream" || base === "application/mp4") {
    return true;
  }
  return kind === "video" ? base.startsWith("video/") : base.startsWith("audio/") || base.startsWith("video/");
}

function baseMediaType(contentType: string, kind: DownloadKind): string {
  const base = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (kind === "audio") {
    return base.startsWith("audio/") ? base : "audio/mpeg";
  }
  return base.startsWith("video/") ? base : "video/mp4";
}

function extensionFor(mediaType: string, kind: DownloadKind): string {
  if (kind === "audio") return mediaType.includes("mp4") || mediaType.includes("m4a") ? "m4a" : "mp3";
  return "mp4";
}

/** First non-whitespace byte check: JSON/HTML error payloads never look like media. */
function looksLikeMedia(bytes: Uint8Array): boolean {
  let index = 0;
  // Skip UTF-8 BOM + ASCII whitespace.
  while (
    index < bytes.length &&
    index < 8 &&
    (bytes[index] === 0xef ||
      bytes[index] === 0xbb ||
      bytes[index] === 0xbf ||
      bytes[index] === 0x20 ||
      bytes[index] === 0x0a ||
      bytes[index] === 0x0d ||
      bytes[index] === 0x09)
  ) {
    index += 1;
  }
  const first = bytes[index];
  // `{`, `[`, `<` → JSON error object, JSON array, or an HTML login/wall page.
  return first !== 0x7b && first !== 0x5b && first !== 0x3c;
}

/**
 * Read the first chunk before sending headers so a JSON/HTML body can still be
 * answered with a clean 422 instead of an attachment. The chunk is replayed
 * into a pull-based stream that keeps native backpressure.
 */
async function validateAndReplay(
  body: ReadableStream<Uint8Array>,
  skipSniff: boolean,
): Promise<{ stream: ReadableStream<Uint8Array>; valid: boolean }> {
  const reader = body.getReader();
  let first: Uint8Array | null = null;
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error("sniff-timeout")), SNIFF_TIMEOUT_MS);
    });
    do {
      const result = await Promise.race([reader.read(), deadline]);
      first = result.value ?? null;
      finished = result.done;
    } while (!finished && !first?.byteLength);
  } catch {
    await reader.cancel().catch(() => undefined);
    throw new AppError(
      "UPSTREAM_ERROR",
      "The media server stalled before sending any data.",
      "Fetch the video again to refresh the signed stream.",
    );
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (finished || !first || (!skipSniff && !looksLikeMedia(first))) {
    await reader.cancel().catch(() => undefined);
    return { stream: new ReadableStream<Uint8Array>({ start: (controller) => controller.close() }), valid: false };
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      if (first && first.byteLength > 0) controller.enqueue(first);
      if (finished) controller.close();
    },
    async pull(controller) {
      try {
        const next = await reader.read();
        if (next.done) {
          controller.close();
          return;
        }
        if (next.value) controller.enqueue(next.value);
      } catch (error) {
        controller.error(error);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  return { stream, valid: true };
}

interface ParsedRequest {
  kind: DownloadKind;
  upstreamUrl: string;
  platform: DownloadPlatform;
  range: string | null;
  attempt: string;
}

function unsatisfied(contentRange: string | null = null): Response {
  const headers = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  if (contentRange && /^bytes \*\/\d+$/i.test(contentRange)) headers.set("Content-Range", contentRange);
  return new Response(null, { status: 416, headers });
}

function matchesRange(range: string, response: Response): boolean {
  const request = /^bytes=(\d*)-(\d*)$/i.exec(range);
  const actual = /^bytes (\d+)-(\d+)\/(\d+|\*)$/i.exec(response.headers.get("content-range") ?? "");
  if (!request || !actual) return false;
  const start = Number(actual[1]), end = Number(actual[2]);
  const total = actual[3] === "*" ? null : Number(actual[3]);
  if (![start, end, end - start + 1].every(Number.isSafeInteger) || start > end ||
      (total !== null && (!Number.isSafeInteger(total) || end >= total))) return false;
  const length = response.headers.get("content-length");
  if (length !== null && toByteCount(length) !== end - start + 1) return false;
  if (!request[1]) return total !== null && start === Math.max(0, total - Number(request[2])) && end === total - 1;
  if (start !== Number(request[1])) return false;
  // An open range ending early is not a complete download. Never advertise
  // the CDN's first segment as the entire movie.
  if (total === null) return !!request[2] && end === Number(request[2]);
  return end === (request[2] ? Math.min(Number(request[2]), total - 1) : total - 1);
}

function parseRequest(request: NextRequest): ParsedRequest | AppError {
  const params = request.nextUrl.searchParams;
  const kind = params.get("kind");
  // Every builder in this repo sends `u`, but `url` is accepted seamlessly —
  // an inconsistent query name must never turn a valid download link into a
  // JSON error that mobile Chrome saves as download.json.
  const upstreamUrl = params.get("u") ?? params.get("url") ?? "";

  if (kind !== "video" && kind !== "audio") {
    return new AppError("BAD_REQUEST", "Choose either a video or audio download.");
  }
  // Strict SSRF gate: https-only, no credentials, and no private/loopback
  // host — before any fetch. Each hop also needs a recognized media destination.
  try {
    const owner = mediaOwner(assertPublicMediaUrl(upstreamUrl));
    if (!owner || request.url.length > 16384 || (request.headers.get("range")?.length ?? 0) > 64)
      return new AppError("BAD_REQUEST", "Invalid media request.");
  } catch (error) {
    if (error instanceof AppError) return error;
    return new AppError("BAD_REQUEST", "That media source isn't allowed.");
  }

  return {
    kind,
    upstreamUrl,
    platform: safePlatform(params.get("platform")),
    range: request.headers.get("range"),
    attempt: sanitizeAttemptId(params.get("attempt")),
  };
}

function filenameFor(request: NextRequest, kind: DownloadKind, mediaType: string): string {
  const params = request.nextUrl.searchParams;
  const id = safeFilenamePart(params.get("id"), "video");
  const platform = safePlatform(params.get("platform"));
  // Multi-server hand-off: when the links builder tags a hop (`server=2`,
  // SnapTik's `Server NN` convention), the suffix keeps two downloads of the
  // same video from colliding in the browser's Downloads tray.
  const server = params.get("server");
  const serverTag = server === "1" || server === "2" ? `-s${server}` : "";
  // The visitor saved a video, not our brand: when the resolver passed a title
  // the file is named after the clip (plus its id, so two videos with the same
  // caption cannot overwrite each other). Without one — photo posts, direct API
  // calls — the platform/id stem is kept, because a filename that says nothing
  // is still better than one that says only "download".
  const title = safeTitlePart(params.get("title"));
  const stem = title ? `${title}-${id}` : `lamptik-${platform}-${id}`;
  return `${stem}${serverTag}.${extensionFor(mediaType, kind)}`;
}

interface AttemptArgs {
  kind: DownloadKind;
  upstreamUrl: string;
  platform: DownloadPlatform;
  range: string | null;
  attempt: string;
}

/**
 * One streaming attempt — fetch the upstream hop chain, validate it, and
 * pipe verified media bytes. Failures NEVER answer the download navigation
 * with an HTML or JSON body (Chrome saves 2xx navigation bodies):
 * - TikTok first self-heals once via TikWM (fresh signed stream).
 * - Otherwise a 302 goes out ONLY to a CDN hop verified to serve real media
 *   (ranged probe); anything else is a bodyless 422.
 */
async function attemptMedia(request: NextRequest, args: AttemptArgs, allowHeal: boolean): Promise<Response> {
  const { kind, upstreamUrl, platform, range, attempt } = args;

  // Header phase only: connect + redirects are bounded, then the timer is
  // cleared so a 500 MB body can stream for as long as the client reads it.
  const abort = new AbortController();
  const onClientAbort = () => abort.abort();
  if (request.signal.aborted) onClientAbort();
  else request.signal.addEventListener("abort", onClientAbort, { once: true });
  const headerTimer = setTimeout(() => abort.abort(), HEADER_TIMEOUT_MS);

  let upstream: Response;
  /** Final CDN hop after redirects — the target of a direct hand-off. */
  let upstreamFinalUrl = upstreamUrl;
  try {
    const headers = upstreamHeadersFor(platform, upstreamUrl);
    if (range) headers.Range = range;
    // Signed googlevideo URLs answer 403 to a plain GET but serve the whole
    // file to `bytes=0-`. Ask for that explicitly, otherwise every audio
    // download fell through to a bare 302 and arrived without a filename.
    else if (isGooglevideoUrl(upstreamUrl)) headers.Range = "bytes=0-";
    ({ response: upstream, url: upstreamFinalUrl } = await fetchAllowedMedia(
      upstreamUrl,
      headers,
      abort.signal,
    ));

    // Never turn a rejected resume into a second full download.
    if (upstream.status === 416) {
      const cr = upstream.headers.get("content-range");
      await upstream.body?.cancel().catch(() => undefined);
      return unsatisfied(cr);
    }
  } catch {
    if (platform === "tiktok") return failDownload("upstream_unavailable");
    // Network refusal / timeout toward THIS hop: keep the visitor moving.
    return recoverFromFailure(request, args, allowHeal);
  } finally {
    clearTimeout(headerTimer);
  }

  if (upstream.status !== 200 && upstream.status !== 206) {
    await upstream.body?.cancel().catch(() => undefined);
    if (platform === "tiktok" && ![403, 404, 410].includes(upstream.status)) {
      return failDownload(upstream.status === 429 ? "rate_limited" : "upstream_unavailable");
    }
    return recoverFromFailure(request, args, allowHeal);
  }

  if (!upstream.body) {
    return recoverFromFailure(request, args, allowHeal);
  }

  const upstreamType = upstream.headers.get("content-type") ?? "";
  const contentLength = toByteCount(upstream.headers.get("content-length"));
  const isPartial = upstream.status === 206;
  // Bind a strong validator to this resource without disclosing its signed
  // address or the origin's opaque tag. Never append unverified bytes.
  const tag = upstream.headers.get("etag") ?? "";
  const validator = /^"[^"\r\n]{0,512}"$/.test(tag) &&
    ["", "identity"].includes(upstream.headers.get("content-encoding") ?? "")
    ? '"' + createHash("sha256").update(JSON.stringify([upstreamFinalUrl, tag])).digest("hex") + '"'
    : null;
  const condition = request.headers.get("if-range");
  // An upstream that ignored a nonzero Range must never append a full
  // file to an existing partial download.
  if (range && !isPartial && !/^bytes=0-$/i.test(range)) {
    await upstream.body.cancel().catch(() => undefined);
    return unsatisfied();
  }
  if (range && condition !== null && (!validator || condition !== validator)) {
    await upstream.body.cancel().catch(() => undefined);
    return new Response(null, { status: 412, headers: { "Cache-Control": "no-store" } });
  }
  if (isPartial && (!matchesRange(range ?? "bytes=0-", upstream) ||
      !["", "identity"].includes(upstream.headers.get("content-encoding") ?? ""))) {
    await upstream.body.cancel().catch(() => undefined);
    return failDownload();
  }

  // Guard #1: an error document or HLS playlist is never attached as a file,
  // no matter what the URL extension says — and handing the visitor's browser
  // to the SAME URL would save the SAME error document as `download.html`.
  if (!isAcceptableType(upstreamType, kind)) {
    await upstream.body.cancel().catch(() => undefined);
    return recoverFromFailure(request, args, allowHeal);
  }

  if (isUndersizedMedia(upstream)) {
    await upstream.body.cancel().catch(() => undefined);
    return recoverFromFailure(request, args, allowHeal);
  }

  // Direct CDN fast path: when the upstream answers with its OWN
  // `Content-Disposition: attachment`, the visitor's browser can take the
  // transfer from its own IP — no relay through this function, no Netlify
  // egress cap, no second round trip.
  //
  // This is deliberately NOT a blind 302: the attachment semantics were just
  // observed on the LIVE response we are holding (same URL, same object), so
  // Chrome's download manager receives the file behaviour already proven here
  // instead of an HTML page. Only signed public CDN URLs reach this branch —
  // IP-bound googlevideo requests always arrive as 206 (`Range: bytes=0-`) and
  // are excluded by `!isPartial`.
  const cdnAttachment = /^attachment\b/i.test((upstream.headers.get("content-disposition") ?? "").trim());
  const bridgeHop = await isBridgeStreamUrl(upstreamUrl);
  if (
    !isPartial &&
    cdnAttachment &&
    contentLength !== null &&
    contentLength >= MIN_MEDIA_BYTES &&
    !bridgeHop
  ) {
    await upstream.body.cancel().catch(() => undefined);
    countTransferStarted({ delivery: "direct", platform, kind, status: 302, bytes: contentLength, attempt });
    return handOffToCdn(upstreamFinalUrl);
  }

  // A bridge hop always hands off: the response just validated is the signed
  // attachment URL itself, so no extra probe is needed and the Edge function
  // stops being the bottleneck for a large video.
  if (!isPartial && bridgeHop) {
    await upstream.body.cancel().catch(() => undefined);
    // A hand-off is a started transfer too, just on the visitor's connection
    // rather than ours; labelled separately so the two are never confused.
    countTransferStarted({ delivery: "bridge", platform, kind, status: 302, bytes: contentLength, attempt });
    return handOffToCdn(withDownloadName(upstreamUrl, filenameFor(request, kind, upstreamType)));
  }

  // Above the configured relay budget: hand the
  // transfer to the visitor's browser instead of truncating it. Only after a
  // ranged probe proves the final hop serves real media (Loader.to's dead
  // conversion jobs answer text/html to any IP — a blind redirect used to
  // save that page as `download.html`).
  // A 302 is only safe when the CDN itself sends Content-Disposition:
  // attachment (handled above). A plain CDN 302 to an inline MP4 makes the
  // browser play the file instead of saving it — measured with fbcdn on
  // 2026-12-25, where the visitor got 3.2 MB/s direct but no download began.
  // So this threshold stays high and never redirects a small Facebook file.
  if (!isPartial && contentLength !== null && contentLength >= DIRECT_HANDOFF_BYTES) {
    await upstream.body.cancel().catch(() => undefined);
    return verifiedBinaryHandoff(upstreamFinalUrl, platform, kind, request);
  }

  // Guard #3: sniff the first chunk (JSON/HTML start bytes) — except on the
  // trusted fast path below, where the headers alone are conclusive and the
  // sniff's round trip is pure latency in front of Chrome's download manager.
  const trustedStream =
    !isPartial &&
    contentLength !== null &&
    contentLength >= MIN_MEDIA_BYTES &&
    isTrustedMediaHost(upstreamFinalUrl) &&
    isDefiniteMediaType(upstreamType, kind);

  let stream: ReadableStream<Uint8Array>;
  if (trustedStream) {
    stream = upstream.body;
  } else {
    try {
      const validated = await validateAndReplay(upstream.body, isPartial);
      if (!validated.valid) {
        return recoverFromFailure(request, args, allowHeal);
      }
      stream = validated.stream;
    } catch {
      // Stalled upstream before any data: nothing was streamed yet, so the
      // failure path (never an attachable body) still applies.
      return recoverFromFailure(request, args, allowHeal);
    }
  }

  const mediaType = baseMediaType(upstreamType, kind);
  const filename = filenameFor(request, kind, mediaType);

  const headers = new Headers({
    "Content-Type": mediaType,
    "Content-Disposition": contentDisposition(filename),
    "Accept-Ranges": "bytes",
    // Signed CDN URLs must never be cached by a shared cache.
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
  });

  if (validator) headers.set("ETag", validator);

  // Forward the exact byte length (partial for 206) so mobile download
  // managers can run multi-threaded, resumable transfers.
  const contentRange = upstream.headers.get("content-range");
  // Some CDNs send chunked single ranges. Only infer an identity payload's
  // length from a complete, internally consistent Content-Range.
  const encoding = upstream.headers.get("content-encoding");
  let length = encoding && encoding !== "identity" ? null : upstream.headers.get("content-length");
  if (length === null && isPartial && (!encoding || encoding === "identity")) {
    length = rangePayloadLength(contentRange);
  }
  if (length !== null) {
    const expected = toByteCount(length);
    if (expected === null) {
      await stream.cancel().catch(() => undefined);
      return failDownload();
    }
    headers.set("Content-Length", String(expected));
    headers.set("X-Media-Bytes", String(expected));
  }

  if (isPartial && contentRange) headers.set("Content-Range", contentRange);

  // One bounded retry policy for a clean early EOF or a reset upstream read.
  // Never retry after the visitor cancels. Pin the same URL, strong ETag,
  // content type, identity encoding and exact byte interval before replaying.
  const expectedBytes = toByteCount(length);
  // Googlevideo commonly answers the initial bytes=0- request with a
  // full 206. Offsets reported by the reader are relative to this response.
  const interval = isPartial ? contentRange?.match(/^bytes (\d+)-(\d+)\/(\d+)$/i) : null;
  const firstByte = interval ? Number(interval[1]) : 0;
  const totalBytes = interval ? Number(interval[3]) : expectedBytes;
  const lastByte = interval ? Number(interval[2]) : (expectedBytes ?? 0) - 1;
  const resumeSuffix: SuffixResume | undefined =
    validator && (!isPartial || interval) && expectedBytes !== null && expectedBytes > 0
      ? async (offset) => {
          if (abort.signal.aborted) throw new Error("Client disconnected");
          const retryHeaders = upstreamHeadersFor(platform, upstreamFinalUrl);
          const nextByte = firstByte + offset;
          retryHeaders.Range = `bytes=${nextByte}-${lastByte === Number(totalBytes) - 1 ? "" : lastByte}`;
          if (tag) retryHeaders["If-Range"] = tag;
          const deadline = setTimeout(() => abort.abort(), HEADER_TIMEOUT_MS);
          try {
            const next = await mediaRequest(new URL(upstreamFinalUrl), retryHeaders, abort.signal);
            const nextType = next.headers.get("content-type") ?? "";
            const nextEncoding = next.headers.get("content-encoding") ?? "";
            const safe =
              next.status === 206 &&
              next.body !== null &&
              next.headers.get("etag") === tag &&
              nextType === upstreamType &&
              ["", "identity"].includes(nextEncoding) &&
              next.headers.get("content-range") === `bytes ${nextByte}-${lastByte}/${totalBytes}` &&
              matchesRange(retryHeaders.Range, next);
            if (!safe) {
              await next.body?.cancel().catch(() => undefined);
              throw new Error("Unsafe media resume");
            }
            return next.body as ReadableStream<Uint8Array>;
          } finally {
            clearTimeout(deadline);
          }
        }
      : undefined;

  const releaseSlot = tryAcquireTransferSlot();
  if (!releaseSlot) {
    await stream.cancel().catch(() => undefined);
    noteDownloadFailure(request, platform, kind, "rate_limited");
    return failDownload();
  }
  return new Response(
    countOnFirstChunk(
      stream,
      {
        delivery: "proxy",
        platform,
        kind,
        status: upstream.status,
        bytes: toByteCount(length),
        attempt,
      },
      () => {
        request.signal.removeEventListener("abort", onClientAbort);
        abort.abort();
        releaseSlot();
      },
      () => request.signal.aborted,
      resumeSuffix,
    ),
    { status: upstream.status, headers },
  );
}

/**
 * Failure recovery ladder — exactly one self-heal attempt, then the least
 * harmful end state for a download navigation:
 *
 * 1. TikTok (video AND audio): re-resolve a fresh stream through TikWM with
 *    the id already tagged on the link and retry once.
 * 2. Anything else: probe the CDN hop; only if the FINAL hop serves a real
 *    media content type does the visitor's browser take over the transfer
 *    (their own IP / connection). A dead Loader.to job answers text/html to
 *    every IP — that spells `download.html` — so it ends as a bodyless 422.
 */
async function recoverFromFailure(request: NextRequest, args: AttemptArgs, allowHeal: boolean): Promise<Response> {
  if (request.signal.aborted || args.range) return failDownload("range_unsupported");
  // One safe bounded retry: a TikTok failure re-resolves through TikWM once
  // (8s timeout, SSRF-checked https URLs) and retries with allowHeal=false, so
  // this ladder can never loop. If that also fails the visitor gets a 422
  // tagged tiktok_stream_expired instead of a generic bodyless failure.
  if (allowHeal && args.platform === "tiktok") {
    const healed = await freshTikTokStreams(request);
    const freshUrl = args.kind === "video" ? healed.video : healed.audio;
    if (freshUrl && freshUrl !== args.upstreamUrl) {
      const healedResponse = await attemptMedia(request, { ...args, upstreamUrl: freshUrl }, false);
      if (healedResponse.status !== 422 || ["rate_limited", "upstream_unavailable"].includes(
        healedResponse.headers.get("X-Lamptik-Error") ?? "",
      )) return healedResponse;
      noteDownloadFailure(request, args.platform, args.kind, "tiktok_stream_expired");
      return failDownload("tiktok_stream_expired");
    }
    noteDownloadFailure(request, args.platform, args.kind, "tiktok_stream_expired");
    return failDownload("tiktok_stream_expired");
  }
  if (args.platform === "tiktok") return failDownload("tiktok_stream_expired");
  const handoff = await verifiedBinaryHandoff(args.upstreamUrl, args.platform, args.kind, request);
  return handoff;
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const limit = rateLimit(`download:${ip}`, 60, 60_000);

  if (!limit.ok) {
    // A navigation download must never receive a JSON rate-limit body (mobile
    // Chrome saves it as download.json) nor redirect to an HTML page (saved
    // as download.html). Bodyless 422: a failed download, nothing saved.
    // 4xx keeps an expected upstream refusal out of Vercel's error rate.
    noteDownloadFailure(request, "unknown", "unknown", "rate_limited");
    return failDownload("rate_limited");
  }

  const parsed = parseRequest(request);
  if (!(parsed instanceof AppError)) {
    const owner = mediaOwner(new URL(parsed.upstreamUrl));
    if (paused(parsed.platform)) {
      noteDownloadFailure(request, parsed.platform, parsed.kind, "unavailable");
      return pauseResponse(parsed.platform, true);
    }
    if (owner && paused(owner)) {
      noteDownloadFailure(request, owner, parsed.kind, "unavailable");
      return pauseResponse(owner, true);
    }
  }
  if (parsed instanceof AppError) {
    noteDownloadFailure(request, "unknown", "unknown", "invalid_input");
    return failDownload("invalid_input");
  }

  if (parsed.range !== null) {
    const parts = /^bytes=(\d*)-(\d*)$/i.exec(parsed.range);
    if (!parts || !parts.slice(1).map(Number).every(Number.isSafeInteger) ||
        (!parts[1] && !Number(parts[2])) ||
        (parts[1] && parts[2] && Number(parts[1]) > Number(parts[2]))) return unsatisfied();
  }

  // A download navigation must never receive an HTML/JSON 500 page (Chrome
  // would save it). Any unexpected throw collapses to the bodyless failure
  // that Chrome renders as a failed download, and the function log keeps a
  // single line instead of a stack trace spiking Vercel's error rate.
  try {
    return await attemptMedia(request, parsed, true);
  } catch (error) {
    console.error("[download] unexpected failure", error instanceof Error ? error.name : "unknown");
    noteDownloadFailure(request, parsed.platform, parsed.kind, "upstream");
    return failDownload("upstream_unavailable");
  }
}

/**
 * Lightweight probe used by the result panel before starting a download:
 * verifies the signed URL still resolves to media (and returns its size)
 * without transferring the file. Lets the client re-resolve *before* the
 * browser navigates, so users never see a `.json` save dialog.
 */
export async function HEAD(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const limit = rateLimit(`probe:${ip}`, 120, 60_000);
  if (!limit.ok) {
    return new Response(null, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  }

  const parsed = parseRequest(request);
  if (!(parsed instanceof AppError)) {
    const owner = mediaOwner(new URL(parsed.upstreamUrl));
    if (paused(parsed.platform)) return pauseResponse(parsed.platform, true);
    if (owner && paused(owner)) return pauseResponse(owner, true);
  }
  if (parsed instanceof AppError) {
    return new Response(null, { status: parsed.status });
  }

  const { upstreamUrl, kind, platform } = parsed;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), HEADER_TIMEOUT_MS);
  const onClientAbort = () => abort.abort();
  request.signal.addEventListener("abort", onClientAbort, { once: true });

  try {
    const headers = upstreamHeadersFor(platform, upstreamUrl);
    // Ask for a single byte so even a CDN that ignores HEAD sends almost nothing.
    headers.Range = "bytes=0-0";
    const { response: upstream } = await fetchAllowedMedia(upstreamUrl, headers, abort.signal);
    await upstream.body?.cancel().catch(() => undefined);

    if (upstream.status === 429) {
      return new Response(null, { status: 429, headers: { "Cache-Control": "no-store" } });
    }
    if (platform === "tiktok" && upstream.status === 410) return failDownload("tiktok_stream_expired");
    if (upstream.status !== 200 && upstream.status !== 206) return failDownload("upstream_unavailable");
    const contentType = upstream.headers.get("content-type") ?? "";
    if (!isAcceptableType(contentType, kind) || isUndersizedMedia(upstream)) return failDownload("upstream_unavailable");
    const size = mediaSize(upstream.headers, upstream.status);
    const mediaType = baseMediaType(contentType, kind);

    return new Response(null, {
      status: 200,
      headers: {
        "Content-Type": mediaType,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store, max-age=0",
        ...(size ? { "Content-Length": String(size), "X-Media-Bytes": String(size) } : {}),
      },
    });
  } catch {
    return new Response(null, {
      status: 422,
      headers: {
        "Cache-Control": "no-store",
        "X-Lamptik-Error": "upstream_unavailable",
      },
    });
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", onClientAbort);
  }
}
