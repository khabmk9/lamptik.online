import type { ArchiveCredit } from "@/lib/archive-video";
import { cacheWriter, cacheDelete, cacheGet, cacheSet, runOnce } from "@/lib/cache";
import { withResolveSlot } from "@/lib/concurrency";
import { selectUniversalMp4 } from "@/lib/mp4";
import { AppError } from "@/lib/errors";
import { extractFacebook, type FacebookSource } from "@/lib/facebook";
import { extractInstagram, type InstagramSource } from "@/lib/instagram";
import { extractYouTube } from "@/lib/youtube";
import { universalYtdlpHit } from "@/lib/universal-ytdlp";
import { cancellableDelay, isRecoverableFacebookError, retryDelayFromHeader } from "@/lib/facebook-retry";
import { resolveVideo } from "@/lib/tiktok";
import { buildDownloadLinks, proxyDownloadLink } from "@/lib/tiktok/links";
import { isConverterAttachmentUrl, isInvidiousDirectUrl, isKnownLoaderInterstitialUrl } from "@/lib/youtube-stream-url";
import { isPublicMediaUrl } from "@/lib/security";
import type { VideoCodec, VideoInfo } from "@/lib/tiktok/types";
import { assertInputUrl, detectPlatform, type PlatformType } from "@/lib/url-guard";

export type { PlatformType };

/**
 * Unified payload shape returned by /api/fetch for every platform.
 * `videoDirect` / `audioDirect` are the provider's own public-CDN attachment
 * URLs (SnapTik `Server 01`) that the browser opens straight from its own IP;
 * `videoHd` / `videoSd` / `audioMp3` are same-origin attachment proxy URLs
 * (`/api/download?…`, Server 02) — ready to use, expire-proof for the client,
 * and server-validated against the CDN allowlist before any bytes move.
 */
export interface MediaPayload {
  archive?: ArchiveCredit;
  id: string;
  platform: PlatformType;
  title: string;
  author: string;
  authorUrl: string | null;
  thumbnail: string | null;
  duration: number;
  videoDirect: string | null;
  videoHd: string | null;
  videoSd: string | null;
  audioDirect: string | null;
  audioMp3: string | null;
  /**
   * Container of the audio file the user actually receives. The field name
   * `audioMp3` is historical: YouTube audio comes from an AAC ladder and is
   * saved as `.m4a`, while TikTok's original sound really is MPEG audio.
   * `null` means "do not promise a format" (Instagram/Facebook, unknown
   * mirrors) — the button then says just "Audio".
   */
  audioFormat: "mp3" | "m4a" | null;
  /**
   * True-MP3 download link (bridge-side ffmpeg encode), when the resolver can
   * offer one. Null everywhere else — the UI then renders only the source
   * audio button.
   */
  audioMp3Encoded: string | null;
  /** Real byte sizes from the CDN/probe, for honest button labels. */
  videoHdBytes: number | null;
  videoSdBytes: number | null;
  /** Verified codec of the primary stream. */
  videoCodec: VideoCodec;
  hasAudio?: boolean | null;
  canonicalUrl: string;
}

export interface ResolvedMedia {
  /** Consistent cross-platform shape. */
  media: MediaPayload;
  /** Full TikTok-compatible record (synthesized for Instagram/Facebook) so
   *  the existing result UI keeps working unchanged during the transition. */
  video: VideoInfo;
  cached: boolean;
}

/**
 * Resolve-hit cache: 500 users pasting one viral link → one upstream fetch.
 * Three minutes keeps repeat resolves instant while staying inside the
 * lifetime of the platforms' signed CDN URLs.
 */
const MEDIA_TTL_MS = 3 * 60 * 1_000;

/**
 * End-to-end resolve deadline for the non-YouTube platforms. The browser
 * aborts at 28s, so the server must stop before that: providers are cancelled
 * and the visitor gets a clear timeout instead of orphan work that keeps
 * running after the client gave up. Individual tier budgets still decide
 * which healthy provider wins; this only caps the worst case.
 */
const RESOLVE_DEADLINE_MS = 25_000;

/** Counter so each forced refresh gets its own in-flight slot. */


