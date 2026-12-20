import { cacheDelete, cacheGet, cacheSet, runOnce } from "@/lib/cache";
import { AppError } from "@/lib/errors";
import { runWaterfall } from "@/lib/load-balancer";
import { withDownloadLinks } from "@/lib/tiktok/links";
import { parseTikTokUrl, type ParsedTikTokUrl } from "@/lib/tiktok/parse";
import { fetchFromEmbed } from "@/lib/tiktok/providers/embed";
import { fetchFromTikTokPage } from "@/lib/tiktok/providers/page";
import { probeOEmbed } from "@/lib/tiktok/providers/oembed";
import { fetchFromTikwm } from "@/lib/tiktok/providers/tikwm";
import { fetchFromYtdlp } from "@/lib/tiktok/providers/ytdlp";
import { resolveShortLink } from "@/lib/tiktok/resolve";
import type { ExtractedVideo, VideoInfo } from "@/lib/tiktok/types";

/** 3 minutes: signed CDN URLs stay fresh, repeats still resolve in <10ms. */
const CACHE_TTL_MS = 3 * 60 * 1_000;

export interface ResolveResult {
  video: VideoInfo;
  cached: boolean;
}

export interface ResolveVideoOptions {
  /** Bypass the resolver cache so the CDN URLs are freshly signed. */
  fresh?: boolean;
}

export async function resolveVideo(
  rawInput: string,
  options: ResolveVideoOptions = {},
): Promise<ResolveResult> {
  const parsed = parseTikTokUrl(rawInput);

  if (!parsed) {
    throw new AppError(
      "INVALID_URL",
      "That doesn't look like a TikTok video link.",
      "Paste a link like https://www.tiktok.com/@user/video/123… or a vt.tiktok.com short link.",
    );
  }

  if (parsed.isPhoto) {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Photo posts can't be downloaded as video.",
      "Only TikTok video posts are supported.",
    );
  }

  const resolved = await resolveShortLink(parsed);

  if (resolved.isPhoto) {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Photo posts can't be downloaded as video.",
      "Only TikTok video posts are supported.",
    );
  }

  const cacheKey = `video:${resolved.videoId ?? resolved.url}`;

  if (options.fresh) {
    cacheDelete(cacheKey);
  } else {
    const cached = cacheGet<VideoInfo>(cacheKey);
    if (cached) return { video: cached, cached: true };
  }

  const build = async (): Promise<VideoInfo> => {
    const video = await extractVideo(resolved);
    cacheSet(cacheKey, video, CACHE_TTL_MS);
    return video;
  };

  // Never join an in-flight stale resolve during a forced refresh.
  const video = options.fresh ? await build() : await runOnce(cacheKey, build);

  return { video, cached: false };
}

async function extractVideo(parsed: ParsedTikTokUrl): Promise<VideoInfo> {
  let lastError: unknown = null;

  // 3-tier waterfall: TikWM first, then page hydration, then embed player.
  // TikWM goes first on purpose: its `hdplay`/`play` URLs are stable direct
  // play streams that need no browser session cookies and don't expire mid-
  // click, so `/api/download` streams the MP4 reliably — the page/embed
  // providers return TikTok-signed CDN URLs that can expire or demand a
  // session before the user's download starts. runWaterfall enforces a
  // strict 4.5s per-provider timeout and deprioritizes a dead upstream for
  // 60s after 3 straight failures.
  try {
    const extracted = await runWaterfall([
      {
        // Universal tier FIRST (lt-dlp bridge → local binary): the Android/API
        // player signatures survive the datacenter-IP bot walls that knock out
        // the web extractors. On any failure it falls through to TikWM, so
        // add nothing here — the waterfall keeps deprioritizing dead tiers.
        name: "tiktok:ytdlp",
        // The bridge resolves in ~1-3s; the 4.5s waterfall budget is too
        // tight for a cold yt-dlp run, so this tier owns a dedicated one.
        timeoutMs: 9_000,
        fn: () => fetchFromYtdlp(parsed.url, parsed.videoId),
      },
      {
        // TikWM's own request (up to 8s) plus the HD MP4 probe (up to 4s)
        // used to run under the 4.5s default budget, so a healthy answer at
        // ~5s was discarded as a timeout and the slower page/embed tiers were
        // tried instead. The tier now owns the budget its work needs.
        name: "tiktok:tikwm",
        timeoutMs: 12_000,
        fn: (signal) => fetchFromTikwm(parsed.url, signal),
      },
      {
        name: "tiktok:page",
        timeoutMs: 9_000,
        fn: (signal) => fetchFromTikTokPage(parsed.url, signal),
      },
      {
        name: "tiktok:embed",
        timeoutMs: 7_000,
        fn: (signal) => fetchFromEmbed(parsed.url, parsed.videoId, signal),
      },
    ]);
    return withDownloadLinks(extracted);
  } catch (error) {
    lastError = error;
    // A private video is definitive; don't fall through to oEmbed checks.
    if (error instanceof AppError && error.code === "VIDEO_PRIVATE") throw error;
  }

  // Both extractors failed. Check TikTok's official oEmbed endpoint to tell
  // "video exists but media is blocked" apart from "video is gone".
  const oembed = await probeOEmbed(parsed.url);

  if (oembed) {
    throw new AppError(
      "PROVIDER_UNAVAILABLE",
      "TikTok found this video, but its media CDN is blocking extraction right now.",
      "The link is valid — wait a minute and try again.",
    );
  }

  if (lastError instanceof AppError && lastError.code === "VIDEO_NOT_FOUND") {
    throw new AppError(
      lastError.code,
      lastError.message,
      lastError.hint ?? "Double-check that the video is public and still online.",
    );
  }

  throw new AppError(
    "VIDEO_NOT_FOUND",
    "We couldn't find that TikTok video.",
    "It may be private, deleted, or region-locked. Check the link and try again.",
  );
}

export type { ExtractedVideo, VideoInfo };
