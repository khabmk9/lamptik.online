import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { segmentedDownloadsEnabled } from "@/lib/feature-flags";
import { SegmentedStaging } from "./segmented-staging";

export default async function SegmentedStagingPage() {
  if (!segmentedDownloadsEnabled()) notFound();

  // Private staging only: never serve this route from the production host,
  // even if the feature switch is accidentally enabled in a production build.
  const host = (await headers()).get("host")?.toLowerCase().split(":")[0] ?? "";
  const isProductionHost =
    host === "lamptik.online" || host === "www.lamptik.online";
  if (isProductionHost) notFound();

  return <SegmentedStaging />;
}