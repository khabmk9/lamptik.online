import { mediaOwner, mediaRequest } from "@/lib/relay-policy";
import {
  imageFilename,
  imageUpstreamHeaders,
  MAX_IMAGE_BYTES,
  parseImagePlatform,
  parseImageTarget,
  type ImagePlatform,
} from "@/lib/image-policy";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { paused, pauseResponse } from "@/lib/provider-status";
import { NextResponse, type NextRequest } from "next/server";

import { AppError, errorResponse } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_REDIRECTS = 3;

/** Stop the stream when a CDN sends more bytes than the declared image cap. */
function boundedBody(
  body: ReadableStream<Uint8Array>,
  limit: number,
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let total = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => undefined);
        controller.error(new Error("Image exceeds size limit"));
        return;
      }
      controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason).catch(() => undefined);
    },
  });
}

/**
 * GET /api/image?p=<platform>&u=<cdn>&id=<post>&i=<slide>
 *
 * Streams one slideshow / carousel photo as an attachment. `p` selects the
 * platform allowlist and pause state (`tiktok` or `instagram`; a missing `p`
 * keeps the original TikTok behaviour). Redirects are followed by hand so
 * every hop passes the same public-host + platform-CDN gate, and the bytes
 * are piped straight through — nothing is buffered in memory.
 */
export async function GET(request: NextRequest) {
  if (request.url.length > 16384) return new Response(null, { status: 414 });

  let platform: ImagePlatform;
  try {
    platform = parseImagePlatform(request.nextUrl.searchParams.get("p"));
  } catch (error) {
    return errorResponse(error);
  }

  if (paused(platform)) return pauseResponse(platform);
  if (!rateLimit("image:" + getClientIp(request.headers), 90, 60000).ok) {
    return new Response(null, { status: 429 });
  }

  let target: URL;
  try {
    target = parseImageTarget(platform, request.nextUrl.searchParams.get("u"));
  } catch (error) {
    return errorResponse(error);
  }

  const abort = new AbortController();
  const onClientAbort = () => abort.abort();
  if (request.signal.aborted) onClientAbort();
  else request.signal.addEventListener("abort", onClientAbort, { once: true });

  const timer = setTimeout(() => abort.abort(), 15_000);

  let upstream: Response | null = null;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await mediaRequest(
        target,
        imageUpstreamHeaders(platform),
        abort.signal,
      );

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => undefined);
        if (!location) break;

        // Relative Location is resolved against the hop we just asked for.
        const next = new URL(location, target);
        target = parseImageTarget(platform, next.href);
        continue;
      }

      upstream = response;
      break;
    }
  } catch {
    return errorResponse(
      new AppError(
        "UPSTREAM_ERROR",
        "The photo CDN didn't answer.",
        "Refresh the post and try again.",
      ),
    );
  } finally {
    clearTimeout(timer);
  }

  if (!upstream || !upstream.ok || !upstream.body) {
    await upstream?.body?.cancel().catch(() => undefined);
    return errorResponse(
      new AppError(
        "UPSTREAM_ERROR",
        "That photo has expired.",
        "Paste the post again to get fresh links.",
      ),
    );
  }

  // The final hop must belong to the requested platform — a TikTok link can
  // never be served through the Instagram gate and the reverse.
  if (mediaOwner(target) !== platform) {
    await upstream.body.cancel().catch(() => undefined);
    return errorResponse(
      new AppError("BAD_REQUEST", "That image source isn't allowed."),
    );
  }

  const contentType = (upstream.headers.get("content-type") ?? "").toLowerCase();
  if (!/^image\/(jpeg|png|gif|webp|avif)(;|$)/.test(contentType)) {
    await upstream.body.cancel().catch(() => undefined);
    return errorResponse(
      new AppError(
        "UPSTREAM_ERROR",
        "That slide didn't return an image.",
        "Refresh the post and try again.",
      ),
    );
  }

  const declared = Number(upstream.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES) {
    await upstream.body.cancel().catch(() => undefined);
    return errorResponse(
      new AppError(
        "UPSTREAM_ERROR",
        "That slide is too large to save.",
        "Refresh the post and try again.",
      ),
    );
  }

  const filename = imageFilename(
    platform,
    request.nextUrl.searchParams.get("id"),
    request.nextUrl.searchParams.get("i"),
    contentType,
  );
  const length = upstream.headers.get("content-length");

  return new NextResponse(boundedBody(upstream.body, MAX_IMAGE_BYTES), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      ...(length ? { "Content-Length": length } : {}),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
