#!/usr/bin/env node
/**
 * Private business report from authorized aggregate exports and server logs.
 *
 * No network calls, no credentials, no scraping. Every number comes from an
 * input file; anything missing is reported as unavailable, never estimated.
 * Automated/test traffic is separated from genuine visitor activity by the
 * explicit scope marker in aggregate CSVs (default: test, verification, qa)
 * and by --test-attempt prefixes / --test-start..--test-end UTC windows for
 * server log lines.
 *
 * Usage:
 *   node scripts/business-report.mjs \
 *     --ga4 exports/ga4.csv --gsc exports/gsc.csv --adsterra exports/adsterra.csv \
 *     --resolves exports/resolves.csv --index exports/index.csv \
 *     --log server.log --ops ops.json \
 *     --test-attempt verify- --test-start 2026-12-24T21:40:00Z --test-end 2026-12-24T22:10:00Z \
 *     --out report.json --markdown report.md
 *
 * Expected CSV columns (extra columns are rejected so a mismatched export
 * cannot silently feed the wrong metric):
 *   ga4:      date,timezone,site,scope,channel,country,device,pageviews,sessions,
 *             visitors,resolves_requests,resolves_successes,handoffs,events,key_events
 *   gsc:      date,timezone,site,scope,page,country,device,query,clicks,impressions
 *   adsterra: date,timezone,site,scope,country,device,impressions,clicks,earnings_usd
 *   resolves: date,timezone,site,scope,platform,requests,successes
 *   index:    date,indexed_pages,not_indexed_pages,crawled_not_indexed,discovered_not_indexed
 *
 * ops.json keys: currency, fixed_monthly_usd, bandwidth_included_gib,
 *   bandwidth_overage_usd_per_gib, other_usd (optional).
 *
 * Exit codes: 0 report written, 1 invalid input.
 */
import { readFileSync, writeFileSync } from "node:fs";

const TEST_SCOPES_DEFAULT = ["test", "verification", "qa"];
const SITES = new Set(["lamptik.online", "www.lamptik.online"]);
const PRIORITY = new Set(["US", "GB", "UK", "CA", "AU", "DE", "FR", "NL", "AE", "SA"]);
const COUNTRY_NAMES = {
  "united states": "US", usa: "US", "united kingdom": "GB", uk: "GB", "great britain": "GB",
  canada: "CA", australia: "AU", germany: "DE", deutschland: "DE", france: "FR",
  netherlands: "NL", "the netherlands": "NL", "united arab emirates": "AE", uae: "AE",
  "saudi arabia": "SA", pakistan: "PK",
};
const MILESTONES = [6, 50, 100, 500, 2000, 2500];
const ALL_SITES = [];
function completeDates(dates, label) {
  const unique = [...new Set(dates)].sort();
  if (!unique.length) return;
  if (daysInRange(unique) !== unique.length) fail(`${label}: incomplete date range`);
}

