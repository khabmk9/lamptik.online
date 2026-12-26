import { DIRECT_MP4, directMedia } from "@/lib/direct-media";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { AppError } from "@/lib/errors";
import { isPublicMediaUrl } from "@/lib/security";
import { binaryAvailable, classifyYtdlpError, ytdlpBridgeUrl, ytdlpExecutable } from "@/lib/youtube-ytdlp";

const execFileAsync = promisify(execFile);

/**
 * Universal yt-dlp extraction — one engine contract for ALL platforms.
 *
 *   yt-dlp --no-playlist --no-warnings
 *          --extractor-args "<platform flags>"
 *          -f "best[ext=mp4][protocol=https]" -j "<url>"
 *
 * Platforms and their fixed server-side flags (mirrored in the optional
 * worker contract — the two must stay in sync):
 *   youtube    → delegates to the dedicated YouTube engine
 *   tiktok     → tiktok:api_hostname=api16-normal-c-useast1a.tiktokv.com
 *                (the portable API host that datacenter IPs can still reach,
 *                 unlike the web-hostname tiers that are bot-walled)
 *   instagram  → plain Instagram extractor, no special args
 *   facebook   → plain Facebook extractor, no special args
 *
 * Same two engines as the YouTube tier, tried in order:
 *   1. An optional YTDLP_WORKER_URL / NEXT_PUBLIC_YTDLP_WORKER_URL /
 *      YTDLP_BRIDGE_URL endpoint, when one is configured. Sends the platform
 *      and the optional x-bridge-secret so the endpoint is ours alone.
 *   2. Local `yt-dlp` binary — dev machines / self-hosted Node runtimes.
 *
 * On Vercel neither exists, and that is the normal, supported state: the
 * bridge lookup answers null and the binary probe short-circuits, so this
 * module throws in microseconds and the per-platform JavaScript waterfalls
 * carry every resolve. Callers treat that as "engine out" — no delay, no
 * unhandled rejection, zero regression risk.
 */

export type UniversalPlatform = "youtube" | "tiktok" | "instagram" | "facebook";

/** One resolved hit — progressive MP4 (video+audio) plus optional extras. */
export interface UniversalHit {
  id: string;
  /** Progressive MP4 (video+audio) direct stream URL. */
  video: string;
  /** Distinct lower-bitrate progressive rendition, when yt-dlp exposed one. */
  videoSd: string | null;
  title: string;
  author: string;
  /** Real length in seconds (0 when the source reports none). */
  duration: number;
  thumbnail: string | null;
  /** Which engine produced this: "bridge" | "binary" | "youtube-engine". */
  engine: "bridge" | "binary" | "youtube-engine";
}

const BRIDGE_TIMEOUT_MS = 10_000;
const BINARY_TIMEOUT_MS = 12_000;

function abortError(): Error {
  const error = new Error("Resolution cancelled");
  error.name = "AbortError";
  return error;
}

function httpsUrl(value: unknown): string | null {
  return typeof value === "string" && /^https:\/\/.{4,4096}$/.test(value.trim())
    ? value.trim()
    : null;
}

/* ------------------------------------------------------------------ */
/* Per-platform fixed flags (mirror of the worker contract)             */
/* ------------------------------------------------------------------ */

function platformExtractorArgs(platform: UniversalPlatform): string[] {
  switch (platform) {
    case "youtube":
      return ["--extractor-args", "youtube:player_client=android"];
    case "tiktok":
      return ["--extractor-args", "tiktok:api_hostname=api16-normal-c-useast1a.tiktokv.com"];
    case "instagram":
    case "facebook":
      return [];
  }
}


/** yt-dlp `-j` record, narrowly typed — unknown fields are ignored. */
interface YtdlpJson {
  id?: unknown;
  url?: unknown;
  duration?: unknown;
  title?: unknown;
  uploader?: unknown;
  uploader_id?: unknown;
  channel?: unknown;
  thumbnail?: unknown;
  formats?: unknown;
}

function sharedHitFields(data: YtdlpJson, fallbackId: string): Pick<UniversalHit, "id" | "title" | "author" | "duration" | "thumbnail"> {
  const seconds = typeof data.duration === "number" ? data.duration : Number(data.duration);
  const author =
    (typeof data.uploader === "string" && data.uploader.trim().slice(0, 120)) ||
    (typeof data.uploader_id === "string" && data.uploader_id.trim().slice(0, 120)) ||
    (typeof data.channel === "string" && data.channel.trim().slice(0, 120)) ||
    "";
  return {
    id: (typeof data.id === "string" && data.id.trim().slice(0, 120)) || fallbackId,
    title: typeof data.title === "string" ? data.title.slice(0, 200) : "",
    author,
    duration: Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0,
    thumbnail: httpsUrl(data.thumbnail),
  };
}

/* ------------------------------------------------------------------ */
/* Engine 1: self-hosted HTTP bridge (YTDLP_BRIDGE_URL)                  */
/* ------------------------------------------------------------------ */

