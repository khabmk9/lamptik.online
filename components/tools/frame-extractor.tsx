"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Download, Loader2 } from "lucide-react";

import { trackEvent } from "@/lib/analytics";

interface CapturedFrame {
  url: string;
  name: string;
  width: number;
  height: number;
  time: number;
  size: number;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1000) return `${(bytes / 1000).toFixed(1)} kB`;
  return `${bytes} B`;
}

function waitForSeek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (Math.abs(video.currentTime - time) < 0.005 && video.readyState >= 2) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("The video took too long to seek. Try a shorter clip or another timestamp."));
    }, 10_000);
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("This browser could not decode that video."));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = time;
  });
}

export function FrameExtractor() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceUrl = useRef<string | null>(null);
  const frameUrl = useRef<string | null>(null);
  const [fileName, setFileName] = useState("frame");
  const [duration, setDuration] = useState(0);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [time, setTime] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frame, setFrame] = useState<CapturedFrame | null>(null);

  useEffect(() => () => {
    if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current);
    if (frameUrl.current) URL.revokeObjectURL(frameUrl.current);
  }, []);

  function clearFrame() {
    if (frameUrl.current) {
      URL.revokeObjectURL(frameUrl.current);
      frameUrl.current = null;
    }
    setFrame(null);
  }

  function onFile(file: File | undefined) {
    setError(null);
    clearFrame();
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setError("Choose a video file you own (MP4, WebM or MOV).");
      return;
    }
    if (file.size > 2_000_000_000) {
      setError("That video is over 2 GB. Choose a shorter clip or a smaller export.");
      return;
    }
    if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current);
    const url = URL.createObjectURL(file);
    sourceUrl.current = url;
    setFileName(file.name.replace(/\.[^.]+$/, "") || "frame");
    setDuration(0);
    setDimensions(null);
    setTime(0);
    const video = videoRef.current;
    if (!video) return;
    video.src = url;
    video.load();
  }

  function onMetadata() {
    const video = videoRef.current;
    if (!video) return;
    const nextDuration = Number.isFinite(video.duration) ? video.duration : 0;
    if (!video.videoWidth || !video.videoHeight || nextDuration <= 0) {
      setError("This browser could not read the video dimensions. Try an MP4 (H.264) or WebM file.");
      return;
    }
    setDimensions({ width: video.videoWidth, height: video.videoHeight });
    setDuration(nextDuration);
    setTime(Math.min(0.1, nextDuration / 2));
  }

  async function capture() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !dimensions || busy) return;
    setBusy(true);
    setError(null);
    clearFrame();
    const target = Math.min(Math.max(0, time), Math.max(0, duration - 0.02));
    try {
      await waitForSeek(video, target);
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser cannot draw the frame on a canvas.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => (value ? resolve(value) : reject(new Error("Could not encode the PNG."))), "image/png");
      });
      const url = URL.createObjectURL(blob);
      frameUrl.current = url;
      setFrame({
        url,
        name: `${fileName}-frame-${target.toFixed(2)}s.png`,
        width: canvas.width,
        height: canvas.height,
        time: target,
        size: blob.size,
      });
      trackEvent("creator_tool_completed", { tool: "Video frame extractor" });
    } catch (captureError) {
      setError(captureError instanceof Error ? captureError.message : "Could not capture that frame.");
    } finally {
      setBusy(false);
    }
  }

  const safeMax = duration > 0 ? Math.max(0, duration - 0.02) : 0;

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Camera aria-hidden="true" className="size-4 text-[var(--accent-text)]" />
        <p className="text-sm font-semibold tracking-tight">Frame extractor</p>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-2)]">
        Save any frame from a local video as a full-resolution PNG poster or thumbnail. Your file stays in this tab.
      </p>

      <label className="mt-4 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--field)] px-3 text-sm text-[var(--text-2)] transition-colors hover:border-[var(--glass-border-hover)]">
        <Loader2 aria-hidden="true" className="hidden size-4" />
        Choose a video file (stays local)
        <input
          type="file"
          accept="video/*"
          className="sr-only"
          onChange={(event) => onFile(event.target.files?.[0])}
        />
      </label>

      <video
        ref={videoRef}
        className="pointer-events-none absolute h-px w-px opacity-0"
        muted
        playsInline
        preload="metadata"
        onLoadedMetadata={onMetadata}
        onError={() => setError("This browser could not decode that video. Try MP4 (H.264) or WebM.")}
      />

      {dimensions ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-3)]">
            <span>
              {dimensions.width} × {dimensions.height} · {duration.toFixed(2)} s
            </span>
            <span className="tabular-nums">{time.toFixed(2)} s</span>
          </div>
          <input
            type="range"
            min={0}
            max={safeMax}
            step={0.01}
            value={Math.min(time, safeMax)}
            aria-label="Frame timestamp in seconds"
            onChange={(event) => {
              const value = Number(event.target.value);
              setTime(value);
              setError(null);
              clearFrame();
            }}
            className="mt-2 w-full accent-[var(--accent)]"
          />
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="micro text-xs text-[var(--text-3)]">Seconds</span>
              <input
                type="number"
                min={0}
                max={safeMax}
                step={0.01}
                value={Number(time.toFixed(2))}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  setTime(Math.min(Math.max(0, value), safeMax));
                  clearFrame();
                }}
                className="mt-1 h-10 w-28 rounded-xl border border-[var(--glass-border)] bg-[var(--field)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => void capture()}
              className="btn btn-primary h-10 px-3 text-sm font-semibold"
            >
              {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Camera aria-hidden="true" className="size-4" />}
              {busy ? "Capturing…" : "Capture PNG frame"}
            </button>
          </div>
        </div>
      ) : null}

      <div aria-live="polite" className="mt-3">
        {error ? <p role="alert" className="text-sm text-[var(--danger,#f87171)]">{error}</p> : null}
        <canvas ref={canvasRef} className={frame ? "mt-1 h-auto w-full rounded-xl border border-[var(--glass-border)]" : "hidden"} />
        {frame ? (
          <div className="mt-3 rounded-xl border border-[var(--glass-border)] bg-[var(--field)] p-3">
            <p className="text-xs text-[var(--text-2)]">
              Captured at {frame.time.toFixed(2)} s · {frame.width} × {frame.height} · PNG {formatBytes(frame.size)}
            </p>
            <a
              href={frame.url}
              download={frame.name}
              className="btn btn-secondary mt-2 h-10 px-3 text-sm"
              onClick={() => trackEvent("creator_tool_completed", { tool: "Video frame extractor" })}
            >
              <Download aria-hidden="true" className="size-4" />
              Download {frame.name}
            </a>
          </div>
        ) : null}
      </div>
    </div>
  );
}
