import { NextResponse } from "next/server";

import type { ErrorCode } from "@/lib/tiktok/types";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  INVALID_URL: 400,
  UNSUPPORTED_URL: 422,
  VIDEO_NOT_FOUND: 404,
  VIDEO_PRIVATE: 403,
  VIDEO_LIVE: 409,
  RATE_LIMITED: 429,
  PROVIDER_UNAVAILABLE: 503,
  UPSTREAM_ERROR: 502,
};

const FALLBACK_MESSAGE = "Something went wrong while resolving this video.";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly hint?: string;
  /** Optional upstream Retry-After value (seconds or HTTP date). */
  retryAfter?: string | null;

  constructor(code: ErrorCode, message: string = FALLBACK_MESSAGE, hint?: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.hint = hint;
  }
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof Error && /abort|timeout/i.test(error.message)) {
    return new AppError(
      "PROVIDER_UNAVAILABLE",
      "The resolver timed out.",
      "TikTok is responding slowly. Please try again.",
    );
  }

  return new AppError("UPSTREAM_ERROR");
}

export function errorResponse(
  error: unknown,
  extraHeaders?: HeadersInit,
  /**
   * Explicit status override. Only for a route whose failure shape is a
   * designed hand-off rather than a server fault (see /api/youtube): a 5xx
   * there would count a working fallback in Vercel's function error rate.
   */
  statusOverride?: number,
): NextResponse {
  const appError = toAppError(error);

  if (appError.code === "UPSTREAM_ERROR") {
    // Unexpected failures are useful in server logs, but never leak to clients.
    console.error("[lamptik] upstream error", appError.code);
  }

  const retryAfterHeader =
    appError.retryAfter != null ? String(appError.retryAfter) : undefined;
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.hint ? { hint: appError.hint } : {}),
        ...(retryAfterHeader ? { retryAfter: retryAfterHeader } : {}),
      },
    },
    {
      status: statusOverride ?? appError.status,
      headers: {
        "Cache-Control": "no-store",
        ...(retryAfterHeader ? { "Retry-After": retryAfterHeader } : {}),
        ...(extraHeaders as Record<string, string> | undefined),
      },
    },
  );
}
