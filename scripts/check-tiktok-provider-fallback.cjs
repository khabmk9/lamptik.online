/**
 * TikTok yt-dlp provider reachability regression.
 *
 * The local yt-dlp tier returns webapp-prime `/video/tos/` URLs that TikTok's
 * CDN answers 403 to from datacenter IPs. The provider must verify the stream
 * with a ranged probe before offering it, fall back to a reachable SD
 * rendition, and otherwise fail so the waterfall continues to TikWM.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

class AppError extends Error {
  constructor(code, message, hint) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.hint = hint;
  }
}

function load(name, overrides) {
  const mod = {};
  const source = fs.readFileSync(name + ".ts", "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  new Function("exports", "require", js)(mod, (request) => {
    if (Object.prototype.hasOwnProperty.call(overrides, request)) return overrides[request];
    if (request.startsWith("@/")) {
      const relative = request.slice(2);
      if (fs.existsSync(relative + ".ts")) return load(relative, overrides);
      throw new Error("unexpected import " + request);
    }
    return require(request);
  });
  return mod;
}

function hit(overrides) {
  return {
    id: "7106594312292453675",
    title: "Test video",
    author: "tiktok",
    duration: 24,
    thumbnail: null,
    video: "https://v19-webapp-prime.us.tiktok.com/video/tos/useast5/a/?sig=1",
    videoSd: "https://v16-webapp-prime.us.tiktok.com/video/tos/useast5/a/?sig=2",
    engine: "binary",
    ...overrides,
  };
}

function provider(probe, hitResult) {
  return load("lib/tiktok/providers/ytdlp", {
    "@/lib/errors": { AppError },
    "@/lib/mp4": { probeMp4: probe },
    "@/lib/universal-ytdlp": { universalYtdlpHit: async () => hitResult },
  });
}

async function main() {
  const probed = [];

  // 1. Both renditions unreachable → provider fails so the waterfall moves on.
  let current = provider(
    async (url) => {
      probed.push(url);
      return { reachable: false, status: 403, ftyp: false };
    },
    hit({}),
  );
  await assert.rejects(
    current.fetchFromYtdlp("https://www.tiktok.com/@tiktok/video/7106594312292453675", null),
    (error) => error.code === "PROVIDER_UNAVAILABLE",
    "unreachable yt-dlp streams fail instead of returning a dead link",
  );
  assert.equal(probed.length, 2, "primary and SD were both probed");

  // 2. Primary 403, SD reachable → SD becomes the stream.
  probed.length = 0;
  current = provider(
    async (url) => {
      probed.push(url);
      return url.includes("v16-webapp-prime")
        ? { reachable: true, status: 206, ftyp: true }
        : { reachable: false, status: 403, ftyp: false };
    },
    hit({}),
  );
  const fallback = await current.fetchFromYtdlp("https://www.tiktok.com/@tiktok/video/7106594312292453675", null);
  assert.equal(fallback.streams.video.includes("v16-webapp-prime"), true, "reachable SD stream used");
  assert.equal(fallback.streams.videoSd, null, "SD no longer duplicated");

  // 3. Primary reachable → kept, SD stays a label.
  current = provider(
    async () => ({ reachable: true, status: 206, ftyp: true }),
    hit({}),
  );
  const primary = await current.fetchFromYtdlp("https://www.tiktok.com/@tiktok/video/7106594312292453675", null);
  assert.equal(primary.streams.video, hit({}).video, "reachable primary kept");
  assert.equal(primary.streams.videoSd, hit({}).videoSd, "SD kept");

  console.log("tiktok provider: unreachable streams fail, SD fallback works, reachable primary kept");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.log("FAIL", error?.name, error?.message);
    process.exit(1);
  },
);
