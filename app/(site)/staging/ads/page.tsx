import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { AmbientBackground } from "@/components/ambient-background";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { adLayoutStagingEnabled, isStagingHost } from "@/lib/ad-experiments";
import { StagingAdLayout } from "./staging-ad-layout";

export const metadata: Metadata = {
  title: "Advertising layout preview (staging)",
  description: "Private staging preview of the LampTik advertising layout.",
  robots: { index: false, follow: false },
};

/**
 * Private advertising-layout preview.
 *
 * Served only when NEXT_PUBLIC_AD_EXPERIMENT_LAYOUT is enabled at build/start
 * time AND the request host is localhost or the configured private staging
 * host. Production builds leave the flag off, so this route returns 404.
 */
export default async function StagingAdsPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  if (!adLayoutStagingEnabled()) notFound();

  const rawHost = (await headers()).get("host")?.toLowerCase().trim() ?? "";
  let host = rawHost;
  if (host.startsWith("[")) {
    const close = host.indexOf("]");
    host = close >= 0 ? host.slice(1, close) : host;
  } else {
    const lastColon = host.lastIndexOf(":");
    if (lastColon > 0 && host.indexOf(":") === lastColon) {
      host = host.slice(0, lastColon);
    }
  }
  if (!host || !isStagingHost(host)) notFound();

  const params = await searchParams;
  const rawMode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const initialMode = rawMode === "empty" ? "empty" : "filled";

  return (
    <>
      <AmbientBackground />
      <div className="flex min-h-dvh flex-col">
        <SiteHeader />
        <main className="flex-1">
          <StagingAdLayout initialMode={initialMode} />
        </main>
        <SiteFooter />
      </div>
    </>
  );
}
