/**
 * Subtitle timing helpers shared by the browser editor and its regression check.
 *
 * Times are kept as whole milliseconds so a shift never drifts by a rounded
 * second. The parser accepts SRT and WebVTT, including WebVTT's optional
 * hours field and cue settings after the arrow; it preserves cue text as-is.
 */
export type SubtitleFormat = "srt" | "vtt";

export interface SubtitleCue {
  /** Start time in milliseconds. */
  start: number;
  /** End time in milliseconds. */
  end: number;
  text: string;
}

function parseTime(value: string): number | null {
  const match = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(value.trim());
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const fraction = Number(match[4].padEnd(3, "0"));
  if (minutes > 59 || seconds > 59) return null;
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + fraction;
}

function formatTime(ms: number, separator: "." | ","): string {
  const total = Math.max(0, Math.round(ms));
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const millis = total % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}${separator}${String(millis).padStart(3, "0")}`;
}

export function parseSubtitles(input: string): SubtitleCue[] {
  let text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!text) return [];
  if (/^WEBVTT(?:[ \t].*)?$/m.test(text.split("\n")[0] ?? "")) {
    // Drop the WebVTT header block up to the first blank line.
    const headerEnd = text.indexOf("\n\n");
    text = headerEnd === -1 ? "" : text.slice(headerEnd + 2).trim();
  }
  if (!text) return [];

  const blocks = text.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  let cueNumber = 0;
  for (const rawBlock of blocks) {
    const lines = rawBlock.split("\n").map((line) => line.replace(/\s+$/, ""));
    const arrowIndex = lines.findIndex((line) => line.includes("-->"));
    if (arrowIndex === -1) {
      // NOTE, STYLE and REGION blocks are valid WebVTT and carry no cue.
      if (/^(NOTE|STYLE|REGION)(\s|$)/.test(lines[0]?.trim() ?? "")) continue;
      throw new Error("Could not find a timing line (00:00:01,000 --> 00:00:04,000) in every block.");
    }
    cueNumber += 1;
    const arrowLine = lines[arrowIndex];
    const [rawStart, rawRest] = arrowLine.split("-->");
    if (!rawRest) throw new Error(`Cue ${cueNumber} has no end time.`);
    // WebVTT cue settings (align:start position:10%) follow the end time.
    const rawEnd = rawRest.trim().split(/\s+/)[0] ?? "";
    const start = parseTime(rawStart);
    const end = parseTime(rawEnd);
    if (start === null || end === null) {
      throw new Error(`Cue ${cueNumber} has a time this editor cannot read. Use HH:MM:SS,mmm (SRT) or HH:MM:SS.mmm (WebVTT).`);
    }
    if (end < start) throw new Error(`Cue ${cueNumber} ends before it starts.`);
    const cueText = lines.slice(arrowIndex + 1).join("\n").trim();
    if (!cueText) throw new Error(`Cue ${cueNumber} has no text.`);
    cues.push({ start, end, text: cueText });
  }
  return cues;
}

export function formatSubtitles(cues: readonly SubtitleCue[], format: SubtitleFormat): string {
  const separator = format === "vtt" ? "." : ",";
  const blocks = cues.map((cue, index) => {
    const timing = `${formatTime(cue.start, separator)} --> ${formatTime(cue.end, separator)}`;
    if (format === "vtt") return `${timing}\n${cue.text}`;
    return `${index + 1}\n${timing}\n${cue.text}`;
  });
  if (format === "vtt") return `WEBVTT\n\n${blocks.join("\n\n")}\n`;
  return `${blocks.join("\n\n")}\n`;
}

export function shiftSubtitles(cues: readonly SubtitleCue[], offsetSeconds: number): SubtitleCue[] {
  const offsetMs = Math.round(offsetSeconds * 1000);
  if (!Number.isFinite(offsetSeconds)) throw new Error("Enter a valid shift in seconds.");
  const shifted = cues.map((cue) => ({
    start: cue.start + offsetMs,
    end: cue.end + offsetMs,
    text: cue.text,
  }));
  if (shifted.some((cue) => cue.start < 0 || cue.end < 0)) {
    throw new Error("That shift moves the first cue before 00:00:00. Use a smaller negative shift.");
  }
  return shifted;
}