function fail(message) {
  console.error(`business-report: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const options = { testAttempts: [], testScopes: TEST_SCOPES_DEFAULT.slice() };
  const single = new Set(["ga4", "gsc", "adsterra", "resolves", "index", "log", "ops", "out", "markdown", "test-start", "test-end"]);
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) fail(`unexpected argument ${token}`);
    const key = token.slice(2);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) fail(`--${key} needs a value`);
    index += 1;
    if (key === "test-attempt") options.testAttempts.push(value);
    else if (key === "exclude-scope") options.testScopes.push(value.toLowerCase());
    else if (single.has(key)) options[key] = value;
    else fail(`unknown option --${key}`);
  }
  return options;
}

/** RFC 4180 CSV parser (quoted commas/quotes, CRLF or LF). */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell); cell = "";
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); if (row.some((value) => value !== "")) rows.push(row); }
  const header = (rows.shift() ?? []).map((value) => value.replace(/^\uFEFF/, "").trim());
  if (!header.length) fail("empty CSV");
  if (new Set(header).size !== header.length) fail("duplicate CSV header");
  return rows.map((values, line) => {
    if (values.length !== header.length) fail(`CSV row ${line + 2} has ${values.length} columns, expected ${header.length}`);
    const record = {};
    header.forEach((name, i) => { record[name] = values[i].trim(); });
    return record;
  });
}

function readCsv(path, required) {
  const rows = parseCsv(readFileSync(path, "utf8"));
  const keys = Object.keys(rows[0] ?? {});
  const expected = required.split(",");
  if (keys.length !== expected.length || expected.some((key) => !keys.includes(key))) {
    fail(`${path}: expected columns ${required}`);
  }
  return rows;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function isoDate(value, label) {
  if (!DATE_RE.test(value)) fail(`invalid date ${value} (${label})`);
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) fail(`invalid date ${value} (${label})`);
  return value;
}
function commonFields(row, path) {
  isoDate(row.date, path);
  if (row.timezone !== "UTC") fail(`${path}: timezone must be UTC`);
  if (!SITES.has(row.site)) fail(`${path}: unexpected site ${row.site}`);
  if (!row.scope) fail(`${path}: empty scope`);
  ALL_SITES.push(row.site);
}
function nonNegative(value, label, integer = true) {
  if (value === "") fail(`${label}: empty metric (use 0 or an explicit value)`);
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || (integer && !Number.isInteger(number))) {
    fail(`${label}: invalid metric ${value}`);
  }
  return number;
}
function isTestScope(scope, testScopes) {
  const lower = scope.toLowerCase();
  return testScopes.some((token) => lower.includes(token));
}
function countryCode(value) {
  const trimmed = value.trim();
  if (/^[A-Za-z]{2}$/.test(trimmed)) {
    const upper = trimmed.toUpperCase();
    return upper === "UK" ? "GB" : upper;
  }
  return COUNTRY_NAMES[trimmed.toLowerCase()] ?? trimmed;
}
function daysInRange(dates) {
  if (!dates.length) return 0;
  const start = Date.parse(`${dates[0]}T00:00:00Z`);
  const end = Date.parse(`${dates[dates.length - 1]}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}
function round(value, digits = 6) {
  return value === null || value === undefined ? null : Number(value.toFixed(digits));
}
function ratio(a, b, factor = 1) {
  return a === null || b === null || !b ? null : a * factor / b;
}

function parseGa4(path, testScopes) {
  const required = "date,timezone,site,scope,channel,country,device,pageviews,sessions,visitors,resolves_requests,resolves_successes,handoffs,events,key_events";
  const genuine = [];
  const excluded = [];
  for (const row of readCsv(path, required)) {
    commonFields(row, path);
    const item = {
      date: row.date, scope: row.scope, channel: row.channel, country: countryCode(row.country),
      device: row.device.toLowerCase(),
      pageviews: nonNegative(row.pageviews, "pageviews"), sessions: nonNegative(row.sessions, "sessions"),
      visitors: nonNegative(row.visitors, "visitors"), events: nonNegative(row.events, "events"),
      keyEvents: nonNegative(row.key_events, "key_events"),
      resolvesRequests: nonNegative(row.resolves_requests, "resolves_requests"),
      resolvesSuccesses: nonNegative(row.resolves_successes, "resolves_successes"),
      handoffs: nonNegative(row.handoffs, "handoffs"),
    };
    if (item.resolvesSuccesses > item.resolvesRequests || item.handoffs > item.resolvesSuccesses) {
      fail(`${path}: inconsistent resolve/handoff cohort on ${item.date}`);
    }
    (isTestScope(item.scope, testScopes) ? excluded : genuine).push(item);
  }
  completeDates(genuine.map((row) => row.date), path);
  return { genuine, excluded };
}

function parseGsc(path, testScopes) {
  const required = "date,timezone,site,scope,page,country,device,query,clicks,impressions";
  const genuine = [];
  const excluded = [];
  for (const row of readCsv(path, required)) {
    commonFields(row, path);
    const item = {
      date: row.date, scope: row.scope, page: row.page, country: countryCode(row.country),
      device: row.device.toLowerCase(), query: row.query,
      clicks: nonNegative(row.clicks, "clicks"), impressions: nonNegative(row.impressions, "impressions"),
    };
    if (item.clicks > item.impressions) fail(`${path}: clicks exceed impressions on ${item.date}`);
    (isTestScope(item.scope, testScopes) ? excluded : genuine).push(item);
  }
  completeDates(genuine.map((row) => row.date), path);
  return { genuine, excluded };
}

function parseAdsterra(path, testScopes) {
  const required = "date,timezone,site,scope,country,device,impressions,clicks,earnings_usd";
  const genuine = [];
  const excluded = [];
  for (const row of readCsv(path, required)) {
    commonFields(row, path);
    const item = {
      date: row.date, scope: row.scope, country: countryCode(row.country),
      device: row.device.toLowerCase(),
      impressions: nonNegative(row.impressions, "impressions"),
      clicks: nonNegative(row.clicks, "clicks"),
      earnings: nonNegative(row.earnings_usd, "earnings_usd", false),
    };
    if (item.clicks > item.impressions) fail(`${path}: clicks exceed impressions on ${item.date}`);
    (isTestScope(item.scope, testScopes) ? excluded : genuine).push(item);
  }
  completeDates(genuine.map((row) => row.date), path);
  return { genuine, excluded };
}

function parseResolves(path, testScopes) {
  const required = "date,timezone,site,scope,platform,requests,successes";
  const genuine = [];
  const excluded = [];
  for (const row of readCsv(path, required)) {
    commonFields(row, path);
    const item = {
      date: row.date, scope: row.scope, platform: row.platform.toLowerCase(),
      requests: nonNegative(row.requests, "requests"), successes: nonNegative(row.successes, "successes"),
    };
    if (item.successes > item.requests) fail(`${path}: successes exceed requests on ${item.date}`);
    (isTestScope(item.scope, testScopes) ? excluded : genuine).push(item);
  }
  completeDates(genuine.map((row) => row.date), path);
  return { genuine, excluded };
}

function parseIndex(path) {
  const required = "date,indexed_pages,not_indexed_pages,crawled_not_indexed,discovered_not_indexed";
  const rows = readCsv(path, required);
  let latest = null;
  for (const row of rows) {
    isoDate(row.date, path);
    const item = {
      date: row.date,
      indexedPages: nonNegative(row.indexed_pages, "indexed_pages"),
      notIndexedPages: nonNegative(row.not_indexed_pages, "not_indexed_pages"),
      crawledNotIndexed: nonNegative(row.crawled_not_indexed, "crawled_not_indexed"),
      discoveredNotIndexed: nonNegative(row.discovered_not_indexed, "discovered_not_indexed"),
    };
    if (!latest || item.date > latest.date) latest = item;
  }
  return latest;
}

function parseLog(path, options) {
  const text = readFileSync(path, "utf8");
  const testStart = options["test-start"] ? Date.parse(options["test-start"]) : null;
  const testEnd = options["test-end"] ? Date.parse(options["test-end"]) : null;
  const buckets = {
    genuine: { transfers: [], handoffs: 0, failures: [], resolves: [] },
    excluded: { transfers: [], handoffs: 0, failures: [], resolves: [] },
    unattributed: { transfers: [], handoffs: 0, failures: [], resolves: [] },
  };
  const classify = (attempt, timestamp) => {
    if (timestamp !== null && testStart !== null && testEnd !== null && timestamp >= testStart && timestamp <= testEnd) return "excluded";
    if (attempt && options.testAttempts.some((prefix) => attempt.startsWith(prefix))) return "excluded";
    if (timestamp !== null) return "genuine";
    if (attempt) return "genuine";
    return "unattributed";
  };
  for (const line of text.split(/\r?\n/)) {
    const stampMatch = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2}))/.exec(line);
    const timestamp = stampMatch ? Date.parse(stampMatch[1]) : null;
    const readJson = (marker) => {
      const at = line.indexOf(marker);
      if (at < 0) return null;
      try { return JSON.parse(line.slice(at + marker.length).trim()); } catch { return null; }
    };
    let bucket = null;
    if (line.includes("[download] transfer ")) {
      const event = readJson("[download] transfer ");
      if (event) { bucket = classify(event.attempt ?? "", timestamp); buckets[bucket].transfers.push(event); }
    } else if (line.includes("[download] fail ")) {
      const event = readJson("[download] fail ");
      if (event) { bucket = classify(event.attempt ?? "", timestamp); buckets[bucket].failures.push(event); }
    } else if (line.includes("[download] handoff ") || line.includes("[download] stream-start ")) {
      const event = readJson("[download] handoff ") ?? readJson("[download] stream-start ");
      if (event) { bucket = classify(event.attempt ?? "", timestamp); buckets[bucket].handoffs += 1; }
    } else if (line.includes("[resolve] ")) {
      const event = readJson("[resolve] ");
      if (event) { bucket = classify(event.attempt ?? "", timestamp); buckets[bucket].resolves.push(event); }
    }
  }
  return buckets;
}

