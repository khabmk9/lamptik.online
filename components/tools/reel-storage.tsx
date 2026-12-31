"use client";

import { useState } from "react";

export function ReelStorage() {
  const [count, setCount] = useState("10");
  const [hd, setHd] = useState("3.21");
  const [sd, setSd] = useState("1.00");
  const valid = /^\d{1,5}$/.test(count) && Number(count) > 0 &&
    [hd, sd].every(value => /^\d{1,7}([.,]\d{1,3})?$/.test(value) && Number(value.replace(",", ".")) > 0);
  const total = (size: string) => Number(count) * Number(size.replace(",", "."));
  const difference = total(hd) - total(sd);
  return (
    <section aria-labelledby="storage-title" className="shell mt-6">
      <div className="bento-card space-y-3 p-4">
        <h2 id="storage-title" className="font-semibold">How much space will your Reels take?</h2>
        <p className="text-sm">Start with our sample Reel or enter the file sizes from your phone. Each estimate assumes clips of equal size. Actual sizes vary with duration and bitrate.</p>
        <div className="grid grid-cols-3 gap-2">
          {([["Clips", count, setCount], ["HD (MB)", hd, setHd], ["SD (MB)", sd, setSd]] as const).map(([label, value, update]) => (
            <label key={label} className="min-w-0 text-sm">{label}
              <input className="mt-1 h-11 w-full rounded-lg border border-[var(--glass-border)] bg-[var(--field)] px-2 text-base" inputMode={label === "Clips" ? "numeric" : "decimal"} value={value} onChange={event => update(event.target.value)} />
            </label>
          ))}
        </div>
        <output className="block text-sm" aria-live="polite">
          {valid ? `HD uses ${total(hd).toFixed(2)} MB. SD uses ${total(sd).toFixed(2)} MB. ${Math.abs(difference) < 0.005 ? "Both use the same space." : (difference > 0 ? "SD" : "HD") + " saves " + Math.abs(difference).toFixed(2) + " MB."}` : "Enter 1 to 99,999 clips and positive sizes in MB, with up to three decimal places."}
        </output>
      </div>
    </section>
  );
}
