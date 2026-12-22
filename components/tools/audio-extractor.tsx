"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileAudio, Loader2 } from "lucide-react";

import { trackEvent } from "@/lib/analytics";
import { encodeWav } from "@/lib/wav-encoder";

interface ExtractedAudio {
  url: string;
  name: string;
  size: number;
  sampleRate: number;
  channels: number;
  duration: number;
}

const MAX_FILE_BYTES = 250_000_000;
const MAX_DURATION_SECONDS = 15 * 60;

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1000) return `${(bytes / 1000).toFixed(1)} kB`;
  return `${bytes} B`;
}

export function AudioExtractor() {
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractedAudio | null>(null);
  const objectUrl = useRef<string | null>(null);
  const fileRef = useRef<File | null>(null);

  useEffect(() => () => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  function onFile(file: File | undefined) {
    setError(null);
    setResult(null);
    fileRef.current = file ?? null;
    setSourceName(file ? `${file.name} · ${formatBytes(file.size)}` : null);
    if (!file) return;
    if (!file.type.startsWith("video/") && !file.type.startsWith("audio/")) {
      setError("Choose an audio or video file you own.");
      fileRef.current = null;
    } else if (file.size > MAX_FILE_BYTES) {
      setError("That file is over 250 MB. Trim it or extract audio from a shorter clip first.");
      fileRef.current = null;
    }
  }

  async function extract() {
    const file = fileRef.current;
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    if (objectUrl.current) {
      URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    }
    setResult(null);
    const AudioContextCtor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) {
      setError("This browser cannot decode audio. Try a current Chrome, Edge, Firefox or Safari.");
      setBusy(false);
      return;
    }
    const context = new AudioContextCtor();
    try {
      const bytes = await file.arrayBuffer();
      const decoded = await context.decodeAudioData(bytes.slice(0));
      if (decoded.duration > MAX_DURATION_SECONDS) {
        throw new Error("That clip is longer than 15 minutes. Extract a shorter section to keep the WAV file manageable.");
      }
      const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index));
      const wav = encodeWav(channels, decoded.sampleRate);
      const blob = new Blob([wav], { type: "audio/wav" });
      const url = URL.createObjectURL(blob);
      objectUrl.current = url;
      const baseName = file.name.replace(/\.[^.]+$/, "") || "audio";
      setResult({
        url,
        name: `${baseName}.wav`,
        size: blob.size,
        sampleRate: decoded.sampleRate,
        channels: decoded.numberOfChannels,
        duration: decoded.duration,
      });
      trackEvent("creator_tool_completed", { tool: "Audio extractor (WAV)" });
    } catch (decodeError) {
      const message = decodeError instanceof Error ? decodeError.message : "";
      setError(
        message.includes("15 minutes")
          ? message
          : "This browser could not decode that audio track. Try an MP4 with AAC audio, a WebM, an MP3 or a WAV; some codecs and protected files are not readable locally.",
      );
    } finally {
      await context.close().catch(() => undefined);
      setBusy(false);
    }
  }

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <FileAudio aria-hidden="true" className="size-4 text-[var(--accent-text)]" />
        <p className="text-sm font-semibold tracking-tight">Audio extractor</p>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-2)]">
        Save the audio from a video or audio file you own as uncompressed WAV. Decoding happens in this tab at the browser&apos;s working sample rate; nothing is uploaded.
      </p>

      <label className="mt-4 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--field)] px-3 text-sm text-[var(--text-2)] transition-colors hover:border-[var(--glass-border-hover)]">
        <Loader2 aria-hidden="true" className="hidden size-4" />
        {sourceName ? "Choose another file" : "Choose a video or audio file (stays local)"}
        <input
          type="file"
          accept="video/*,audio/*"
          className="sr-only"
          onChange={(event) => onFile(event.target.files?.[0])}
        />
      </label>
      {sourceName ? <p className="mt-2 break-all text-xs text-[var(--text-3)]">{sourceName}</p> : null}

      <button
        type="button"
        disabled={!fileRef.current || busy}
        onClick={() => void extract()}
        className="btn btn-primary mt-3 h-10 w-full px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
      >
        {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <FileAudio aria-hidden="true" className="size-4" />}
        {busy ? "Decoding audio…" : "Extract WAV audio"}
      </button>

      <div aria-live="polite" className="mt-3">
        {error ? <p role="alert" className="text-sm text-[var(--danger,#f87171)]">{error}</p> : null}
        {result ? (
          <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--field)] p-3">
            <p className="text-sm font-semibold tracking-tight">
              {result.channels === 1 ? "Mono" : "Stereo"} · {(result.sampleRate / 1000).toFixed(1)} kHz ·{" "}
              {result.duration.toFixed(2)} s · {formatBytes(result.size)}
            </p>
            <audio controls preload="metadata" src={result.url} className="mt-2 w-full" />
            <a
              href={result.url}
              download={result.name}
              className="btn btn-secondary mt-2 h-10 px-3 text-sm"
              onClick={() => trackEvent("creator_tool_completed", { tool: "Audio extractor (WAV)" })}
            >
              <Download aria-hidden="true" className="size-4" />
              Download {result.name}
            </a>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-3)]">
              WAV is uncompressed so it is larger than the source audio. It opens in Audition, Premiere, DaVinci Resolve,
              CapCut and most editors. MP3 encoding is not included because it needs a separate encoder library.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
