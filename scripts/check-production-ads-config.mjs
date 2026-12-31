#!/usr/bin/env node
/**
 * Build-time assertion for the production advertising configuration.
 *
 * Fails when the built .next output does not contain the expected approved
 * placement configuration (four placements ON, mobile sticky OFF, Smartlink
 * OFF), or when a required placement marker is missing from the built pages.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const nextDir = path.join(root, ".next");
function fail(message) {
  console.error(`check-production-ads-config: ${message}`);
  process.exit(1);
}
if (!fs.existsSync(path.join(nextDir, "BUILD_ID"))) fail(".next/BUILD_ID missing; build first");

const on = ["UNDER_TOOL", "RESPONSIVE_FOOTER", "DESKTOP_SIDEBAR", "CONTEXTUAL_NATIVE_CARDS"];
const off = ["NON_OBSTRUCTIVE_MOBILE"];
for (const name of on) {
  const raw = process.env[`NEXT_PUBLIC_AD_PRODUCTION_${name}`];
  if (!["1", "true", "on", "yes"].includes((raw ?? "").trim().toLowerCase())) {
    fail(`NEXT_PUBLIC_AD_PRODUCTION_${name} must be ON for the production ads release`);
  }
}
for (const name of off) {
  const raw = process.env[`NEXT_PUBLIC_AD_PRODUCTION_${name}`];
  if (["1", "true", "on", "yes"].includes((raw ?? "").trim().toLowerCase())) {
    fail(`NEXT_PUBLIC_AD_PRODUCTION_${name} must stay OFF for the production ads release`);
  }
}
if ((process.env.NEXT_PUBLIC_ADSTERRA_SMARTLINK ?? "").trim()) {
  fail("NEXT_PUBLIC_ADSTERRA_SMARTLINK must stay empty (inactive Smartlink)");
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "cache") continue;
      walk(p, out);
    } else if (/\.(js|html|json|rsc)$/.test(entry.name)) out.push(p);
  }
  return out;
}
const files = walk(nextDir);
const haystack = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
const markers = [
  ["under-tool", "data-ad-slot"],
  ["contextual-native-cards", "contextual-native-cards"],
  ["responsive-footer", "responsive-footer"],
  ["desktop-sidebar", "desktop-sidebar"],
];
for (const [label, marker] of markers) {
  if (!haystack.includes(marker)) fail(`built output is missing required placement marker for ${label}`);
}
// The disabled Smartlink must not ship a promotional redirect destination.
if (/ardance\.org/.test(haystack)) fail("built output contains a Smartlink redirect destination");
console.log(`production ads config verified: ${on.join(", ")} ON; ${off.join(", ")} and Smartlink OFF`);
