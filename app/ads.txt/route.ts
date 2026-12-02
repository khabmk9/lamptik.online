import { NextResponse } from "next/server";

import { adsTxtLines, parseAdsTxt } from "@/lib/ads";

export const runtime = "nodejs";

/**
 * `/ads.txt` — the publisher declaration every ad buyer fetches before it bids.
 *
 * Ezoic owns this file in its ads.txt manager, so the live copy on
 * `srv.adstxtmanager.com` is the source of truth: it changes whenever a demand
 * partner is added or removed, and a locally pasted copy would silently
 * under-declare (or over-declare) sellers. The upstream file is therefore read
 * per request and the answer is cached at the edge for a day, so buyers get the
 * current declaration without this route calling Ezoic on every crawl.
 *
 * The body is validated instead of trusted. Ezoic answers `200` with the file
 * only once the domain is configured in the manager; before that — and during
 * an upstream outage — it answers `404` with an empty body, and proxying that
 * through would replace a working declaration with nothing at all. Only a body
 * that parses into at least one seller record or ads.txt variable is served;
 * otherwise the records in `NEXT_PUBLIC_ADS_TXT_LINES` answer, and with neither
 * present the route keeps its honest `404`: this site never claims a publisher
 * relationship it does not have.
 */
export const dynamic = "force-dynamic";

const EZOIC_ADS_TXT_URL = "https://srv.adstxtmanager.com/19390/lamptik.online";

const CONTENT_TYPE = "text/plain; charset=utf-8";

/**
 * A day, expressed once. The upstream read is uncached so a not-yet-generated
 * file (Ezoic's `404`) is never remembered for 24 hours — the moment the
 * manager starts serving records, the next request publishes them. The day of
 * caching lives in the `s-maxage` below, where it also survives the cold starts
 * a serverless runtime would otherwise pay for.
 */
const ONE_DAY_SECONDS = 86_400;

async function fetchEzoicRecords(): Promise<string[]> {
  try {
    const response = await fetch(EZOIC_ADS_TXT_URL, {
      headers: { accept: "text/plain" },
      cache: "no-store",
    });

    if (!response.ok) return [];

    return parseAdsTxt(await response.text());
  } catch {
    // An unreachable manager must not take the declaration down: the fallback
    // records still answer, and the next crawl retries Ezoic.
    return [];
  }
}

export async function GET() {
  const records = await fetchEzoicRecords();
  const lines = records.length > 0 ? records : adsTxtLines;

  if (lines.length === 0) {
    return new NextResponse("Not found\n", {
      status: 404,
      headers: {
        "Content-Type": CONTENT_TYPE,
        // Never cache the empty state: it is temporary, and caching it would
        // keep the file missing for a day after Ezoic publishes it.
        "Cache-Control": "no-store",
      },
    });
  }

  const body = ["# LAMP TIK advertising authorization", ...lines].join("\n") + "\n";

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": CONTENT_TYPE,
      "Cache-Control": `public, max-age=0, s-maxage=${ONE_DAY_SECONDS}, stale-while-revalidate=${ONE_DAY_SECONDS}`,
    },
  });
}
