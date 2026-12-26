import { DIRECT_MP4, directMedia } from "@/lib/direct-media";
/**
 * Extract a direct video with audio. Keep mirror fallback on upstream refusals.
 * Two optional engines, tried in order:
 *  1. A yt-dlp HTTP endpoint (YTDLP_WORKER_URL / NEXT_PUBLIC_YTDLP_WORKER_URL
 *     / YTDLP_BRIDGE_URL). Vercel's serverless runtime carries no Python and
 *     cannot spawn yt-dlp; if you host such an endpoint elsewhere, its output
 *     URL is validated below and re-validated end-to-end by /api/download
 *     before any byte moves.
 *  2. Local `yt-dlp` binary — dev machines and self-hosted Node deployments
 *     where the executable is on PATH.
 *
 * NEITHER is required — the site is fully self-contained on Vercel. When
 * neither engine exists (the normal production case) the bridge lookup
 * answers null (so no fetch is attempted) and the binary probe short-circuits
 * without spawning, so this module fails in microseconds with a clean
 * AppError and the JavaScript waterfall (mirrors → ytdl-core Innertube
 * ANDROID/IOS → converter jobs) carries the resolve. Zero delay, zero risk.
 */

import { execFile } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import {
  bridgeEndpointSource,
  bridgeEndpoints,
  bridgeRuntimeConfigured,
  primaryBridgeUrl,
} from "@/lib/bridge-urls";
import { AppError } from "@/lib/errors";
import { noteResolve, type ResolveEngine } from "@/lib/resolve-telemetry";
import { isPublicMediaUrl } from "@/lib/security";

const execFileAsync = promisify(execFile);

/**
 * Absolute path to the yt-dlp executable, or the bare name so PATH lookup
 * still applies on hosts where it is installed globally.
 *
 * Self-hosted systemd services ship a minimal PATH (`/opt/lamptik-node/bin:
 * /usr/bin:/bin`) and run as a nologin user, so a binary that lives in an
 * isolated virtualenv (for example `/opt/lamptik-bridge/venv/bin/yt-dlp`) is
 * invisible to `execFile("yt-dlp")` even though it works for the account
 * interactively. `YTDLP_BIN` names that trusted executable explicitly. Only
 * an absolute path to an existing executable file is accepted, so a typo or
 * a non-executable path falls back to the original PATH lookup instead of
 * spawning an unintended file.
 */
export function ytdlpExecutable(): string {
  const raw = process.env.YTDLP_BIN?.trim();
  if (!raw || !path.isAbsolute(raw)) return "yt-dlp";
  try {
    const stat = statSync(raw);
    if (!stat.isFile()) return "yt-dlp";
    accessSync(raw, constants.X_OK);
    return raw;
  } catch {
    return "yt-dlp";
  }
}

/** Sanitized classification of an execFile failure (no paths or URLs). */
export function classifyYtdlpError(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return "not_found";
    if (code === "EACCES" || code === "EPERM") return "permission_denied";
    if (code === "ETIMEDOUT" || code === "ESIGTERM" || code === "ERR_CHILD_PROCESS_TIMEOUT") return "timeout";
    if (error.name === "AbortError") return "aborted";
    return code ?? "unknown";
  }
  return "unknown";
}

/** One resolved yt-dlp hit — progressive MP4 with audio, real duration. */
export interface YtdlpHit {
  /** Progressive MP4 (video+audio) direct stream URL. */
  video: string;
  videoSd?: string | null;
  /**
   * Audio-only track when the engine can expose one without a second run.
   *
   * The bridge signs this URL eagerly but resolves the audio ladder lazily on
   * the first byte request — the Android client that produces the muxed video
   * advertises no audio-only format, so resolving both up front would double
   * every resolve. `null` when no track is advertised (binary engine, other
   * platforms), which simply keeps the MP3 button disabled.
   */
  audio: string | null;
  /**
   * A true MP3 rendition, when the bridge can encode one (ffmpeg present).
   * Separate from `audio`, which is the source AAC track: encoding is a full
   * download plus a transcode, so it only happens when a visitor asks for it.
   */
  mp3: string | null;
  /** Real length in seconds (> 0 when the source reports it). */
  duration: number;
  title: string;
  author: string;
  thumbnail: string | null;
  /** Which engine produced this: "bridge" | "binary". */
  engine: "bridge" | "binary";
}

