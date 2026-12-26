import { AppError } from "@/lib/errors";
import { cleanCaption, DESKTOP_UA, timedFetch, withTimeoutSignal } from "@/lib/http";
import { parseInstagramUrl } from "@/lib/instagram";

const MAX_IMAGES = 20;

export interface InstagramPhotoPost {
  id: string;
  title: string;
  author: string;
  thumbnail: string | null;
  images: string[];
  canonicalUrl: string;
}

function isHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.trim().replace(/^["']|["']$/g, "");
  return /^https:\/\//.test(cleaned) ? cleaned : null;
}

function collectImageUrls(html: string): string[] {
  const decoded = html.replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
  const urls: string[] = [];
  const seen = new Set<string>();

  const patterns = [
    /"display_url"\s*:\s*"(https:[^"]+)"/g,
    /"thumbnail_src"\s*:\s*"(https:[^"]+)"/g,
    /property=["']og:image(?::secure_url)?["']\s+content=["'](https:\/\/[^"']+)["']/gi,
  ];
  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(decoded)) !== null) {
      const url = isHttpUrl(match[1]);
      if (!url || seen.has(url)) continue;
      if (/\.mp4(\?|$)/i.test(url)) continue;
      seen.add(url);
      urls.push(url);
      if (urls.length >= MAX_IMAGES) return urls;
    }
  }
  return urls;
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

  const signal = withTimeoutSignal(undefined, 15_000);
  let html: string;
  try {
    const response = await timedFetch(
      `https://www.instagram.com/p/${target.shortcode}/embed/captioned/`,
      {
        headers: {
          "User-Agent": DESKTOP_UA,
          "Accept-Language": "en-US,en;q=0.9",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        cache: "no-store",
        redirect: "manual",
        signal,
      },
      12_000,
    );
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new AppError("PROVIDER_UNAVAILABLE", "Instagram returned an unexpected response.");
    }
    html = await response.text();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      "PROVIDER_UNAVAILABLE",
      "The Instagram resolver is unreachable right now.",
      "Give it a few seconds and try again.",
    );
  }

  const images = collectImageUrls(html);
  if (images.length === 0) {
    throw new AppError(
      "UNSUPPORTED_URL",
      "That Instagram post has no downloadable photos.",
      "Video posts, Reels, and IGTV links download normally.",
    );
  }

  const titleMatch = html.match(/property=["']og:description["']\s+content=["']([^"']{1,600})["']/i);
  const authorMatch = html.match(/"username"\s*:\s*"([A-Za-z0-9._]{1,60})"/);

  return {
    id: target.shortcode,
    title: cleanCaption(titleMatch?.[1] ?? "") || "Instagram photo post",
    author: authorMatch?.[1] ?? "instagram",
    thumbnail: images[0] ?? null,
    images,
    canonicalUrl: target.canonicalUrl,
  };
}