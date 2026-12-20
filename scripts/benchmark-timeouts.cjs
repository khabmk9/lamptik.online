/**
 * Deterministic timeout comparison for the resolver tier budgets.
 *
 * Compares the previous tier timeouts (Instagram 10s, Facebook 12s) with the
 * reduced ones (6s, 8s) against identical fixed provider latencies. The point
 * is to measure reliability, not to make P95 look better by losing slow
 * successful providers.
 */
const fs = require("node:fs");
const ts = require("typescript");

const src = fs.readFileSync("lib/load-balancer.ts", "utf8");
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", js)(mod.exports, require, mod);
const { runWaterfall } = mod.exports;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const delays = [2000, 4000, 5000, 6000, 7000, 8000, 10000, 12000, 15000];
const configs = [
  { name: "previous-10s", timeoutMs: 10000 },
  { name: "reduced-6s", timeoutMs: 6000 },
];

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

async function runCase(config, delay) {
  let cancelled = 0;
  const started = Date.now();
  const provider = {
    name: `bench:${config.name}:${delay}`,
    timeoutMs: config.timeoutMs,
    fn: (signal) => {
      signal.addEventListener("abort", () => {
        cancelled += 1;
      });
      return sleep(delay).then(() => "ok");
    },
  };
  try {
    const value = await runWaterfall([provider]);
    return {
      config: config.name,
      delay,
      outcome: "success",
      elapsed: Date.now() - started,
      value,
      cancelled,
    };
  } catch (error) {
    return {
      config: config.name,
      delay,
      outcome: /timed out/i.test(error.message || "") ? "timeout" : "failure",
      elapsed: Date.now() - started,
      cancelled,
    };
  }
}

async function runFallback(config) {
  let cancelled = 0;
  const started = Date.now();
  const providers = [
    {
      name: `fallback:dead:${config.name}`,
      timeoutMs: config.timeoutMs,
      fn: (signal) => {
        signal.addEventListener("abort", () => {
          cancelled += 1;
        });
        return sleep(15000).then(() => "dead-ok");
      },
    },
    {
      name: `fallback:fast:${config.name}`,
      timeoutMs: 4000,
      fn: () => sleep(2000).then(() => "fallback-ok"),
    },
  ];
  try {
    const value = await runWaterfall(providers);
    return { config: config.name, success: value === "fallback-ok", elapsed: Date.now() - started, cancelled };
  } catch {
    return { config: config.name, success: false, elapsed: Date.now() - started, cancelled };
  }
}

(async () => {
  const cases = [];
  for (const config of configs) for (const delay of delays) cases.push([config, delay]);
  const [results, fallbacks] = await Promise.all([
    Promise.all(cases.map(([config, delay]) => runCase(config, delay))),
    Promise.all(configs.map((config) => runFallback(config))),
  ]);

  const report = { configs: {}, fallbacks };
  for (const config of configs) {
    const rows = results.filter((row) => row.config === config.name);
    const successes = rows.filter((row) => row.outcome === "success");
    const elapsed = successes.map((row) => row.elapsed);
    const failures = rows.filter((row) => row.outcome !== "success");
    report.configs[config.name] = {
      timeoutMs: config.timeoutMs,
      attempts: rows.length,
      successes: successes.length,
      successPercent: Number(((successes.length / rows.length) * 100).toFixed(1)),
      failures: failures.length,
      timeouts: rows.filter((row) => row.outcome === "timeout").length,
      failurePercent: Number(((failures.length / rows.length) * 100).toFixed(1)),
      successP50Ms: percentile(elapsed, 50),
      successP95Ms: percentile(elapsed, 95),
      timeToFailureMs: failures.length
        ? Math.round(failures.reduce((sum, row) => sum + row.elapsed, 0) / failures.length)
        : null,
      cancelledUpstream: rows.reduce((sum, row) => sum + row.cancelled, 0),
      byDelay: rows.map((row) => `${row.delay}:${row.outcome}@${row.elapsed}ms`),
    };
  }
  console.log(JSON.stringify(report, null, 2));
  console.log("timeout benchmark complete");
})().then(
  () => process.exit(0),
  (error) => {
    console.log("FAIL", error.message);
    process.exit(1);
  },
);
