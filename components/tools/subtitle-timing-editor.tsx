"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, Subtitles } from "lucide-react";

import { trackEvent } from "@/lib/analytics";
import {
  formatSubtitles,
  parseSubtitles,
  shiftSubtitles,
  type SubtitleFormat,
} from "@/lib/subtitle-timing";

const example = "1\n00:00:12,800 --> 00:00:14,300\nOpen the blue envelope.\n\n2\n00:00:20,250 --> 00:00:22,750\nRead the last line.";

function formattedRange(cues: readonly { start: number; end: number }[]): string {
  if (cues.length === 0) return "—";
  const last = cues[cues.length - 1];
  const seconds = Math.round(last.end / 100) / 10;
  const minutes = Math.floor(seconds / 60);
  const rest = (seconds % 60).toFixed(1).padStart(4, "0");
  return `${minutes}:${rest}`;
}

// Work in integer milliseconds so equivalent decimal shifts compare exactly.
function compareTimings(values: string[]) {
  const times = values.map((value) => value.trim().replace(",", "."));
  if (times.some((time) => !time)) return { message: "Enter all four start times to compare the two lines." };
  if (times.some((time) => !/^\d{1,8}(?:\.\d{1,3})?$/.test(time))) {
    return { message: "Use non-negative seconds with up to three decimal places, such as 12.800 or 12,800." };
  }
  const [speechA, cueA, speechB, cueB] = times.map((time) => Math.round(Number(time) * 1000));
  if (speechB <= speechA || cueB <= cueA) {
    return { message: "Choose a second line that starts later in both the video and the subtitle file." };
  }
  const first = speechA - cueA;
  const second = speechB - cueB;
  const difference = first - second;
  const signed = (ms: number) => (ms > 0 ? "+" : "") + ms / 1000 + " s";
  if (difference !== 0) {
    return {
      message: `The first line needs ${signed(first)} and the second needs ${signed(second)}. Applying the first shift would leave the second line ${Math.abs(difference)} ms ${difference > 0 ? "late" : "early"}. Check a middle line for gradual drift or a jump after a cut. One shift cannot align both.`,
    };
  }
  if (Math.abs(first) > 3600000) return { message: "The shift exceeds one hour. Check the times and the video version." };
  return {
    message: first === 0 ? "Both lines match the speech. No shift needed." : `Both lines need ${signed(first)}. Check a middle line before exporting.`,
    offset: first / 1000,
  };
}

function TimingCheck({ apply }: { apply: (shift: number) => void }) {
  const [values, setValues] = useState(["", "", "", ""]);
  const result = compareTimings(values);
  const shift = result.offset;
  return (
    <details id="check-delay" className="mt-3 rounded-xl border border-[var(--glass-border)] px-3 text-sm">
      <summary className="cursor-pointer py-3 font-semibold">Check for subtitle delay or drift</summary>
      <p className="leading-relaxed text-[var(--text-2)]">
        Pick a line near each end. Compare when speech begins with that line’s original subtitle start.
        Enter seconds from the start of the video (1 minute 2 seconds = 62).
      </p>
      <div className="my-2 flex flex-wrap gap-x-4 text-[var(--accent-text)]">
        <button type="button" className="min-h-11 underline" onClick={() => setValues(["12", "12.800", "19.450", "20.250"])}>Try fixed delay</button>
        <button type="button" className="min-h-11 underline" onClick={() => setValues(["12", "12.800", "18.950", "20.250"])}>Try changing delay</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {["First speech", "First subtitle", "Later speech", "Later subtitle"].map((label, index) => (
          <label key={label} className="min-w-0">
            {label} (s)
            <input
              type="text"
              inputMode="decimal"
              maxLength={12}
              value={values[index]}
              onChange={(event) => setValues(values.map((time, i) => i === index ? event.target.value : time))}
              className="mt-1 h-11 w-full rounded-lg border border-[var(--glass-border)] bg-[var(--field)] px-2 text-base"
            />
          </label>
        ))}
      </div>
      <output className="my-3 block leading-relaxed" aria-live="polite">{result.message}</output>
      {shift !== undefined && (
        <button type="button" className="btn btn-secondary mb-3 min-h-11 px-3" onClick={() => apply(shift)}>
          Set shift to {shift} s
        </button>
      )}
    </details>
  );
}

