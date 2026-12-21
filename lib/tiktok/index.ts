import { cacheWriter, cacheDelete, cacheGet, cacheSet, runOnce } from "@/lib/cache";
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
  /** Overall deadline or client-disconnect signal; cancels provider work. */
  signal?: AbortSignal;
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

  const resolved = await resolveShortLink(parsed, options.signal);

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

  const build = async (signal: AbortSignal): Promise<VideoInfo> => {
    const writer = cacheWriter(cacheKey, signal);
    try {
      const video = await extractVideo(resolved, signal);
      if (writer.current()) cacheSet(cacheKey, video, CACHE_TTL_MS);
      return video;
    } finally {
      writer.close();
    }
  };

  const video = await runOnce(options.fresh ? cacheKey + ":fresh" : cacheKey, build, {
    signal: options.signal, deadlineMs: 25_000,
  });

  return { video, cached: false };
}

async function extractVideo(parsed: ParsedTikTokUrl, signal?: AbortSignal): Promise<VideoInfo> {
  let lastError: unknown = null;

  // 4-tier waterfall: yt-dlp bridge → TikWM (HD verified) → page hydration →
  // embed player. Each tier owns the budget its real work needs (see the
  // per-tier timeoutMs below); the caller's overall deadline signal cancels
  // the tier that is running and stops the loop. Cooling-down providers are
  // deprioritized for 60s after 3 straight failures.
  try {
    const extracted = await runWaterfall(
      [
      {
        // Universal tier FIRST (lt-dlp bridge → local binary): the Android/API
        // player signatures survive the datacenter-IP bot walls that knock out
        // the web extractors. On any failure it falls through to TikWM, so
        // add nothing here — the waterfall keeps deprioritizing dead tiers.
        name: "tiktok:ytdlp",
        // The bridge resolves in ~1-3s; the 4.5s waterfall budget is too
        // tight for a cold yt-dlp run, so this tier owns a dedicated one.
        timeoutMs: 9_000,
        fn: (tierSignal) => fetchFromYtdlp(parsed.url, parsed.videoId, tierSignal),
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
      ],
      { signal },
    );
    return withDownloadLinks(extracted);
  } catch (error) {
    lastError = error;
    // A cancelled request must stop here: no oEmbed probe and no fallback.
    if (signal?.aborted) throw error;
    // A private video is definitive; don't fall through to oEmbed checks.
    if (error instanceof AppError && error.code === "VIDEO_PRIVATE") throw error;
  }

  if (signal?.aborted) throw lastError instanceof Error ? lastError : new Error("Resolution cancelled");
  // Both extractors failed. Check TikTok's official oEmbed endpoint to tell
  // "video exists but media is blocked" apart from "video is gone".
  const oembed = await probeOEmbed(parsed.url, signal);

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
