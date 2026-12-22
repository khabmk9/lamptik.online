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

const flag = "NEXT_PUBLIC_AD_EXPERIMENT";
const host = "NEXT_PUBLIC_STAGING_HOST";
const saved = { [flag]: process.env[flag], [host]: process.env[host] };
try {
  delete process.env[flag];
  delete process.env[host];
  let mod = load("lib/ad-experiments");
  assert.equal(mod.adExperiment, "off");
  for (const id of ["result", "mobile-sticky", "guide-contextual", "sponsor-section"]) {
    assert.equal(mod.adExperimentEnabled(id), false);
  }
  for (const raw of ["", " ", "garbage", "result,mobile-sticky", "all"]) {
    process.env[flag] = raw;
    mod = load("lib/ad-experiments");
    assert.equal(mod.adExperiment, "off", raw);
  }
  for (const id of ["result", "mobile-sticky", "guide-contextual", "sponsor-section"]) {
    process.env[flag] = id;
    mod = load("lib/ad-experiments");
    assert.equal(mod.adExperiment, id);
    assert.equal(mod.adExperimentEnabled(id), true);
    for (const other of ["result", "mobile-sticky", "guide-contextual", "sponsor-section"].filter((x) => x !== id)) {
      assert.equal(mod.adExperimentEnabled(other), false, `${id} must not enable ${other}`);
    }
  }
  process.env[flag] = "result";
  delete process.env[host];
  mod = load("lib/ad-experiments");
  assert.equal(mod.isStagingHost("localhost"), true);
  assert.equal(mod.isStagingHost("127.0.0.1"), true);
  assert.equal(mod.isStagingHost("www.lamptik.online"), false);
  assert.equal(mod.isStagingHost("lamptik.online"), false);
  process.env[host] = "staging.example.net";
  mod = load("lib/ad-experiments");
  assert.equal(mod.isStagingHost("staging.example.net"), true);
  assert.equal(mod.isStagingHost("www.lamptik.online"), false);
  console.log("Ad experiment flags: default off, one-at-a-time selection and staging-host guard passed");
} finally {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
