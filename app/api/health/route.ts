import { NextResponse } from "next/server";

import { ytdlpEngineHealth } from "@/lib/youtube-ytdlp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/health — uptime probe + YouTube extraction engine snapshot.
 *
 * The `youtube.ytdlp` section answers the one production debugging question
 * about resolution failures in a single request: is the strongest extractor
 * (Android-player-client yt-dlp) wired up here, or is the waterfall running
 * on mirrors / ytdl-core / converter engines alone?
 *   - `bridgeConfigured: false` → the normal self-contained state: no
 *     optional yt-dlp endpoint is set, so the JavaScript engines carry every
 *     resolve and nothing external has to be deployed.
 *   - `bridgeReachable: false` (only when configured; network-level failure,
 *     not a 4xx) → that endpoint is down; resolution has already fallen back,
 *     so fix the endpoint only if you want that tier back.
 *   - `bridges[]` → the whole failover chain, primary first. A primary that is
 *     asleep reads `reachable: false` while a cloud backup reads `true`, which
 *     is the expected, working state — not an outage.
 *   - `bridgeSource` / `bridgeRuntimeConfigured` → whether that chain came from
 *     the runtime store (`npm run bridge:publish`) or the deployment env, and
 *     whether the store is wired up at all. A rotated tunnel repointed without
 *     a deploy shows `bridgeSource: "runtime"` here.
 *   - `binaryAvailable: null` → the probe hasn't run on this isolate (Vercel
 *     short-circuits it); `false` after a resolve means it is absent.
 *   - `bridgeSecretConfigured` → whether this runtime received
 *     `BRIDGE_SECRET`. A bridge that answers 401 while `bridgeReachable` is
 *     true reads `false` here, which means the deployment variable is
 *     missing or empty — never a network fault.
 */
export async function GET() {
  // The probe pings a third-party bridge; a probe failure must never make
  // the uptime endpoint itself fail (Vercel would count that as an error).
  let ytdlp: Awaited<ReturnType<typeof ytdlpEngineHealth>> | null = null;
  try {
    ytdlp = await ytdlpEngineHealth();
  } catch {
    ytdlp = null;
  }

  return NextResponse.json(
    {
      status: "ok",
      service: "lamp-tik",
      version: "1.0.0",
      time: new Date().toISOString(),
      youtube: {
        ytdlp: {
          bridgeConfigured: ytdlp?.bridge.configured ?? false,
          bridgeReachable: ytdlp?.bridge.reachable ?? null,
          bridgeSource: ytdlp?.bridge.source ?? null,
          bridgeRuntimeConfigured: ytdlp?.bridge.runtimeConfigured ?? false,
          bridges: ytdlp?.bridges ?? [],
          binaryAvailable: ytdlp?.binaryAvailable ?? null,
          // Whether this runtime received the bridge's shared secret. A
          // configured bridge that answers 401 while this reads false is a
          // deployment-variable problem, not a network one. Never the value.
          bridgeSecretConfigured: Boolean(process.env.BRIDGE_SECRET),
        },
      },
    },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}
