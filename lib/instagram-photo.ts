import { AppError } from "@/lib/errors";
import { cleanCaption, DESKTOP_UA, timedFetch, withTimeoutSignal } from "@/lib/http";
import { parseInstagramUrl } from "@/lib/instagram";

const MAX_ITEMS = 20;

export type InstagramMediaKind = "image" | "video";

export interface InstagramPostMedia {
  kind: InstagramMediaKind;
  url: string;
  width: number | null;
  height: number | null;
}

export interface InstagramPhotoPost {
  id: string;
  title: string;
  author: string;
  thumbnail: string | null;
  items: InstagramPostMedia[];
  canonicalUrl: string;
  isCarousel: boolean;
}

/** Post photos come from Instagram's own CDN only. */
const IMAGE_HOSTS = ["cdninstagram.com"] as const;
/** Progressive MP4s inside a mixed carousel may also sit on fbcdn. */
const VIDEO_HOSTS = ["cdninstagram.com", "fbcdn.net"] as const;

function decodeEntities(html: string): string {
  return html
    .replace(/&quot;|&#34;|&#x22;/gi, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

/**
 * Decode one level of JS string escaping. Instagram embeds its media JSON
 * inside a script string (`\"display_url\":\"https:\/\/…\"`); decoding
 * the escape layer yields the valid JSON text again while keeping inner
 * JSON string escapes intact (`\\\"` → `\"`).
 */
function jsUnescape(input: string): string {
  return input.replace(/\\(u[0-9a-fA-F]{4}|["\\/bfnrt])/g, (match, code: string) => {
    if (code[0] === "u") return String.fromCharCode(parseInt(code.slice(1), 16));
    switch (code) {
      case '"':
        return '"';
      case "\\":
        return "\\";
      case "/":
        return "/";
      case "b":
        return "\b";
      case "f":
        return "\f";
      case "n":
        return "\n";
      case "r":
        return "\r";
      case "t":
        return "\t";
      default:
        return match;
    }
  });
}

/** Unescape JSON string escapes used in URL values without touching quotes. */
function unescapeJsonStrings(input: string): string {
  return input
    .replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    )
    .replace(/\\\//g, "/");
}

/**
 * Instagram profile pictures live in the `-19` size bucket (and occasionally
 * `/vp/` paths). They never belong to a post and must not become a slide.
 */
export function isInstagramAvatarUrl(url: string): boolean {
  return /\/t[\d.]+-19\//i.test(url) || /\/vp\//i.test(url) || /profile_pic/i.test(url);
}

function hostAllowed(url: string, hosts: readonly string[]): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password) {
      return false;
    }
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    return hosts.some((base) => host === base || host.endsWith(`.${base}`));
  } catch {
    return false;
  }
}

function validMediaUrl(raw: unknown, hosts: readonly string[]): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!/^https:\/\//i.test(cleaned)) return null;
  if (cleaned.length > 4096) return null;
  if (!hostAllowed(cleaned, hosts)) return null;
  return cleaned;
}

/** Return the balanced `{...}` object that follows `"key":`. */
function objectAfterKey(source: string, key: string, maxLength = 160_000): string | null {
  const keyIndex = source.indexOf(`"${key}"`);
  if (keyIndex < 0) return null;
  const start = source.indexOf("{", keyIndex);
  if (start < 0 || start - keyIndex > 80) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  const end = Math.min(source.length, start + maxLength);

  for (let index = start; index < end; index += 1) {
    const char = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return null;
}

/** Slides of a carousel, in platform order, from `edge_sidecar_to_children`. */
function sidecarItems(entityDecoded: string): InstagramPostMedia[] {
  const slice = objectAfterKey(entityDecoded, "edge_sidecar_to_children");
  if (!slice) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(slice);
  } catch {
    return [];
  }

  const edges = (parsed as { edges?: unknown }).edges;
  if (!Array.isArray(edges)) return [];

  const items: InstagramPostMedia[] = [];
  for (const edge of edges) {
    const node =
      edge && typeof edge === "object" && "node" in edge
        ? (edge as { node?: unknown }).node
        : null;
    if (!node || typeof node !== "object") continue;
    const record = node as Record<string, unknown>;

    const dimensions =
      record.dimensions && typeof record.dimensions === "object"
        ? (record.dimensions as { width?: unknown; height?: unknown })
        : null;
    const width =
      typeof record.original_width === "number"
        ? record.original_width
        : typeof dimensions?.width === "number"
          ? dimensions.width
          : null;
    const height =
      typeof record.original_height === "number"
        ? record.original_height
        : typeof dimensions?.height === "number"
          ? dimensions.height
          : null;

    if (record.is_video === true) {
      const video = validMediaUrl(record.video_url, VIDEO_HOSTS);
      if (video) {
        items.push({ kind: "video", url: video, width, height });
        continue;
      }
    }

    const image =
      validMediaUrl(record.display_url, IMAGE_HOSTS) ??
      validMediaUrl(record.thumbnail_src, IMAGE_HOSTS);
    if (image && !isInstagramAvatarUrl(image)) {
      items.push({ kind: "image", url: image, width, height });
    }
    if (items.length >= MAX_ITEMS) break;
  }
  return items.slice(0, MAX_ITEMS);
}

