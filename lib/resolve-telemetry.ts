/**
 * Resolve telemetry — one structured console line per resolution, so the log
 * drain (`app/api/log-drain/route.ts`) can answer the two questions the
 * download counter cannot:
 *
 *   - which engine actually produced the stream (the yt-dlp bridge, the local
 *     yt-dlp binary, or one of the JavaScript racers), and how long it took;
 *   - how often a Short had to fall through to a slower engine.
 *
 * The shape copies `[download] stream-start {json}`: one prefixed JSON line,
 * drained into daily Redis counters that `scripts/resolve-totals.mjs` reads.
 * No new infrastructure, and the same drain secret already protects it.
 *
 * Two stages, because they cost different things:
 *   `extract` — one per engine attempt inside `ytdlpExtract` (bridge, then
 *               binary), including the attempt that lost.
 *   `resolve` — one per user-facing resolve: the winning engine, or `none`
 *               when every engine failed.
 *
 * Deliberately not stored: the link, the video id, the title, the IP. The
 * download counter promises no link, no video id and no IP; a per-resolve
 * duration is not worth breaking that promise for.
 */

export type ResolveStage = "extract" | "resolve";
export type ResolveEngine = "bridge" | "binary" | "other" | "none";
export type ResolveOutcome = "ok" | "fail";

export interface ResolveNote {
  stage: ResolveStage;
  engine: ResolveEngine;
  outcome: ResolveOutcome;
  durationMs: number;
  /** The paste was a `/shorts/` link. */
  short?: boolean;
  /** Winning racer label (e.g. "youtube:cobalt"), when one won. */
  via?: string;
  /** `AppError` code on a failure (PROVIDER_UNAVAILABLE, VIDEO_LIVE, …). */
  code?: string;
}

/** The exact prefix the drain counts; mirrors `[download] stream-start `. */
const PREFIX = "[resolve] ";

/**
 * Did this paste arrive as a Short?
 *
 * `parseYouTubeUrl` canonicalises every link to `watch?v=…`, so by the time a
 * resolve starts the `/shorts/` marker is gone — it has to be read from the
 * raw input. Only the link shape counts: a short video posted to `/watch` is
 * indistinguishable from any other, and guessing from duration would invent
 * Shorts that were never pasted as one.
 */
export function isShortYouTubeLink(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return false; // not a URL — the resolver will reject it with a real error
  }
  const host = url.hostname.toLowerCase();
  if (!/(^|\.)(youtube\.com|youtube-nocookie\.com)$/.test(host)) return false;
  return /^\/shorts\//i.test(url.pathname);
}

/**
 * Emit one counter line. Never throws: a resolve must not fail because a log
 * line could not be written.
 */
export function noteResolve(note: ResolveNote): void {
  try {
    const payload: Record<string, string | number | boolean> = {
      stage: note.stage,
      engine: note.engine,
      outcome: note.outcome,
      durationMs: Number.isFinite(note.durationMs) ? Math.max(0, Math.round(note.durationMs)) : 0,
      short: note.short === true,
    };
    if (note.via) payload.via = note.via.slice(0, 80);
    if (note.code) payload.code = note.code.slice(0, 40);
    console.log(`${PREFIX}${JSON.stringify(payload)}`);
  } catch {
    // Telemetry is a side channel; the resolve owns the result.
  }
}
