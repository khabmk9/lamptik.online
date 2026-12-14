/**
 * BROWSER-DIRECT YouTube engines.
 *
 * Browser rescue depends on each provider allowing CORS and serving media.
 * There is deliberately no converter here any more: loader.to now demands
 * authorized API access and answers an HTML ad card instead of a job id.
 * Browser-direct Innertube is not an option either — YouTube's player API
 * does not send CORS headers — so the mirrors are the honest last resort.
 *
 * Consumer: `rescueYouTubeFromBrowser` in components/downloader.tsx, reached
 * only after `/api/youtube` answers a soft failure.
 */

import { isKnownLoaderInterstitialUrl } from "@/lib/youtube-stream-url";

/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Shared shapes                                                       */
/* ------------------------------------------------------------------ */

/** What a CORS mirror (Piped / Invidious) handed back. */
export interface MirrorStreams {
  title: string;
  author: string;
  duration: number;
  thumbnail: string | null;
  /** Progressive MP4 (best quality available). */
  video: string | null;
  /** Lower-quality progressive MP4, when distinct. */
  videoSd: string | null;
  /** Audio (m4a) stream for the MP3 button. */
  audio: string | null;
}

function safeHttps(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 4_096 &&
    /^https:\/\//.test(value) &&
    !isKnownLoaderInterstitialUrl(value)
  );
}

/* ------------------------------------------------------------------ */
/* CORS metadata (title/author/thumbnail — never a 0:00 placeholder)   */
/* ------------------------------------------------------------------ */

export interface ClientVideoMeta {
  title: string | null;
  author: string | null;
  thumbnail: string | null;
  duration: number;
}

/** YouTube's own oEmbed endpoint answers CORS `*` — real title + author. */
export async function clientOembedMeta(videoId: string): Promise<ClientVideoMeta> {
  const fallback: ClientVideoMeta = {
    title: null,
    author: null,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration: 0,
  };
  const endpoints = [
    `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`,
    )}&format=json`,
    `https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`,
  ];
  // Both endpoints in parallel: the rescue is on a wall clock and must not
  // spend two sequential 3.5s timeouts before it even tries a mirror.
  const results = await Promise.allSettled(
    endpoints.map(async (endpoint): Promise<ClientVideoMeta | null> => {
      try {
        const response = await fetch(endpoint, {
          headers: { Accept: "application/json" },
          mode: "cors",
          cache: "no-store",
          signal: AbortSignal.timeout(3_500),
        });
        if (!response.ok) return null;
        const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
        if (!data || typeof data.title !== "string") return null;
        return {
          title: data.title.slice(0, 200),
          author: typeof data.author_name === "string" ? data.author_name.slice(0, 120) : null,
          thumbnail:
            typeof data.thumbnail_url === "string" && data.thumbnail_url.startsWith("https://")
              ? data.thumbnail_url
              : fallback.thumbnail,
          duration: 0,
        };
      } catch {
        return null; // CORS/network refusal
      }
    }),
  );
  for (const result of results) {
    if (result.status === "fulfilled" && result.value) return result.value;
  }
  return fallback;
}

/* ------------------------------------------------------------------ */
/* Piped / Invidious (CORS public nodes)                               */
/* ------------------------------------------------------------------ */

const CLIENT_PIPED_APIS = [
  "https://pipedapi.kavin.rocks",
  "https://api.piped.private.coffee",
  "https://pipedapi.ducks.party",
] as const;

const CLIENT_INVIDIOUS_APIS = [
  "https://inv.nadeko.net",
  "https://invidious.nerdvpn.de",
  "https://iv.ggtyler.dev",
] as const;

function jsonNumber(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function mirrorStreamUrl(value: unknown, instanceHost: string): string | null {
  if (!safeHttps(value)) return null;
  try {
    const parsed = new URL(value);
    if (parsed.username || parsed.password || parsed.port) return null;
    const host = parsed.hostname;
    const proxy = instanceHost.replace(/^(?:api\.piped|pipedapi)\./, "pipedproxy.");
    return host === instanceHost || host === proxy ? value : null;
  } catch {
    return null;
  }
}

async function readMirror(api: string, piped: boolean, id: string, signal: AbortSignal): Promise<MirrorStreams | null> {
  const host = new URL(api).hostname;
  const path = piped ? "/streams/" + id : "/api/v1/videos/" + id + "?local=true";
  const response = await fetch(api + path, {
    headers: { Accept: "application/json" }, mode: "cors", credentials: "omit",
    redirect: "error", referrerPolicy: "no-referrer", cache: "no-store", signal,
  });
  if (!response.ok) return null;
  const data: Record<string, unknown> = await response.json();
  // Only progressive files contain both tracks. Never promote a silent
  // adaptive video or an audio-only response to a finished MP4.
  const formats = piped ? data.videoStreams : data.formatStreams;
  if (!Array.isArray(formats)) return null;
  const videos = new Map<string, number>();
  for (const entry of formats) {
    if (!entry || entry.videoOnly === true || (piped && entry.videoOnly !== false)) continue;
    const mime = piped ? entry.mimeType : entry.type;
    if (typeof mime !== "string" || !/^video\/mp4(?:;|$)/i.test(mime)) continue;
    const url = mirrorStreamUrl(entry.url, host);
    if (!url) continue;
    const label = String(entry.qualityLabel ?? entry.quality ?? entry.resolution ?? "");
    videos.set(url, Number(label.match(/^(\d{2,4})p/)?.[1] ?? 0));
  }
  const [first, second] = [...videos].sort((a, b) => b[1] - a[1]);
  if (!first) return null;
  const tracks = piped ? data.audioStreams : data.adaptiveFormats;
  let audio: string | null = null;
  if (Array.isArray(tracks)) {
    for (const track of tracks) {
      if (!track || !/^audio\/mp4(?:;|$)/i.test(track.mimeType ?? track.type ?? "")) continue;
      audio = mirrorStreamUrl(track.url, host);
      if (audio) break;
    }
  }
  const author = piped ? data.uploader : data.author;
  return {
    video: first[0], videoSd: second?.[0] ?? null, audio,
    title: typeof data.title === "string" ? data.title : "YouTube video " + id,
    author: typeof author === "string" ? author : "YouTube",
    duration: jsonNumber(piped ? data.duration : data.lengthSeconds),
    thumbnail: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
  };
}

// Race metadata requests, then claim one file at a time. If a claim fails,
// the next completed provider remains available within the same deadline.
export async function* clientMirrorStreams(id: string, signal: AbortSignal) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(id) || signal.aborted) return;
  const pending = new Map<string, Promise<{ api: string; hit: MirrorStreams | null }>>();
  for (const api of [...CLIENT_PIPED_APIS, ...CLIENT_INVIDIOUS_APIS]) {
    const piped = CLIENT_PIPED_APIS.some(candidate => candidate === api);
    pending.set(api, readMirror(api, piped, id, signal)
      .then(hit => ({ api, hit }), () => ({ api, hit: null })));
  }
  while (pending.size && !signal.aborted) {
    const { api, hit } = await Promise.race(pending.values());
    pending.delete(api);
    if (hit && !signal.aborted) yield hit;
  }
}