/** Map any VideoInfo (real TikTok or synthesized IG/FB) to the unified shape. */
function mediaFromVideo(video: VideoInfo, canonicalUrl: string): MediaPayload {
  const isHd = video.quality === "hd";
  const platform: PlatformType =
    video.source === "instagram"
      ? "instagram"
      : video.source === "facebook"
        ? "facebook"
        : video.source === "youtube"
          ? "youtube"
          : "tiktok";

  const authorUrl =
    platform === "tiktok"
      ? `https://www.tiktok.com/@${encodeURIComponent(video.author.username)}`
      : platform === "instagram"
        ? `https://www.instagram.com/${encodeURIComponent(video.author.username)}/`
        : platform === "youtube"
          ? `https://www.youtube.com/results?search_query=${encodeURIComponent(video.author.username)}`
          : null;

  return {
    id: video.id,
    platform,
    title: video.title,
    author: video.author.username,
    authorUrl,
    thumbnail: video.thumbnail || null,
    duration: video.duration,
    videoDirect: video.downloads.videoDirect,
    videoHd: isHd ? video.downloads.video : null,
    videoSd: isHd ? video.downloads.videoSd : video.downloads.video,
    audioDirect: video.downloads.audioDirect,
    audioMp3: video.downloads.audio,
    // TikWM's music URL is `audio_mpeg`; YouTube overrides this below with the
    // container its winning tier actually serves.
    audioFormat: platform === "tiktok" ? "mp3" : null,
    audioMp3Encoded: null,
    videoHdBytes: isHd ? video.byteSize ?? null : null,
    videoSdBytes: isHd ? video.byteSizeSd ?? null : video.byteSize ?? null,
    videoCodec: video.codec ?? "unknown",
    canonicalUrl,
  };
}

/**
 * TikTok adapter — the EXISTING resolver, untouched. Its rich VideoInfo is
 * the source of truth; the unified media shape is derived from it.
 */
async function resolveTikTokPlatform(
  url: string,
  fresh = false,
  signal?: AbortSignal,
): Promise<{ media: MediaPayload; video: VideoInfo }> {
  // The TikTok resolver keeps its own 3-minute cache; a forced refresh must
  // bypass it too, otherwise the "fresh" URL is the same expired stream.
  const { video } = await resolveVideo(url, { fresh, signal });
  return { media: mediaFromVideo(video, url), video };
}

/**
 * Universal yt-dlp tier (bridge → binary) for Instagram. Same InstagramSource
 * shape the scraper tiers produce, so the adapter below cannot tell which
 * engine answered. `videoDirect` stays null: yt-dlp-signed CDN URLs are
 * locked to the resolving machine's IP, so Server 01 rides the proxy that
 * verifies every hop instead of betting the visitor's browser on a copy.
 */
async function universalInstagramSource(url: string, signal?: AbortSignal): Promise<InstagramSource> {
  const hit = await universalYtdlpHit(url, "instagram", signal);
  const choice = await selectUniversalMp4([hit.video, hit.videoSd ?? ""], {
    referer: "https://www.instagram.com/", timeoutMs: 2500, signal,
  });
  if (!choice) {
    throw new AppError("PROVIDER_UNAVAILABLE", "No compatible Instagram stream was verified.");
  }
  return {
    id: hit.id || "instagram",
    canonicalUrl: url,
    title: hit.title || "Instagram video",
    author: hit.author || "instagram-user",
    thumbnail: hit.thumbnail,
    duration: hit.duration,
    videoUrl: choice.url,
    byteSize: choice.byteSize,
    hasAudio: choice.hasAudio,
    codec: choice.codec,
    isPhotoOnly: false,
  };
}

/** Universal yt-dlp tier for Facebook — same contract shape as above. */
async function universalFacebookSource(url: string, signal?: AbortSignal): Promise<FacebookSource> {
  const hit = await universalYtdlpHit(url, "facebook", signal);
  if (!hit.video) {
    throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp exposed no Facebook stream.");
  }
  return {
    id: hit.id || "facebook",
    canonicalUrl: url,
    title: hit.title || "Facebook video",
    author: hit.author || "Facebook",
    thumbnail: hit.thumbnail,
    duration: hit.duration,
    videoHd: hit.video,
    videoSd: hit.videoSd,
    videoHdBytes: null,
    videoSdBytes: null,
    codec: "unknown",
  };
}

