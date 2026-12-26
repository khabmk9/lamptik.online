/**
 * Instagram photo → image download workflow regression.
 *
 * Exercises the whole chain with fixtures and mocked upstreams (no network):
 *   - Instagram HTML extraction: carousel order, single photo, avatar/bucket
 *     filtering, unrelated OpenGraph rejection, Reel (video) rejection;
 *   - POST /api/instagram/photo: resolver → per-item download links;
 *   - GET /api/image: platform gate (Instagram accepted, TikTok rejected and
 *     the reverse), HTTPS-only, attachment filename, redirect hop validation;
 *   - GET /api/instagram/zip: bounded archive with deterministic names, size
 *     and selection limits;
 *   - lib/zip-store: CRC-32 + valid archive signatures and entry count.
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

const IMG_A = "https://scontent-lax3-2.cdninstagram.com/v/t51.2885-15/111_n.jpg?stp=dst-jpg&sig=a";
const IMG_B = "https://scontent-lax3-2.cdninstagram.com/v/t51.2885-15/222_n.jpg?stp=dst-jpg&sig=b";
const VID_C = "https://scontent-lax3-2.cdninstagram.com/o1/v/t16/f2/m86/video_333.mp4?sig=c";
const AVATAR = "https://scontent-lax3-2.cdninstagram.com/v/t51.2885-19/999_n.jpg?stp=dst-jpg";
const GENERIC_OG = "https://scontent-lax3-2.cdninstagram.com/v/t51.2885-15/generic_og.jpg";
const REEL_VIDEO = "https://scontent-lax3-2.cdninstagram.com/o1/v/t16/reel_444.mp4?sig=r";

function carouselHtml() {
  const sidecar = JSON.stringify({
    edges: [
      {
        node: {
          __typename: "GraphImage",
          display_url: IMG_A,
          is_video: false,
          dimensions: { width: 1080, height: 1350 },
        },
      },
      {
        node: {
          __typename: "GraphVideo",
          display_url: AVATAR,
          is_video: true,
          video_url: VID_C,
          dimensions: { width: 1080, height: 1920 },
        },
      },
      {
        node: {
          __typename: "GraphImage",
          display_url: IMG_B,
          is_video: false,
          dimensions: { width: 1080, height: 1080 },
        },
      },
    ],
  });
  const context = JSON.stringify({
    media: {
      owner: { username: "author_name", profile_pic_url: AVATAR },
      edge_sidecar_to_children: JSON.parse(sidecar),
      display_url: IMG_A,
    },
  });
  // HTML-escaped JSON attribute, exactly like the embed page.
  const escaped = context.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<!doctype html><html><head>
    <meta property="og:image" content="${GENERIC_OG}" />
    <meta property="og:description" content="Carousel caption" />
  </head><body><div data-media='${escaped}'></div></body></html>`;
}

function singlePhotoHtml() {
  const context = JSON.stringify({
    media: {
      owner: { username: "single_owner", profile_pic_url: AVATAR },
      display_url: IMG_A,
      is_video: false,
    },
    profile_pic_url: AVATAR,
  });
  const escaped = context
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/\//g, "\\/");
  return `<!doctype html><html><head>
    <meta property="og:description" content="Single photo caption" />
  </head><body><script>window.__ctx = "${escaped}";</script></body></html>`;
}

function reelHtml() {
  const context = JSON.stringify({
    media: {
      owner: { username: "reel_owner", profile_pic_url: AVATAR },
      display_url: IMG_A,
      is_video: true,
      video_url: REEL_VIDEO,
    },
  });
  const escaped = context.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<!doctype html><html><body><div data-media='${escaped}'></div></body></html>`;
}

const timeouts = new WeakMap();

function fakeSignal() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  timeout.unref?.();
  timeouts.set(controller.signal, timeout);
  return controller.signal;
}

function load(name, overrides = {}) {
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
    if (request.startsWith("./") || request.startsWith("../")) {
      const joined = path.join(path.dirname(name), request).replace(/\\/g, "/");
      return load(joined, overrides);
    }
    return require(request);
  });
  return mod;
}

function fakeRequest(rawUrl, headers = {}) {
  const absolute = new URL(rawUrl, "https://www.lamptik.online");
  return {
    url: absolute.href,
    nextUrl: absolute,
    headers: new Headers(headers),
    signal: new AbortController().signal,
  };
}

async function main() {
  // ---- Shared mock modules -------------------------------------------------
  class FakeNextResponse extends Response {}
  FakeNextResponse.json = (body, init) =>
    new Response(JSON.stringify(body), {
      status: init?.status ?? 200,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  const nextServer = { NextResponse: FakeNextResponse };
  const security = { isBlockedHost: () => false, MAX_FETCH_BODY_BYTES: 8192 };
  const providerStatus = {
    paused: () => false,
    pauseResponse: () => new Response(null, { status: 503 }),
  };
  const rateLimitMod = {
    rateLimit: () => ({ ok: true, limit: 20, remaining: 19, retryAfter: 0 }),
  };
  const requestMod = { getClientIp: () => "203.0.113.9" };
  const errors = {
    AppError,
    errorResponse(error, headers = {}) {
      return new Response(
        JSON.stringify({ ok: false, error: { code: error.code, message: error.message } }),
        {
          status: error.code === "RATE_LIMITED" ? 429 : 400,
          headers: { "Content-Type": "application/json", ...headers },
        },
      );
    },
  };
  const mediaOwner = (url) => {
    const host = url.hostname.toLowerCase();
    if (host.endsWith("cdninstagram.com")) return "instagram";
    if (
      host.endsWith("tiktokcdn.com") ||
      host.endsWith("tiktokcdn-us.com") ||
      host.endsWith("tikwm.com") ||
      host.endsWith("byteoversea.com") ||
      host.endsWith("ibytedtos.com")
    ) {
      return "tiktok";
    }
    if (host.endsWith("fbcdn.net")) return "facebook";
    return null;
  };

  // ---- 1. zip-store ---------------------------------------------------------
  const zipStore = load("lib/zip-store");
  assert.equal(zipStore.crc32(new TextEncoder().encode("123456789")), 0xcbf43926, "CRC-32 vector");
  const tiny = zipStore.buildStoredZip([
    { name: "a.jpg", data: new Uint8Array([1, 2, 3, 4]) },
    { name: "b.png", data: new Uint8Array([9, 9]) },
  ]);
  const dv = new DataView(tiny.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50, "local header signature");
  assert.equal(dv.getUint32(tiny.byteLength - 22, true), 0x06054b50, "end of central directory");
  assert.equal(dv.getUint16(tiny.byteLength - 22 + 10, true), 2, "entry count");
  console.log("1. zip-store CRC-32 and archive structure passed");

  // ---- 2. Instagram HTML extraction ----------------------------------------
  const httpMock = {
    cleanCaption: (value) => value.trim(),
    DESKTOP_UA: "test-agent",
    withTimeoutSignal: () => fakeSignal(),
    timedFetch: async () => new Response("", { status: 404 }),
  };
  const photoMod = load("lib/instagram-photo", {
    "@/lib/errors": errors,
    "@/lib/http": httpMock,
    "@/lib/security": security,
    "@/lib/instagram": load("lib/instagram", {
      "@/lib/errors": errors,
      "@/lib/load-balancer": { runWaterfall: async (tiers) => tiers[0].fn(fakeSignal()) },
      "@/lib/http": httpMock,
      "@/lib/mp4": { selectUniversalMp4: async () => null },
      "@/lib/tiktok/types": {},
    }),
  });

  const carousel = photoMod.extractInstagramPhoto(carouselHtml());
  assert.equal(carousel.fromSidecar, true, "carousel comes from sidecar");
  assert.deepEqual(
    carousel.items.map((item) => [item.kind, item.url]),
    [
      ["image", IMG_A],
      ["video", VID_C],
      ["image", IMG_B],
    ],
    "carousel order kept; video gets placeholder avatar never becomes a slide",
  );
  assert.ok(!carousel.items.some((item) => item.url === AVATAR), "avatar excluded");
  assert.ok(!carousel.items.some((item) => item.url === GENERIC_OG), "og:image excluded");

  // Real embed pages carry the JSON inside a JS string literal.
  const jsEscaped = JSON.stringify({
    media: {
      owner: { username: "author_name", profile_pic_url: AVATAR },
      edge_sidecar_to_children: {
        edges: [
          { node: { display_url: IMG_A, is_video: false } },
          { node: { display_url: IMG_B, is_video: false } },
        ],
      },
      display_url: IMG_A,
    },
  })
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\//g, "\\/");
  const jsCarousel = photoMod.extractInstagramPhoto(
    `<html><body><script>window.__ctx = "${jsEscaped}";</script></body></html>`,
  );
  assert.equal(jsCarousel.fromSidecar, true, "JS-escaped sidecar parsed");
  assert.deepEqual(
    jsCarousel.items.map((item) => item.url),
    [IMG_A, IMG_B],
    "JS-escaped carousel keeps slide order",
  );

  const single = photoMod.extractInstagramPhoto(singlePhotoHtml());
  assert.deepEqual(
    single.items.map((item) => item.url),
    [IMG_A],
    "single photo keeps only its own display_url",
  );
  assert.equal(single.hasVideoMarker, false, "single photo has no video marker");

  const reel = photoMod.extractInstagramPhoto(reelHtml());
  assert.equal(reel.hasVideoMarker, true, "reel detected as video");
  assert.equal(reel.fromSidecar, false, "reel has no carousel sidecar");
  assert.equal(photoMod.isInstagramAvatarUrl(AVATAR), true, "avatar bucket detected");
  assert.equal(photoMod.isInstagramAvatarUrl(IMG_A), false, "post photo not avatar");
  console.log("2. Instagram photo extraction passed");

  // ---- 3. Resolver: carousel happy path + Reel rejection -------------------
  let fixture = carouselHtml();
    const resolverHttp = {
    ...httpMock,
    timedFetch: async () => new Response(fixture, { status: 200 }),
  };
  const photoResolver = load("lib/instagram-photo", {
    "@/lib/errors": errors,
    "@/lib/http": resolverHttp,
    "@/lib/security": security,
    "@/lib/instagram": load("lib/instagram", {
      "@/lib/errors": errors,
      "@/lib/load-balancer": { runWaterfall: async (tiers) => tiers[0].fn(fakeSignal()) },
      "@/lib/http": httpMock,
      "@/lib/mp4": { selectUniversalMp4: async () => null },
      "@/lib/tiktok/types": {},
    }),
  });

  const resolved = await photoResolver.fetchInstagramPhotoPost(
    "https://www.instagram.com/p/DeTUk4sDSp-/",
  );
  assert.equal(resolved.id, "DeTUk4sDSp-", "shortcode parsed");
  assert.equal(resolved.author, "author_name", "owner username preferred over profile picture");
  assert.equal(resolved.title, "Carousel caption", "caption read from og:description");
  assert.equal(resolved.items.length, 3, "all carousel items returned");
  assert.equal(resolved.isCarousel, true, "carousel flag set");

  fixture = reelHtml();
  await assert.rejects(
    photoResolver.fetchInstagramPhotoPost("https://www.instagram.com/reel/DeTUk4sDSp-/"),
    (error) => error.code === "UNSUPPORTED_URL" && /video/i.test(error.message),
    "Reel rejected as a video post by the photo resolver",
  );

  fixture = "<!doctype html><html><body>login shell, no media payload</body></html>";
  await assert.rejects(
    photoResolver.fetchInstagramPhotoPost("https://www.instagram.com/reel/DeTUk4sDSp-/"),
    (error) => error.code === "PROVIDER_UNAVAILABLE",
    "an embed without media payload is reported as a transient gate",
  );
  console.log("3. Photo resolver carousel and Reel rejection passed");

  // ---- 4. POST /api/instagram/photo → download links -----------------------
  const photoRoute = load("app/api/instagram/photo/route", {
    "next/server": nextServer,
    "@/lib/errors": errors,
    "@/lib/provider-status": providerStatus,
    "@/lib/rate-limit": rateLimitMod,
    "@/lib/request": requestMod,
    "@/lib/security": {
      ...security,
      readBoundedJson: async (request) => request.json(),
    },
    "@/lib/instagram-photo": photoResolver,
  });

  fixture = carouselHtml();
  const resolveResponse = await photoRoute.POST(
    Object.assign(fakeRequest("/api/instagram/photo"), {
      json: async () => ({ url: "https://www.instagram.com/p/DeTUk4sDSp-/" }),
    }),
  );
  assert.equal(resolveResponse.status, 200, "photo endpoint answers 200");
  const resolvedBody = await resolveResponse.json();
  assert.equal(resolvedBody.ok, true, "photo endpoint ok");
  const [first, second, third] = resolvedBody.post.items;
  assert.equal(first.download.startsWith("/api/image?"), true, "image download link");
  assert.equal(second.kind, "video", "mixed-media item reported as video");
  assert.equal(second.download.startsWith("/api/download?"), true, "video download link");
  assert.equal(new URL(second.download, "https://www.lamptik.online").searchParams.get("platform"), "instagram", "video link tagged instagram");
  assert.equal(third.download.startsWith("/api/image?"), true, "second photo download link");
  const parsedFirst = new URL(first.download, "https://www.lamptik.online");
  assert.equal(parsedFirst.searchParams.get("p"), "instagram", "image link tagged instagram");
  const thirdQuery = new URL(third.download, "https://www.lamptik.online").searchParams;
  assert.equal(thirdQuery.get("i"), "2", "photo numbering counts photos only");
  console.log("4. POST /api/instagram/photo download links passed");

  // ---- 5. GET /api/image platform gate + attachment ------------------------
  const imageBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  let imageUpstreamHandler = async (target) => {
    assert.equal(target.hostname.endsWith("cdninstagram.com"), true, "upstream is instagram CDN");
    return new Response(imageBytes, {
      status: 200,
      headers: { "Content-Type": "image/jpeg", "Content-Length": String(imageBytes.byteLength) },
    });
  };
  const imageRoute = load("app/api/image/route", {
    "next/server": nextServer,
    "@/lib/errors": errors,
    "@/lib/provider-status": providerStatus,
    "@/lib/rate-limit": rateLimitMod,
    "@/lib/request": requestMod,
    "@/lib/security": security,
    "@/lib/relay-policy": {
      mediaOwner,
      mediaRequest: (target, headers, signal) => imageUpstreamHandler(target, headers, signal),
    },
  });

  const imageResponse = await imageRoute.GET(
    fakeRequest(first.download),
  );
  assert.equal(imageResponse.status, 200, "Instagram CDN image is accepted");
  assert.equal(imageResponse.headers.get("content-type"), "image/jpeg", "content type kept");
  assert.equal(
    imageResponse.headers.get("content-disposition"),
    'attachment; filename="lamptik-instagram-DeTUk4sDSp--1.jpg"',
    "attachment filename is platform-specific",
  );
  const bodyBytes = new Uint8Array(await imageResponse.arrayBuffer());
  assert.deepEqual([...bodyBytes], [...imageBytes], "image bytes streamed unchanged");

  const crossPlatform = await imageRoute.GET(
    fakeRequest(
      `/api/image?p=instagram&u=${encodeURIComponent("https://scontent.tiktokcdn.com/x.jpg")}&id=1&i=1`,
    ),
  );
  assert.equal(crossPlatform.status, 400, "TikTok host rejected under Instagram platform");

  const reverseCross = await imageRoute.GET(
    fakeRequest(`/api/image?p=tiktok&u=${encodeURIComponent(IMG_A)}&id=1&i=1`),
  );
  assert.equal(reverseCross.status, 400, "Instagram host rejected under TikTok platform");

  const plainHttp = await imageRoute.GET(
    fakeRequest(`/api/image?p=instagram&u=${encodeURIComponent("http://scontent.cdninstagram.com/x.jpg")}&id=1&i=1`),
  );
  assert.equal(plainHttp.status, 400, "HTTP image URL rejected");

  const unknownPlatform = await imageRoute.GET(
    fakeRequest(`/api/image?p=other&u=${encodeURIComponent(IMG_A)}&id=1&i=1`),
  );
  assert.equal(unknownPlatform.status, 400, "unknown platform rejected");

  imageUpstreamHandler = async () =>
    new Response(null, { status: 302, headers: { Location: "https://evil.example/x.jpg" } });
  const badRedirect = await imageRoute.GET(
    fakeRequest(`/api/image?p=instagram&u=${encodeURIComponent(IMG_A)}&id=1&i=1`),
  );
  assert.equal(badRedirect.status, 400, "redirect off the allowlist rejected");

  imageUpstreamHandler = async () =>
    new Response("<html>login</html>", { status: 200, headers: { "Content-Type": "text/html" } });
  const notImage = await imageRoute.GET(
    fakeRequest(`/api/image?p=instagram&u=${encodeURIComponent(IMG_A)}&id=1&i=1`),
  );
  assert.equal(notImage.status, 400, "non-image content type rejected");

  imageUpstreamHandler = async () =>
    new Response(new Uint8Array([1]), {
      status: 200,
      headers: { "Content-Type": "image/jpeg", "Content-Length": String(50 * 1024 * 1024) },
    });
  const oversized = await imageRoute.GET(
    fakeRequest(`/api/image?p=instagram&u=${encodeURIComponent(IMG_A)}&id=1&i=1`),
  );
  assert.equal(oversized.status, 400, "oversized declared image rejected");
  console.log("5. GET /api/image platform gate, filename and limits passed");

  // ---- 6. GET /api/instagram/zip -------------------------------------------
  const zipRoute = load("app/api/instagram/zip/route", {
    "@/lib/errors": errors,
    "@/lib/provider-status": providerStatus,
    "@/lib/rate-limit": rateLimitMod,
    "@/lib/request": requestMod,
    "@/lib/security": security,
    "@/lib/instagram-photo": photoResolver,
    "@/lib/relay-policy": {
      mediaOwner,
      mediaRequest: async (target) => {
        const host = target.hostname.toLowerCase();
        if (!host.endsWith("cdninstagram.com")) throw new Error("unexpected upstream " + host);
        const payload = target.href.includes("222_n") ? new Uint8Array([5, 6, 7]) : imageBytes;
        return new Response(payload, {
          status: 200,
          headers: { "Content-Type": "image/jpeg", "Content-Length": String(payload.byteLength) },
        });
      },
    },
  });

  fixture = carouselHtml();
  const zipResponse = await zipRoute.GET(
    fakeRequest(
      `/api/instagram/zip?url=${encodeURIComponent("https://www.instagram.com/p/DeTUk4sDSp-/")}&i=1,2`,
    ),
  );
  assert.equal(zipResponse.status, 200, "ZIP endpoint answers 200");
  assert.equal(zipResponse.headers.get("content-type"), "application/zip", "ZIP content type");
  assert.match(
    zipResponse.headers.get("content-disposition") ?? "",
    /attachment; filename="lamptik-instagram-DeTUk4sDSp--photos\.zip"/,
    "ZIP filename names post and archive",
  );
  const zipBytes = new Uint8Array(await zipResponse.arrayBuffer());
  assert.equal(new DataView(zipBytes.buffer).getUint32(0, true), 0x04034b50, "ZIP starts with local header");
  const endOffset = zipBytes.byteLength - 22;
  assert.equal(new DataView(zipBytes.buffer).getUint32(endOffset, true), 0x06054b50, "ZIP central directory");
  assert.equal(new DataView(zipBytes.buffer).getUint16(endOffset + 10, true), 2, "two entries archived");
  const zipText = Buffer.from(zipBytes).toString("latin1");
  assert.ok(zipText.includes("lamptik-instagram-DeTUk4sDSp--01.jpg"), "first photo named in ZIP");
  assert.ok(zipText.includes("lamptik-instagram-DeTUk4sDSp--02.jpg"), "second photo named in ZIP");

  const badSelection = await zipRoute.GET(
    fakeRequest(
      `/api/instagram/zip?url=${encodeURIComponent("https://www.instagram.com/p/DeTUk4sDSp-/")}&i=99`,
    ),
  );
  assert.equal(badSelection.status, 422, "out-of-range selection rejected");
  assert.equal(badSelection.headers.get("x-lamptik-error"), "invalid_selection", "error reason header");

  const tooMany = await zipRoute.GET(
    fakeRequest(
      `/api/instagram/zip?url=${encodeURIComponent("https://www.instagram.com/p/DeTUk4sDSp-/")}&i=1,2,3,4,5,6,7,8,9,10,11`,
    ),
  );
  assert.equal(tooMany.status, 422, "selection above limit rejected");

  const invalidUrl = await zipRoute.GET(fakeRequest(`/api/instagram/zip?url=${encodeURIComponent("https://evil.example/p/abc/")}`));
  assert.equal(invalidUrl.status, 422, "non-Instagram URL rejected");
  console.log("6. GET /api/instagram/zip bounded archive passed");

  console.log("image workflow: resolver → image download → bounded ZIP all passed");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.log("FAIL", error?.name, error?.message);
    if (error?.stack) console.log(error.stack.split("\n").slice(0, 6).join("\n"));
    process.exit(1);
  },
);