function summarizeTransfers(events) {
  let bytes = 0, completedBytes = 0, completed = 0, errors = 0, cancels = 0, elapsed = 0;
  for (const event of events) {
    const size = Number(event.bytes ?? 0) || 0;
    bytes += size;
    elapsed += Number(event.elapsed_ms ?? 0) || 0;
    if (event.outcome === "end") { completed += 1; completedBytes += size; }
    else if (event.outcome === "error") errors += 1;
    else if (event.outcome === "cancel") cancels += 1;
  }
  return {
    transferEvents: events.length, completedServerTransfers: completed,
    completedBytes, totalLoggedBytes: bytes, errors, cancels,
    meanDurationMs: ratio(elapsed, events.length),
  };
}

function summarizeFailures(events) {
  const byCode = {};
  for (const event of events) {
    const code = String(event.errorCategory ?? "unknown");
    byCode[code] = (byCode[code] ?? 0) + 1;
  }
  return { total: events.length, byCode };
}

function summarizeResolvesFromLog(events) {
  const byPlatform = {};
  for (const event of events) {
    if (event.stage !== "resolve") continue;
    const via = String(event.via ?? "");
    const platform = via.includes(":") ? via.split(":")[0] : "unknown";
    const bucket = byPlatform[platform] ?? { requests: 0, successes: 0, failures: 0, errorCodes: {} };
    if (!bucket.requests) byPlatform[platform] = bucket;
    bucket.requests += 1;
    if (event.outcome === "ok") bucket.successes += 1;
    else {
      bucket.failures += 1;
      const code = String(event.code ?? "unknown");
      bucket.errorCodes[code] = (bucket.errorCodes[code] ?? 0) + 1;
    }
  }
  return byPlatform;
}

