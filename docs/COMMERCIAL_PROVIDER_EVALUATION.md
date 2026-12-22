# Commercial provider and reliability evaluation (session 5)

Date: 2026-12-21. All costs in USD. No service was purchased and no production change was made.

## 1. Engine decision

Selected engine: **the existing Node.js resolver + streaming proxy**. No Rust rewrite, no FFmpeg transcode path, no third-party downloader API.

Evidence:
- The measured defects were timeout budgets (4.5 s flat limit against 6.5–9.7 s live work), shared-cache cancellation, and unbounded upstream work. They are fixed in the existing Node path.
- The proxy already supports `Range`, resume validation, backpressure, media probing and SSRF-guarded redirects (`app/api/download/route.ts`).
- Measured public fixtures (2026-12-20): TikTok 2,953,029 B, Instagram 6,483,274 B, Facebook 5,388,007 B. Average ≈ 4.94 MB.
- No transfer-throughput benchmark justifies a Rust rewrite. FFmpeg is needed only for MP3 or remux/transcode, which this site does not perform for video. `yt-dlp` remains optional for permitted sources but YouTube is blocked by the datacenter-IP bot gate. `aria2` adds nothing over the browser download manager for these streams. Cobalt's self-hosted API is AGPL and its frontend is non-commercial; it would add a second extraction stack with the same platform risk.

## 2. Commercial provider matrix

| Provider / technology | Official site | Supported platforms | Commercial permission | Fixed monthly cost | Cost per request / download | Rate limits / bandwidth | Reliability evidence | Support | Privacy | Profitability |
|---|---|---|---|---|---|---|---|---|---|---|
| Existing Node.js relay | local code | TikTok, Instagram, Facebook, X; YouTube paused | Own code | $6 hosting | $0 marginal known | Bounded 8 resolves / 64 queued; 32 proxy transfers | 3/3 measured public fixtures (2026-12-20); P50/P95 from new dashboard | Owner | No URL or ID stored; aggregate counters | Only viable option now |
| Apify TikTok downloader actor (community) | https://apify.com/s_actors/tiktok-video-downloader | TikTok only | Apify Actor Terms: legitimate use and Creator terms; no media copyright licence; user must follow TikTok terms | Free tier includes small credit; paid plans from about $19/mo | Example actor: about $2.49 / 1,000 downloads ($0.00249 each) + run start $0.001 | Actor/platform quotas; downloaded bytes stored in Apify | Actor page shows 75.3% runs succeeded (125 users); not independent | Community actor, Apify platform | Media passes through Apify storage | Revenue at current CPM is below even this low fee; not justified |
| TikAPI | https://tikapi.io/ | TikTok only | Unofficial API, not affiliated with TikTok; Terms require rights to download/copy content; no guarantee of platform permission | $29 / $79 / $189 per month | Included in daily request cap | 300 / 2,000 / 10,000 requests per day; response bandwidth limits | Vendor only; no independent benchmark | Vendor support by plan | API key; vendor sees request and media URLs | $29/mo already exceeds $6 hosting and historical $0.02 revenue |
| Cobalt hosted API | https://cobalt.tools/ | Many public platforms | Hosted API (api.cobalt.tools) has bot protection and is **not** for other projects without explicit permission | $0 only if public instance permits; not permitted here | Not permitted | Default self-host limits: 20 requests/60 s; 90 s tunnels | Open-source project; no commercial SLA | Community | RAM-only tunnels, no download logs | Not permitted on hosted instance; self-host adds cost and AGPL obligations |
| Cobalt self-hosted API | https://github.com/imputnet/cobalt | Many | API code AGPL-3.0; frontend CC-BY-NC-SA 4.0 (non-commercial) | Server cost | $0 licence | Configurable | Same extractors as public instance | Community | No persistent files by design | Possible only with AGPL compliance and new server; no measured gain over current relay |
| Meta oEmbed (Facebook / Instagram) | https://developers.facebook.com/docs/features-reference/#meta-oembed-read | Public Facebook / Instagram posts | Allowed only for front-end embeds; Meta explicitly prohibits extracting or persisting content for other purposes | $0 | $0 | 1,000 requests/hour/endpoint without token | Official | Meta docs | Metadata only | Cannot be used for downloads |
| TikTok official APIs (Display, Data Portability, Content Posting, oEmbed) | https://developers.tiktok.com/ | TikTok | Display/oEmbed for embed; Data Portability only for a user's own data; Content Posting for uploads | $0 | $0 | App review and scopes | Official | TikTok docs | OAuth | No general public-video download endpoint; not a replacement |
| FFmpeg / FFprobe | https://ffmpeg.org/ | Local media | LGPL/GPL depending on build | $0 | $0 | Local CPU/RAM | Mature | Community | Local | Useful only for MP3/remux; not needed for current video path |
| yt-dlp | https://github.com/yt-dlp/yt-dlp | Many, permit dependent | Unlicense; user must follow site terms | $0 | $0 | Local | Mature; YouTube blocks datacenter IP | Community | Local | Allowed-source fallback only |
| aria2 | https://aria2.github.io/ | Static HTTP(S)/FTP | GPL-2.0 | $0 | $0 | Local | Mature | Community | Local | Browser download manager already resumes; no gain for these streams |

Rejected: random "TikTok downloader API" resellers with no company, no terms, or no media rights; proxy rotation; cookie/session extraction; any service that bypasses login or bot checks.

## 3. Unit economics (historical figures)