/** Instagram adapter: universal tier → scraper waterfall → synthetic VideoInfo. */
async function resolveInstagramPlatform(
  url: string,
  signal?: AbortSignal,
): Promise<{ media: MediaPayload; video: VideoInfo }> {
  let source: InstagramSource;
  try {
    source = await universalInstagramSource(url, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    // Universal engine unavailable/down — the proven scraper waterfall is
    // still exactly as fast and complete as before. Zero regression.
    source = await extractInstagram(url, signal);
  }

  if (source.isPhotoOnly || !source.videoUrl) {
    throw new AppError(
      "UNSUPPORTED_URL",
      "That Instagram post is a photo or carousel — there is no video stream to download.",
      "Video posts, Reels, and IGTV links download normally.",
    );
  }

  const downloads = buildDownloadLinks(
    {
      video: source.videoUrl,
      // Instagram's own CDN serves the MP4 inline to the visitor's browser.
      videoDirect: source.videoUrl,
      videoSd: null,
      audio: null,
    },
    { id: source.id, username: source.author, platform: "instagram", title: source.title },
  );

  const video: VideoInfo = {
    id: source.id,
    title: source.title,
    duration: source.duration,
    thumbnail: source.thumbnail ?? "",
    author: {
      username: source.author,
      nickname: source.author,
      avatar: null,
    },
    stats: { plays: 0, likes: 0, comments: 0, shares: 0 },
    quality: "hd",
    noWatermark: true,
    source: "instagram",
    createdAt: null,
    musicTitle: null,
    byteSize: source.byteSize ?? null,
    byteSizeSd: null,
    codec: source.codec ?? "unknown",
    downloads,
  };

  return { media: { ...mediaFromVideo(video, source.canonicalUrl), hasAudio: source.hasAudio }, video };
}

/**
 * YouTube payload builder shared by the resolve route (extract → payload)
 * and the claim route (a client-polled `download_url` → the exact same
 * payload shape). Same-origin download links attach here.
 */
export function assembleYouTubeMedia(
  meta: { id: string; title: string; author: string; duration: number; thumbnail: string | null },
  streams: {
    video: string | null;
    videoSd?: string | null;
    audio: string | null;
    audioFormat?: "m4a" | "mp3" | null;
    audioEncoded?: string | null;
    archive?: ArchiveCredit;
  },
): { media: MediaPayload; video: VideoInfo } {
  const primary = streams.video ?? streams.audio;

  if (!primary || !isPublicMediaUrl(primary) || isKnownLoaderInterstitialUrl(primary)) {
    throw new AppError(
      "PROVIDER_UNAVAILABLE",
      "YouTube exposed no downloadable stream for this video right now.",
      "Retry in a moment — mirrors rotate automatically.",
    );
  }

  // Signed googlevideo URLs are bound to the resolving (Vercel) IP, so they
  // always ride the same-origin proxy — a direct browser hit would be refused.
  // `browserDirect` therefore only ever carries a converter-style attachment
  // link when a mirror happens to expose one.
  const browserDirectVideo =
    streams.video && (isConverterAttachmentUrl(streams.video) || isInvidiousDirectUrl(streams.video))
      ? streams.video
      : null;
  const browserDirectAudio = streams.audio && isConverterAttachmentUrl(streams.audio) ? streams.audio : null;

  const downloads = buildDownloadLinks(
    {
      video: streams.video ?? primary,
      videoDirect: browserDirectVideo,
      videoSd:
        streams.videoSd && streams.videoSd !== (streams.video ?? primary) ? streams.videoSd : null,
      audio: streams.audio,
      audioDirect: browserDirectAudio,
    },
    { id: meta.id, username: meta.author, platform: "youtube", title: meta.title },
  );

  const video: VideoInfo = {
    id: meta.id,
    title: meta.title,
    duration: meta.duration,
    thumbnail: meta.thumbnail ?? "",
    author: {
      username: meta.author,
      nickname: meta.author,
      avatar: null,
    },
    stats: { plays: 0, likes: 0, comments: 0, shares: 0 },
    quality: streams.video ? "hd" : "sd",
    noWatermark: true,
    source: "youtube",
    createdAt: null,
    musicTitle: null,
    byteSize: streams.archive?.byteSize ?? null,
    byteSizeSd: null,
    codec: "h264",
    downloads,
  };

  const base = mediaFromVideo(video, `https://www.youtube.com/watch?v=${meta.id}`);
  // The true-MP3 rendition rides the same attachment proxy as the source
  // audio; `/api/download` names it from the upstream `audio/mpeg` type.
  const encodedMp3 = streams.audioEncoded
    ? proxyDownloadLink("audio", streams.audioEncoded, {
        id: meta.id,
        username: meta.author,
        platform: "youtube",
      })
    : null;
  return {
    media: {
      ...base,
      archive: streams.archive,
      audioFormat: streams.audio ? streams.audioFormat ?? null : null,
      audioMp3Encoded: encodedMp3,
    },
    video,
  };
}

/** YouTube adapter: multi-tier resolver → same-origin downloads. */
async function resolveYouTubePlatform(url: string, signal?: AbortSignal): Promise<{ media: MediaPayload; video: VideoInfo }> {
  const source = await extractYouTube(url, undefined, signal);
  return assembleYouTubeMedia(
    {
      id: source.id,
      title: source.title,
      author: source.author,
      duration: source.duration,
      thumbnail: source.thumbnail,
    },
    source.streams,
  );
}

/** Facebook adapter: universal tier → extractor → same-origin downloads → synthetic VideoInfo. */
async function resolveFacebookPlatform(
  url: string,
  signal?: AbortSignal,
): Promise<{ media: MediaPayload; video: VideoInfo }> {
  // Facebook's page/CDN answers in bursts: a 400/429 or an empty page on the
  // first try often becomes a 200 with a stream a second or two later. One
  // bounded retry on a genuine provider failure or a no-stream result keeps
  // those intermittent failures from reaching the visitor. Aborted requests
  // never retry.
  let chosen: { source: FacebookSource; primary: string } | null = null;
  let lastError: unknown = null;
  // Captured upstream Retry-After so the single retry honours the server's
  // rate limit instead of a fixed guess.
  let retryAfter: string | null = null;
  // Server-side retry budget: exactly one retry per resolve, regardless of
  // how many times the browser re-requests. runOnce (in resolveMedia) already
  // de-duplicates concurrent resolves of the same link.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal?.aborted) break;
    if (attempt > 0) {
      // Honour the upstream Retry-After when the previous attempt captured
      // one; otherwise fall back to the historical 1_200 ms budget. If the
      // requested delay exceeds the retry budget, skip the retry entirely
      // (never retry earlier than the provider permits) and return an
      // accurate temporary rate-limit response.
      const retryDelay = retryDelayFromHeader(retryAfter, 1_200);
      if (retryDelay === null) {
        const rateLimited = new AppError(
          "RATE_LIMITED",
          "Facebook is temporarily rate-limiting requests.",
          "Please try again after the Retry-After period.",
        );
        if (retryAfter) (rateLimited as { retryAfter?: string | null }).retryAfter = retryAfter;
        lastError = rateLimited;
        break;
      }
      try {
        await cancellableDelay(retryDelay, signal);
      } catch {
        if (signal?.aborted) break;
      }
      if (signal?.aborted) break;
    }
    let source: FacebookSource;
    // Tracks whether the extractor (which already performs its own transient
    // retry inside fetchWithTransientRetry) was invoked, so we do not stack a
    // second retry on top of an already-retried path.
    let usedExtractor = false;
    try {
      try {
        source = await universalFacebookSource(url, signal);
      } catch (error) {
        if (signal?.aborted) throw error;
        // Definitive failures (private/deleted/unsupported/auth) propagate
        // immediately — never retry them.
        if (!isRecoverableFacebookError(error)) throw error;
        const header = (error as { retryAfter?: string | null })?.retryAfter;
        if (header) retryAfter = header;
        usedExtractor = true;
        source = await extractFacebook(url, signal);
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      const header = (error as { retryAfter?: string | null })?.retryAfter;
      if (header) retryAfter = header;
      // A definitive failure from either tier ends the attempt budget.
      if (!isRecoverableFacebookError(error)) {
        lastError = error;
        break;
      }
      // The extractor already retried internally; do not nest another retry.
      if (usedExtractor) {
        // If the upstream Retry-After exceeded the budget, surface an
        // accurate temporary rate-limit response instead of the generic error.
        if (retryAfter && retryDelayFromHeader(retryAfter, 1_200) === null) {
          const rateLimited = new AppError(
            "RATE_LIMITED",
            "Facebook is temporarily rate-limiting requests.",
            "Please try again after the Retry-After period.",
          );
          (rateLimited as { retryAfter?: string | null }).retryAfter = retryAfter;
          lastError = rateLimited;
        } else {
          lastError = error;
        }
        break;
      }
      lastError = error;
      continue;
    }
    const primary = source.videoHd ?? source.videoSd;
    if (!primary) {
      // No stream could be a throttle; one retry is allowed. A login wall
      // would have thrown above, so reaching here means "recoverable".
      const noStreamError = new AppError(
        "PROVIDER_UNAVAILABLE",
        "Facebook didn't expose a downloadable stream for this video.",
        "Long videos sometimes need a second try — retry in a moment.",
      );
      if (retryAfter) (noStreamError as { retryAfter?: string | null }).retryAfter = retryAfter;
      lastError = noStreamError;
      continue;
    }
    chosen = { source, primary };
    break;
  }

  if (!chosen) {
    if (lastError instanceof AppError) throw lastError;
    throw new AppError(
      "PROVIDER_UNAVAILABLE",
      "Facebook didn't expose a downloadable stream for this video.",
      "Long videos sometimes need a second try — retry in a moment.",
    );
  }

  const { source, primary } = chosen;

  const downloads = buildDownloadLinks(
    {
      video: primary,
      videoDirect: primary,
      videoSd: source.videoSd && source.videoSd !== primary ? source.videoSd : null,
      audio: null,
    },
    { id: source.id, username: source.author, platform: "facebook", title: source.title },
  );

  const video: VideoInfo = {
    id: source.id,
    title: source.title,
    duration: source.duration,
    thumbnail: source.thumbnail ?? "",
    author: {
      username: source.author,
      nickname: source.author,
      avatar: null,
    },
    stats: { plays: 0, likes: 0, comments: 0, shares: 0 },
    quality: source.videoHd ? "hd" : "sd",
    noWatermark: true,
    source: "facebook",
    createdAt: null,
    musicTitle: null,
    byteSize: source.videoHdBytes ?? source.videoSdBytes ?? null,
    byteSizeSd: source.videoHd ? source.videoSdBytes ?? null : null,
    codec: source.codec ?? "unknown",
    downloads,
  };

  return {
    media: { ...mediaFromVideo(video, source.canonicalUrl), hasAudio: source.hasAudio ?? null },
    video,
  };
}

/**
 * Unified entry point. Validates the input (SSRF guard + platform
 * allowlist), serves from a 3-minute TTL cache keyed by canonical URL, and
 * de-duplicates concurrent resolves of the same link (runOnce) so a viral
 * link hitting 500 times resolves upstream exactly once.
 */
export interface ResolveOptions {
  /**
   * Bypass the cache and re-resolve upstream. Used by the client when a
   * download probe reports an expired/403 CDN URL: the fresh signed URLs are
   * swapped into the result panel and the download retried automatically.
   */
  fresh?: boolean;
}

export async function resolveMedia(
  rawUrl: string,
  signal?: AbortSignal,
  options: ResolveOptions = {},
): Promise<ResolvedMedia> {
  const { url, platform } = assertInputUrl(rawUrl);
  const canonical = url.toString().replace(/\/$/, "");
  const cacheKey = `media:${platform}:${canonical}`;

  if (!options.fresh) {
    const cachedHit = cacheGet<ResolvedMedia>(cacheKey);
    if (cachedHit) return { ...cachedHit, cached: true };
  } else {
    // Drop the stale entry (and any signed URL inside it) before resolving.
    cacheDelete(cacheKey);
  }

  // `resolveSignal` is the shared job's own controller signal. It is aborted
  // only when the last subscriber leaves or the bounded deadline expires, so
  // one client's cancellation never aborts work other clients still wait for.
  const build = async (resolveSignal: AbortSignal): Promise<ResolvedMedia> => {
    const writer = cacheWriter(cacheKey, resolveSignal);
    try {
      const built = await withResolveSlot(
        resolveSignal,
        async (): Promise<{ media: MediaPayload; video: VideoInfo }> => {
          switch (platform) {
            case "tiktok":
              return resolveTikTokPlatform(canonical, options.fresh, resolveSignal);
            case "instagram":
              return resolveInstagramPlatform(canonical, resolveSignal);
            case "facebook":
              return resolveFacebookPlatform(canonical, resolveSignal);
            case "youtube":
              return resolveYouTubePlatform(canonical, resolveSignal);
          }
        },
      );
      const result: ResolvedMedia = { ...built, cached: false };
      // Cancelled work never becomes a cached success.
      if (resolveSignal.aborted) {
        throw new AppError(
          "PROVIDER_UNAVAILABLE",
          "This video took too long to resolve.",
          "Please try again in a moment.",
        );
      }
      // Like /api/youtube, recheck public availability and license on the
      // next request rather than persisting an archive verdict in /api/fetch.
      if (writer.current() && !result.media.archive) cacheSet(cacheKey, result, MEDIA_TTL_MS);
      return result;
    } catch (error) {
      if (resolveSignal.aborted) {
        throw new AppError(
          "PROVIDER_UNAVAILABLE",
          "This video took too long to resolve.",
          "Please try again in a moment.",
        );
      }
      throw error;
    } finally {
      writer.close();
    }
  };

  // A forced refresh must never join an in-flight *stale* resolve, so it gets
  // its own tracking key while still writing under the canonical cache key.
  const sharedKey = options.fresh ? `${cacheKey}:fresh` : cacheKey;
  const resolved = await runOnce(sharedKey, build, {
    signal,
    deadlineMs: platform === "youtube" ? undefined : RESOLVE_DEADLINE_MS,
  });

  return { ...resolved, cached: false };
}

export { detectPlatform };
