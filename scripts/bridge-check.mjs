#!/usr/bin/env node
/**
 * `npm run bridge:check` — is the tunnel production points at still alive?
 *
 * A Cloudflare Quick Tunnel gets a new hostname on every restart, and
 * production keeps the old value until something rewrites it. The site then
 * answers "YouTube refused this video from our server" for every visitor while
 * the build stays green — that is how it spent a week pointing at a hostname
 * that no longer existed. This asks the question directly:
 *
 *   1. read the list the resolver would use: the runtime `bridge:endpoints`
 *      key first, then `YTDLP_BRIDGE_URL` in Netlify;
 *   2. GET `<value>/health` with a timeout;
 *   3. exit 1, loudly, when no configured host answers 200.
 *
 * The tunnel running on this machine is read from `.scratch/bridge-url.txt`
 * (written by scripts/bridge-autostart.ps1) and probed too, so the report can
 * show the live URL next to the configured one whenever they disagree. Drift
 * alone is a warning: a different-but-healthy host still serves downloads.
 *
 * Needs NETLIFY_AUTH_TOKEN and NETLIFY_SITE_ID in `.env.local` — the same pair
 * bridge-autostart.ps1 uses — only when the runtime list is unset. Options:
 *   BRIDGE_CHECK_CONFIGURED  check this value instead of both (test hook)
 *   BRIDGE_CHECK_TIMEOUT_MS  per-attempt timeout, default 10000
 */
import "./load-env.mjs";
import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:tls";
import { setTimeout as delay } from "node:timers/promises";

const API = "https://api.netlify.com/api/v1";
const TOKEN = (process.env.NETLIFY_AUTH_TOKEN ?? "").trim();
const SITE_ID = (process.env.NETLIFY_SITE_ID ?? "").trim();
const TIMEOUT_MS = Number(process.env.BRIDGE_CHECK_TIMEOUT_MS ?? 10_000);
const ATTEMPTS = 2;
/**
 * Cloudflare anycast addresses. The LAN resolver on this network intermittently
 * returns nothing for `*.trycloudflare.com` while 1.1.1.1 answers, which is how
 * a live tunnel gets reported as dead — the same false negative that made the
 * resolve path reject a working bridge. Pinning the edge address keeps the
 * check honest: Host/SNI still select the tunnel.
 */
const EDGE_IPS = ["104.16.231.132", "104.16.232.132"];

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);
const pad = (value, width) => String(value).padEnd(width);

function fail(lines) {
  console.error("");
  for (const line of Array.isArray(lines) ? lines : [lines]) console.error(line);
  console.error("");
  process.exit(1);
}

function splitUrls(raw) {
  return String(raw ?? "")
    .split(/[,\s]+/)
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

/**
 * The runtime list `lib/bridge-urls.ts` prefers, or null when it is absent.
 *
 * The app reads this key first, so a check that only looked at Netlify would
 * report the wrong tunnel the moment someone repoints with `bridge:publish`.
 */
async function runtimeUrls() {
  const url = (process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? "").replace(
    /\/+$/,
    "",
  );
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
  if (!url || !token) return null;
  try {
    const response = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify([["GET", "bridge:endpoints"]]),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const rows = await response.json();
    const value = rows?.[0]?.result;
    if (typeof value !== "string" || !value.trim()) return null;
    const urls = splitUrls(value);
    return urls.length > 0 ? urls : null;
  } catch {
    return null; // no store / slow store — fall through to the env value
  }
}

async function netlify(path) {
  const response = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const error = new Error(`Netlify ${path} → HTTP ${response.status}`);
    error.status = response.status;
    error.path = path;
    throw error;
  }
  return response.json();
}

/** `{ urls, source }` for the value production would use. */
async function configuredUrls() {
  const override = (process.env.BRIDGE_CHECK_CONFIGURED ?? "").trim();
  if (override) return { urls: splitUrls(override), source: "BRIDGE_CHECK_CONFIGURED" };

  // Runtime list first, exactly like the resolver: it overrides the env value.
  const runtime = await runtimeUrls();
  if (runtime) return { urls: runtime, source: "bridge:endpoints (runtime store)" };

  if (!TOKEN || !SITE_ID) {
    fail([
      "✖ Netlify is not configured, so the value production uses cannot be read.",
      "  Add NETLIFY_AUTH_TOKEN (Netlify → Applications → Personal access tokens)",
      "  and NETLIFY_SITE_ID (Project configuration → General) to .env.local.",
      "  To check one URL without them: BRIDGE_CHECK_CONFIGURED=https://… npm run bridge:check",
    ]);
  }

  try {
    const site = await netlify(`/sites/${SITE_ID}`);
    const variable = await netlify(
      `/accounts/${site.account_slug}/env/YTDLP_BRIDGE_URL?site_id=${SITE_ID}`,
    );
    const values = Array.isArray(variable.values) ? variable.values : [];
    const chosen = values.find((entry) => entry.context === "all") ?? values[0];
    return { urls: splitUrls(chosen?.value), source: "Netlify YTDLP_BRIDGE_URL" };
  } catch (error) {
    if (error.status === 401) {
      fail([
        "✖ NETLIFY_AUTH_TOKEN was rejected (401).",
        "  Create a new token in Netlify → Applications → Personal access tokens,",
        "  update .env.local, and rerun. Until then this check cannot see the value.",
      ]);
    }
    if (error.status === 404) {
      fail([
        `✖ Netlify answered 404 for ${error.path}.`,
        "  Either NETLIFY_SITE_ID is wrong, or the site has no YTDLP_BRIDGE_URL.",
        "  Without the variable production runs on the last deploy's value. Set it:",
        "    npm run bridge:autostart      # writes the live tunnel and rebuilds",
      ]);
    }
    fail(`✖ could not read YTDLP_BRIDGE_URL from Netlify: ${error.message}`);
  }
}