/* ------------------------------------------------------------------ */
/* Engine 1: self-hosted HTTP bridge (YTDLP_BRIDGE_URL)                */
/* ------------------------------------------------------------------ */

// The bridge gives a cold extraction 15s (audio resolves lazily with the
// slower web client), so the client must outwait it — a shorter abort turned a
// slow-but-successful resolve into "provider unavailable".
const BRIDGE_TIMEOUT_MS = 22_000;

function httpsUrl(value: unknown): string | null {
  return typeof value === "string" && /^https:\/\/.{4,4096}$/.test(value.trim()) ? value.trim() : null;
}

/**
 * Bridge runs anywhere a container can; off unless configured.
 *
 * `lib/bridge-urls.ts` owns the list: a runtime value in the shared Redis
 * store (republishable without a deploy) with the env aliases —
 * `YTDLP_BRIDGE_URL`, `YTDLP_BRIDGE_BACKUP_URL`, `BRIDGE_URL` and the rest —
 * as the fallback. The first entry is the primary (normally the home PC behind
 * a tunnel), the rest are failover — so a sleeping PC costs one fast probe,
 * not a lost resolve.
 */
export async function ytdlpBridgeUrl(): Promise<string | null> {
  return primaryBridgeUrl();
}

/* ------------------------------------------------------------------ */
/* Failover gate                                                       */
/* ------------------------------------------------------------------ */

/**
 * Budget for the `/health` gate in front of a FAILOVER bridge (the primary is
 * never gated — see `bridgeExtractWithFailover`). A healthy tunnel answers in
 * 1.65-2.0 s through the Cloudflare hop, so 4 s clears the worst sample by 2x
 * and still skips a sleeping PC instead of spending its extraction window.
 */
const BRIDGE_PROBE_TIMEOUT_MS = 4_000;

/**
 * Vercel's serverless runtime ships no Python and no yt-dlp executable. The
 * probe therefore short-circuits there instead of paying an ENOENT spawn on
 * every cold isolate (and leaving an error in the function log for an engine
 * that can never work on that host).
 */
function hostingBlocksBinary(): boolean {
  return (
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) ||
    Boolean(process.env.NETLIFY)
  );
}

/**
 * Cloudflare answers 502/503/504 with an HTML page while a tunnel connection
 * rotates. That is a transport blip, not a verdict on the video, so it earns
 * exactly one retry after a short backoff. A bridge that fails extraction
 * answers JSON (`{"error": …}`) with the same status and is NOT retried —
 * repeating it would just spend another 15 s extraction window.
 */
const EDGE_RETRY_STATUS = new Set([502, 503, 504]);
const EDGE_RETRY_DELAY_MS = 700;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function postResolve(bridgeUrl: string, canonicalUrl: string, timeoutMs: number): Promise<Response> {
  const bridgeSecret = process.env.BRIDGE_SECRET;
  return fetch(bridgeUrl.replace(/\/+$/, ""), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(bridgeSecret ? { "x-bridge-secret": bridgeSecret } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({ url: canonicalUrl, client: "android" }),
  });
}

/** True when a 5xx came from the edge rather than from the bridge itself. */
async function opaqueEdgeFailure(response: Response): Promise<boolean> {
  if (!EDGE_RETRY_STATUS.has(response.status)) return false;
  const text = await response.clone().text().catch(() => "");
  return !text.trimStart().startsWith("{");
}

/* ------------------------------------------------------------------ */
/* Failure classification — is this the video, or the bridge?          */
/* ------------------------------------------------------------------ */

/** Verdicts about the VIDEO itself — no other engine can change them. */
const DEFINITIVE_CODES: ReadonlySet<AppError["code"]> = new Set<AppError["code"]>([
  "VIDEO_PRIVATE",
  "VIDEO_NOT_FOUND",
  "VIDEO_LIVE",
]);

/** True when `error` names the video, not the health of the engine. */
export function isDefinitiveExtractionError(error: unknown): boolean {
  return error instanceof AppError && DEFINITIVE_CODES.has(error.code);
}

