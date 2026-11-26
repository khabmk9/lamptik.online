#!/usr/bin/env node
/**
 * Resolve telemetry totals, read from the store the log drain writes to.
 *
 * `lib/resolve-telemetry.ts` emits one `[resolve] {…}` line per yt-dlp engine
 * attempt and one per user-facing resolve; the drain
 * (`app/api/log-drain/route.ts`) folds them into daily keys. This prints them
 * as a table, because two questions are about days, not about log lines:
 *
 *   - how much of the resolve traffic still needs the yt-dlp bridge, and
 *   - how often a Short falls through to a slower engine.
 *
 * Keys read:
 *   rs:{day}                        every telemetry line
 *   rs:{day}:x:{engine}:{outcome}   one yt-dlp engine attempt (bridge/binary/none)
 *   rs:{day}:r:{engine}:{outcome}   one resolve (winner, or none on failure)
 *   rs:{day}:s:{engine}:{outcome}   Short-link resolves only
 *   rs:{day}:ms:extract             summed extraction ms
 *   rs:{day}:ms:resolve             summed resolve ms
 *
 * Usage:
 *   npm run resolve:totals              # last 14 days
 *   npm run resolve:totals -- --days 30
 *
 * Credentials come from the environment or `.env.local` (never printed):
 *   KV_REST_API_URL / KV_REST_API_TOKEN   (Vercel Marketplace Redis)
 *   UPSTASH_REDIS_REST_URL / ..._TOKEN    (direct Upstash)
 */

import { readFile } from "node:fs/promises";

const DAYS = (() => {
  const index = process.argv.indexOf("--days");
  const raw = index === -1 ? Number.NaN : Number(process.argv[index + 1]);
  return Number.isFinite(raw) && raw > 0 && raw <= 365 ? Math.floor(raw) : 14;
})();

const ENGINES = ["bridge", "binary", "other", "none"];
const EXTRACT_ENGINES = ["bridge", "binary", "none"];
const OUTCOMES = ["ok", "fail"];

