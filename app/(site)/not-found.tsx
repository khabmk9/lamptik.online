import { siteUrl } from "@/lib/site";
import type { Metadata } from "next";

import { NotFoundView } from "@/components/not-found-view";

/** `notFound()` calls from inside the (site) group land here. */
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Page not found",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return <NotFoundView />;
}