async function bridgeExtract(
  bridgeUrl: string,
  canonicalUrl: string,
  platform: UniversalPlatform,
  signal?: AbortSignal,
): Promise<UniversalHit> {
  const secret = process.env.BRIDGE_SECRET;
  const timeoutSignal = AbortSignal.timeout(BRIDGE_TIMEOUT_MS);
  const response = await fetch(bridgeUrl.replace(/\/+$/, ""), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(secret ? { "x-bridge-secret": secret } : {}),
    },
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
    body: JSON.stringify({ url: canonicalUrl, platform }),
  });
  if (!response.ok) {
    throw new AppError("PROVIDER_UNAVAILABLE", `yt-dlp bridge answered ${response.status}.`);
  }
  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data) throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp bridge returned a non-JSON body.");

  const video = [data.url, data.video, data.download_url].map(httpsUrl).find(Boolean);
  // Only a public https media URL ever leaves this function; /api/download
  // re-validates every hop chain end-to-end regardless.
  if (!video || !isPublicMediaUrl(video)) {
    throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp bridge exposed no usable stream URL.");
  }
  return {
    ...sharedHitFields(data as YtdlpJson, ""),
    video,
    videoSd: null, // the bridge answers one URL per call; Server 02 falls back
    engine: "bridge",
  };
}

/* ------------------------------------------------------------------ */
/* Engine 2: local `yt-dlp` binary                                     */
/* ------------------------------------------------------------------ */

async function binaryExtract(
  canonicalUrl: string,
  platform: UniversalPlatform,
  signal?: AbortSignal,
): Promise<UniversalHit> {
  // Spawn, timeout and parse failures all normalize to AppError: a caller's
  // waterfall sees "engine out", never an unhandled rejection.
  let stdout: string;
  try {
    ({ stdout } = await execFileAsync(
      ytdlpExecutable(),
      ["--ignore-config", "--no-playlist", "--no-warnings", ...platformExtractorArgs(platform), "-f", DIRECT_MP4, "-j", "--", canonicalUrl],
      {
        timeout: BINARY_TIMEOUT_MS,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true,
        ...(signal ? { signal } : {}),
      },
    ));
  } catch (error) {
    const reason = classifyYtdlpError(error);
    console.error("[yt-dlp extract failed]", { reason });
    // Propagate a classified hint where the reason is actionable, while
    // keeping the public code stable (PROVIDER_UNAVAILABLE) so callers and
    // the UI never see an unhandled provider-specific failure.
    throw new AppError(
      "PROVIDER_UNAVAILABLE",
      "The local yt-dlp engine is unavailable on this runtime.",
      reason,
    );
  }
  // `yt-dlp -j` prints exactly one JSON object per entry; --no-playlist keeps
  // it at one, but warnings could precede it — start at the first `{`.
  const jsonStart = stdout.indexOf("{");
  if (jsonStart < 0) throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp produced no extract payload.");
  let data: YtdlpJson;
  try {
    data = JSON.parse(stdout.slice(jsonStart)) as YtdlpJson;
  } catch {
    throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp returned an unparseable payload.");
  }

  const { video: best, videoSd } = directMedia({ ...data });
  if (!best) throw new AppError("PROVIDER_UNAVAILABLE", "No direct MP4 available.");
  return {
    ...sharedHitFields(data, ""),
    video: best,
    videoSd,
    engine: "binary",
  };
}

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

/**
 * Bridge (if configured) → local binary (if on PATH) → clean failure that
 * callers treat as "engine not available here". For youtube this delegates
 * to the dedicated Android-client engine in lib/youtube-ytdlp.ts.
 */
export async function universalYtdlpHit(
  canonicalUrl: string,
  platform: UniversalPlatform,
  signal?: AbortSignal,
): Promise<UniversalHit> {
  if (platform === "youtube") {
    // Delegate: same bridge contract, same binary engine, cached probe.
    const { ytdlpExtract } = await import("@/lib/youtube-ytdlp");
    const hit = await ytdlpExtract(canonicalUrl);
    return {
      id: "",
      title: hit.title,
      author: hit.author,
      duration: hit.duration,
      thumbnail: hit.thumbnail,
      video: hit.video,
      videoSd: null,
      engine: "youtube-engine",
    };
  }

  if (signal?.aborted) throw abortError();
  const bridge = await ytdlpBridgeUrl();
  if (bridge) {
    try {
      return await bridgeExtract(bridge, canonicalUrl, platform, signal);
    } catch (error) {
      // A cancelled request stops here; a bridge outage falls through to the
      // binary while the caller's own waterfall tiers race in parallel anyway.
      if (signal?.aborted) throw error;
    }
  }
  if (signal?.aborted) throw abortError();
  if (await binaryAvailable()) {
    return binaryExtract(canonicalUrl, platform, signal);
  }
  throw new AppError(
    "PROVIDER_UNAVAILABLE",
    "yt-dlp is not available on this runtime.",
    "Set YTDLP_BRIDGE_URL or install the yt-dlp binary for the universal extractor to join the waterfall.",
  );
}