/** One HTTPS GET /health to an edge IP, with the real Host and SNI. */
function pinnedHealth(hostname, ip) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    let body = "";
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      socket.destroy();
      resolve(result);
    };
    const socket = connect({ host: ip, port: 443, servername: hostname, timeout: TIMEOUT_MS }, () => {
      socket.write(
        `GET /health HTTP/1.1\r\nHost: ${hostname}\r\nAccept: application/json\r\n` +
          "User-Agent: lamptik-bridge-check/1.0\r\nConnection: close\r\n\r\n",
      );
    });
    timer = setTimeout(() => finish({ status: 0, detail: `pinned ${ip}: timed out` }), TIMEOUT_MS);
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      body += chunk;
    });
    socket.on("timeout", () => finish({ status: 0, detail: `pinned ${ip}: socket timeout` }));
    socket.on("error", (error) => finish({ status: 0, detail: `pinned ${ip}: ${error.message}` }));
    socket.on("end", () => {
      const status = Number(/^HTTP\/1\.\d (\d{3})/.exec(body)?.[1] ?? 0);
      finish({ status, detail: `pinned ${ip}`, body });
    });
  });
}

const ytdlpVersion = (text) => /"ytdlp"\s*:\s*"([^"]+)"/.exec(text ?? "")?.[1] ?? "";

