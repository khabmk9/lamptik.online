import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { segmentedDownloadsEnabled } from "@/lib/feature-flags";
import { SegmentedStaging } from "./segmented-staging";

export default async function SegmentedStagingPage() {
  if (!segmentedDownloadsEnabled()) notFound();

  // Private staging only: serve only from an explicit allowlist of localhost,
  // loopback and configured private staging hosts. Reject empty/unknown hosts.
  const host = (await headers()).get("host")?.toLowerCase().split(":")[0] ?? "";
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