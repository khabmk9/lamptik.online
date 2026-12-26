import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { segmentedDownloadsEnabled } from "@/lib/feature-flags";
import { SegmentedStaging } from "./segmented-staging";

export default async function SegmentedStagingPage() {
  if (!segmentedDownloadsEnabled()) notFound();

  // Private staging only: serve only from an explicit allowlist of localhost,
  // loopback and configured private staging hosts. Reject empty/unknown hosts.
  // Parse the Host header carefully: IPv6 literals arrive bracketed as
  // `[::1]:port`, and a naive split on ":" yields "[". Strip a trailing
  // port only when the host is not a bracketed IPv6 literal.
  const rawHost = (await headers()).get("host")?.toLowerCase().trim() ?? "";
  let host = rawHost;
  if (host.startsWith("[")) {
    const close = host.indexOf("]");
    host = close >= 0 ? host.slice(1, close) : host;
  } else {
    const lastColon = host.lastIndexOf(":");
    // Only strip a port when there is exactly one colon (host:port).
    if (lastColon > 0 && host.indexOf(":") === lastColon) {
      host = host.slice(0, lastColon);
    }
  }
  const configured = (
    process.env.NEXT_PUBLIC_STAGING_HOST ??
    process.env.SEGMENTED_STAGING_HOSTS ??
    ""
  )
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const allowedHosts = new Set([
    "localhost",
    "127.0.0.1",
    "::1",
    ...configured,
  ]);
  if (!host || !allowedHosts.has(host)) notFound();

  return <SegmentedStaging />;
}