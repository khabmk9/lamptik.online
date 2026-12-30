"use client";

import { useState } from "react";

export function ExportBitrate() {
  const [size, setSize] = useState("");
  const [duration, setDuration] = useState("");
  const rate = (Number(size) * 8) / Number(duration);
  const valid = Number(size) > 0 && Number(duration) > 0 && Number.isFinite(rate);
  return (
    <section id="bitrate" className="mt-6 scroll-mt-28 rounded-2xl border border-[var(--glass-border)] p-4">
      <h2 className="text-lg font-semibold">Video bitrate calculator</h2>
      <p className="mt-1 text-sm">Use the file details from your phone or editor. No upload needed.</p>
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
        A 45 MB file lasting 30 seconds averages 12 Mbps including audio and container overhead.
        Compare exports of the same clip at the same resolution and frame rate. Check fine detail visually before choosing the larger file.
      </p>
    </section>
  );
}
