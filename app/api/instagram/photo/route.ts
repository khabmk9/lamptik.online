import { paused, pauseResponse } from "@/lib/provider-status";
import { NextResponse, type NextRequest } from "next/server";

import { AppError, errorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { MAX_FETCH_BODY_BYTES, readBoundedJson } from "@/lib/security";
import { fetchInstagramPhotoPost } from "@/lib/instagram-photo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Same-origin attachment proxy for one carousel photo (see /api/image). */
function imageDownload(url: string, id: string, index: number): string {
  return `/api/image?${new URLSearchParams({
    p: "instagram",
    u: url,
    id,
    i: String(index),
  }).toString()}`;
}

/** Mixed-media carousel videos ride the existing media proxy. */
function videoDownload(url: string, id: string): string {
  return `/api/download?${new URLSearchParams({
    kind: "video",
    u: url,
    id,
    platform: "instagram",
  }).toString()}`;
}

export async function POST(request: NextRequest) {
  if (paused("instagram")) return pauseResponse("instagram");
  const ip = getClientIp(request.headers);
  const limit = rateLimit(`ig-photo:${ip}`, 20, 60_000);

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

  if (typeof url !== "string" || !url.trim()) {
    return errorResponse(
      new AppError(
        "INVALID_URL",
        "Paste an Instagram post link first.",
        "Photo posts use /p/… — videos belong on the video downloader.",
      ),
    );
  }

  if (url.length > 2_048) {
    return errorResponse(new AppError("INVALID_URL", "That link is too long to be a valid post URL."));
  }

  try {
    const post = await fetchInstagramPhotoPost(url);

    // Slide numbers count photos only, so the attachment filename and the ZIP
    // entry name for the same photo always agree.
    let imageOrdinal = 0;

    return NextResponse.json(
      {
        ok: true,
        post: {
          id: post.id,
          title: post.title,
          author: post.author,
          thumbnail: post.thumbnail,
          canonicalUrl: post.canonicalUrl,
          isCarousel: post.isCarousel,
          items: post.items.map((item, index) => {
            if (item.kind === "image") {
              imageOrdinal += 1;
              return {
                index: index + 1,
                kind: item.kind,
                url: item.url,
                download: imageDownload(item.url, post.id, imageOrdinal),
                width: item.width,
                height: item.height,
              };
            }
            return {
              index: index + 1,
              kind: item.kind,
              url: item.url,
              download: videoDownload(item.url, post.id),
              width: item.width,
              height: item.height,
            };
          }),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
          "X-RateLimit-Limit": String(limit.limit),
          "X-RateLimit-Remaining": String(limit.remaining),
        },
      },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