/**
 * yt-dlp's own words for a video YouTube would not serve, mapped to the codes
 * the site already speaks. Null means "the bridge failed, the video is still
 * unknown" — the case that falls through to the mirrors. A bot check is not a
 * verdict: it describes this network, not the video. The sentences match
 * `lib/youtube.ts` so the field shows one phrasing per fact.
 */
export function bridgeVerdict(message: string): AppError | null {
  const text = message.trim().toLowerCase();
  if (!text) return null;
  if (/not a bot|not a robot|cookies|too many requests|http error 429|try again later/.test(text)) {
    return null;
  }
  // A sign-in demand is what yt-dlp answers this bridge's OWN IP when YouTube
  // wants a session, so it is ambiguous (an age wall and a stale extractor
  // read the same) and must stay a provider failure the mirrors can outvote.
  // The rest of the site only trusts a privacy verdict it has proved against
  // oEmbed, never one engine's wording.
  if (/confirm your age|age-restricted|age restricted|needs authentication|login required/.test(text)) {
    return null;
  }

  if (/private video|members-only|members only|channel's members|join this channel/.test(text)) {
    return new AppError(
      "VIDEO_PRIVATE",
      "This YouTube video needs login, is age-restricted, or is private.",
      "Public videos and Shorts download normally.",
    );
  }
  if (/\blive\b|premieres in|will begin|live event|streamed live/.test(text)) {
    return new AppError(
      "VIDEO_LIVE",
      "This is live-stream content — there is no downloadable MP4.",
      "A regular upload or Short downloads normally.",
    );
  }
  if (
    /video unavailable|does not exist|no longer available|has been removed|removed by the uploader|has been terminated|not available anymore|404/.test(
      text,
    )
  ) {
    return new AppError(
      "VIDEO_NOT_FOUND",
      "Video Unavailable or Removed — this YouTube link is deleted or private.",
    );
  }
  return null;
}

/**
 * The `error` string of a JSON bridge refusal (`bridge/app.py` answers
 * `{"error": "<yt-dlp reason>"}` on 502). A plain-text body is Cloudflare's
 * tunnel page, which carries no verdict and must not be parsed as one.
 */
function bridgeErrorText(body: string): string {
  const text = body.trim();
  if (!text.startsWith("{")) return "";
  try {
    const parsed = JSON.parse(text) as { error?: unknown };
    return typeof parsed.error === "string" ? parsed.error.slice(0, 400) : "";
  } catch {
    return "";
  }
}

/**
 * One POST, plus the single retry a transport blip earns.
 *
 * `deadline` is absolute wall clock shared by BOTH attempts: a retry that
 * outlives the caller's budget is worse than no retry, because the outer race
 * aborts it mid-extraction anyway. Only transport-shaped failures qualify — a
 * QUIC rotation rejects the socket (TypeError) and Cloudflare answers an HTML
 * 5xx — while the bridge's own refusals arrive as JSON and are final. A hung
 * attempt aborts with a DOMException, which is never retried.
 */
async function postResolveWithRetry(
  bridgeUrl: string,
  canonicalUrl: string,
  deadline: number,
): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const remaining = deadline - Date.now();
    if (remaining < 1) {
      throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp bridge timed out.");
    }
    const last = attempt > 0;
    try {
      const response = await postResolve(bridgeUrl, canonicalUrl, remaining);
      if (last || !(await opaqueEdgeFailure(response))) return response;
    } catch (error) {
      if (last || !(error instanceof TypeError)) throw error;
    }
    await sleep(Math.min(EDGE_RETRY_DELAY_MS, Math.max(0, deadline - Date.now())));
  }
}

/**
 * POST { url } → JSON { url | video, duration, title, uploader, thumbnail }.
 * The exact wire format any `yt-dlp -j` HTTP wrapper (or a cobalt instance
 * in JSON mode) can emit; unknown fields are ignored, missing ones error.
 */
