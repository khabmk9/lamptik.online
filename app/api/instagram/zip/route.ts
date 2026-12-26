import { mediaOwner, mediaRequest } from "@/lib/relay-policy";
import {
  imageExtension,
  imageUpstreamHeaders,
  MAX_IMAGE_BYTES,
  MAX_ZIP_BYTES,
  MAX_ZIP_IMAGES,
  parseImageTarget,
  safeImagePart,
} from "@/lib/image-policy";
import { fetchInstagramPhotoPost } from "@/lib/instagram-photo";
import { buildStoredZip, type ZipEntry } from "@/lib/zip-store";
import { paused } from "@/lib/provider-status";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_REDIRECTS = 3;
const ALLOWED_TYPE = /^image\/(jpeg|png|gif|webp|avif)(;|$)/;

/**
 * A download navigation must never receive an HTML/JSON error body — Chrome
 * would save that body as the .zip. Errors stay bodyless with a reason in
 * `X-Lamptik-Error`.
 */
function zipFailure(status: number, reason: string, retryAfter?: string): Response {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Lamptik-Error": reason,
    "X-Robots-Tag": "noindex, nofollow",
  });
  if (retryAfter) headers.set("Retry-After", retryAfter);
  return new Response(null, { status, headers });
}

interface FetchedImage {
  data: Uint8Array;
  contentType: string;
}

/** Read one image through the same platform gate /api/image uses. */
async function readImageBytes(
  rawUrl: string,
  signal: AbortSignal,
  maxBytes: number,
): Promise<FetchedImage> {
  let target = parseImageTarget("instagram", rawUrl);
  let upstream: Response | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await mediaRequest(
      target,
      imageUpstreamHeaders("instagram"),
      signal,
    );
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location) break;
      target = parseImageTarget("instagram", new URL(location, target).href);
      continue;
    }
    upstream = response;
    break;
  }

  if (!upstream || !upstream.ok || !upstream.body) {
    await upstream?.body?.cancel().catch(() => undefined);
    throw new AppError("UPSTREAM_ERROR", "expired");
  }

  if (mediaOwner(target) !== "instagram") {
    await upstream.body.cancel().catch(() => undefined);
    throw new AppError("BAD_REQUEST", "denied");
  }

  const contentType = (upstream.headers.get("content-type") ?? "").toLowerCase();
  if (!ALLOWED_TYPE.test(contentType)) {
    await upstream.body.cancel().catch(() => undefined);
    throw new AppError("UPSTREAM_ERROR", "not_image");
  }

  const declared = Number(upstream.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    await upstream.body.cancel().catch(() => undefined);
    throw new AppError("RATE_LIMITED", "too_large");
  }

  const reader = upstream.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new AppError("RATE_LIMITED", "too_large");
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  const data = new Uint8Array(total);
  let position = 0;
  for (const chunk of chunks) {
    data.set(chunk, position);
    position += chunk.byteLength;
  }
  return { data, contentType };
}

function parseSelection(raw: string | null, available: number): number[] | null {
  if (!raw) return Array.from({ length: available }, (_unused, index) => index + 1);
  if (raw.length > 120 || !/^\d{1,2}(,\d{1,2})*$/.test(raw)) return null;
  const indexes = [...new Set(raw.split(",").map((part) => Number(part)))];
  if (indexes.some((value) => !Number.isInteger(value) || value < 1 || value > available)) {
    return null;
  }
  return indexes.sort((a, b) => a - b);
}

/**
 * GET /api/instagram/zip?url=<post>&i=<1,2,3>
 *
 * Download-all archive for an Instagram photo post / carousel. Every image
 * is re-checked through the platform image gate, capped per image and in
 * total, and the archive carries deterministic photo names in slide order.
 */
export async function GET(request: NextRequest) {
  if (request.url.length > 16_384) return zipFailure(414, "invalid_input");

  const ip = getClientIp(request.headers);
  const limit = rateLimit(`ig-zip:${ip}`, 6, 60_000);
  if (!limit.ok) return zipFailure(429, "rate_limited", String(limit.retryAfter));

  if (paused("instagram")) return zipFailure(503, "unavailable");

  const rawUrl = request.nextUrl.searchParams.get("url") ?? "";
  if (!rawUrl || rawUrl.length > 2_048) return zipFailure(422, "invalid_input");

  if (request.signal.aborted) return zipFailure(499, "cancelled");

  let post;
  try {
    post = await fetchInstagramPhotoPost(rawUrl);
  } catch (error) {
    if (error instanceof AppError) {
      if (error.code === "RATE_LIMITED") return zipFailure(429, "rate_limited");
      if (error.code === "PROVIDER_UNAVAILABLE" || error.code === "UPSTREAM_ERROR") {
        return zipFailure(503, "unavailable");
      }
    }
    return zipFailure(422, "unsupported");
  }

  const images = post.items.filter((item) => item.kind === "image");
  if (images.length === 0) return zipFailure(422, "no_images");

  const selection = parseSelection(request.nextUrl.searchParams.get("i"), images.length);
  if (!selection) return zipFailure(422, "invalid_selection");
  if (selection.length > MAX_ZIP_IMAGES) return zipFailure(422, "too_many_images");

  const abort = new AbortController();
  const onClientAbort = () => abort.abort();
  if (request.signal.aborted) onClientAbort();
  else request.signal.addEventListener("abort", onClientAbort, { once: true });

  try {
    const entries: ZipEntry[] = [];
    let totalBytes = 0;
    const idPart = safeImagePart(post.id, "post");

    for (const selectionIndex of selection) {
      if (abort.signal.aborted) return zipFailure(499, "cancelled");
      const media = images[selectionIndex - 1];
      const remaining = Math.min(MAX_IMAGE_BYTES, MAX_ZIP_BYTES - totalBytes);
      if (remaining <= 0) return zipFailure(422, "too_large");

      const fetched = await readImageBytes(media.url, abort.signal, remaining);
      totalBytes += fetched.data.byteLength;
      if (totalBytes > MAX_ZIP_BYTES) return zipFailure(422, "too_large");

      entries.push({
        name: `lamptik-instagram-${idPart}-${String(selectionIndex).padStart(2, "0")}.${imageExtension(fetched.contentType)}`,
        data: fetched.data,
      });
    }

    const archive = buildStoredZip(entries);

    return new Response(archive as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="lamptik-instagram-${idPart}-photos.zip"`,
        "Content-Length": String(archive.byteLength),
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (error) {
    if (abort.signal.aborted) return zipFailure(499, "cancelled");
    if (error instanceof AppError) {
      if (error.hint === "too_large") return zipFailure(422, "too_large");
      if (error.code === "BAD_REQUEST") return zipFailure(422, "denied");
      return zipFailure(502, "expired");
    }
    return zipFailure(502, "expired");
  } finally {
    request.signal.removeEventListener("abort", onClientAbort);
    abort.abort();
  }
}