Inputs from the directive: 497 impressions, 63 clicks, $0.040 displayed CPM, $0.02 revenue, all 63 clicks attributed to Social Bar; GA4 20 resolve requests, 16 failure events, 3 success events.

| Metric | Value | Note |
|---|---|---|
| Revenue per 1,000 impressions | $0.0402 | $0.02 / 497 × 1,000 |
| Revenue per 1,000 compatible pageviews | ≤ $0.04 | Upper bound assumes one impression per pageview; exact pageview denominator is not available |
| Revenue per click | $0.000317 | $0.02 / 63 |
| Revenue per successful resolution | ≈ $0.0067 | $0.02 / 3, only if ad and GA4 windows match; they may differ |
| Variable cost per transfer | Not measured; $0 marginal on current fixed host | Hosting is a flat fee |
| Monthly operating expense | $6.00 | Current Ubuntu 24.04 host, 1 vCPU / 1 GB RAM |
| Monthly contribution | −$5.98 | $0.02 − $6.00 |
| Break-even compatible pageviews | ≈ 150,000 / month | $6 / ($0.04 / 1,000), assuming one impression per pageview |
| Pageviews for $100 gross | ≈ 2,500,000 / month | At observed $0.04 RPM |
| Pageviews for $1,000 gross | ≈ 25,000,000 / month | At observed $0.04 RPM |
| Maximum affordable API cost per successful download | ≈ $0 now | Formula: (monthly revenue − $6) / successful downloads. At 3,000 downloads/month and $0.04 RPM, revenue is $0.12, so the budget is negative. At 10,000 downloads (10M pageviews) it is about $0.039 per success. |

Conclusion: at the observed CPM, no paid API can be justified. Fix reliability and organic traffic before any purchase.

## 4. Infrastructure at measured average transfer size

Measured average of 3 files: (2,953,029 + 6,483,274 + 5,388,007) / 3 = 4,941,437 B ≈ 4.94 MB. This is a 3-file sample, not a traffic-weighted average.

| Daily downloads | Daily egress at 4.94 MB | Monthly egress (30 days) | Hosting implication |
|---:|---:|---:|---|
| 100 | 0.49 GB | 14.8 GB | Fits current $6 host |
| 500 | 2.47 GB | 74.1 GB | Fits current $6 host if included bandwidth ≥ 75 GB |
| 1,000 | 4.94 GB | 148 GB | Fits current host if included bandwidth ≥ 150 GB; measure RAM and concurrency |
| 5,000 | 24.7 GB | 741 GB | Likely needs a larger plan or bandwidth add-on; not measured |
| 10,000 | 49.4 GB | 1,482 GB | Needs a larger plan; not measured |

The proxy does not buffer files in memory; it streams with backpressure. The 1 GB RAM host remains unverified above 1,000 downloads/day until a load test is run.

## 5. Competitor observations (public pages, 2026-12-21)

- SnapTik: paste and click; shows Download Audio button; slideshow-to-MP4; iOS Safari guidance; no MP3 converter; app links.
- SSSTik: paste and Save; MP4 and MP3 choice; iOS 13+ Safari note; claims unlimited.
- FastDl: Instagram focus; paste and Download; quality list; a "f-d.app/" URL shortcut; carousels/photos; iOS Files guidance; public API/MCP links.
- FDown: Facebook focus; paste and Download; "Video with No Audio" fallback button; iPhone guide; browser extension.
- SaveTT: paste and Search; format list (MP4, MP4 HD, MP3); slideshow/story/profile/thumbnail tools; Android and iPhone Files guidance; QR code.

Patterns already present or added in LampTik: auto-paste, one-step resolve, real format buttons with measured labels, iPhone/Android/Windows save guidance, TikTok photo and mp3 tools, creator utilities, and an unavailable-audio message with local extraction advice. Country pages were not added; no traffic blocking was added.

## 6. SEO recovery findings (evidence-limited)

- GSC 650 → 28 impressions is a 95.7% loss. 24 indexed, 64 crawled-unindexed, 19 discovered-unindexed, 4 redirects.
- Current candidate canonical origin is `https://www.lamptik.online`; no localhost canonical. The code comment records an older Vercel localhost-canonical bug, so the deployed build must be checked for canonical host before blaming content.
- Twenty legacy URLs now 308 to surviving pages. The four Facebook-related old paths are `/facebook-video-download-without-app`, `/fb-watch-downloader`, `/guides/how-to-download-large-facebook-videos-in-1080p-hd`, and the surviving `/facebook-video-downloader`. The exact URL that earned the 244 historical impressions for "facebook video download" needs GSC data.
- The previous consolidation moved 14 low-impression guide URLs (26 impressions in 28 days) into hubs. That explains some lost URLs, but not 95.7% of 650 impressions. The larger loss needs per-URL GSC export (blocked: no service-account key).
- No new location pages or bulk pages were added. Claims and counts were corrected instead.

## 7. Revenue recovery findings

- All 63 clicks were attributed to Social Bar, with 12.7% CTR on 497 impressions. That is high for display and needs placement verification before adding ads.
- Automatic Smartlink triggers on paste/submit/download were already absent from code; `llms-full.txt` still described them. That description is now corrected to state that only explicit labelled partner clicks open the Smartlink.
- No new ad units were added. `ads.txt` remains an honest 404 until a publisher ID is supplied.
- Sponsorship and affiliate links must keep the `Sponsored` label and stay separate from download buttons.
- Pakistan payout eligibility is not verified; do not recommend a Pakistani commercial partnership or payout route until Adsterra confirms it.