async function bridgeExtract(bridgeUrl: string, canonicalUrl: string): Promise<YtdlpHit> {
  // One extraction window shared by the attempt and its retry, so the pair can
  // never outlast the resolve budget the caller raced it inside.
  const response = await postResolveWithRetry(
    bridgeUrl,
    canonicalUrl,
    Date.now() + BRIDGE_TIMEOUT_MS,
  );
  if (!response.ok) {
    // Read the bridge's reason before deciding what the status means: a 502
    // that says "Private video" is a verdict, while the same status with an
    // HTML body is Cloudflare rotating a tunnel connection.
    const message = bridgeErrorText(await response.text().catch(() => ""));
    const verdict = bridgeVerdict(message);
    if (verdict) throw verdict;
    if (response.status === 401 || response.status === 403) {
      throw new AppError(
        "PROVIDER_UNAVAILABLE",
        "The bridge refused this request's credentials.",
        "Its secret does not match this deployment's; the other engines still try.",
      );
    }
    if (response.status === 429 || response.status === 503) {
      throw new AppError("PROVIDER_UNAVAILABLE", "The extraction bridge is at capacity.");
    }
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
  const audio = httpsUrl(data.audio);
  const mp3 = httpsUrl(data.mp3);
  const duration = typeof data.duration === "number" && data.duration > 0 ? Math.round(data.duration) : 0;
  return {
    video,
    audio: audio && isPublicMediaUrl(audio) ? audio : null,
    mp3: mp3 && isPublicMediaUrl(mp3) ? mp3 : null,
    duration,
    title: typeof data.title === "string" ? data.title.slice(0, 200) : "",
    author:
      typeof data.uploader === "string"
        ? data.uploader.slice(0, 120)
        : typeof data.author === "string"
          ? data.author.slice(0, 120)
          : "",
    thumbnail: httpsUrl(data.thumbnail),
    engine: "bridge",
  };
}

/* ------------------------------------------------------------------ */
/* Engine 2: local `yt-dlp` binary                                     */
/* ------------------------------------------------------------------ */

const YTDLP_ARGS = [
  "--ignore-config", "--no-playlist", "--no-warnings",
  "--js-runtimes", "node:" + process.execPath,
  "-f", DIRECT_MP4, "-j", "--",
] as const;

const PROBE_TIMEOUT_MS = 4_000;
const EXTRACTION_TIMEOUT_MS = 12_000;
/** Probe result cached 10 minutes — resolve paths never pay for it twice. */
const AVAILABILITY_TTL_MS = 10 * 60_000;

let pendingProbe: Promise<boolean> | undefined;
let binaryProbe: { available: boolean; expiresAt: number } | null = null;

/**
 * Shared with lib/universal-ytdlp.ts so every platform tier probes the
 * local binary through the SAME 10-minute cache (one probe per isolate).
 */
export async function binaryAvailable(): Promise<boolean> {
  if (hostingBlocksBinary()) return false;
  const now = Date.now();
  if (binaryProbe && binaryProbe.expiresAt > now) return binaryProbe.available;
  // Health checks and concurrent resolutions share one bounded process.
  pendingProbe ??= probeLocalBinary().finally(() => { pendingProbe = undefined; });
  return pendingProbe;
}

async function probeLocalBinary(): Promise<boolean> {
  let available = false;
  try {
    await execFileAsync(ytdlpExecutable(), ["--ignore-config", "--version"], { timeout: PROBE_TIMEOUT_MS, windowsHide: true });
    available = true;
  } catch (error) {
    available = false; // not on PATH / blocked runtime — waterfall continues
    console.error("[yt-dlp probe failed]", { reason: classifyYtdlpError(error) });
  }
  binaryProbe = { available, expiresAt: Date.now() + AVAILABILITY_TTL_MS };
  return available;
}

async function binaryExtract(canonicalUrl: string): Promise<YtdlpHit> {
  // A missing binary / killed process must surface as a clean engine "out",
  // never as an unhandled rejection that a route turns into a 500.
  let stdout: string;
  try {
    ({ stdout } = await execFileAsync(ytdlpExecutable(), [...YTDLP_ARGS, canonicalUrl], {
      timeout: EXTRACTION_TIMEOUT_MS,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
    }));
  } catch (error) {
    console.error("[yt-dlp extract failed]", { reason: classifyYtdlpError(error) });
    throw new AppError(
      "PROVIDER_UNAVAILABLE",
      "The local yt-dlp engine is unavailable on this runtime.",
    );
  }
  // `yt-dlp -j` prints exactly one JSON object per entry; --no-playlist keeps
  // it at one, but warnings could precede it — start at the first `{`.
  const jsonStart = stdout.indexOf("{");
  if (jsonStart < 0) throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp produced no extract payload.");
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(stdout.slice(jsonStart)) as Record<string, unknown>;
  } catch {
    throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp returned an unparseable payload.");
  }

  const { video, videoSd, audio } = directMedia(data);
  if (!video) {
    throw new AppError("PROVIDER_UNAVAILABLE", "yt-dlp exposed no usable stream URL.");
  }
  const seconds = typeof data.duration === "number" ? data.duration : Number(data.duration);

  return {
    video,
    videoSd,
    audio,
    mp3: null,
    duration: Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0,
    title: typeof data.title === "string" ? data.title.slice(0, 200) : "",
    author: typeof data.uploader === "string" ? data.uploader.slice(0, 120) : "",
    thumbnail: httpsUrl(data.thumbnail),
    engine: "binary",
  };
}

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