/** Minimal `.env.local` reader: KEY=value, optional quotes, no expansion. */
async function envFile(path) {
  try {
    const text = await readFile(path, "utf8");
    const values = new Map();
    for (const line of text.split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (!match) continue;
      const value = match[2].replace(/^(['"])(.*)\1$/, "$2").trim();
      if (value) values.set(match[1], value);
    }
    return values;
  } catch {
    return new Map();
  }
}

const file = await envFile(".env.local");
const pick = (...names) => {
  for (const name of names) {
    const value = process.env[name] ?? file.get(name);
    if (value) return value;
  }
  return "";
};

const url = pick("KV_REST_API_URL", "UPSTASH_REDIS_REST_URL").replace(/\/+$/, "");
const token = pick("KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN");

if (!url || !token) {
  console.error(
    "No store configured. Set KV_REST_API_URL and KV_REST_API_TOKEN (Vercel → Storage → Redis)\n" +
      "or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN, here or in .env.local.",
  );
  process.exit(2);
}

const days = Array.from({ length: DAYS }, (_, offset) => {
  const date = new Date(Date.now() - offset * 86_400_000);
  return date.toISOString().slice(0, 10);
}).reverse();

/** One fixed key order per day, so every read lands in the same slot. */
function keysOf(day) {
  return [
    `rs:${day}`,
    ...EXTRACT_ENGINES.flatMap((engine) =>
      OUTCOMES.map((outcome) => `rs:${day}:x:${engine}:${outcome}`),
    ),
    ...ENGINES.flatMap((engine) => OUTCOMES.map((outcome) => `rs:${day}:r:${engine}:${outcome}`)),
    ...ENGINES.flatMap((engine) => OUTCOMES.map((outcome) => `rs:${day}:s:${engine}:${outcome}`)),
    `rs:${day}:ms:extract`,
    `rs:${day}:ms:resolve`,
  ];
}

const commands = days.flatMap((day) => keysOf(day).map((key) => ["GET", key]));

const rows = await (async () => {
  const response = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`store answered ${response.status}`);
  const body = await response.json();
  return days.map((day, index) => {
    const base = index * keysOf(day).length;
    const value = (offset) => Number(body?.[base + offset]?.result ?? 0) || 0;
    let at = 1;
    const read = (engines) => {
      const bucket = {};
      for (const engine of engines) {
        bucket[engine] = {};
        for (const outcome of OUTCOMES) bucket[engine][outcome] = value(at++);
      }
      return bucket;
    };
    const extract = read(EXTRACT_ENGINES);
    const resolve = read(ENGINES);
    const shorts = read(ENGINES);
    return {
      day,
      lines: value(0),
      extract,
      resolve,
      shorts,
      extractMs: value(at++),
      resolveMs: value(at++),
    };
  });
})();

const okOf = (bucket) => ENGINES.reduce((total, engine) => total + (bucket[engine]?.ok ?? 0), 0);
const failOf = (bucket) => ENGINES.reduce((total, engine) => total + (bucket[engine]?.fail ?? 0), 0);
const sumOf = (pickValue) => rows.reduce((total, row) => total + pickValue(row), 0);

const resolvesOk = sumOf((row) => okOf(row.resolve));
const resolvesFail = sumOf((row) => failOf(row.resolve));
const resolves = resolvesOk + resolvesFail;
const shortOk = sumOf((row) => okOf(row.shorts));
const shortFail = sumOf((row) => failOf(row.shorts));
const shortResolves = shortOk + shortFail;
const extractOk = sumOf((row) => EXTRACT_ENGINES.reduce((n, e) => n + row.extract[e].ok, 0));
const extractFail = sumOf((row) => EXTRACT_ENGINES.reduce((n, e) => n + row.extract[e].fail, 0));
const extractNone = sumOf((row) => row.extract.none.fail);
const resolveMs = sumOf((row) => row.resolveMs);
const extractMs = sumOf((row) => row.extractMs);

const pct = (part, whole) =>
  whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "—";
const seconds = (ms, count) =>
  count > 0 && ms > 0 ? `${(ms / count / 1000).toFixed(1)}s` : "—";
const padded = (value, width) => String(value).padStart(width);

console.log(`\nResolve telemetry — last ${DAYS} days (UTC)\n`);
console.log("  day          resolves  bridge  binary  other   fail   shorts  s-fail     avg");
for (const row of rows) {
  const rowResolves = okOf(row.resolve) + failOf(row.resolve);
  console.log(
    `  ${row.day}  ${padded(rowResolves, 8)}  ${padded(row.resolve.bridge.ok, 6)}  ` +
      `${padded(row.resolve.binary.ok, 6)}  ${padded(row.resolve.other.ok, 5)}  ` +
      `${padded(failOf(row.resolve), 5)}  ${padded(okOf(row.shorts) + failOf(row.shorts), 6)}  ` +
      `${padded(failOf(row.shorts), 6)}  ${padded(seconds(row.resolveMs, rowResolves), 7)}`,
  );
}

console.log(
  `\n  Resolves   ${resolvesOk} ok · ${resolvesFail} failed (${pct(resolvesFail, resolves)})` +
    ` · avg ${seconds(resolveMs, resolves)}`,
);
const winners = (engine) => sumOf((row) => row.resolve[engine].ok);
console.log(
  `  Engines    other (JS racers) ${winners("other")} (${pct(winners("other"), resolvesOk)})` +
    ` · bridge ${winners("bridge")} (${pct(winners("bridge"), resolvesOk)})` +
    ` · binary ${winners("binary")} (${pct(winners("binary"), resolvesOk)})`,
);
console.log(
  `  Extract    bridge ${sumOf((row) => row.extract.bridge.ok)} ok / ${sumOf((row) => row.extract.bridge.fail)} fail` +
    ` · binary ${sumOf((row) => row.extract.binary.ok)} ok / ${sumOf((row) => row.extract.binary.fail)} fail` +
    ` · none ${extractNone} · avg ${seconds(extractMs, extractOk + extractFail)}`,
);
console.log(
  `  Shorts     ${shortResolves} resolves · ${shortFail} failed (${pct(shortFail, shortResolves)})` +
    `   vs regular ${resolves - shortResolves} resolves · ${resolvesFail - shortFail} failed` +
    ` (${pct(resolvesFail - shortFail, resolves - shortResolves)})`,
);

if (resolves === 0) {
  console.log(
    "\n  No telemetry yet. Lines are stored only after a resolve runs AND a store is configured.",
  );
}
