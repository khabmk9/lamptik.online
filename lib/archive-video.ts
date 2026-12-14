import { isPublicMediaUrl } from "@/lib/security";

export interface ArchiveCredit {
  height: number;
  license: "3.0" | "4.0";
}

// Never accept an archive URL from an input or a provider. Only the exact
// YouTube ID, public source metadata and one MP4 in the matching record.
async function readRecord(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, redirect: "error", cache: "no-store" });
  if (!response.ok || !response.body) throw new Error("Metadata unavailable");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 256 * 1024) throw new Error("Metadata too large");
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as Record<string, unknown>;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

async function checkFile(start: string, size: number, signal: AbortSignal) {
  let url = new URL(start);
  for (let hop = 0; hop <= 3; hop++) {
    if (!isPublicMediaUrl(url.href) || url.port ||
        !(url.hostname === "archive.org" || url.hostname.endsWith(".archive.org"))) break;
    const res = await fetch(url.href, {
      headers: { Range: "bytes=0-31", "Accept-Encoding": "identity" },
      redirect: "manual", cache: "no-store", signal,
    });
    const next = res.headers.get("location");
    if (next && res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      url = new URL(next, url);
      continue;
    }
    const reader = res.body?.getReader();
    if (!reader) break;
    try {
      if (res.status !== 206 || res.headers.get("content-range") !== `bytes 0-31/${size}` ||
          res.headers.get("content-type")?.split(";")[0] !== "video/mp4") break;
      const header = new Uint8Array(12);
      let used = 0;
      while (used < header.length) {
        const { done, value } = await reader.read();
        if (done) break;
        const bytes = value.subarray(0, header.length - used);
        header.set(bytes, used);
        used += bytes.length;
      }
      if (used === 12 && String.fromCharCode(...header.slice(4, 8)) === "ftyp") return;
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    break;
  }
  throw new Error("No verifiable archive MP4");
}

export async function archiveVideo(id: string) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error("Invalid ID");
  const signal = AbortSignal.timeout(10000);
  const item = "youtube-" + id;
  const canonical = "https://www.youtube.com/watch?v=" + id;
  const source = await readRecord("https://www.youtube.com/oembed?url=" + encodeURIComponent(canonical) + "&format=json", signal);
  const record = await readRecord("https://archive.org/metadata/" + item, signal);
  const meta = record.metadata as Record<string, unknown> | undefined;
  const license = meta?.licenseurl === "https://creativecommons.org/licenses/by/3.0/" ? "3.0"
    : meta?.licenseurl === "https://creativecommons.org/licenses/by/4.0/" ? "4.0" : null;
  if (!meta || !license || meta.identifier !== item || meta.mediatype !== "movies" ||
      !Array.isArray(meta.collection) || !meta.collection.includes("mirrortube") ||
      meta["access-restricted-item"] || record.is_dark || record.is_private ||
      typeof meta.creator !== "string" || !meta.creator || meta.creator !== source.author_name ||
      typeof meta.title !== "string" || !meta.title || meta.title !== source.title ||
      !Array.isArray(record.files)) throw new Error("No matching public CC BY record");
  const file = record.files.find(f => f?.name === id + ".mp4") as Record<string, unknown> | undefined;
  const size = Number(file?.size);
  const height = Number(file?.height);
  const duration = Number(file?.length);
  if (!file || file.private || file.format !== "h.264" || file.source !== "derivative" ||
      !Number.isSafeInteger(size) || size < 1024 || !Number.isInteger(height) || height <= 0 ||
      !Number.isFinite(duration) || duration <= 0) throw new Error("No matching MP4");
  const video = "https://archive.org/download/" + item + "/" + id + ".mp4";
  await checkFile(video, size, signal);
  const archive: ArchiveCredit = { height, license };
  return { id, title: meta.title, author: meta.creator, duration: Math.round(duration),
    thumbnail: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
    streams: { video, videoSd: null, audio: null, archive } };
}
