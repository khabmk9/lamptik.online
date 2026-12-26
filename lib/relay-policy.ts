import { lookup } from "node:dns";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";
import { isPublicMediaUrl } from "./security";
import { paused } from "./provider-status";
import { isConverterAttachmentUrl, isInvidiousDirectUrl, isKnownLoaderInterstitialUrl } from "./youtube-stream-url";

export function mediaOwner(url: URL) {
  if (!isPublicMediaUrl(url.href) || url.port || url.hash) return null;
  const matches = (...domains: string[]) => domains.some(d => url.hostname === d || url.hostname.endsWith("." + d));
  if (matches("tiktokcdn.com","tiktokcdn-us.com","tiktokcdn-eu.com","tiktokcdn-asia.com",
    "muscdn.com","tiktokv.com","tiktokv.us","byteoversea.com","ibytedtos.com") ||
    (matches("tikwm.com") && /^\/(?:video|music|picture|photo|images|aweme|static)\//.test(url.pathname)) ||
    (matches("tiktok.com") && url.pathname.startsWith("/aweme/v1/play/")) ||
    (matches("tiktok.com") && url.pathname.startsWith("/video/tos/"))) return "tiktok";
  if (matches("cdninstagram.com")) return "instagram";
  if (matches("fbcdn.net","fbsbx.com")) return "facebook";
  if (matches("twimg.com")) return "twitter";
  if (matches("googlevideo.com") || isInvidiousDirectUrl(url.href) ||
    (isConverterAttachmentUrl(url.href) && !isKnownLoaderInterstitialUrl(url.href)) ||
    (matches("archive.org") && /^\/(?:download|(?:\d+\/)?items)\/youtube-([\w-]{11})\/\1\.mp4$/.test(url.pathname))) return "youtube";
  return null;
}

const excluded = new BlockList();
for (const cidr of ["0.0.0.0/8","10.0.0.0/8","100.64.0.0/10","127.0.0.0/8","169.254.0.0/16",
  "172.16.0.0/12","192.0.0.0/24","192.0.2.0/24","192.88.99.0/24","192.168.0.0/16",
  "198.18.0.0/15","198.51.100.0/24","203.0.113.0/24","224.0.0.0/3",
  "2001::/23","2001:db8::/32","2002::/16","3fff::/20"]) {
  const [address, bits] = cidr.split("/");
  excluded.addSubnet(address, Number(bits), isIP(address) === 6 ? "ipv6" : "ipv4");
}
export function publicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !excluded.check(address);
  return family === 6 && /^[23]/.test(address) && !excluded.check(address,"ipv6");
}

// Validate the records used by the socket itself. No second DNS lookup.
const agent = new https.Agent({
  keepAlive: true, maxSockets: 6, maxTotalSockets: 24, maxFreeSockets: 2,
  lookup(host, options, done) {
    lookup(host, {all: true}, (err, records) => {
      if (err || !records?.length || !records.every(r => publicAddress(r.address))) {
        return done(new Error("Media DNS refused"), "", 4);
      }
      if (options.all) return done(null, records);
      done(null, records[0].address, records[0].family);
    });
  },
});

const UPSTREAM_IDLE_MS = 30_000;
const BACKPRESSURE_IDLE_MS = 300_000;
let active = 0;
export async function mediaRequest(url: URL, headers: Record<string,string>, signal: AbortSignal) {
  const owner = mediaOwner(url);
  if (!owner || paused(owner) || active >= 32 || signal.aborted) throw new Error("Media unavailable");
  return new Promise<Response>((resolve, reject) => {
    const req = https.request(url, {agent, headers, signal, timeout: UPSTREAM_IDLE_MS}, res => {
      try {
        const status = res.statusCode ?? 502;
        const bodyless = [204,205,304].includes(status);
        if (bodyless) res.resume();
        else {
          // Readable.toWeb pauses the socket when its bounded queue fills.
          // Give the client time to drain it, but still bound abandoned reads.
          res.on("pause", () => res.socket?.setTimeout(BACKPRESSURE_IDLE_MS));
          res.on("resume", () => res.socket?.setTimeout(UPSTREAM_IDLE_MS));
        }
        const selected = new Headers();
        for (const name of ["etag","location","content-type","content-length","content-encoding","content-disposition","content-range","accept-ranges"]) {
          const value = res.headers[name];
          if (typeof value === "string") selected.set(name,value);
        }
        resolve(new Response(bodyless ? null : Readable.toWeb(res, {strategy:{highWaterMark:1}}) as ReadableStream<Uint8Array>,
          {status, headers:selected}));
      } catch {
        res.destroy();
        reject(new Error("Invalid media response"));
      }
    });
    active++;
    req.once("close", () => { active--; });
    req.once("timeout", () => req.destroy(new Error("Media idle timeout")));
    req.once("error", () => reject(new Error("Media connection failed")));
    req.end();
  });
}
