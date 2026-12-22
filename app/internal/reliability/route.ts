import { NextResponse, type NextRequest } from "next/server";

import { emptyHistogram, percentileMs, type Histogram } from "@/lib/reliability";

/**
 * Private provider reliability dashboard.
 *
 * Reads the daily Redis hash `rb:{day}` written by the Vercel log drain
 * (`app/api/log-drain/route.ts`) and renders one HTML page. It is private:
 * `RELIABILITY_DASHBOARD_TOKEN` must be configured and supplied as
 * `?token=…` or `Authorization: Bearer …`; without it the route answers 404.
 *
 * Only aggregate counts and bounded latency buckets exist here. No link,
 * video id, IP or full user agent is stored or shown.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STORE_URL = (
  process.env.KV_REST_API_URL ??
  process.env.UPSTASH_REDIS_REST_URL ??
  ""
).replace(/\/+$/, "");
const STORE_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "";

const PLATFORMS = ["tiktok", "instagram", "facebook", "youtube", "twitter"] as const;

function sameToken(expected: string, actual: string): boolean {
  if (!expected || expected.length !== actual.length) return false;
  let diff = 0;
  for (let index = 0; index < expected.length; index += 1) {
    diff |= expected.charCodeAt(index) ^ actual.charCodeAt(index);
  }
  return diff === 0;
}

function html(body: string, status: number): NextResponse {
  return new NextResponse(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow, noarchive",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

function esc(value: string | number): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pct(part: number, whole: number): string {
  return whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "—";
}

function bytes(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const power = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
  const size = value / 1024 ** power;
  return `${size >= 10 || power === 0 ? Math.round(size) : size.toFixed(1)} ${units[power]}`;
}

function hashOf(result: unknown): Map<string, number> {
  const out = new Map<string, number>();
  if (Array.isArray(result)) {
    // Upstash HGETALL returns a flat [field, value, …] array; accept pairs too.
    if (result.length > 0 && Array.isArray(result[0])) {
      for (const pair of result) {
        if (Array.isArray(pair) && typeof pair[0] === "string") {
          out.set(pair[0], Number(pair[1]) || 0);
        }
      }
    } else {
      for (let index = 0; index + 1 < result.length; index += 2) {
        if (typeof result[index] === "string") {
          out.set(result[index], Number(result[index + 1]) || 0);
        }
      }
    }
  } else if (result && typeof result === "object") {
    for (const [key, value] of Object.entries(result as Record<string, unknown>)) {
      out.set(key, Number(value) || 0);
    }
  }
  return out;
}

function addHash(target: Map<string, number>, source: Map<string, number>): void {
  for (const [key, value] of source) target.set(key, (target.get(key) ?? 0) + value);
}

function valueOf(hash: Map<string, number>, field: string): number {
  return hash.get(field) ?? 0;
}

interface PlatformMetrics {
  attempts: number;
  ok: number;
  fail: number;
  durationMs: number;
  histogram: Histogram;
  failures: Map<string, number>;
  handoffs: Map<string, number>;
  transfers: { end: number; error: number; cancel: number; bytes: number; ms: number };
}

function metricsFor(platform: string, hash: Map<string, number>): PlatformMetrics {
  const histogram = emptyHistogram();
  for (let bucket = 0; bucket < histogram.counts.length; bucket += 1) {
    histogram.counts[bucket] = valueOf(hash, `fetch|lat|${platform}|${bucket}`);
    histogram.total += histogram.counts[bucket];
  }
  const failures = new Map<string, number>();
  const handoffs = new Map<string, number>();
  const prefix = `fetch|perr|${platform}|`;
  for (const [field, count] of hash) {
    if (field.startsWith(prefix) && count > 0) {
      failures.set(field.slice(prefix.length), count);
    }
    const handoffPrefix = `handoff|${platform}|`;
    if (field.startsWith(handoffPrefix) && count > 0) {
      handoffs.set(field.slice(handoffPrefix.length), count);
    }
  }
  const ok = valueOf(hash, `fetch|${platform}|ok`);
  const fail = valueOf(hash, `fetch|${platform}|fail`);
  return {
    attempts: ok + fail,
    ok,
    fail,
    durationMs: valueOf(hash, `fetch|dur|${platform}`),
    histogram,
    failures,
    handoffs,
    transfers: {
      end: valueOf(hash, `xfer|${platform}|end`),
      error: valueOf(hash, `xfer|${platform}|error`),
      cancel: valueOf(hash, `xfer|${platform}|cancel`),
      bytes: valueOf(hash, `xfer|${platform}|bytes`),
      ms: valueOf(hash, `xfer|${platform}|ms`),
    },
  };
}

function sortedEntries(map: Map<string, number>): Array<[string, number]> {
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

export async function GET(request: NextRequest): Promise<Response> {
  const expected = process.env.RELIABILITY_DASHBOARD_TOKEN ?? "";
  const header = request.headers.get("authorization") ?? "";
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const supplied = request.nextUrl.searchParams.get("token") ?? bearer;
  if (!expected || !sameToken(expected, supplied)) {
    return html("<!doctype html><title>Not found</title><p>Not found.</p>", 404);
  }

  const dayCount = (() => {
    const raw = Number(request.nextUrl.searchParams.get("days") ?? "14");
    return Number.isFinite(raw) ? Math.max(1, Math.min(90, Math.floor(raw))) : 14;
  })();
  const days = Array.from({ length: dayCount }, (_, offset) =>
    new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10),
  ).reverse();

  if (!STORE_URL || !STORE_TOKEN) {
    return html(
      "<!doctype html><meta charset=\"utf-8\"><title>Reliability</title>" +
        "<body style=\"font-family:system-ui;padding:24px\"><h1>Provider reliability</h1>" +
        "<p>No telemetry store is configured. Set KV_REST_API_URL and KV_REST_API_TOKEN, " +
        "and connect the Vercel log drain with LOG_DRAIN_SECRET.</p></body>",
      503,
    );
  }

  let rows: Array<{ result?: unknown }>;
  try {
    const response = await fetch(`${STORE_URL}/pipeline`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${STORE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(days.map((day) => ["HGETALL", `rb:${day}`])),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`store ${response.status}`);
    rows = (await response.json()) as Array<{ result?: unknown }>;
  } catch (error) {
    return html(
      `<!doctype html><meta charset="utf-8"><title>Reliability</title><body style="font-family:system-ui;padding:24px"><h1>Provider reliability</h1><p>Store unavailable: ${esc(
        error instanceof Error ? error.message : "unknown",
      )}</p></body>`,
      503,
    );
  }

  const all = new Map<string, number>();
  for (const row of Array.isArray(rows) ? rows : []) {
    addHash(all, hashOf(row?.result));
  }

  const metrics = new Map<string, PlatformMetrics>();
  let attempts = 0;
  let ok = 0;
  let fail = 0;
  let completed = 0;
  let transferOutcomes = 0;
  let totalBytes = 0;
  for (const platform of PLATFORMS) {
    const item = metricsFor(platform, all);
    metrics.set(platform, item);
    attempts += item.attempts;
    ok += item.ok;
    fail += item.fail;
    completed += item.transfers.end;
    transferOutcomes += item.transfers.end + item.transfers.error + item.transfers.cancel;
    totalBytes += item.transfers.bytes;
  }

  const categories = new Map<string, number>();
  const downloadFailures = new Map<string, number>();
  for (const [field, count] of all) {
    if (field.startsWith("fetch|err|") && count > 0) {
      categories.set(field.slice("fetch|err|".length), count);
    } else if (field.startsWith("xfer|err|") && count > 0) {
      const category = field.split("|")[3] ?? "unknown";
      downloadFailures.set(category, (downloadFailures.get(category) ?? 0) + count);
    }
  }
  const browsers = new Map<string, number>();
  const links = new Map<string, number>();
  const retries = new Map<string, number>();
  const stages = new Map<string, number>();
  for (const [field, count] of all) {
    if (count <= 0) continue;
    if (field.startsWith("fetch|browser|")) browsers.set(field.slice(14), count);
    else if (field.startsWith("fetch|link|")) links.set(field.slice(11), count);
    else if (field.startsWith("fetch|retry|")) retries.set(field.slice(12), count);
    else if (field.startsWith("fetch|stage|")) stages.set(field.slice(12), count);
  }
  const excludedAttempts =
    (categories.get("invalid_input") ?? 0) +
    (categories.get("unsupported") ?? 0) +
    (categories.get("unauthorized") ?? 0) +
    (categories.get("not_found") ?? 0);
  const eligibleAttempts = Math.max(0, attempts - excludedAttempts);
  const hosting = (() => {
    const raw = Number(process.env.MONTHLY_HOSTING_USD ?? "6");
    return Number.isFinite(raw) && raw >= 0 ? raw : 6;
  })();

  const platformRows = PLATFORMS.map((platform) => {
    const item = metrics.get(platform);
    if (!item || item.attempts === 0) return "";
    const p50 = percentileMs(item.histogram, 0.5);
    const p95 = percentileMs(item.histogram, 0.95);
    const transferTotal = item.transfers.end + item.transfers.error + item.transfers.cancel;
    const avgBytes = transferTotal > 0 ? item.transfers.bytes / transferTotal : 0;
    const failureText = sortedEntries(item.failures)
      .slice(0, 4)
      .map(([name, count]) => `${esc(name)} ${count}`)
      .join(", ");
    const handoffText = sortedEntries(item.handoffs)
      .map(([name, count]) => `${esc(name)} ${count}`)
      .join(", ");
    return (
      `<tr><td><strong>${esc(platform)}</strong></td>` +
      `<td>${item.attempts}</td>` +
      `<td>${item.ok} / ${item.fail} (${pct(item.ok, item.attempts)})</td>` +
      `<td>${p50 === null ? "—" : `${p50} ms`} / ${p95 === null ? "—" : `${p95} ms`}</td>` +
      `<td>${item.attempts > 0 ? `${Math.round(item.durationMs / item.attempts)} ms` : "—"}</td>` +
      `<td>${failureText || "—"}</td>` +
      `<td>${item.transfers.end} end / ${item.transfers.error} err / ${item.transfers.cancel} cancel` +
      `${transferTotal > 0 ? ` (${pct(item.transfers.end, transferTotal)})` : ""}</td>` +
      `<td>${transferTotal > 0 ? bytes(avgBytes) : "—"}</td>` +
      `<td>${handoffText || "—"}</td></tr>`
    );
  }).join("");

  const categoryRows = sortedEntries(categories)
    .map(([name, count]) => `<li>${esc(name)}: ${count}</li>`)
    .join("");
  const downloadFailureRows = sortedEntries(downloadFailures)
    .map(([name, count]) => `<li>${esc(name)}: ${count}</li>`)
    .join("");
  const linkRows = sortedEntries(links)
    .map(([name, count]) => `<li>${esc(name)}: ${count}</li>`)
    .join("");
  const browserRows = sortedEntries(browsers)
    .map(([name, count]) => `<li>${esc(name)}: ${count}</li>`)
    .join("");
  const retryRows = sortedEntries(retries)
    .map(([name, count]) => `<li>retry ${esc(name)}: ${count}</li>`)
    .join("");
  const stageRows = sortedEntries(stages)
    .map(([name, count]) => `<li>${esc(name)}: ${count}</li>`)
    .join("");
  const costPerResolve = ok > 0 ? hosting / ok : null;
  const costPerTransfer = completed > 0 ? hosting / completed : null;

  const body = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>LampTik provider reliability</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;margin:0;padding:24px;background:#0b0f14;color:#e6edf3;line-height:1.45}
h1{font-size:24px;margin:0 0 8px}h2{font-size:17px;margin:26px 0 8px}
p,li,td,th{font-size:13px}table{border-collapse:collapse;width:100%;margin-top:8px}
th,td{border:1px solid #26303b;padding:7px 8px;text-align:left;vertical-align:top}
th{background:#151c24}ul{margin:6px 0;padding-left:20px}.grid{display:flex;flex-wrap:wrap;gap:12px}
.card{border:1px solid #26303b;border-radius:8px;padding:10px 12px;min-width:190px;background:#111820}
.muted{color:#9aa7b4}.warn{color:#ffcc66}
</style></head><body>
<h1>LampTik provider reliability</h1>
<p class="muted">Last ${dayCount} UTC days: ${esc(days[0])} to ${esc(days[days.length - 1])}. Aggregate drain data only; no links, IDs, IPs or user agents are stored.</p>
<div class="grid">
<div class="card"><strong>${attempts}</strong><br>resolve attempts<br>${ok} ok / ${fail} fail (${pct(ok, attempts)})</div>
<div class="card"><strong>${eligibleAttempts}</strong><br>eligible attempts<br>excluded input categories: ${excludedAttempts}</div>
<div class="card"><strong>${pct(completed, transferOutcomes)}</strong><br>proxy transfer completion<br>${completed} of ${transferOutcomes}</div>
<div class="card"><strong>${totalBytes > 0 ? bytes(totalBytes) : "—"}</strong><br>proxied bytes (all outcomes)<br>${bytes(totalBytes / Math.max(1, transferOutcomes))} per outcome</div>
<div class="card"><strong>${costPerResolve === null ? "—" : `$${costPerResolve.toFixed(4)}`}</strong><br>fixed hosting $${
    hosting.toFixed(2)
  }/mo per successful resolve</div>
<div class="card"><strong>${costPerTransfer === null ? "—" : `$${costPerTransfer.toFixed(4)}`}</strong><br>fixed hosting per completed proxy transfer</div>
</div>
<p class="warn">Cost figures allocate the fixed monthly host fee; they are not marginal bandwidth cost. Percentiles are histogram bucket upper bounds (250 ms buckets). Sample sizes are the denominators shown in each row.</p>
<h2>By provider</h2>
<table><thead><tr><th>Provider</th><th>Attempts</th><th>Resolve ok / fail</th><th>P50 / P95</th><th>Mean</th><th>Failure categories</th><th>Server transfers</th><th>Avg bytes</th><th>Handoffs (format / delivery)</th></tr></thead>
<tbody>${platformRows || `<tr><td colspan="9">No attempts recorded in this window.</td></tr>`}</tbody></table>
<h2>Inputs and outcomes</h2>
<ul><li><strong>Link categories</strong>${linkRows ? `<ul>${linkRows}</ul>` : ": none"}</li>
<li><strong>Resolve failure categories</strong>${categoryRows ? `<ul>${categoryRows}</ul>` : ": none"}</li>
<li><strong>Download failure categories</strong>${downloadFailureRows ? `<ul>${downloadFailureRows}</ul>` : ": none"}</li>
<li><strong>Browsers</strong>${browserRows ? `<ul>${browserRows}</ul>` : ": none"}</li>
<li><strong>Retries</strong>${retryRows ? `<ul>${retryRows}</ul>` : ": none"}</li>
<li><strong>Stages</strong>${stageRows ? `<ul>${stageRows}</ul>` : ": none"}</li></ul>
<h2>How to connect data</h2>
<p>Set <code>LOG_DRAIN_SECRET</code>, <code>KV_REST_API_URL</code>, <code>KV_REST_API_TOKEN</code>, and <code>RELIABILITY_DASHBOARD_TOKEN</code> on the deployment. Point the Vercel log drain at <code>/api/log-drain</code>. The dashboard needs only <code>/api/fetch</code>, <code>/api/download</code>, and <code>/api/log-drain</code> traffic.</p>
</body></html>`;

  return html(body, 200);
}
