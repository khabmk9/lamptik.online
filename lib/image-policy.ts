import { AppError } from "@/lib/errors";
import { isBlockedHost } from "@/lib/security";

/**
 * Platform-scoped image policy for /api/image and the bounded ZIP builder.
 *
 * Only the listed CDN hosts of the requested platform are accepted — the
 * endpoint stays a same-origin attachment helper for slideshow photos, never
 * a general-purpose image proxy. Every hop must stay https, public and inside
 * that platform's own allowlist.
 */

export type ImagePlatform = "tiktok" | "instagram";

/** Upper bound for one image streamed by /api/image. */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
/** Upper bounds for the bounded download-all archive. */
export const MAX_ZIP_IMAGES = 10;
export const MAX_ZIP_BYTES = 40 * 1024 * 1024;

interface ImagePlatformPolicy {
  readonly hosts: readonly string[];
  readonly referer: string;
}

const POLICIES: Record<ImagePlatform, ImagePlatformPolicy> = {
  tiktok: {
    hosts: [
      "tiktokcdn.com",
      "tiktokcdn-us.com",
      "tiktokcdn-eu.com",
      "tiktokcdn-asia.com",
      "tikwm.com",
      "ibytedtos.com",
      "byteoversea.com",
    ],
    referer: "https://www.tikwm.com/",
  },
  instagram: {
    hosts: ["cdninstagram.com"],
    referer: "https://www.instagram.com/",
  },
};

/**
 * Legacy links carry no `p` parameter and were always TikTok slides. Unknown
 * values are rejected instead of guessed.
 */
export function parseImagePlatform(raw: string | null): ImagePlatform {
  if (!raw) return "tiktok";
  if (raw === "tiktok" || raw === "instagram") return raw;
  throw new AppError("BAD_REQUEST", "That image source isn't allowed.");
}

export function isAllowedImageHost(platform: ImagePlatform, hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return POLICIES[platform].hosts.some(
    (base) => host === base || host.endsWith(`.${base}`),
  );
}

export function imageUpstreamHeaders(platform: ImagePlatform): Record<string, string> {
  return {
    "Accept-Encoding": "identity",
    Accept: "image/avif,image/webp,image/png,image/*;q=0.8",
    Referer: POLICIES[platform].referer,
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  };
}

/** https-only, no credentials, no port/hash, public host, platform allowlist. */
export function parseImageTarget(platform: ImagePlatform, raw: string | null): URL {
  if (!raw) {
    throw new AppError("BAD_REQUEST", "That image source isn't allowed.");
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError("BAD_REQUEST", "That image source isn't allowed.");
  }

  if (url.protocol !== "https:" || url.username || url.password) {
    throw new AppError("BAD_REQUEST", "That image source isn't allowed.");
  }

  if (
    url.port ||
    url.hash ||
    raw.length > 4096 ||
    !isAllowedImageHost(platform, url.hostname) ||
    isBlockedHost(url.hostname)
  ) {
    throw new AppError("BAD_REQUEST", "That image source isn't allowed.");
  }

  return url;
}

export function imageExtension(contentType: string): string {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("gif")) return "gif";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("avif")) return "avif";
  return "jpg";
}

export function safeImagePart(value: string | null, fallback: string): string {
  const cleaned = (value ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  return cleaned || fallback;
}

export function imageFilename(
  platform: ImagePlatform,
  id: string | null,
  slide: string | null,
  contentType: string,
): string {
  return `lamptik-${platform}-${safeImagePart(id, "post")}-${safeImagePart(slide, "1")}.${imageExtension(contentType)}`;
}
