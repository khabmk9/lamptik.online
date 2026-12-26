import { notFound } from "next/navigation";
import { segmentedDownloadsEnabled } from "@/lib/feature-flags";
import { SegmentedStaging } from "./segmented-staging";

export default function SegmentedStagingPage() {
  if (!segmentedDownloadsEnabled()) notFound();
  return <SegmentedStaging />;
}
