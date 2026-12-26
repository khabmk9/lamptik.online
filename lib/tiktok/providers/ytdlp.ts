import { AppError } from "@/lib/errors";
import { probeMp4 } from "@/lib/mp4";
import { universalYtdlpHit } from "@/lib/universal-ytdlp";
import type { ExtractedVideo } from "@/lib/tiktok/types";

/** A ranged probe proves this host can actually open the URL it offers. */
async function streamPlayable(
  url: string,
  cacheKey: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const probe = await probeMp4(url, {
    cacheKey,
    referer: url.includes("tikwm.com") ? "https://www.tikwm.com/" : "https://www.tiktok.com/",
    timeoutMs: 4_000,
    signal,
  });
  return probe.reachable && probe.ftyp;
}

/**
 * Universal tier (yt-dlp bridge / binary) — the FIRST member of the TikTok
 * waterfall. Returns the same ExtractedVideo contract the TikWM / page /
 * embed tiers produce, so `withDownloadLinks` attaches the same-origin proxy
 * attachments without knowing which tier answered.
 *
 * Streams deliberately expose NO `videoDirect`/`audioDirect`: yt-dlp-signed
 * TikTok CDN URLs are IP-locked to the machine that resolved them (the
 * bridge), so Server 01 must ride the same-origin /api/download proxy — the
 * Tier-1 transport that verifies and streams regardless of whose IP owns
 * the signature.
 */
export async function fetchFromYtdlp(
  url: string,
  fallbackVideoId: string | null,
  signal?: AbortSignal,
): Promise<ExtractedVideo> {
  const hit = await universalYtdlpHit(url, "tiktok", signal);

  // yt-dlp's API-host extraction returns webapp-prime `/video/tos/` URLs that
  // TikTok's CDN refuses (HTTP 403) from datacenter IPs. Never hand out a
  // stream this host cannot open: fall through to the SD rendition, then let
  // the waterfall continue to TikWM (whose CDN URLs do answer here).
  let video = hit.video;
  let videoSd = hit.videoSd && hit.videoSd !== hit.video ? hit.videoSd : null;
  if (!(await streamPlayable(video, `ytdlp:${hit.id}:primary`, signal))) {
    if (videoSd && (await streamPlayable(videoSd, `ytdlp:${hit.id}:sd`, signal))) {
      video = videoSd;
      videoSd = null;
    } else {
      throw new AppError(
        "PROVIDER_UNAVAILABLE",
        "The yt-dlp streams are not reachable from this network.",
        "The next resolver tier takes over automatically.",
      );
    }
  }

  return {
    id: hit.id || fallbackVideoId || "tiktok",
    title: hit.title || "TikTok video",
    duration: hit.duration,
    thumbnail: hit.thumbnail ?? "",
    author: {
      username: hit.author || "tiktok-user",
      nickname: hit.author || "TikTok creator",
      avatar: null,
    },
    stats: { plays: 0, likes: 0, comments: 0, shares: 0 },
    quality: "hd",
    noWatermark: true,
    source: "ytdlp",
    createdAt: null,
    musicTitle: null,
    byteSize: null,
    byteSizeSd: null,
    codec: "h264",
    streams: {
      video,
      videoDirect: null,
      videoSd,
      audio: null,
      audioDirect: null,
    },
  };
}
