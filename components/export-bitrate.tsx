"use client";

import { useState } from "react";

const SIZE_EXAMPLES = [
  { preset: "720p · 5 Mbps", sizes: ["9.4 MB", "18.8 MB", "37.5 MB"] },
  { preset: "1080p · 8 Mbps", sizes: ["15 MB", "30 MB", "60 MB"] },
  { preset: "1080p high motion · 12 Mbps", sizes: ["22.5 MB", "45 MB", "90 MB"] },
  { preset: "1440p · 16 Mbps", sizes: ["30 MB", "60 MB", "120 MB"] },
  { preset: "4K · 35 Mbps", sizes: ["65.6 MB", "131.3 MB", "262.5 MB"] },
] as const;

export function ExportBitrate() {
  const [size, setSize] = useState("");
  const [duration, setDuration] = useState("");
  const rate = (Number(size) * 8) / Number(duration);
  const valid = Number(size) > 0 && Number(duration) > 0 && Number.isFinite(rate);
  return (
    <section id="bitrate" className="mt-6 scroll-mt-28 rounded-2xl border border-[var(--glass-border)] p-4">
      <h2 className="text-lg font-semibold">Video bitrate calculator</h2>
      <p className="mt-1 text-sm">Use the file details from your phone or editor to estimate average bitrate. No upload needed.</p>
      <div className="my-4 grid gap-3 sm:grid-cols-2">
        {([["File size (MB)", size, setSize, "45"], ["Duration (seconds)", duration, setDuration, "30"]] as const).map(([label, value, setValue, hint]) => (
          <label key={label} className="min-w-0 text-sm">
            {label}
            <input type="number" inputMode="decimal" min="0" step="any" placeholder={hint}
              value={value} onChange={event => setValue(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-[var(--glass-border)] bg-transparent p-3 text-base" />
          </label>
        ))}
      </div>
      <output aria-live="polite" className="font-semibold text-[var(--accent-text)]">
        {valid ? (rate < 0.01 ? "Under 0.01" : rate.toFixed(2)) + " Mbps average" : "Enter two positive numbers to calculate."}
      </output>
      <p className="mt-2 text-sm text-[var(--text-2)]">
        A 45 MB 1080p export lasting 30 seconds averages 12 Mbps including audio and container overhead.
        The result is codec-agnostic: H.264 and H.265/HEVC files with the same size and duration give the same average.
        H.265 often produces a smaller file at the same visual quality, so export both when your editor offers it and compare fine detail visually.
      </p>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[440px] border-collapse text-left text-sm">
          <caption className="pb-2 text-left text-xs text-[var(--text-3)]">
            Example video stream sizes by bitrate and clip length. Audio and container overhead are not included.
          </caption>
          <thead>
            <tr className="border-b border-[var(--glass-border)]">
              <th scope="col" className="py-2 pr-3 font-semibold">Export example</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">15 s</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">30 s</th>
              <th scope="col" className="py-2 text-right font-semibold">60 s</th>
            </tr>
          </thead>
          <tbody>
            {SIZE_EXAMPLES.map((row) => (
              <tr key={row.preset} className="border-b border-[var(--glass-border)] last:border-0">
                <th scope="row" className="py-2 pr-3 font-normal">{row.preset}</th>
                {row.sizes.map((size) => (
                  <td key={size} className="py-2 pr-3 text-right tabular-nums">{size}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-[var(--text-2)]">
        Sizes are arithmetic (Mbps × seconds ÷ 8), not measured exports. To estimate another case, multiply your bitrate by the duration in seconds and divide by 8. For example, 12 Mbps × 30 s ÷ 8 = 45 MB. Actual files vary with audio, container overhead and the encoder.
      </p>
    </section>
  );
}