const options = parseArgs(process.argv.slice(2));
const gaps = [];
const unavailable = "unavailable";
let ga4 = null, gsc = null, adsterra = null, resolves = null, index = null, log = null, ops = null;

if (options.ga4) ga4 = parseGa4(options.ga4, options.testScopes); else gaps.push("GA4 aggregate CSV not supplied (--ga4)");
if (options.gsc) gsc = parseGsc(options.gsc, options.testScopes); else gaps.push("Search Console CSV not supplied (--gsc)");
if (options.adsterra) adsterra = parseAdsterra(options.adsterra, options.testScopes); else gaps.push("Adsterra aggregate CSV not supplied (--adsterra)");
if (options.resolves) resolves = parseResolves(options.resolves, options.testScopes); else gaps.push("Resolve-by-platform CSV not supplied (--resolves); log resolves may show unknown platform");
if (options.index) index = parseIndex(options.index); else gaps.push("Indexed-page export not supplied (--index)");
if (options.log) log = parseLog(options.log, options); else gaps.push("Server log not supplied (--log)");
if (options.ops) {
  try { ops = JSON.parse(readFileSync(options.ops, "utf8")); } catch { fail(`${options.ops}: invalid JSON`); }
  for (const key of ["fixed_monthly_usd", "bandwidth_included_gib", "bandwidth_overage_usd_per_gib"]) {
    if (typeof ops[key] !== "number" || !Number.isFinite(ops[key]) || ops[key] < 0) fail(`ops.json: ${key} must be a non-negative number`);
  }
} else gaps.push("Operating-cost input not supplied (--ops)");

if (new Set(ALL_SITES).size > 1) fail(`site mismatch across inputs: ${[...new Set(ALL_SITES)].join(", ")}`);