function ogImage(entityDecoded: string): string | null {
  const patterns = [
    /property=["']og:image(?::secure_url)?["']\s+content=["'](https:\/\/[^"']+)["']/i,
    /content=["'](https:\/\/[^"']+)["']\s+property=["']og:image(?::secure_url)?["']/i,
  ];
  for (const pattern of patterns) {
    const match = entityDecoded.match(pattern);
    const url = validMediaUrl(match?.[1], IMAGE_HOSTS);
    if (url && !isInstagramAvatarUrl(url)) return url;
  }
  return null;
}

export interface ExtractedInstagramPhoto {
  items: InstagramPostMedia[];
  fromSidecar: boolean;
  hasVideoMarker: boolean;
}

/**
 * Pure HTML extractor. Carousel order comes from the sidecar JSON; a single
 * photo uses its own `display_url`. Profile pictures, avatars and generic
 * OpenGraph images are never promoted to slides, and `thumbnail_src` is only
 * ever used for a sidecar node — never scanned globally.
 */
export function extractInstagramPhoto(html: string): ExtractedInstagramPhoto {
  const entityDecoded = decodeEntities(html);
  const jsDecoded = jsUnescape(entityDecoded);

  // Carousel JSON appears either as HTML-escaped attributes or as a JS string
  // literal; both forms reduce to valid JSON after the matching decode.
  let items = sidecarItems(entityDecoded);
  if (items.length === 0 && jsDecoded !== entityDecoded) {
    items = sidecarItems(jsDecoded);
  }

  const hasVideoMarker =
    /"video_url"\s*:\s*"https:/.test(jsDecoded) ||
    /"is_video"\s*:\s*true/.test(jsDecoded) ||
    /"video_url"\s*:\s*"https:/.test(entityDecoded) ||
    /"is_video"\s*:\s*true/.test(entityDecoded);

  if (items.length > 0) {
    return { items, fromSidecar: true, hasVideoMarker };
  }

  // Strip profile picture values before scanning so their CDN URLs can
  // never be mistaken for post media.
  const flat = unescapeJsonStrings(jsDecoded).replace(
    /"(?:profile_pic_url(?:_hd)?|user_profile_pic_url)"\s*:\s*"[^"]*"/g,
    '""',
  );

  const seen = new Set<string>();
  const images: InstagramPostMedia[] = [];
  const pattern = /"display_url"\s*:\s*"(https:[^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(flat)) !== null) {
    const url = validMediaUrl(match[1], IMAGE_HOSTS);
    if (!url || isInstagramAvatarUrl(url) || seen.has(url)) continue;
    seen.add(url);
    images.push({ kind: "image", url, width: null, height: null });
    if (images.length >= MAX_ITEMS) break;
  }

  if (images.length === 0) {
    const fallback = ogImage(entityDecoded) ?? ogImage(jsDecoded);
    if (fallback) images.push({ kind: "image", url: fallback, width: null, height: null });
  }

  return { items: images, fromSidecar: false, hasVideoMarker };
}

/** Public helper: media items of a post in display order. */
export function extractInstagramPhotoItems(html: string): InstagramPostMedia[] {
  return extractInstagramPhoto(html).items;
}

async function fetchEmbedHtml(endpoint: string, signal: AbortSignal): Promise<string> {
  const response = await timedFetch(
    endpoint,
    {
      headers: {
        "User-Agent": DESKTOP_UA,
        "Accept-Language": "en-US,en;q=0.9",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        // Instagram answers the public embed with a login shell unless the
        // request looks like a real browser navigation (measured 2026-12-26).
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Site": "none",
        "Upgrade-Insecure-Requests": "1",
      },
      cache: "no-store",
      redirect: "manual",
      signal,
    },
    10_000,
  );

  if (response.status === 404) {
    await response.body?.cancel().catch(() => undefined);
    throw new AppError(
      "VIDEO_NOT_FOUND",
      "That Instagram post doesn't exist.",
      "The link may be mistyped or the post was removed.",
    );
  }

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location") ?? "";
    await response.body?.cancel().catch(() => undefined);
    if (/challenge|checkpoint/i.test(location)) {
      throw new AppError(
        "PROVIDER_UNAVAILABLE",
        "Instagram is challenging requests from this network.",
        "Wait a minute and try again.",
      );
    }
    if (/accounts\/login/i.test(location)) {
      throw new AppError(
        "PROVIDER_UNAVAILABLE",
        "Instagram is asking for a login from this network.",
        "This happens on public posts when Instagram rate-limits a server — wait a minute and try again.",
      );
    }
    throw new AppError("PROVIDER_UNAVAILABLE", "Instagram redirected the request unexpectedly.");
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new AppError("PROVIDER_UNAVAILABLE", "Instagram returned an unexpected response.");
  }

  return response.text();
}

