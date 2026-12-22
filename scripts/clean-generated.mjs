/**
 * Safe, allowlisted cleanup for regenerable LampTik build/QA outputs.
 * Usage:
 *   node scripts/clean-generated.mjs --dry-run   # preview only (no deletions)
 *   node scripts/clean-generated.mjs             # delete allowlisted outputs
 *
 * Never targets source files, .env*, credentials, SSH config, Git history,
 * docs, or E:\LampTik-Handover.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dryRun = process.argv.includes("--dry-run");

// Strictly allowlisted regenerable relative paths inside the repo root.
const ALLOWLIST = [
  ".next",
  "tsconfig.tsbuildinfo",
  ".scratch/qa-release",
  ".scratch/npm-cache",
  ".scratch/s13",
  ".scratch/recovery18",
  ".scratch/release-artifact-test",
  "coverage",
];

function dirSize(target) {
  let total = 0;
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch {
    return 0;
  }
  // Never traverse symlinks or Windows junctions.
  if (stat.isSymbolicLink()) return 0;
  if (stat.isFile()) return stat.size;
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(target)) {
      total += dirSize(path.join(target, entry));
    }
  }
  return total;
}

let reclaimed = 0;
for (const rel of ALLOWLIST) {
  const full = path.resolve(root, rel);
  if (!full.startsWith(root + path.sep)) {
    throw new Error(`Refusing path outside repo root: ${rel}`);
  }
  if (!fs.existsSync(full)) continue;
  const stat = fs.lstatSync(full);
  if (stat.isSymbolicLink()) {
    console.log(`SKIP symlink/junction: ${rel}`);
    continue;
  }
  const bytes = dirSize(full);
  const mb = (bytes / (1024 * 1024)).toFixed(2);
  if (dryRun) {
    console.log(`DRY-RUN would remove: ${rel} (${mb} MB)`);
  } else {
    fs.rmSync(full, { recursive: true, force: true });
    console.log(`REMOVED: ${rel} (${mb} MB)`);
  }
  reclaimed += bytes;
}

console.log(
  `${dryRun ? "DRY-RUN total reclaimable" : "Total reclaimed"}: ${(reclaimed / (1024 * 1024)).toFixed(2)} MB`,
);