async function health(url) {
  const base = url.replace(/\/+$/, "");
  let hostname;
  try {
    hostname = new URL(base).hostname;
  } catch {
    return { ok: false, status: 0, ms: 0, detail: "not a valid URL" };
  }

  let last = { ok: false, status: 0, ms: 0, detail: "not probed" };
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const started = Date.now();
    try {
      const response = await fetch(`${base}/health`, {
        headers: { Accept: "application/json", "User-Agent": "lamptik-bridge-check/1.0" },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await response.text();
      return {
        ok: response.ok,
        status: response.status,
        ms: Date.now() - started,
        detail: ytdlpVersion(text) && `yt-dlp ${ytdlpVersion(text)}`,
      };
    } catch (error) {
      const code = error?.cause?.code ?? error?.code ?? "";
      const dnsFailure = code === "ENOTFOUND" || code === "EAI_AGAIN";
      last = {
        ok: false,
        status: 0,
        ms: Date.now() - started,
        detail: dnsFailure ? "DNS does not resolve" : (error?.cause?.message ?? error.message),
      };

      if (dnsFailure) {
        // The pinned probe bypasses the resolver, so this attempt is already
        // the whole answer: retrying would only repeat two TLS connections and
        // the 1.5s delay for a failure that cannot be transient.
        for (const ip of EDGE_IPS) {
          const pinned = await pinnedHealth(hostname, ip);
          if (pinned.status === 200) {
            const version = ytdlpVersion(pinned.body);
            return {
              ok: true,
              status: 200,
              ms: Date.now() - started,
              detail: `answered via ${pinned.detail}; LAN DNS hides *.trycloudflare.com${version ? `, yt-dlp ${version}` : ""}`,
            };
          }
          last = { ok: false, status: pinned.status, ms: Date.now() - started, detail: pinned.detail };
        }
        break;
      }

      // Retry a fast failure, never a timeout: a second full timeout is just a
      // slower way to say the same thing.
      if (attempt < ATTEMPTS && last.ms < TIMEOUT_MS) await delay(1_500);
      else break;
    }
  }
  return last;
}

/** Tunnel hostnames this machine may be running, newest evidence first. */
function liveCandidates() {
  const candidates = [];
  const add = (url) => {
    const [clean] = splitUrls(url);
    if (!clean || candidates.includes(clean)) return;
    candidates.push(clean);
  };

  add(read(".scratch/bridge-url.txt"));

  for (const file of [".scratch/quick-tunnel.yml", ".scratch/cloudflared-bridge.yml"]) {
    const hostname = /^\s*-\s*hostname:\s*(\S+)\s*$/m.exec(read(file) ?? "")?.[1];
    if (hostname) add(`https://${hostname}`);
  }

  return candidates;
}

function describe(probe) {
  if (!probe) return "not probed";
  const state = probe.ok
    ? `200 in ${probe.ms}ms`
    : probe.status
      ? `HTTP ${probe.status}`
      : "NO ANSWER";
  return probe.detail ? `${state} — ${probe.detail}` : state;
}

function printRows(rows) {
  const labelWidth = Math.max(...rows.map((row) => row.label.length)) + 2;
  const urlWidth = Math.max(...rows.map((row) => (row.url || "—").length)) + 2;
  for (const row of rows) console.log(`  ${pad(row.label, labelWidth)}${pad(row.url || "—", urlWidth)}${row.state}`);
}

async function main() {
  const configured = await configuredUrls();
  // The source is worth stating up front: a runtime repoint never shows in
  // Netlify, so a green run would otherwise not say what was actually checked.
  console.log(`Bridge check — ${new Date().toISOString()} (source: ${configured.source})`);
  console.log("");
  if (configured.urls.length === 0) {
    fail([
      `✖ ${configured.source} is empty, so production has no bridge at all.`,
      "  Set it to the live tunnel: npm run bridge:autostart",
    ]);
  }

  const liveProbes = [];
  let liveUrl = null;
  let liveProbe = null;
  for (const url of liveCandidates()) {
    const probe = await health(url);
    liveProbes.push({ url, probe });
    if (probe.ok && !liveUrl) {
      liveUrl = url;
      liveProbe = probe;
    }
  }

  const configuredProbes = [];
  for (const url of configured.urls) configuredProbes.push({ url, probe: await health(url) });
  const working = configuredProbes.filter((entry) => entry.probe.ok);

  const envLocal = splitUrls(read(".env.local")?.match(/^\s*YTDLP_BRIDGE_URL\s*=\s*(.*)$/m)?.[1])[0];
  const rows = [
    { label: "configured", url: configuredProbes[0].url, state: describe(configuredProbes[0].probe) },
  ];
  for (const extra of configuredProbes.slice(1)) {
    rows.push({ label: "  also", url: extra.url, state: describe(extra.probe) });
  }
  rows.push({
    label: "live tunnel",
    url: liveUrl ?? liveProbes[0]?.url ?? null,
    state: liveUrl
      ? describe(liveProbe)
      : liveProbes.length === 0
        ? "no tunnel running here"
        : describe(liveProbes[0].probe),
  });
  if (envLocal && !rows.some((row) => row.url === envLocal)) {
    rows.push({ label: ".env.local", url: envLocal, state: "(local dev only)" });
  }

  printRows(rows);
  console.log("");

  if (working.length === 0) {
    const first = configuredProbes[0];
    fail([
      "✖ PRODUCTION POINTS AT A DEAD BRIDGE",
      `  ${configured.source} = ${first.url}`,
      `  /health: ${describe(first.probe)}`,
      "",
      "  Every YouTube request that needs yt-dlp now fails for visitors while the",
      "  build stays green — this is the silent failure the check exists to stop.",
      "",
      liveUrl
        ? `  The tunnel running here answers: ${liveUrl}`
        : "  No tunnel on this PC answers either — start one first: npm run bridge:autostart",
      "",
      "  Fix, no deploy: npm run bridge:publish -- <live-tunnel-url>",
      "  Fix, env:       npm run bridge:autostart   (writes the live URL to Netlify and rebuilds)",
      `  Or set YTDLP_BRIDGE_URL=${liveUrl ?? "https://<live-tunnel>"} in Netlify → Environment`,
      "  variables and deploy. A URL that answers /health from this script is the proof.",
    ]);
  }

  if (working.length > 1) {
    console.log(`  ✓ ${working.length} configured hosts answer /health (fallback list is healthy).`);
  }
  for (const entry of configuredProbes.filter((item) => !item.probe.ok)) {
    console.log(`  ⚠ configured host ${entry.url} is dead (${describe(entry.probe)}); a later URL covers it.`);
  }

  const drift = liveUrl && !configuredProbes.some((entry) => entry.url === liveUrl);
  if (drift) {
    console.log("  ⚠ production points at a DIFFERENT tunnel than this PC is running:");
    console.log(`      configured  ${rows[0].url}`);
    console.log(`      live        ${liveUrl}`);
    console.log("    Both answer /health now, so downloads work — until the old tunnel stops.");
    console.log("    Repoint it once: npm run bridge:autostart");
    return;
  }

  if (liveUrl) {
    console.log(`  ✓ the configured tunnel is the one running here, and /health answers.`);
    return;
  }

  console.log(`  ✓ the configured tunnel answers /health (no local tunnel to compare against).`);
}

main().catch((error) => {
  console.error("");
  console.error(`✖ bridge check failed: ${error?.message ?? error}`);
  console.error("");
  process.exitCode = 1;
});