// --- Genuine visitor and search metrics ---
function sumGa4(rows) {
  const totals = { pageviews: 0, sessions: 0, visitors: "unavailable", events: 0, keyEvents: 0, resolvesRequests: 0, resolvesSuccesses: 0, handoffs: 0 };
  const additiveVisitors = rows.length === 1;
  let visitorTotal = 0;
  for (const row of rows) {
    totals.pageviews += row.pageviews; totals.sessions += row.sessions;
    totals.events += row.events; totals.keyEvents += row.keyEvents;
    totals.resolvesRequests += row.resolvesRequests; totals.resolvesSuccesses += row.resolvesSuccesses;
    totals.handoffs += row.handoffs;
    visitorTotal += row.visitors;
  }
  if (additiveVisitors) totals.visitors = visitorTotal;
  return totals;
}
let visitorMetrics = unavailable;
let organicVisitors = unavailable;
let datesForWindow = [];
if (ga4) {
  const genuine = sumGa4(ga4.genuine);
  const organicRows = ga4.genuine.filter((row) => /organic/i.test(row.channel));
  const organic = sumGa4(organicRows);
  const excluded = sumGa4(ga4.excluded);
  datesForWindow = [...new Set(ga4.genuine.map((row) => row.date))].sort();
  const days = daysInRange(datesForWindow);
  visitorMetrics = {
    scope: "genuine (test/verification scopes excluded)",
    dates: datesForWindow.length ? { start: datesForWindow[0], end: datesForWindow[datesForWindow.length - 1], days } : null,
    allChannels: genuine, organicChannels: organic,
    organicShareOfPageviewsPct: round(ratio(organic.pageviews, genuine.pageviews, 100), 2),
    excludedTestTotals: excluded,
  };
  organicVisitors = organic.visitors;
}

let searchReport = unavailable;
if (gsc) {
  const totals = { clicks: 0, impressions: 0 };
  const byPage = {};
  const byCountry = {};
  for (const row of gsc.genuine) {
    totals.clicks += row.clicks; totals.impressions += row.impressions;
    const page = byPage[row.page] ?? { clicks: 0, impressions: 0 };
    page.clicks += row.clicks; page.impressions += row.impressions; byPage[row.page] = page;
    const country = byCountry[row.country] ?? { clicks: 0, impressions: 0 };
    country.clicks += row.clicks; country.impressions += row.impressions; byCountry[row.country] = country;
  }
  const dates = [...new Set(gsc.genuine.map((row) => row.date))].sort();
  searchReport = {
    dates: dates.length ? { start: dates[0], end: dates[dates.length - 1] } : null,
    clicks: totals.clicks, impressions: totals.impressions,
    ctrPct: round(ratio(totals.clicks, totals.impressions, 100), 3),
    topPages: Object.entries(byPage).sort((a, b) => b[1].impressions - a[1].impressions).slice(0, 10)
      .map(([page, value]) => ({ page, ...value })),
    byCountry: Object.fromEntries(Object.entries(byCountry).sort((a, b) => b[1].impressions - a[1].impressions)),
  };
}

