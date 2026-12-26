import { NextResponse } from "next/server";

import { ytdlpEngineHealth } from "@/lib/youtube-ytdlp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Local executable availability and optional bridge reachability are independent.
 * A null binary result means probing is unsupported or health collection failed.
 * Availability alone does not establish successful media extraction.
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
          bridges: ytdlp?.bridges.map(({ reachable }) => ({ reachable })) ?? [],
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
