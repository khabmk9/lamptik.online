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

const ids = ["native", "result", "mobile-sticky", "guide-contextual", "sponsor-section", "youtube-mobile", "twitter-inline", "tools-contextual", "leaderboard-reliability"];
const switches = {
  native: "NEXT_PUBLIC_AD_EXPERIMENT_NATIVE",
  "result": "NEXT_PUBLIC_AD_EXPERIMENT_RESULT",
  "mobile-sticky": "NEXT_PUBLIC_AD_EXPERIMENT_MOBILE_STICKY",
  "guide-contextual": "NEXT_PUBLIC_AD_EXPERIMENT_GUIDE_CONTEXTUAL",
  "sponsor-section": "NEXT_PUBLIC_AD_EXPERIMENT_SPONSOR_SECTION",
  "youtube-mobile": "NEXT_PUBLIC_AD_EXPERIMENT_YOUTUBE_MOBILE",
  "twitter-inline": "NEXT_PUBLIC_AD_EXPERIMENT_TWITTER_INLINE",
  "tools-contextual": "NEXT_PUBLIC_AD_EXPERIMENT_TOOLS_CONTEXTUAL",
  "leaderboard-reliability": "NEXT_PUBLIC_AD_EXPERIMENT_LEADERBOARD_RELIABILITY",
};
const flag = "NEXT_PUBLIC_AD_EXPERIMENT";
const host = "NEXT_PUBLIC_STAGING_HOST";
const saved = Object.fromEntries([flag, host, ...Object.values(switches)].map((k) => [k, process.env[k]]));
function clear() {
  delete process.env[flag];
  delete process.env[host];
  for (const key of Object.values(switches)) delete process.env[key];
}
try {
  clear();
  let mod = load("lib/ad-experiments");
  assert.equal(mod.adExperiment, "off");
  assert.deepEqual([...mod.enabledAdExperiments], []);
  for (const id of ids) assert.equal(mod.adExperimentEnabled(id), false, id);

  // Each independent switch enables only its own placement.
  for (const id of ids) {
    clear();
    process.env[switches[id]] = "1";
    mod = load("lib/ad-experiments");
    assert.deepEqual([...mod.enabledAdExperiments], [id]);
    assert.equal(mod.adExperimentEnabled(id), true);
    for (const other of ids.filter((x) => x !== id)) {
      assert.equal(mod.adExperimentEnabled(other), false, `${id} must not enable ${other}`);
    }
  }

  // Independent switches combine; invalid values stay OFF.
  clear();
  process.env[switches["youtube-mobile"]] = "true";
  process.env[switches["twitter-inline"]] = "on";
  process.env[switches["tools-contextual"]] = "garbage";
  mod = load("lib/ad-experiments");
  assert.deepEqual([...mod.enabledAdExperiments].sort(), ["twitter-inline", "youtube-mobile"]);

  // Legacy exact id still works alone and never accepts a list or unknown id.
  for (const id of ids) {
    clear();
    process.env[flag] = id;
    mod = load("lib/ad-experiments");
    assert.deepEqual([...mod.enabledAdExperiments], [id]);
  }
  for (const raw of ["", " ", "garbage", "result,mobile-sticky", "all"]) {
    clear();
    process.env[flag] = raw;
    mod = load("lib/ad-experiments");
    assert.equal(mod.adExperiment, "off", raw);
    assert.deepEqual([...mod.enabledAdExperiments], []);
  }

  // Staging-host guard keeps every experiment off the public production host.
  clear();
  process.env[switches["youtube-mobile"]] = "1";
  mod = load("lib/ad-experiments");
  assert.equal(mod.isStagingHost("localhost"), true);
  assert.equal(mod.isStagingHost("127.0.0.1"), true);
  assert.equal(mod.isStagingHost("www.lamptik.online"), false);
  assert.equal(mod.isStagingHost("lamptik.online"), false);
  process.env[host] = "staging.example.net";
  mod = load("lib/ad-experiments");
  assert.equal(mod.isStagingHost("staging.example.net"), true);
  assert.equal(mod.isStagingHost("www.lamptik.online"), false);

  // Exercise the real native route without contacting the ad network.
  clear();
  const native = (domain, dest = "iframe", site = "same-origin") =>
    load("app/ad-frame/route").GET(new Request("https://localhost/ad-frame?unit=native", {
      headers: { host: domain, "sec-fetch-dest": dest, "sec-fetch-site": site },
    })).status;
  assert.equal(native("localhost"), 404);
  process.env[switches.native] = "1";
  for (const domain of ["www.lamptik.online", "lamptik.online", "www.lamptik.online."]) {
    process.env[host] = domain;
    assert.equal(native(domain), 404);
  }
  process.env[host] = "private.example.org";
  assert.equal(native("private.example.org:443"), 200);
  assert.equal(native("localhost:3400"), 200);
  assert.equal(native("[::1]:3400"), 200);
  assert.equal(native("unknown.example.org"), 404);
  assert.equal(native("localhost", "document"), 404);
  assert.equal(native("localhost", "iframe", "cross-site"), 404);

  // New placement components are mounted on their intended pages.
  for (const [file, marker] of [
    ["app/(site)/youtube-downloader/page.tsx", "YouTubeMobileAdExperiment"],
    ["app/(site)/twitter-video-downloader/page.tsx", "TwitterInlineAdExperiment"],
    ["app/(site)/tools/page.tsx", "ToolsContextualAdExperiment"],
    ["components/result-panel.tsx", "ResultAdExperiment"],
  ]) assert.ok(fs.readFileSync(file, "utf8").includes(marker), `${file} must mount ${marker}`);

  console.log("Ad experiment flags: independent switches default OFF, staging-host guard and page mounts passed");
} finally {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