/** Options for the public extractor. */
export interface YtdlpExtractOptions {
  /** The paste was a `/shorts/` link; recorded, never used to resolve. */
  short?: boolean;
  /**
   * Emit one `[resolve]` line per engine attempt.
   *
   * Opt-in on purpose: only the YouTube resolve path asks for it, so the other
   * caller (`lib/universal-ytdlp.ts`, non-YouTube platforms) cannot inflate
   * the YouTube engine mix, and the audio-enrichment re-extraction in
   * `lib/youtube.ts` does not count one video twice.
   */
  telemetry?: boolean;
}

/**
 * Bridge (if configured) → local binary (if on PATH) → clean failure that
 * the callers' waterfall treats as "engine not available here", keeping the
 * mirrors / ytdl-core / converter engines in play.
 */
export async function ytdlpExtract(
  canonicalUrl: string,
  options: YtdlpExtractOptions = {},
): Promise<YtdlpHit> {
  const startedAt = Date.now();
  const report = (engine: ResolveEngine, outcome: "ok" | "fail", error?: unknown): void => {
    if (options.telemetry !== true) return;
    noteResolve({
      stage: "extract",
      engine,
      outcome,
      durationMs: Date.now() - startedAt,
      short: options.short === true,
      code: error instanceof AppError ? error.code : undefined,
    });
  };

  let attempted = false;
  let bridgeError: unknown = null;
  if ((await bridgeEndpoints()).length > 0) {
    attempted = true;
    try {
      const hit = await bridgeExtractWithFailover(canonicalUrl);
      report("bridge", "ok");
      return hit;
    } catch (error) {
      // Every bridge down / rate-limited — fall through to the binary while
      // the waterfall's other engines race in parallel anyway.
      report("bridge", "fail", error);
      // …unless the bridge told us what the video is: another engine cannot
      // change a private / removed / live verdict, and a second yt-dlp run
      // would only spend the budget that remains.
      if (isDefinitiveExtractionError(error)) throw error;
      bridgeError = error;
    }
  }
  if (await binaryAvailable()) {
    try {
      const hit = await binaryExtract(canonicalUrl);
      report("binary", "ok");
      return hit;
    } catch (error) {
      report("binary", "fail", error);
      throw error;
    }
  }
  const unavailable = new AppError(
    "PROVIDER_UNAVAILABLE",
    "yt-dlp is not available on this runtime.",
    "Set YTDLP_BRIDGE_URL or install the yt-dlp binary for the Android-client extractor to join the waterfall.",
  );
  // Only when nothing was even tried: after a bridge attempt the line above is
  // the record, and a second one would count the same call twice.
  if (!attempted) report("none", "fail", unavailable);
  // A configured bridge that failed is the useful diagnosis; the generic
  // "yt-dlp is not available" used to hide it. A bare transport error is not
  // user-safe and keeps the generic one, so the route still soft-fails.
  throw bridgeError instanceof AppError ? bridgeError : unavailable;
}

/* ------------------------------------------------------------------ */
/* Engine health (surfaced on /api/health)                             */
/* ------------------------------------------------------------------ */

