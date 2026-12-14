import { isPublicMediaUrl } from "@/lib/security";

// Single-file attachments only. Manifest streams need a separate muxing worker.
export const DIRECT_MP4 = "best[ext=mp4][protocol=https]";

export function directMedia(data: Record<string, unknown>) {
  const formats = Array.isArray(data.formats) ? data.formats : [];
  const videos = new Map<string, number>();
  let audio: string | null = null;
  let audioRate = -1;
  for (const item of [data, ...formats]) {
    if (!item || typeof item !== "object") continue;
    const f = item as Record<string, unknown>;
    const url = f.url;
    if (typeof url !== "string" || f.protocol !== "https" || !isPublicMediaUrl(url)) continue;
    if (f.has_drm || f.fragments || /\.m3u8?$|\.mpd$/i.test(new URL(url).pathname)) continue;
    if (typeof f.acodec !== "string" || !f.acodec || f.acodec === "none") continue;
    const rate = typeof f.tbr === "number" ? f.tbr : 0;
    if (f.ext === "m4a" && f.vcodec === "none" && rate > audioRate) {
      audio = url;
      audioRate = rate;
    }
    if (f.ext === "mp4" && typeof f.vcodec === "string" && f.vcodec && f.vcodec !== "none") {
      videos.set(url, Math.max(rate, videos.get(url) ?? 0));
    }
  }
  const ranked = [...videos.keys()].sort((a, b) => (videos.get(b) ?? 0) - (videos.get(a) ?? 0));
  const video = typeof data.url === "string" && videos.has(data.url) ? data.url : ranked[0];
  return { video: video ?? null, videoSd: ranked.find(url => url !== video) ?? null, audio };
}