// --- Advertising and compatible page RPM ---
let advertising = unavailable;
let compatiblePageRpm = null;
if (adsterra) {
  let impressions = 0, clicks = 0, earnings = 0;
  const byCountry = {}, byDevice = {}, dates = new Set();
  for (const row of adsterra.genuine) {
    impressions += row.impressions; clicks += row.clicks; earnings += row.earnings;
    dates.add(row.date);
    const country = byCountry[row.country] ?? { impressions: 0, clicks: 0, earnings: 0 };
    country.impressions += row.impressions; country.clicks += row.clicks; country.earnings += row.earnings;
    byCountry[row.country] = country;
    const device = byDevice[row.device] ?? { impressions: 0, clicks: 0, earnings: 0 };
    device.impressions += row.impressions; device.clicks += row.clicks; device.earnings += row.earnings;
    byDevice[row.device] = device;
  }
  const adDates = [...dates].sort();
  let priorityEarnings = 0;
  for (const [country, value] of Object.entries(byCountry)) if (PRIORITY.has(country)) priorityEarnings += value.earnings;
  advertising = {
    impressions, clicks, ctrPct: round(ratio(clicks, impressions, 100), 3),
    earningsUsd: round(earnings, 6), adEcpmUsd: round(ratio(earnings, impressions, 1000), 4),
    priorityMarketsEarningsUsd: round(priorityEarnings, 6),
    revenueByCountry: Object.fromEntries(Object.entries(byCountry).map(([k, v]) => [k, {
      impressions: v.impressions, clicks: v.clicks, earningsUsd: round(v.earnings, 6),
    }]).sort((a, b) => b[1].impressions - a[1].impressions)),
    revenueByDevice: Object.fromEntries(Object.entries(byDevice).map(([k, v]) => [k, {
      impressions: v.impressions, clicks: v.clicks, earningsUsd: round(v.earnings, 6),
    }])),
  };
  if (ga4) {
    const gaDates = datesForWindow.join(",");
    const adDatesKey = adDates.join(",");
    if (!datesForWindow.length || !adDates.length) {
      gaps.push("Page RPM unavailable: one source has no genuine rows");
    } else if (gaDates !== adDatesKey) {
      gaps.push(`Page RPM unavailable: GA4 dates (${gaDates}) do not match Adsterra dates (${adDatesKey})`);
    } else {
      const pageviews = sumGa4(ga4.genuine).pageviews;
      compatiblePageRpm = {
        earningsUsd: round(earnings, 6), genuinePageviews: pageviews,
        pageRpmUsd: round(ratio(earnings, pageviews, 1000), 4),
        note: "Matched UTC dates, genuine scope; page RPM is earnings per 1000 pageviews, not ad eCPM.",
      };
    }
  }
  // Daily run-rate and milestone progress
  const adDays = daysInRange(adDates);
  const dailyAverage = adDays ? earnings / adDays : null;
  advertising.dailyAverageEarningsUsd = round(dailyAverage, 6);
  advertising.projected30DayEarningsUsd = round(dailyAverage === null ? null : dailyAverage * 30, 4);
  advertising.milestones = Object.fromEntries(MILESTONES.map((target) => {
    const monthly = dailyAverage === null ? null : dailyAverage * 30;
    const rpm = compatiblePageRpm?.pageRpmUsd ?? null;
    return [String(target), {
      targetUsdPerMonth: target,
      projected30DayPct: round(ratio(monthly, target, 100), 2),
      pageviewsNeededPerMonthAtCurrentRpm: rpm && rpm > 0 ? Math.ceil(target / rpm * 1000) : null,
    }];
  }));
}

// --- Resolves by platform ---
let resolvesByPlatform = unavailable;
if (resolves) {
  const out = {};
  for (const row of resolves.genuine) {
    const bucket = out[row.platform] ?? { requests: 0, successes: 0 };
    bucket.requests += row.requests; bucket.successes += row.successes; out[row.platform] = bucket;
  }
  resolvesByPlatform = out;
  if (log) {
    const fromLog = summarizeResolvesFromLog(log.genuine.resolves);
    for (const [platform, bucket] of Object.entries(fromLog)) {
      if (!out[platform]) out[platform] = { requests: bucket.requests, successes: bucket.successes, source: "server-log" };
    }
  }
} else if (log) {
  resolvesByPlatform = { source: "server-log (platform from via label; unknown where absent)", ...summarizeResolvesFromLog(log.genuine.resolves) };
}

// --- Transfers, failures, bandwidth and costs ---
const genuineTransfers = log ? summarizeTransfers(log.genuine.transfers) : unavailable;
const excludedTransfers = log ? summarizeTransfers(log.excluded.transfers) : unavailable;
const failures = log ? {
  genuine: summarizeFailures(log.genuine.failures),
  excluded: summarizeFailures(log.excluded.failures),
} : unavailable;

let bandwidth = unavailable;
if (genuineTransfers !== unavailable) {
  const completedBytes = genuineTransfers.completedBytes;
  const gib = completedBytes / 1024 ** 3;
  bandwidth = {
    genuineCompletedBytes: completedBytes,
    genuineCompletedGib: round(gib, 6),
    bandwidthBasis: "Sum of completed proxied transfer bytes (outcome=end). Direct CDN hand-offs and reserved capacity are not included.",
    excludedTestBytes: excludedTransfers.completedBytes,
  };
}

