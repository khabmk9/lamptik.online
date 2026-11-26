#!/usr/bin/env node
/**
 * Publish, inspect or clear the RUNTIME bridge endpoint list.
 *
 * `lib/bridge-urls.ts` reads one key from the Redis REST store the log drain
 * already uses and falls back to `YTDLP_BRIDGE_URL` (+ its aliases) when the
 * key is absent. Writing that key repoints production within its 30 s cache
 * window — no Netlify variable edit, no rebuild, no deploy.
 *
 * Usage:
 *   npm run bridge:publish -- https://thin-tunnel.trycloudflare.com
 *   npm run bridge:publish -- https://primary https://backup   # ordered failover
 *   npm run bridge:publish -- --show
 *   npm run bridge:publish -- --clear        # back to the env fallback
 *
 * The first URL is the primary, the rest are tried in order — exactly the
 * failover contract the env list documents. Credentials come from the
 * environment or `.env.local` (never printed):
 *   KV_REST_API_URL / KV_REST_API_TOKEN   (Vercel Marketplace Redis)
 *   UPSTASH_REDIS_REST_URL / ..._TOKEN    (direct Upstash)
 */

import { readFile } from "node:fs/promises";

/** Shared with `lib/bridge-urls.ts` — the same cap and key. */
const KEY = "bridge:endpoints";
const MAX_BRIDGES = 4;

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
      "or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN, here or in .env.local.\n" +
      "Without a store the deployment keeps using YTDLP_BRIDGE_URL.",
  );
  process.exit(2);
}

async function pipeline(commands) {
  const response = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`store answered ${response.status}`);
  const rows = await response.json();
  return Array.isArray(rows) ? rows : [];
}

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
const entries = args.filter((arg) => !arg.startsWith("--"));

if (flags.has("--clear")) {
  await pipeline([["DEL", KEY]]);
  console.log(`\nCleared ${KEY}. Resolution falls back to YTDLP_BRIDGE_URL within 30s.\n`);
  process.exit(0);
}

if (entries.length === 0) {
  const [row] = await pipeline([["GET", KEY]]);
  const stored = typeof row?.result === "string" ? row.result : "";
  console.log(`\n${KEY}`);
  if (!stored) {
    console.log("  not set — the deployment is using its env list (YTDLP_BRIDGE_URL).");
    console.log("  Publish one with: npm run bridge:publish -- https://<tunnel-host>\n");
  } else {
    for (const entry of stored.split(/[\s,]+/).filter(Boolean)) console.log(`  ${entry}`);
    console.log("\n  This list wins over the env value once the 30s cache turns over.\n");
  }
  process.exit(0);
}

const hosts = [];
for (const entry of entries) {
  let parsed;
  try {
    parsed = new URL(entry.trim());
  } catch {
    console.error(`Not a URL: ${entry}`);
    process.exit(1);
  }
  if (parsed.protocol !== "https:") {
    // The env parser and the SSRF gate both require https; a value that would
    // be dropped at read time must never be reported as published.
    console.error(`Bridge URLs must be https: ${entry}`);
    process.exit(1);
  }
  const base = entry.trim().replace(/\/+$/, "");
  if (!hosts.some((existing) => existing.toLowerCase() === base.toLowerCase())) hosts.push(base);
}

if (hosts.length > MAX_BRIDGES) {
  console.log(`Keeping the first ${MAX_BRIDGES} of ${hosts.length} URLs (the resolver caps the chain).`);
  hosts.length = MAX_BRIDGES;
}

await pipeline([["SET", KEY, hosts.join(",")]]);

console.log(`\nPublished ${KEY}:`);
hosts.forEach((host, index) => console.log(`  ${index === 0 ? "primary " : "failover"}  ${host}`));
console.log(`\nLive within 30s — no Netlify env change and no deploy.`);
console.log(`Check it with: npm run bridge:publish -- --show\n`);
