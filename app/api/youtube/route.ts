import { paused, pauseResponse } from "@/lib/provider-status";
import { NextResponse, type NextRequest } from "next/server";

import { AppError, errorResponse, toAppError } from "@/lib/errors";
import { assembleYouTubeMedia } from "@/lib/media";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { MAX_FETCH_BODY_BYTES, readBoundedJson } from "@/lib/security";
import { startYouTubeResolution } from "@/lib/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * The function ceiling, and the resolver's only source for it: Next reads this
 * export statically, so it stays a literal, and `lib/youtube.ts` takes the
 * millisecond form as an argument instead of holding a second 60 s constant.
 */
export const maxDuration = 60;

/**
 * POST /api/youtube — dedicated YouTube resolver.
 *
 * The resolver starts with Innertube and can also use an explicitly configured
 * remote extractor. The retired Windows origin is excluded from endpoint
 * discovery. Piped, Invidious and the existing fallback engines handle
 * upstream failures. Definitive private, deleted or live verdicts still stop
 * the resolve.
 *
 * Every upstream refusal (rate limit from YouTube, all engines down, a
 * timeout) answers HTTP 200 with `{ ok: false, error }` on purpose: those are
 * expected provider conditions the client retries, and Vercel counts each 5xx
 * as a function error. Genuine input/video errors keep their 4xx so real
 * breakage stays visible.
 */
export async function POST(request: NextRequest) {
  if (paused("youtube")) return pauseResponse("youtube");
  const ip = getClientIp(request.headers);
  const limit = rateLimit(`youtube:${ip}`, 35, 60_000);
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
  const force = Boolean(
    body && typeof body === "object" && "force" in body &&
    (body as { force?: unknown }).force === true,
  );
  // Same anonymous attempt id as /api/fetch — see the note there.
  const rawAttempt =
    body && typeof body === "object" && "attempt" in body
      ? (body as { attempt?: unknown }).attempt
      : undefined;
  const attempt =
    typeof rawAttempt === "string" && /^[A-Za-z0-9-]{8,64}$/.test(rawAttempt)
      ? rawAttempt
      : "";

  const startedAt = Date.now();
  const noteOutcome = (outcome: "ok" | "fail", code?: string) => {
    try {
      console.log(
        `[fetch] ${JSON.stringify({
          platform: "youtube",
          attempt,
          outcome,
          durationMs: Date.now() - startedAt,
          ...(code ? { code } : {}),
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
        "Paste a YouTube link first.",
        "Supported: youtube.com/watch, youtu.be share links, and /shorts/ clips.",
      ),
    );
  }

  try {
    const resolution = await startYouTubeResolution(url, {
      fresh: force,
      routeLimitMs: maxDuration * 1000,
      signal: request.signal,
    });
    const { media, video } = assembleYouTubeMedia(resolution.meta, resolution.streams);
    if (media.platform !== "youtube") {
      noteOutcome("fail", "UNSUPPORTED_URL");
      return errorResponse(
        new AppError("UNSUPPORTED_URL", "That link resolved to another platform, not YouTube."),
      );
    }
    noteOutcome("ok");
    return NextResponse.json(
      { ok: true, media, video, cached: false, jobs: resolution.jobs },
      {
        headers: {
          "Cache-Control": "no-store",
          "X-RateLimit-Limit": String(limit.limit),
          "X-RateLimit-Remaining": String(limit.remaining),
        },
      },
    );
  } catch (error) {
    // 5xx → 200 soft error: a provider outage is retried by the client and
    // must not be counted as a crashed function.
    const appError = toAppError(error);
    noteOutcome("fail", appError.code);
    return errorResponse(error, undefined, appError.status >= 500 ? 200 : undefined);
  }
}
