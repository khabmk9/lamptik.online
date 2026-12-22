const assert = require("node:assert/strict"), ts = require("typescript"), fs = require("node:fs");
function load(name) {
  const mod = {};
  const js = ts.transpileModule(fs.readFileSync(name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("exports", "require", js)(mod, (p) =>
    p.startsWith("@/") ? load(p.slice(2)) : p.startsWith("./")
      ? load(require("node:path").join(require("node:path").dirname(name), p))
      : require(p));
  return mod;
}

const { parseSubtitles, shiftSubtitles, formatSubtitles } = load("lib/subtitle-timing");
const srt = "\uFEFF1\r\n00:00:01,000 --> 00:00:04,500\r\nHello\r\nworld\r\n\r\n2\r\n00:00:05,000 --> 00:00:07,250\r\nSecond line\r\n";
const cues = parseSubtitles(srt);
assert.equal(cues.length, 2);
assert.deepEqual(cues[0], { start: 1000, end: 4500, text: "Hello\nworld" });
assert.equal(cues[1].end, 7250);
const earlier = shiftSubtitles(cues, -0.5);
assert.equal(earlier[0].start, 500);
assert.equal(earlier[1].end, 6750);
assert.throws(() => shiftSubtitles(cues, -1.1), /before 00:00:00/);
const vtt = formatSubtitles(earlier, "vtt");
assert(vtt.startsWith("WEBVTT\n\n"));
assert(vtt.includes("00:00:00.500 --> 00:00:04.000"));
assert(!vtt.includes("00:00:00,500"));
const roundTrip = parseSubtitles(vtt);
assert.deepEqual(roundTrip, earlier);
const renumbered = formatSubtitles(earlier, "srt");
assert(renumbered.startsWith("1\n00:00:00,500 --> 00:00:04,000\nHello\nworld"));
const plainVtt = "WEBVTT\n\nNOTE a comment\n\n01:02.500 --> 01:05.000 align:start\nLine\n\nSTYLE\n::cue { color: white }\n";
const webCues = parseSubtitles(plainVtt);
assert.equal(webCues.length, 1);
assert.equal(webCues[0].start, 62500);
assert.equal(webCues[0].text, "Line");
assert.throws(() => parseSubtitles("no timing here"), /timing line/);
assert.throws(() => parseSubtitles("1\n00:00:05,000 --> 00:00:02,000\nBackwards"), /ends before/);
console.log("Subtitle timing SRT/WebVTT parse, shift, round-trip and guard checks passed");

const { encodeWav } = load("lib/wav-encoder");
const mono = new Float32Array([0, 0.5, -0.5, 1]);
const wav = encodeWav([mono, mono], 48000);
const view = new DataView(wav);
assert.equal(Buffer.from(wav, 0, 4).toString(), "RIFF");
assert.equal(Buffer.from(wav, 8, 4).toString(), "WAVE");
assert.equal(view.getUint16(20, true), 1);
assert.equal(view.getUint16(22, true), 2);
assert.equal(view.getUint32(24, true), 48000);
assert.equal(view.getUint16(34, true), 16);
assert.equal(view.getUint32(40, true), 16);
assert.equal(wav.byteLength, 60);
assert.equal(view.getInt16(44, true), 0);
assert.equal(view.getInt16(46 + 4, true), Math.round(0.5 * 0x7fff));
assert.throws(() => encodeWav([], 48000), /No audio channels/);
assert.throws(() => encodeWav([mono, new Float32Array(2)], 48000), /different lengths/);
console.log("WAV encoder stereo header, clamping and guard checks passed");
