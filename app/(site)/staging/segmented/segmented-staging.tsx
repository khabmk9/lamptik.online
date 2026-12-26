"use client";

import { useState } from "react";
import { probeRange, segmentedDownload, canSegment, type ProbeResult } from "@/lib/segmented-download";

export function SegmentedStaging() {
  const [url, setUrl] = useState("");
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [status, setStatus] = useState<string>("");
  const [progress, setProgress] = useState(0);

  async function doProbe() {
    setStatus("probing…");
    const p = await probeRange(url);
    setProbe(p);
    setStatus(canSegment(p) ? "segmentable" : "fallback (not segmentable)");
  }

  async function doDownload() {
    if (!probe) return;
    setStatus("downloading…");
    setProgress(0);
    try {
      const res = await segmentedDownload(url, probe, {
        onProgress: (received, total) => setProgress(Math.round((received / total) * 100)),
      });
      if (res.fallback) {
        setStatus(`fallback: ${res.reason}`);
      } else {
        setStatus(`done: ${res.bytes} bytes, ${res.segments} segments`);
      }
    } catch (e) {
      setStatus(`error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return (
    <main className="mx-auto max-w-xl p-6 space-y-4">
      <h1 className="text-xl font-semibold">Segmented download (staging)</h1>
      <p className="text-sm text-gray-600">
        Private staging only. Production downloads use the browser download manager.
      </p>
      <input
        className="w-full border rounded px-3 py-2"
        placeholder="https://…/file.mp4"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <div className="flex gap-2">
        <button className="px-3 py-2 border rounded" onClick={doProbe}>Probe</button>
        <button className="px-3 py-2 border rounded" onClick={doDownload} disabled={!probe}>Download</button>
      </div>
      {probe && (
        <pre className="text-xs bg-gray-100 p-3 rounded overflow-auto">
          {JSON.stringify(probe, null, 2)}
        </pre>
      )}
      <div className="text-sm">{status}</div>
      <div className="h-2 bg-gray-200 rounded">
        <div className="h-2 bg-blue-500 rounded" style={{ width: `${progress}%` }} />
      </div>
    </main>
  );
}
