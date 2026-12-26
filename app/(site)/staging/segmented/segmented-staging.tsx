"use client";

import { useState } from "react";
import { probeRange, segmentedDownload, canSegment, type ProbeResult } from "@/lib/segmented-download";

export function SegmentedStaging() {
  const [url, setUrl] = useState("");
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [status, setStatus] = useState<string>("");
  const [progress, setProgress] = useState(0);
  const [controller, setController] = useState<AbortController | null>(null);
  const [probeController, setProbeController] = useState<AbortController | null>(null);
  const [sequentialUrl, setSequentialUrl] = useState<string | null>(null);

  function triggerSequentialDownload(targetUrl: string) {
    const anchor = document.createElement("a");
    anchor.href = targetUrl;
    anchor.download = "";
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function doProbe() {
    probeController?.abort();
    const ac = new AbortController();
    setProbeController(ac);
    setStatus("probing…");
    setSequentialUrl(null);
    try {
      const p = await probeRange(url, ac.signal);
      if (ac.signal.aborted) return;
      setProbe(p);
      setStatus(canSegment(p) ? "segmentable" : "fallback (not segmentable)");
    } catch (e) {
      if (ac.signal.aborted) return;
      setStatus(`error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setProbeController((current) => (current === ac ? null : current));
    }
  }

  async function doDownload() {
    if (!probe) return;
    const ac = new AbortController();
    setController(ac);
    setStatus("downloading…");
    setProgress(0);
    setSequentialUrl(null);
    try {
      const res = await segmentedDownload(url, probe, {
        signal: ac.signal,
        onProgress: (received, total) => setProgress(Math.round((received / total) * 100)),
      });
      if (res.fallback) {
        setSequentialUrl(url);
        setStatus(`fallback: ${res.reason}; starting sequential download`);
        triggerSequentialDownload(url);
      } else {
        setStatus(`done: ${res.bytes} bytes, ${res.segments} segments`);
      }
    } catch (e) {
      if (ac.signal.aborted) setStatus("cancelled");
      else setStatus(`error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setController(null);
    }
  }

  function cancel() {
    controller?.abort();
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
        onChange={(e) => {
          probeController?.abort();
          setProbeController(null);
          setUrl(e.target.value);
          setProbe(null);
          setStatus("");
          setProgress(0);
          setSequentialUrl(null);
        }}
      />
      <div className="flex gap-2">
        <button className="px-3 py-2 border rounded" onClick={doProbe}>Probe</button>
        <button className="px-3 py-2 border rounded" onClick={doDownload} disabled={!probe || !!controller}>
          Download
        </button>
        {controller && (
          <button className="px-3 py-2 border rounded" onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
      {probe && (
        <pre className="text-xs bg-gray-100 p-3 rounded overflow-auto">
          {JSON.stringify(probe, null, 2)}
        </pre>
      )}
      <div className="text-sm">{status}</div>
      {sequentialUrl && (
        <a className="text-sm underline" href={sequentialUrl} download>
          Download sequentially (browser)
        </a>
      )}
      <div className="h-2 bg-gray-200 rounded">
        <div className="h-2 bg-blue-500 rounded" style={{ width: `${progress}%` }} />
      </div>
    </main>
  );
}