export async function fetchInstagramPhotoPost(rawInput: string): Promise<InstagramPhotoPost> {
  const target = parseInstagramUrl(rawInput);
  if (!target) {
    throw new AppError(
      "INVALID_URL",
      "That isn't an Instagram post link.",
      "Supported: instagram.com/p/..., /reel/..., /tv/..., /share/... and instagr.am links.",
    );
  }

  const signal = withTimeoutSignal(undefined, 20_000);
  const endpoints = [
    `https://www.instagram.com/p/${target.shortcode}/embed/captioned/`,
    `https://www.instagram.com/p/${target.shortcode}/embed/`,
  ];

  let html = "";
  let failure: AppError | null = null;
  for (const endpoint of endpoints) {
    if (signal.aborted) break;
    try {
      html = await fetchEmbedHtml(endpoint, signal);
      if (html) break;
    } catch (error) {
      if (error instanceof AppError) {
        if (error.code === "VIDEO_NOT_FOUND") throw error;
        failure ??= error;
      } else if (!failure) {
        failure = new AppError(
          "PROVIDER_UNAVAILABLE",
          "The Instagram resolver is unreachable right now.",
          "Give it a few seconds and try again.",
        );
      }
    }
  }

  if (!html) {
    throw (
      failure ??
      new AppError(
        "PROVIDER_UNAVAILABLE",
        "The Instagram resolver is unreachable right now.",
        "Give it a few seconds and try again.",
      )
    );
  }

  const entityDecoded = decodeEntities(html);
  const extracted = extractInstagramPhoto(html);

  if (extracted.items.length === 0) {
    if (extracted.hasVideoMarker) {
      throw new AppError(
        "UNSUPPORTED_URL",
        "That Instagram post is a video, not a photo post.",
        "Paste the link in the video downloader above to save the MP4.",
      );
    }
    // Every Instagram post carries media; an embed without any media payload
    // is a temporary gate (login shell / rate limit), not an empty post.
    throw new AppError(
      "PROVIDER_UNAVAILABLE",
      "Instagram didn't return the photos for this post.",
      "This happens when Instagram rate-limits anonymous requests — wait a minute and try again.",
    );
  }

  // A single photo/video post has no sidecar: a display_url plus a video
  // marker means the post is a Reel/video, which belongs to the video tool.
  if (
    !extracted.fromSidecar &&
    extracted.items.every((item) => item.kind === "image") &&
    extracted.hasVideoMarker
  ) {
    throw new AppError(
      "UNSUPPORTED_URL",
      "That Instagram post is a video, not a photo post.",
      "Paste the link in the video downloader above to save the MP4.",
    );
  }

  const titleMatch = entityDecoded.match(
    /property=["']og:description["']\s+content=["']([^"']{1,600})["']/i,
  );
  const authorMatch = entityDecoded.match(
    /"owner"\s*:\s*\{[^}]{0,1200}?"username"\s*:\s*"([A-Za-z0-9._]{1,60})"/,
  );
  const fallbackAuthor = unescapeJsonStrings(entityDecoded).match(
    /"username"\s*:\s*"([A-Za-z0-9._]{1,60})"/,
  );

  const firstImage = extracted.items.find((item) => item.kind === "image");

  return {
    id: target.shortcode,
    title: cleanCaption(titleMatch?.[1] ?? "") || "Instagram photo post",
    author: authorMatch?.[1] ?? fallbackAuthor?.[1] ?? "instagram",
    thumbnail: firstImage?.url ?? null,
    items: extracted.items,
    canonicalUrl: target.canonicalUrl,
    isCarousel: extracted.items.length > 1 || extracted.items.some((item) => item.kind === "video"),
  };
}
