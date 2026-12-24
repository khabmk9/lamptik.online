const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:path");
const tmp = require("node:os").tmpdir() + "/lamptik-business-report-test";
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });

function write(name, content) {
  const p = tmp + "/" + name;
  fs.writeFileSync(p, content.trim() + "\n");
  return p;
}

function run(args) {
  return spawnSync(process.execPath, ["scripts/business-report.mjs", ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
}

const ga4 = write("ga4.csv", `
date,timezone,site,scope,channel,country,device,pageviews,sessions,visitors,resolves_requests,resolves_successes,handoffs,events,key_events
2026-12-20,UTC,lamptik.online,genuine,organic,US,mobile,10,4,3,2,2,1,20,0
2026-12-21,UTC,lamptik.online,genuine,organic,US,mobile,12,5,4,2,1,1,24,0
2026-12-22,UTC,lamptik.online,genuine,organic,US,mobile,5,2,2,1,1,0,10,0
2026-12-23,UTC,lamptik.online,genuine,organic,US,mobile,6,2,2,1,1,0,12,0
2026-12-20,UTC,lamptik.online,verification,organic,US,mobile,999,1,1,0,0,0,0,0
`);

const adsterra = write("adsterra.csv", `
date,timezone,site,scope,country,device,impressions,clicks,earnings_usd
2026-12-20,UTC,lamptik.online,genuine,US,mobile,13,1,0.010000
2026-12-21,UTC,lamptik.online,genuine,US,mobile,16,1,0.012000
2026-12-22,UTC,lamptik.online,genuine,US,mobile,11,1,0.008000
2026-12-23,UTC,lamptik.online,genuine,US,mobile,13,1,0.009412
`);

const log = write("server.log", `
2026-12-20T10:00:00Z [download] transfer {"attempt":"verify-1","bytes":100,"elapsed_ms":5,"outcome":"end"}
2026-12-20T10:05:00Z [download] transfer {"bytes":50,"elapsed_ms":4,"outcome":"end"}
2026-12-20T10:06:00Z [resolve] {"attempt":"verify-2","via":"tiktok:ok","stage":"resolve","outcome":"ok"}
2026-12-20T10:07:00Z [resolve] {"via":"instagram:ok","stage":"resolve","outcome":"ok"}
`);

// 1. valid report computes compatible page RPM and excludes verification traffic
let r = run(["--ga4", ga4, "--adsterra", adsterra, "--log", log, "--test-attempt", "verify-", "--out", tmp + "/out.json"]);
assert.equal(r.status, 0, r.stderr);
const report = JSON.parse(fs.readFileSync(tmp + "/out.json", "utf8"));
assert.equal(report.traffic.genuineVisitors.allChannels.pageviews, 33);
assert.equal(report.advertising.impressions, 53);
assert.equal(report.advertising.clicks, 4);
assert.ok(Math.abs(report.compatiblePageRpm.pageRpmUsd - 1.1943) < 0.001, "page RPM");
assert.equal(report.transfers.genuine.completedServerTransfers, 1);
assert.equal(report.transfers.automatedOrTestExcluded.completedServerTransfers, 1);
assert.equal(report.traffic.genuineVisitors.allChannels.visitors, "unavailable");

// 2. missing day is rejected
const ga4Missing = write("ga4-missing.csv", `
date,timezone,site,scope,channel,country,device,pageviews,sessions,visitors,resolves_requests,resolves_successes,handoffs,events,key_events
2026-12-20,UTC,lamptik.online,genuine,organic,US,mobile,10,4,3,2,2,1,20,0
2026-12-22,UTC,lamptik.online,genuine,organic,US,mobile,5,2,2,1,1,0,10,0
`);
r = run(["--ga4", ga4Missing]);
assert.notEqual(r.status, 0);
assert.match(r.stderr, /incomplete date range/);

// 3. site mismatch is rejected
const adsterraWww = write("adsterra-www.csv", `
date,timezone,site,scope,country,device,impressions,clicks,earnings_usd
2026-12-20,UTC,www.lamptik.online,genuine,US,mobile,13,1,0.010000
2026-12-21,UTC,www.lamptik.online,genuine,US,mobile,16,1,0.012000
2026-12-22,UTC,www.lamptik.online,genuine,US,mobile,11,1,0.008000
2026-12-23,UTC,www.lamptik.online,genuine,US,mobile,13,1,0.009412
`);
r = run(["--ga4", ga4, "--adsterra", adsterraWww]);
assert.notEqual(r.status, 0);
assert.match(r.stderr, /site mismatch/);

// 4. non-UTC timezone is rejected
const ga4Pst = write("ga4-pst.csv", `
date,timezone,site,scope,channel,country,device,pageviews,sessions,visitors,resolves_requests,resolves_successes,handoffs,events,key_events
2026-12-20,PST,lamptik.online,genuine,organic,US,mobile,10,4,3,2,2,1,20,0
`);
r = run(["--ga4", ga4Pst]);
assert.notEqual(r.status, 0);
assert.match(r.stderr, /timezone must be UTC/);

// 5. incompatible date sets keep page RPM unavailable
const adsterraShort = write("adsterra-short.csv", `
date,timezone,site,scope,country,device,impressions,clicks,earnings_usd
2026-12-20,UTC,lamptik.online,genuine,US,mobile,13,1,0.010000
2026-12-21,UTC,lamptik.online,genuine,US,mobile,16,1,0.012000
`);
r = run(["--ga4", ga4, "--adsterra", adsterraShort, "--out", tmp + "/out2.json"]);
assert.equal(r.status, 0, r.stderr);
const report2 = JSON.parse(fs.readFileSync(tmp + "/out2.json", "utf8"));
assert.equal(report2.compatiblePageRpm, null);

console.log("business report checks passed");
