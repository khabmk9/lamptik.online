/**
 * Bridge endpoint list — shared by the Node resolver (`lib/youtube-ytdlp.ts`)
 * and the Edge download route, which has to recognise ANY configured bridge
 * host as a hand-off target.
 *
 * Two sources, runtime first:
 *
 *  1. `bridge:endpoints` in the Redis REST store the log drain already uses
 *     (`KV_REST_API_URL` / `KV_REST_API_TOKEN`, or the Upstash names).
 *     `npm run bridge:publish -- https://…` writes it. This is the point of
 *     the whole indirection: a rotated Quick Tunnel is repointed by writing
 *     one key, with no deployment-variable edit and no Netlify/Vercel build.
 *  2. The deployment env, which stays the fallback whenever the store is not
 *     configured, unreachable, or holds no value — so a deployment that never
 *     adopts the runtime list behaves exactly as before:
 *
 *       YTDLP_BRIDGE_URL=https://me-lamptik.hf.space
 *       YTDLP_BRIDGE_BACKUP_URL=https://me-lamptik.hf.space
 *       BRIDGE_URL / YT_BRIDGE_URL / YTDLP_WORKER_URL are accepted aliases.
 *
 * Both sources run through the SAME order → dedupe → cap pipeline, so a
 * runtime list fails over exactly like an env list: first entry is primary,
 * the rest are tried in order.
 *
 * The accessors are async because the runtime list has to be read; the read is
 * cached per isolate for 30 s and single-flight, so a burst of resolves pays
 * for at most one request. Kept free of Node imports so the Edge runtime can
 * bundle it safely.
 */

const MAX_BRIDGES = 4;
/** Key in the shared Redis REST store. Written by `scripts/bridge-publish.mjs`. */
const RUNTIME_KEY = "bridge:endpoints";
/** Short enough that a repointed tunnel is picked up while you watch. */
const RUNTIME_TTL_MS = 30_000;
/** A resolve must never wait on configuration, so the read is bounded hard. */
const RUNTIME_TIMEOUT_MS = 1_500;

function normalise(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[\s,]+/)
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter((entry) => {
      if (!/^https:\/\/[^\s]{4,2048}$/.test(entry)) return false;
      try {
        const url = new URL(entry);
        const host = url.hostname.toLowerCase().replace(/\.$/, "");
        // Both the named ingress and rotating Quick Tunnels belonged to the PC.
        return url.protocol === "https:" && !url.username && !url.password &&
          host !== "bridge.lamptik.online" && !host.endsWith(".trycloudflare.com") &&
          host !== "localhost" && !host.startsWith("127.") && host !== "[::1]";
      } catch {
        return false;
      }
    });
}

/** Keep order, drop repeats, cap the chain — identical for both sources. */
function ordered(candidates: string[]): string[] {
  const unique: string[] = [];
  for (const candidate of candidates) {
    if (unique.some((entry) => entry.toLowerCase() === candidate.toLowerCase())) continue;
    unique.push(candidate);
    if (unique.length >= MAX_BRIDGES) break;
  }
  return unique;
}

/** The env-configured chain: the documented setup and the fallback. */
export function envBridgeEndpoints(): string[] {
  return ordered([
    ...normalise(process.env.YTDLP_WORKER_URL),
    ...normalise(process.env.NEXT_PUBLIC_YTDLP_WORKER_URL),
    ...normalise(process.env.YTDLP_BRIDGE_URL),
    ...normalise(process.env.YTDLP_BRIDGE_BACKUP_URL),
    ...normalise(process.env.YT_BRIDGE_URL),
    ...normalise(process.env.BRIDGE_URL),
  ]);
}

function storeUrl(): string {
  return (
    process.env.KV_REST_API_URL ??
    process.env.UPSTASH_REDIS_REST_URL ??
    ""
  ).replace(/\/+$/, "");
}

function storeToken(): string {
  return process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
}

/** True when a runtime list can be read at all (the store is wired up). */
export function bridgeRuntimeConfigured(): boolean {
  return Boolean(storeUrl() && storeToken());
}

/**
 * Read the runtime list, or null for "use the env".
 *
 * Null is the normal answer for an unconfigured store, a timeout, a non-2xx, a
 * key that was never written, or an unparseable value: none of those is an
 * error the operator can act on mid-resolve, and the env list is always a
 * valid deployment. Both a JSON array and a flat comma/space list are
 * accepted, so a value pasted by hand works like one written by the script.
 */
async function readRuntimeEndpoints(): Promise<string[] | null> {
  const url = storeUrl();
  const token = storeToken();
  if (!url || !token) return null;
  try {
    const response = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify([["GET", RUNTIME_KEY]]),
      cache: "no-store",
      signal: AbortSignal.timeout(RUNTIME_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const rows = (await response.json()) as Array<{ result?: unknown }> | null;
    const value = rows?.[0]?.result;
    if (typeof value !== "string" || !value.trim()) return null;

    const raw = value.trim();
    const entries: unknown[] = raw.startsWith("[") ? (JSON.parse(raw) as unknown[]) : [raw];
    const parsed = entries
      .filter((entry): entry is string => typeof entry === "string")
      .flatMap((entry) => normalise(entry));
    return parsed.length > 0 ? ordered(parsed) : null;
  } catch {
    return null; // no store, slow store, garbled value — the env carries it
  }
}

interface BridgeList {
  endpoints: string[];
  /** Where this list came from — surfaced on /api/health. */
  source: "runtime" | "env";
  expiresAt: number;
}

let cachedList: BridgeList | null = null;
let inFlight: Promise<BridgeList> | null = null;

/** One answer per 30 s per isolate, and one request even under a burst. */
async function bridgeList(): Promise<BridgeList> {
  if (cachedList && cachedList.expiresAt > Date.now()) return cachedList;
  if (!inFlight) {
    inFlight = readRuntimeEndpoints()
      .then((runtime) => {
        const list: BridgeList = runtime
          ? { endpoints: runtime, source: "runtime", expiresAt: Date.now() + RUNTIME_TTL_MS }
          : { endpoints: envBridgeEndpoints(), source: "env", expiresAt: Date.now() + RUNTIME_TTL_MS };
        cachedList = list;
        return list;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

/** Ordered, de-duplicated bridge bases (no trailing slash). */
export async function bridgeEndpoints(): Promise<string[]> {
  return (await bridgeList()).endpoints;
}

/** Which source the current chain came from. */
export async function bridgeEndpointSource(): Promise<"runtime" | "env"> {
  return (await bridgeList()).source;
}

/** The primary bridge, or null when none is configured. */
export async function primaryBridgeUrl(): Promise<string | null> {
  return (await bridgeEndpoints())[0] ?? null;
}

/** True when a URL points at any configured bridge host. */
export async function isBridgeHost(url: string): Promise<boolean> {
  let host: string;
  try {
    host = new URL(url).host;
  } catch {
    return false;
  }
  return (await bridgeEndpoints()).some((base) => {
    try {
      return new URL(base).host === host;
    } catch {
      return false;
    }
  });
}