export function SubtitleTimingEditor() {
  const [input, setInput] = useState("");
  const [format, setFormat] = useState<SubtitleFormat>("srt");
  const [offset, setOffset] = useState("0");
  const [fileName, setFileName] = useState("subtitles");
  const [status, setStatus] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const downloadUrl = useRef<string | null>(null);

  useEffect(() => () => {
    if (downloadUrl.current) URL.revokeObjectURL(downloadUrl.current);
  }, []);

  const parsed = useMemo(() => {
    if (!input.trim()) return { cues: [], error: null as string | null };
    try {
      return { cues: parseSubtitles(input), error: null as string | null };
    } catch (error) {
      return { cues: [], error: error instanceof Error ? error.message : "Could not read these subtitles." };
    }
  }, [input]);

  const numericOffset = Number(offset);
  const computed = useMemo(() => {
    if (parsed.error || parsed.cues.length === 0) return { output: "", error: null as string | null };
    if (!Number.isFinite(numericOffset) || Math.abs(numericOffset) > 3600) {
      return { output: "", error: "Enter a shift between -3600 and +3600 seconds." };
    }
    try {
      const shifted = shiftSubtitles(parsed.cues, numericOffset);
      return { output: formatSubtitles(shifted, format), error: null as string | null };
    } catch (error) {
      return { output: "", error: error instanceof Error ? error.message : "Could not shift these cues." };
    }
  }, [parsed, numericOffset, format]);

  const error = fileError ?? parsed.error ?? computed.error;
  const hasOutput = Boolean(computed.output);

  async function onFile(file: File | undefined) {
    setFileError(null);
    setStatus(null);
    if (!file) return;
    if (file.size > 2_000_000) {
      setFileError("That subtitle file is over 2 MB. Split it into smaller files first.");
      return;
    }
    try {
      const text = await file.text();
      const parsedFile = parseSubtitles(text);
      if (parsedFile.length === 0) {
        setFileError("No cues were found in that file. Choose an SRT or WebVTT file with at least one cue.");
        return;
      }
      if (input === example) setOffset("0");
      setFileName(file.name.replace(/\.(srt|vtt)$/i, "") || "subtitles");
      setFormat(/\.vtt$/i.test(file.name) ? "vtt" : "srt");
      setInput(text);
    } catch (fileReadError) {
      setFileError(fileReadError instanceof Error ? fileReadError.message : "Could not read that subtitle file.");
    }
  }

  async function copyOutput() {
    if (!computed.output) return;
    try {
      await navigator.clipboard.writeText(computed.output);
      setStatus("Copied the retimed subtitles to the clipboard.");
      trackEvent("creator_tool_completed", { tool: "Subtitle timing editor" });
    } catch {
      setStatus("Clipboard access was blocked. Select the output text and copy it manually.");
    }
  }

  function downloadOutput() {
    if (!computed.output) return;
    if (downloadUrl.current) URL.revokeObjectURL(downloadUrl.current);
    const blob = new Blob([computed.output], {
      type: format === "vtt" ? "text/vtt;charset=utf-8" : "application/x-subrip;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    downloadUrl.current = url;
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${fileName}.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setStatus(`Downloaded ${fileName}.${format}.`);
    trackEvent("creator_tool_completed", { tool: "Subtitle timing editor" });
  }

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Subtitles aria-hidden="true" className="size-4 text-[var(--accent-text)]" />
        <p className="text-sm font-semibold tracking-tight">Subtitle timing editor</p>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-2)]">
        Shift every cue earlier or later and convert between SRT and WebVTT. Your file stays in this tab.
      </p>

      {!input.trim() && (
        <button
          type="button"
          className="btn btn-ghost mt-3 min-h-11 px-3 text-sm"
          onClick={() => {
            setInput(example);
            setFileName("sync-example");
            setOffset("-0.8");
            setFormat("srt");
            setFileError(null);
            setStatus(null);
          }}
        >
          Try an SRT file 800 ms late
        </button>
      )}
      {input === example && (
        <div className="mt-3 text-sm leading-relaxed text-[var(--text-2)]">
          <p>Speech starts at 12.000 s. The first line appears at 12.800 s. With a shift of −0.8 s, the second line should move from 20.250 s to 19.450 s too. Check both lines in the preview.</p>
          <button
            type="button"
            className="btn btn-ghost mt-2 min-h-11 px-3 text-sm"
            onClick={() => {
              setInput("");
              setFileName("subtitles");
              setOffset("0");
              setFormat("srt");
              setStatus(null);
              setFileError(null);
            }}
          >
            Clear example
          </button>
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--field)] px-3 text-sm text-[var(--text-2)] transition-colors hover:border-[var(--glass-border-hover)]">
          <Loader2 aria-hidden="true" className="size-4 hidden" />
          Load .srt or .vtt
          <input
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip,text/plain"
            className="sr-only"
            onChange={(event) => void onFile(event.target.files?.[0])}
          />
        </label>
        <label className="block">
          <span className="micro text-xs text-[var(--text-3)]">Shift all cues (seconds)</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.001"
            min={-3600}
            max={3600}
            value={offset}
            onChange={(event) => {
              setOffset(event.target.value);
              setStatus(null);
            }}
            className="mt-1.5 h-11 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--field)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {[-1, -0.5, 0.5, 1].map((step) => (
          <button
            key={step}
            type="button"
            onClick={() => {
              const next = (Number.isFinite(numericOffset) ? numericOffset : 0) + step;
              setOffset(String(Math.round(next * 1000) / 1000));
              setStatus(null);
            }}
            className="btn btn-ghost h-8 px-3 text-xs"
          >
            {step > 0 ? `+${step}s` : `${step}s`}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-xs text-[var(--text-3)]">
          Output
          <select
            value={format}
            onChange={(event) => setFormat(event.target.value === "vtt" ? "vtt" : "srt")}
            className="h-8 rounded-lg border border-[var(--glass-border)] bg-[var(--field)] px-2 text-xs text-[var(--text)]"
          >
            <option value="srt">SRT (.srt)</option>
            <option value="vtt">WebVTT (.vtt)</option>
          </select>
        </label>
      </div>

      <TimingCheck apply={(seconds) => {
        setOffset(String(seconds));
        setStatus(null);
      }} />

      <label className="mt-4 block">
        <span className="micro text-xs text-[var(--text-3)]">Paste subtitle text</span>
        <textarea
          rows={6}
          value={input}
          spellCheck={false}
          onChange={(event) => {
            if (input === example && !event.target.value.trim()) {
              setOffset("0");
              setFileName("subtitles");
            }
            setInput(event.target.value);
            setFileError(null);
            setStatus(null);
          }}
          placeholder={"1\n00:00:01,000 --> 00:00:04,000\nYour first line"}
          className="mt-1.5 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--field)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] outline-none focus:border-[var(--accent)]"
        />
      </label>

      <div aria-live="polite" className="mt-3">
        {error ? (
          <p role="alert" className="text-sm text-[var(--danger,#f87171)]">{error}</p>
        ) : parsed.cues.length > 0 ? (
          <p className="text-xs text-[var(--text-3)]">
            {parsed.cues.length} cue{parsed.cues.length === 1 ? "" : "s"} · ends at {formattedRange(
              shiftSubtitles(parsed.cues, Number.isFinite(numericOffset) ? numericOffset : 0),
            )} · shift {numericOffset > 0 ? "+" : ""}{(Math.round(numericOffset * 1000) / 1000)} s
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">Paste subtitles or load a file to preview the retimed result.</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!hasOutput} onClick={() => void copyOutput()} className="btn btn-secondary h-10 px-3 text-sm">
          Copy result
        </button>
        <button type="button" disabled={!hasOutput} onClick={downloadOutput} className="btn btn-primary h-10 px-3 text-sm font-semibold">
          <Download aria-hidden="true" className="size-4" />
          Download {format === "vtt" ? ".vtt" : ".srt"}
        </button>
      </div>
      {status ? <p className="mt-2 text-xs text-[var(--accent-text)]">{status}</p> : null}

      {hasOutput ? (
        <label className="mt-4 block">
          <span className="micro text-xs text-[var(--text-3)]">Retimed output</span>
          <textarea
            readOnly
            rows={6}
            value={computed.output}
            aria-label="Retimed subtitle output"
            className="mt-1.5 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--bg-sunken)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] outline-none"
          />
        </label>
      ) : null}
    </div>
  );
}
