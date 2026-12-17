"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";

const modes = ["Video export", "Caption length", "Sponsorship", "File details", "Content calendar"] as const;
const field = "mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-[var(--glass-border)] bg-[var(--field)] px-3 text-base text-[var(--text)]";
function gcd(a: number, b: number): number { return b ? gcd(b, a % b) : a; }
const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function CreatorBench() {
  const [mode, change] = useState<number>(0);
  const [values, set] = useState<Record<string, string>>({
    Width: "1080", Height: "1920", Seconds: "60", "Video Mbps": "8", "Audio kbps": "128",
    "Target MB": "50", "Expected views": "10000", "Quoted CPM ($)": "20", "Production cost ($)": "60",
    "Character budget": "2200", "Days between posts": "2",
  });
  const [caption, write] = useState("");
  const [date, schedule] = useState("");
  const [topic, describe] = useState("");
  const [file, select] = useState<File | null>(null);
  const [details, inspect] = useState("");
  const seen = useRef(new Set<number>());
  function completed(index: number) {
    if (seen.current.has(index)) return;
    seen.current.add(index);
    trackEvent("creator_tool_completed", { tool: modes[index] });
  }
  useEffect(() => {
    if (!file) return;
    const video = document.createElement("video");
    const unsupported = "This browser cannot read the video details. The file may still work. On iPhone open Photos and swipe up, or try a compatible player on your device.";
    const mp4 = file.type === "video/mp4" || /\.mp4$/i.test(file.name);
    if (mp4 && !video.canPlayType("video/mp4")) {
      inspect(unsupported);
      return;
    }
    const url = URL.createObjectURL(file);
    const timer = window.setTimeout(() => inspect(unsupported), 10000);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      if (!video.videoWidth || !Number.isFinite(video.duration)) return inspect(unsupported);
      inspect([video.videoWidth + " × " + video.videoHeight, number(video.duration) + " s", number(file.size / 1e6) + " MB"].join(" · "));
      completed(3);
    };
    video.onerror = () => { window.clearTimeout(timer); inspect(unsupported); };
    video.src = url;
    return () => { window.clearTimeout(timer); video.onloadedmetadata = video.onerror = null; video.removeAttribute("src"); URL.revokeObjectURL(url); };
  }, [file]);
  const n = (key: string) => Number(values[key]);
  const fields = [
    ["Width", "Height", "Seconds", "Video Mbps", "Audio kbps", "Target MB"],
    ["Character budget"], ["Expected views", "Quoted CPM ($)", "Production cost ($)"], [], ["Days between posts"],
  ][mode];
  const valid = fields.every(key => values[key] !== "" && n(key) <= 1e9 &&
    (["Audio kbps", "Production cost ($)"].includes(key) ? n(key) >= 0 : n(key) > 0) &&
    (!["Width", "Height", "Days between posts", "Character budget"].includes(key) || Number.isInteger(n(key))));
  const w = n("Width"), h = n("Height"), factor = gcd(w, h);
  const mb = (n("Video Mbps") + n("Audio kbps") / 1000) * n("Seconds") / 8;
  const budget = n("Target MB") * 8 / n("Seconds") - n("Audio kbps") / 1000;
  const gross = n("Expected views") * n("Quoted CPM ($)") / 1000;
  const length = Array.from(caption).length;
  const dates = date && valid && n("Days between posts") <= 365 && /^\d{4}-\d\d-\d\d$/.test(date)
    ? ["Show the problem", "Demonstrate the fix", "Compare two methods", "Answer a viewer question"].map((idea, i) => {
      const day = new Date(date + "T00:00:00Z");
      day.setUTCDate(day.getUTCDate() + i * n("Days between posts"));
      return day.toISOString().slice(0,10) + " · " + idea + " — " + (topic.trim() || "Your topic");
    }) : [];
  return (
    <section id="studio" className="shell scroll-mt-24 py-8">
      <p className="eyebrow">Free creator tools</p>
      <h2 className="heading-3 mt-3">Plan a video before you post</h2>
      <p className="mt-3 text-sm text-[var(--text-2)]">Your file, caption and figures stay in this tab. Bookmark this page to use the tools again.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        {modes.map((name, i) => <button type="button" key={name} aria-pressed={mode === i}
          className={`btn min-h-11 px-4 text-sm ${mode === i ? "btn-primary" : "btn-secondary"}`}
          onClick={() => { change(i); trackEvent("creator_tool_opened", {tool:name}); }}>{name}</button>)}
      </div>
      <div className="panel mt-4 grid min-w-0 gap-6 p-4 sm:p-6 lg:grid-cols-2">
        <form className="grid min-w-0 content-start gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); if (valid && (mode !== 4 || dates.length)) { completed(mode); document.getElementById("estimate")?.focus(); } }}>
          {mode === 1 && <label className="text-sm sm:col-span-2">Caption<textarea required rows={4} className={field} value={caption} maxLength={50000} onChange={e=>write(e.target.value)} /></label>}
          {mode === 3 && <label className="min-w-0 text-sm sm:col-span-2">Select your video<input className={field + " py-2 text-sm"} type="file" accept="video/*" onChange={e=>{inspect("");select(e.target.files?.[0] ?? null);}} /></label>}
          {mode === 4 && <>
            <label className="text-sm">First post<input type="date" required max="9990-01-01" value={date} className={field} onChange={e=>schedule(e.target.value)}/></label>
            <label className="text-sm">Topic<input className={field} value={topic} maxLength={100} onChange={e=>describe(e.target.value)}/></label>
          </>}
          {fields.map(key=><label key={key} className="min-w-0 text-sm">{key}<input type="number" required step="any" className={field} value={values[key]} onChange={e=>set({...values,[key]:e.target.value})}/></label>)}
          {mode !== 3 && <button type="submit" className="btn btn-secondary min-h-11 px-4 text-sm">Review result</button>}
        </form>
        <div id="estimate" tabIndex={-1} className="min-w-0 self-center rounded-xl bg-[var(--bg-sunken)] p-5 focus-visible:outline">
          <h3 className="text-sm font-medium text-[var(--text-2)]">{modes[mode]}</h3>
          <output className="mt-3 block break-words text-xl font-semibold tabular-nums text-[var(--accent-text)]" aria-live="polite">
            {!valid ? "Check the numbers. Use positive values and whole pixels, days and characters." :
             mode === 0 ? `${w/factor}:${h/factor} · ≈ ${number(mb)} MB` :
             mode === 1 ? `${length} characters · ${Math.abs(n("Character budget")-length)} ${length>n("Character budget")?"over":"left"}` :
             mode === 2 ? `$${number(gross)} gross · $${number(gross-n("Production cost ($)"))} after production` :
             mode === 3 ? details || "Choose a local file" :
             dates.length ? dates.map(d=><span className="mb-2 block text-base" key={d}>{d}</span>) : "Choose a date and 1–365 days between posts."}
          </output>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-2)]">
            {mode===0 && valid && <>{w*16===h*9?"Vertical 9:16":w*9===h*16?"Landscape 16:9":w===h?"Square":"Custom frame"}. {budget>0 ? `To target ${values["Target MB"]} MB, keep video below ${number(budget)} Mbps. Allow room for container overhead.`:"Audio alone exceeds the target. Reduce its bitrate or shorten the clip."} Size uses decimal MB and average bitrate.</>}
            {mode===1 && "Counts Unicode code points, including spaces and line breaks. Apps can count combined emoji differently. Enter your own limit."}
            {mode===2 && "Expected views × your proposed rate per thousand. This excludes usage rights, taxes and agent fees. This is a negotiation estimate."}
            {mode===3 && "Reads dimensions, duration and file size locally. Codec support depends on your browser."}
            {mode===4 && "A four-post outline. Copy it into your planner. No posts are scheduled or published."}
          </p>
        </div>
      </div>
    </section>
  );
}
