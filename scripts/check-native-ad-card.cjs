const fs = require("fs");
const assert = require("node:assert/strict");

const src = fs.readFileSync("components/ads/native-ad-card.tsx", "utf8");

// consent gate present
assert.match(src, /allowAds\(\)/);
assert.match(src, /readConsent\(\)/);
assert.match(src, /CONSENT_EVENT/);

// withdrawal cleanup
assert.match(src, /setAllowed\(false\)/);
assert.match(src, /cleanupScript\(\)/);

// unmount cleanup
assert.match(src, /return \(\) =>/);

// idempotent injection guard
assert.match(src, /injectedRef/);

// blocked loader handling
assert.match(src, /onerror/);

// house fallback always present
assert.match(src, /Free LampTik tools/);

// no misleading "Sponsored · Ad" duplicate label? label kept minimal
assert.doesNotMatch(src, /Sponsored · Ad\s*\n.*Sponsored · Ad/s);

console.log("native-ad-card regression checks passed");