export interface YtdlpEngineHealth {
  bridge: {
    /** At least one bridge URL is configured for this deployment. */
    configured: boolean;
    /** Primary bridge answered its last ping (any status, even 4xx = something
     *  is listening). null = no configured bridge, ping skipped. */
    reachable: boolean | null;
    /** Where this chain came from: the runtime store or the deployment env. */
    source: "runtime" | "env";
    /** A store is wired up, so the list can be repointed without a deploy. */
    runtimeConfigured: boolean;
  };
  /** Every configured bridge, primary first — the failover chain. */
  bridges: Array<{ url: string; reachable: boolean }>;
  /** Native `yt-dlp` on PATH. null = probe never ran on this isolate. */
  binaryAvailable: boolean | null;
}

/**
 * Liveness probe cache, per bridge, kept short so a recovered PC is picked up
 * quickly. A probe answer is authoritative either way: a 4xx still proves
 * something is listening at that host.
 */
const bridgeAlive = new Map<string, { reachable: boolean; expiresAt: number }>();
const BRIDGE_ALIVE_TTL_MS = 20_000;
const BRIDGE_ALIVE_TIMEOUT_MS = 8_000;
async function bridgeReachable(base: string, timeoutMs: number, useCache: boolean): Promise<boolean> {
  const now = Date.now();
  if (useCache) {
    const cached = bridgeAlive.get(base);
    if (cached && cached.expiresAt > now) return cached.reachable;
  }

  let reachable = false;
  try {
    const response = await fetch(`${base}/health`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    reachable = response.status < 500;
  } catch {
    reachable = false; // DNS / connect / refused / timeout — down
  }
  bridgeAlive.set(base, { reachable, expiresAt: now + BRIDGE_ALIVE_TTL_MS });
  return reachable;
}

/**
 * Try every configured bridge in order.
 *
 * With a single bridge configured the POST goes straight out — a probe failure
 * must never disable the only engine that can resolve label music. With a
 * failover pair, the primary is probed first and skipped in ~2.5s when the PC
 * is offline, so the cloud backup gets the rest of the extraction window.
 */
async function bridgeExtractWithFailover(canonicalUrl: string): Promise<YtdlpHit> {
  const bridges = await bridgeEndpoints();
  if (bridges.length === 1) return bridgeExtract(bridges[0], canonicalUrl);

  let lastError: unknown = null;
  for (const base of bridges) {
    if (!(await bridgeReachable(base, BRIDGE_PROBE_TIMEOUT_MS, true))) continue;
    try {
      return await bridgeExtract(base, canonicalUrl);
    } catch (error) {
      lastError = error;
      // A verdict about the video is the same on every bridge, so the backup
      // is not asked.
      if (isDefinitiveExtractionError(error)) throw error;
      // A refused/failed attempt is not proof the host is dead (a cold
      // extraction answers 502), so only drop it from the cache when the
      // failure was a transport error rather than an application answer.
      if (error instanceof TypeError) {
        bridgeAlive.set(base, { reachable: false, expiresAt: Date.now() + BRIDGE_ALIVE_TTL_MS });
      }
    }
  }
  throw lastError instanceof AppError
    ? lastError
    : new AppError("PROVIDER_UNAVAILABLE", "No yt-dlp bridge answered.");
}

/**
 * One health snapshot for /api/health. Each configured bridge is probed (cached
 * 20s), so a deployment with a primary + backup answers which one is live
 * instead of a single ambiguous boolean.
 */
export async function ytdlpEngineHealth(): Promise<YtdlpEngineHealth> {
  const [bridges, localBinary] = await Promise.all([
    bridgeEndpoints(),
    hostingBlocksBinary() ? null : binaryAvailable(),
  ]);
  // Both come from the same cached read, so this costs no extra request.
  const source = await bridgeEndpointSource();
  const runtimeConfigured = bridgeRuntimeConfigured();
  if (bridges.length === 0) {
    return {
      bridge: { configured: false, reachable: null, source, runtimeConfigured },
      bridges: [],
      binaryAvailable: localBinary,
    };
  }

  const statuses = await Promise.all(
    bridges.map(async (url) => ({
      url,
      reachable: await bridgeReachable(url, BRIDGE_ALIVE_TIMEOUT_MS, true),
    })),
  );

  return {
    bridge: { configured: true, reachable: statuses[0]?.reachable ?? null, source, runtimeConfigured },
    bridges: statuses,
    binaryAvailable: localBinary,
  };
}
