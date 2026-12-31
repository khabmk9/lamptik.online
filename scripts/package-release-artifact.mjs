#!/usr/bin/env node
/**
 * Package a built Next.js release for Linux deployment, with a manifest and
 * SHA-256 checksums. No deployment happens here, and only runtime files are
 * included so private evidence, environment files and tooling cannot leak in.
 *
 * Usage:
 *   node scripts/package-release-artifact.mjs --out release-artifact \
 *     --revision <40-char sha> --ref <git ref> [--allow-dirty]
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? (process.argv[index + 1] ?? "") : fallback;
}

function fail(message) {
  console.error(`package-release-artifact: ${message}`);
  process.exit(1);
}

const root = process.cwd();
const outDir = path.resolve(root, arg("out", "release-artifact"));
const allowDirty = process.argv.includes("--allow-dirty");
const flavor = arg("flavor", "production").trim().toLowerCase();
if (!/^[a-z0-9-]+$/.test(flavor)) fail("--flavor must contain only lowercase letters, digits and hyphens");
const APPROVED_PRODUCTION_ADS = [
  "NEXT_PUBLIC_AD_PRODUCTION_UNDER_TOOL",
  "NEXT_PUBLIC_AD_PRODUCTION_RESPONSIVE_FOOTER",
  "NEXT_PUBLIC_AD_PRODUCTION_DESKTOP_SIDEBAR",
  "NEXT_PUBLIC_AD_PRODUCTION_CONTEXTUAL_NATIVE_CARDS",
];
if (!["production", "production-ads", "ad-preview"].includes(flavor)) {
  fail("--flavor must be production, production-ads or ad-preview");
}
const production = flavor === "production";
const productionAds = flavor === "production-ads";
const switchIsOn = (name) =>
  ["1", "true", "on", "yes"].includes((process.env[name] ?? "").trim().toLowerCase());
const enabledAdSwitches = [
  ...APPROVED_PRODUCTION_ADS,
  "NEXT_PUBLIC_AD_PRODUCTION_NON_OBSTRUCTIVE_MOBILE",
].filter(switchIsOn);
if (production && enabledAdSwitches.length > 0) {
  fail(
    `the standard production release requires all advertising switches OFF; found ON: ${enabledAdSwitches.join(", ")}`,
  );
}
if (productionAds) {
  const missing = APPROVED_PRODUCTION_ADS.filter((name) => !switchIsOn(name));
  if (missing.length > 0) {
    fail(`the production-ads release requires the four approved switches ON; missing: ${missing.join(", ")}`);
  }
  if (switchIsOn("NEXT_PUBLIC_AD_PRODUCTION_NON_OBSTRUCTIVE_MOBILE")) {
    fail("NEXT_PUBLIC_AD_PRODUCTION_NON_OBSTRUCTIVE_MOBILE must stay OFF in the production-ads release");
  }
  if ((process.env.NEXT_PUBLIC_ADSTERRA_SMARTLINK ?? "").trim()) {
    fail("NEXT_PUBLIC_ADSTERRA_SMARTLINK must stay empty (inactive Smartlink)");
  }
}
if (flavor === "ad-preview" && enabledAdSwitches.length === 0) {
  fail(`the ${flavor} preview artifact requires at least one approved advertising switch ON`);
}
const artifactType = production
  ? "standard-production-release"
  : productionAds
    ? "production-advertising-release"
    : "advertising-preview-release";
const adReleasePrefix = production ? "lamptik" : productionAds ? "lamptik-production-ads" : `lamptik-${flavor}`;

let head;
try {
  head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
} catch {
  fail("run this from a git checkout");
}
const requestedRevision = arg("revision", head).trim();
if (!/^[0-9a-f]{40}$/.test(requestedRevision)) fail("--revision must be a full 40-character commit SHA");
if (requestedRevision !== head) fail(`HEAD ${head} does not match requested revision ${requestedRevision}`);

const dirty = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], {
  cwd: root,
  encoding: "utf8",
}).trim();
if (dirty && !allowDirty) fail("working tree has tracked changes; commit first or pass --allow-dirty for a local check");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const buildIdPath = path.join(root, ".next", "BUILD_ID");
if (!fs.existsSync(buildIdPath)) fail(".next/BUILD_ID is missing; run npm run build first");
const buildId = fs.readFileSync(buildIdPath, "utf8").trim();
if (!buildId) fail(".next/BUILD_ID is empty");

const short = head.slice(0, 12);
const prefix = adReleasePrefix;
const stageName = `${prefix}-${short}`;
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const stage = path.join(outDir, stageName);
fs.mkdirSync(stage, { recursive: true });

const includedDirs = [".next", "public", "app", "components", "lib"];
const includedFiles = [
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "tsconfig.json",
  "postcss.config.mjs",
  "tailwind.config.ts",
  "next-env.d.ts",
];
const forbiddenNames = /(^|\/)(\.env(\.|$)|\.git(\/|$)|\.scratch(\/|$)|node_modules(\/|$)|id_rsa|id_ed25519|.*\.(pem|key|p12|pfx))(\/|$)/i;

const copied = [];
const bytesByFile = new Map();

function copyFile(relative) {
  const source = path.join(root, relative);
  if (!fs.existsSync(source)) return;
  const stat = fs.lstatSync(source);
  if (!stat.isFile()) return;
  if (forbiddenNames.test(relative.replaceAll("\\", "/"))) fail(`refusing to package forbidden path ${relative}`);
  const target = path.join(stage, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  copied.push(relative.replaceAll("\\", "/"));
  bytesByFile.set(relative.replaceAll("\\", "/"), stat.size);
}

function copyTree(relativeDir) {
  const sourceDir = path.join(root, relativeDir);
  if (!fs.existsSync(sourceDir)) return;
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      const relative = path.relative(root, absolute).replaceAll("\\", "/");
      if (relative.startsWith(".next/cache/") || relative === ".next/cache" || relative === ".next/trace") continue;
      if (forbiddenNames.test(relative)) fail(`refusing to package forbidden path ${relative}`);
      if (entry.isSymbolicLink()) fail(`refusing to follow symlink ${relative}`);
      if (entry.isDirectory()) walk(absolute);
      else if (entry.isFile()) copyFile(relative);
    }
  };
  walk(sourceDir);
}

for (const dir of includedDirs) copyTree(dir);
for (const file of includedFiles) copyFile(file);

const totalBytes = [...bytesByFile.values()].reduce((sum, value) => sum + value, 0);
const revisionText = [
  `revision=${head}`,
  `ref=${arg("ref", "unknown")}`,
  `repository=https://github.com/khabmk9/lamptik.online`,
  `build_id=${buildId}`,
  `built_at_utc=${new Date().toISOString()}`,
  `node=${process.version}`,
  "",
].join("\n");
fs.writeFileSync(path.join(stage, "REVISION"), revisionText);
fs.writeFileSync(path.join(stage, "BUILD_ID"), `${buildId}\n`);
const manifest = {
  service: "lamp-tik",
  packageName: pkg.name,
  packageVersion: pkg.version,
  revision: head,
  ref: arg("ref", "unknown"),
  buildId,
  flavor,
  artifactType,
  advertisingSwitchesOn: enabledAdSwitches,
  node: process.version,
  generatedAt: new Date().toISOString(),
  files: copied.length + 3,
  bytes: totalBytes,
  runtimePaths: [...includedDirs, ...includedFiles.filter((file) => fs.existsSync(path.join(root, file)))],
  notes: production
    ? [
        "Runtime allowlist only: private reports, scratch evidence, environment files and credentials are excluded.",
        "Standard production release: every advertising activation switch is OFF.",
        "Deployment is separate and requires explicit approval; this workflow never deploys.",
      ]
    : productionAds
      ? [
          "Runtime allowlist only: private reports, scratch evidence, environment files and credentials are excluded.",
          `Production advertising release: approved switches ON: ${enabledAdSwitches.join(", ")}.`,
          "Mobile sticky, Smartlink, popunders, redirects and test fixtures are OFF.",
        ]
      : [
          "Runtime allowlist only: private reports, scratch evidence, environment files and credentials are excluded.",
          `Advertising preview release (${flavor}): approved switches ON: ${enabledAdSwitches.join(", ")}.`,
          "Not a production release. Private preview only; this workflow never deploys.",
        ],
};
fs.writeFileSync(path.join(stage, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);

// Refuse obvious credential material before it can enter an artifact.
const secretPatterns = [
  /ghp_[A-Za-z0-9]{30,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /AKIA[0-9A-Z]{16}/,
];
for (const relative of [...copied, "REVISION", "MANIFEST.json", "BUILD_ID"]) {
  const content = fs.readFileSync(path.join(stage, relative));
  if (content.length > 5_000_000 || content.includes(0)) continue;
  const text = content.toString("utf8");
  for (const pattern of secretPatterns) {
    if (pattern.test(text)) fail(`possible credential pattern in ${relative}`);
  }
}

const archiveName = `${prefix}-release-${short}.tar.gz`;
const archivePath = path.join(outDir, archiveName);
try {
  // Use relative paths from outDir: Windows GNU tar treats `E:\...` as a remote host.
  execFileSync("tar", ["-czf", archiveName, "-C", ".", stageName], { cwd: outDir, stdio: "inherit" });
} catch (error) {
  fail(`tar failed: ${error.message}`);
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

const sums = [
  `${sha256(archivePath)}  ${archiveName}`,
  `${sha256(path.join(stage, "REVISION"))}  ${stageName}/REVISION`,
  `${sha256(path.join(stage, "MANIFEST.json"))}  ${stageName}/MANIFEST.json`,
  `${sha256(path.join(stage, "BUILD_ID"))}  ${stageName}/BUILD_ID`,
];
fs.writeFileSync(path.join(outDir, "SHA256SUMS"), `${sums.join("\n")}\n`);
fs.writeFileSync(path.join(outDir, `${archiveName}.sha256`), `${sums[0].split("  ")[0]}  ${archiveName}\n`);
fs.writeFileSync(path.join(outDir, "REVISION"), revisionText);
fs.writeFileSync(path.join(outDir, "BUILD_ID"), `${buildId}\n`);
fs.writeFileSync(path.join(outDir, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`Artifact: ${archiveName}`);
console.log(`Flavor: ${flavor} (${manifest.artifactType})`);
console.log(`Revision: ${head}`);
console.log(`Build ID: ${buildId}`);
console.log(`Advertising switches ON: ${enabledAdSwitches.join(", ") || "none"}`);
console.log(`Files: ${copied.length + 3} (${totalBytes} bytes before compression)`);
console.log(`SHA-256: ${sums[0].split("  ")[0]}`);