let costs = unavailable;
if (ops && bandwidth !== unavailable) {
  const periodDays = daysInRange(datesForWindow);
  const daysInMonth = new Date(`${datesForWindow[datesForWindow.length - 1] ?? new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const monthLength = new Date(Date.UTC(daysInMonth.getUTCFullYear(), daysInMonth.getUTCMonth() + 1, 0)).getUTCDate();
  const fixedProrated = periodDays ? ops.fixed_monthly_usd * periodDays / monthLength : null;
  const overageGib = Math.max(0, bandwidth.genuineCompletedGib - ops.bandwidth_included_gib);
  const overageUsd = overageGib * ops.bandwidth_overage_usd_per_gib;
  const otherUsd = typeof ops.other_usd === "number" && ops.other_usd >= 0 ? ops.other_usd : 0;
  costs = {
    currency: ops.currency ?? "USD",
    fixedMonthlyUsd: ops.fixed_monthly_usd,
    fixedProratedForPeriodUsd: round(fixedProrated, 4),
    periodDays,
    bandwidthIncludedGib: ops.bandwidth_included_gib,
    bandwidthOverageUsdPerGib: ops.bandwidth_overage_usd_per_gib,
    overageGib: round(overageGib, 6), overageUsd: round(overageUsd, 4), otherUsd: round(otherUsd, 4),
    totalOperatingCostForPeriodUsd: round((fixedProrated ?? 0) + overageUsd + otherUsd, 4),
    note: "Fixed cost is prorated over the GA4 date window. Overage is only counted when explicit bandwidth is supplied.",
  };
  if (typeof ops.fixed_monthly_usd === "number" && ops.fixed_monthly_usd > 0 && !datesForWindow.length) {
    gaps.push("Operating cost unavailable: no GA4 date window for proration");
    costs.totalOperatingCostForPeriodUsd = null;
  }
}
if (advertising !== unavailable && costs !== unavailable && advertising.earningsUsd !== undefined) {
  const revenue = advertising.earningsUsd;
  costs.grossProfitForPeriodUsd = round(revenue - (costs.totalOperatingCostForPeriodUsd ?? 0), 4);
  costs.grossMarginPct = round(ratio(revenue - (costs.totalOperatingCostForPeriodUsd ?? 0), revenue, 100), 2);
}
if (bandwidth === unavailable && log === null) gaps.push("Bandwidth consumption unavailable without server log");

const report = {
  generatedAtUtc: new Date().toISOString(),
  inputs: {
    ga4: options.ga4 ?? null, gsc: options.gsc ?? null, adsterra: options.adsterra ?? null,
    resolves: options.resolves ?? null, index: options.index ?? null, log: options.log ?? null, ops: options.ops ?? null,
    testScopes: options.testScopes, testAttempts: options.testAttempts,
  },
  traffic: {
    genuineVisitors: visitorMetrics,
    genuineOrganicVisitors: organicVisitors,
    organicDefinition: "GA4 channel contains 'organic' (Organic Search, Organic Social, etc.)",
  },
  search: searchReport,
  indexing: index ?? unavailable,
  resolvesByPlatform,
  transfers: {
    genuine: genuineTransfers,
    automatedOrTestExcluded: excludedTransfers,
    unattributedNoTimestampNoAttempt: log ? summarizeTransfers(log.unattributed.transfers) : unavailable,
  },
  downloadFailures: failures,
  advertising,
  compatiblePageRpm,
  bandwidth,
  operatingCosts: costs,
  dataGaps: gaps,
};

if (options.out) writeFileSync(options.out, `${JSON.stringify(report, null, 2)}\n`);

function cell(value) {
  if (value === null || value === undefined) return "unavailable";
  if (typeof value === "number") return String(value);
  return String(value).replaceAll("|", "\\|");
}
if (options.markdown) {
  const lines = [];
  lines.push(`# LampTik business report (${report.generatedAtUtc.slice(0, 10)})`, "");
  lines.push("Private aggregate report. Untrusted/missing inputs are marked unavailable and are never estimated.", "");
  lines.push("## Visitors and search", "");
  if (visitorMetrics !== unavailable) {
    lines.push(`- Window: ${visitorMetrics.dates ? `${visitorMetrics.dates.start} to ${visitorMetrics.dates.end} (${visitorMetrics.dates.days} days, UTC)` : "unavailable"}`);
    lines.push(`- Genuine pageviews: ${visitorMetrics.allChannels.pageviews}; sessions: ${visitorMetrics.allChannels.sessions}; visitors: ${visitorMetrics.allChannels.visitors}`);
    lines.push(`- Genuine organic visitors: ${cell(organicVisitors)}; organic pageviews: ${visitorMetrics.organicChannels.pageviews}; organic share: ${cell(visitorMetrics.organicShareOfPageviewsPct)}%`);
    lines.push(`- Resolves: ${visitorMetrics.allChannels.resolvesSuccesses} success / ${visitorMetrics.allChannels.resolvesRequests} requests; handoffs: ${visitorMetrics.allChannels.handoffs}`);
    lines.push(`- Excluded test/verification pageviews: ${visitorMetrics.excludedTestTotals.pageviews}`);
  } else lines.push("- Visitors: unavailable");
  if (searchReport !== unavailable) {
    lines.push(`- Search: ${searchReport.clicks} clicks, ${searchReport.impressions} impressions, CTR ${cell(searchReport.ctrPct)}%`);
  } else lines.push("- Search: unavailable");
  lines.push(`- Indexed pages: ${index ? `${index.indexedPages} indexed / ${index.notIndexedPages} not indexed (${index.date})` : "unavailable"}`, "");
  lines.push("## Transfers, failures and bandwidth", "");
  if (genuineTransfers !== unavailable) {
    lines.push(`- Genuine completed server transfers: ${genuineTransfers.completedServerTransfers} (${genuineTransfers.transferEvents} transfer lines, ${genuineTransfers.completedBytes} bytes)`);
    lines.push(`- Verification/test transfers excluded: ${excludedTransfers.completedServerTransfers} (${excludedTransfers.completedBytes} bytes)`);
    lines.push(`- Unattributed transfer lines (no timestamp or attempt): ${log.unattributed.transfers.length}`);
  } else lines.push("- Transfers: unavailable");
  if (failures !== unavailable) lines.push(`- Download failures (genuine): ${failures.genuine.total}; by code: ${JSON.stringify(failures.genuine.byCode)}`);
  if (bandwidth !== unavailable) lines.push(`- Completed proxied bandwidth: ${bandwidth.genuineCompletedGib} GiB; test excluded: ${bandwidth.excludedTestBytes} bytes`);
  lines.push("", "## Resolves by platform", "");
  lines.push(resolvesByPlatform === unavailable ? "- unavailable" : `- ${JSON.stringify(resolvesByPlatform)}`);
  lines.push("", "## Advertising and economics", "");
  if (advertising !== unavailable) {
    lines.push(`- Impressions: ${advertising.impressions}; clicks: ${advertising.clicks}; CTR: ${cell(advertising.ctrPct)}%; earnings: $${advertising.earningsUsd}; ad eCPM: $${cell(advertising.adEcpmUsd)}`);
    lines.push(`- Priority-market earnings: $${advertising.priorityMarketsEarningsUsd}`);
    lines.push(`- Compatible page RPM: ${compatiblePageRpm ? `$${compatiblePageRpm.pageRpmUsd} (${compatiblePageRpm.genuinePageviews} pageviews, $${compatiblePageRpm.earningsUsd})` : "unavailable"}`);
    lines.push(`- Revenue by country: ${JSON.stringify(advertising.revenueByCountry)}`);
    lines.push(`- Revenue by device: ${JSON.stringify(advertising.revenueByDevice)}`);
    lines.push(`- Projected 30-day earnings at current run-rate: $${cell(advertising.projected30DayEarningsUsd)}`);
    lines.push(`- Milestones: ${Object.entries(advertising.milestones).map(([target, value]) => `$${target}/mo: ${value.projected30DayPct === null ? "unavailable" : `${value.projected30DayPct}%`} (views/mo at RPM: ${cell(value.pageviewsNeededPerMonthAtCurrentRpm)})`).join("; ")}`);
  } else lines.push("- Advertising: unavailable");
  if (costs !== unavailable) {
    lines.push(`- Operating cost for window: $${cell(costs.totalOperatingCostForPeriodUsd)} (fixed prorated $${cell(costs.fixedProratedForPeriodUsd)}, overage $${cell(costs.overageUsd)}); gross profit: $${cell(costs.grossProfitForPeriodUsd)}`);
  } else lines.push("- Operating costs: unavailable");
  lines.push("", "## Data gaps", "");
  if (gaps.length) for (const gap of gaps) lines.push(`- ${gap}`);
  else lines.push("- None reported.");
  lines.push("", "Website advertising and social income are tracked separately; social income is not included in this report.", "");
  writeFileSync(options.markdown, lines.join("\n"));
}

console.log(JSON.stringify({ ok: true, out: options.out ?? null, markdown: options.markdown ?? null, dataGaps: gaps }, null, 2));
