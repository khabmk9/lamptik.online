import { detectPlatform, type PlatformType } from "@/lib/url-guard";
import { paused, pauseResponse } from "@/lib/provider-status";
import { NextResponse, type NextRequest } from "next/server";

import { AppError, errorResponse, toAppError } from "@/lib/errors";
import { resolveMedia } from "@/lib/media";
import { rateLimit } from "@/lib/rate-limit";
import {
  browserCategory,
  errorCategory,
  linkCategory,
  retryCount,
  sanitizeAttemptId,
  type LinkCategory,
} from "@/lib/reliability";
import { getClientIp } from "@/lib/request";
import { MAX_FETCH_BODY_BYTES, readBoundedJson } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/fetch — unified metadata resolver for TikTok, Instagram, and
 * Facebook. Input is SSRF-guarded and host-allowlisted before any network
 * work; results are cached 3 minutes per canonical URL so concurrent hits on
 * one viral link resolve upstream exactly once.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  // Sliding-window token bucket: max 35 resolve requests per minute per IP.
  const limit = rateLimit(`fetch:${ip}`, 35, 60_000);

  if (!limit.ok) {
    return errorResponse(
      new AppError(
        "RATE_LIMITED",
        "Too many requests from this address.",
        `Please wait ${limit.retryAfter}s before trying again.`,
      ),
      {
        "Retry-After": String(limit.retryAfter),
        "X-RateLimit-Limit": String(limit.limit),
        "X-RateLimit-Remaining": "0",
      },
    );
  }

  // Payload size guard: reject bodies > 4096 bytes before parsing.
  let body: unknown;
  try {
    body = await readBoundedJson(request, MAX_FETCH_BODY_BYTES);
  } catch (error) {
    return errorResponse(error);
  }

  const url =
    body && typeof body === "object" && "url" in body
      ? (body as { url?: unknown }).url
      : undefined;
  // `force` bypasses the 3-minute cache so an expired CDN URL can be
  // replaced with a freshly signed stream (the download retry path).
  const force = Boolean(
    body &&
      typeof body === "object" &&
      "force" in body &&
      (body as { force?: unknown }).force === true,
  );
  // Optional anonymous attempt id from the browser (a random UUID per submit;
  // never the link, video id or IP). Echoed on the `[fetch]` outcome line so a
  // GA4 resolve_request / resolve_success / resolve_error event can be matched
  // to the server's own outcome. Not a counter line: the log-drain ignores
  // every prefix except `[download] stream-start ` and `[resolve] `.
  const rawAttempt =
    body && typeof body === "object" && "attempt" in body
      ? (body as { attempt?: unknown }).attempt
      : undefined;
  const attempt = sanitizeAttemptId(rawAttempt);
  const rawRetry =
    body && typeof body === "object" && "retry" in body
      ? (body as { retry?: unknown }).retry
      : undefined;
  const retry = retryCount(rawRetry);
  const browser = browserCategory(request.headers.get("user-agent"));
  const link: LinkCategory = typeof url === "string" ? linkCategory(url) : "invalid";
  let stage = "validate";

  // One outcome line per resolve, never per upstream hop. The prefix is
  // distinct from `[resolve]` (the yt-dlp counter lines) on purpose. Only
  // safe categories and bounded numbers are logged: no URL, video id, IP or
  // full user agent.
  const startedAt = Date.now();
  let platform: PlatformType | null = null;
  const noteOutcome = (outcome: "ok" | "fail", code?: string) => {
    try {
      console.log(
        `[fetch] ${JSON.stringify({
          platform: platform ?? "unknown",
          attempt,
          outcome,
          stage,
          linkCategory: link,
          browser,
          retry,
          durationMs: Date.now() - startedAt,
          ...(code ? { code, errorCategory: errorCategory(code) } : {}),
        })}`,
      );
    } catch {
      // A log line must never be able to fail a resolve.
    }
  };

  if (typeof url !== "string" || !url.trim()) {
    noteOutcome("fail", "INVALID_URL");
    return errorResponse(
      new AppError(
        "INVALID_URL",
        "Paste a video link first.",
        "Supported: TikTok, Instagram (reel/p/tv/share), Facebook (videos/reels/watch/fb.watch/share), and YouTube (watch/shorts/youtu.be) links.",
      ),
    );
  }

  if (url.length > 2_048) {
    noteOutcome("fail", "INVALID_URL");
    return errorResponse(
      new AppError("INVALID_URL", "That link is too long to be a valid video URL."),
    );
  }

  try {
    platform = detectPlatform(url);
    if (platform && paused(platform)) {
      noteOutcome("fail", "PROVIDER_PAUSED");
      return pauseResponse(platform);
    }
    // assertInputUrl (inside resolveMedia) enforces HTTPS, private-IP
    // blocking, and the platform host allowlist before any fetch happens.
    // request.signal aborts upstream work if the client disconnects.
    stage = "resolve";
    const { media, video, cached } = await resolveMedia(url, request.signal, { fresh: force });
    platform = media.platform;
    noteOutcome("ok");
    return NextResponse.json(
      { ok: true, media, video, cached },
      {
        headers: {
          "Cache-Control": "no-store",
          "X-RateLimit-Limit": String(limit.limit),
          "X-RateLimit-Remaining": String(limit.remaining),
        },
      },
    );
  } catch (error) {
    // Upstream outages (503/502) answer 200 with `{ ok:false, error }` so a
    // provider hiccup is not counted as a crashed function; input, private
    // and not-found errors keep their real 4xx status.
    const appError = toAppError(error);
    noteOutcome("fail", appError.code);
    return errorResponse(error, undefined, appError.status >= 500 ? 200 : undefined);
  }
}
