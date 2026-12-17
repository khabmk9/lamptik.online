import { ahrefsAnalyticsKey } from "@/lib/analytics";

/** Rendered only after the visitor enables analytics. */
export function AhrefsAnalytics() {
  if (!ahrefsAnalyticsKey) return null;

  return (
    <script
      async
      src="https://analytics.ahrefs.com/analytics.js"
      data-key={ahrefsAnalyticsKey}
    />
  );
}
