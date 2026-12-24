# Phase 2 growth and reliability — local execution record (private, 2026-12-24)

Not deployed. Production remains on approved `9c70a96` (and rollback `ce46fcc`).
All code changes are on a separate feature branch and are not merged to `main`.

## Priority 1 — defects fixed in source

| Defect | Change | Evidence |
| --- | --- | --- |
| Social Bar header overlap | New shared `lib/ad-strip.ts` scans every fixed element (nested, shadow-root, fixed wrappers) with a 100px width floor so the live-measured 150×170 widget is detected; old scan required width ≥160 and direct `<html>` children only. Header and consent bar use it. Header marks itself and the consent bar `data-lamptik-strip-ignore` so our own chrome is never measured. | Local Chrome: narrow 150×170 strip → header pad 188px, glass top below strip; 351×150 strip → 168px; removal releases to 12px; mobile 390×844 → 168px, zero horizontal overflow. Fresh pre-consent CLS 0; returning mobile CLS 0. |
| Consent / accessibility / CLS | Accepting ads now sets the 168px reservation inside the click gesture so a first-visit accept does not jump when the strip paints. Existing `data-lamptik-strip-ignore` keeps own controls out of the scan. | Local Chrome: no ad-frame or ad script before consent; Manage → Adsterra ads → Save choices stores `ads=granted`, mounts Social Bar script and both 300×250 + 728×90 slots only after consent. ARIA labels present on URL field, navs and icon buttons; one H1; no horizontal overflow at 390px. |
| Leaderboard 728×90 delivery | Diagnosis: `bellnewyork.org/22/<key>` and `highperformanceformat.com/<key>/invoke.js` both returned HTTP 200 from a desktop IP (62,840 B and 54,646 B JS); the production failure was Chrome `ERR_QUIC_PROTOCOL_ERROR.QUIC_NETWORK_IDLE_TIMEOUT` toward the auction host. Leaderboard primary loader is the Adsterra-authorized `highperformanceformat.com/<key>/invoke.js` (response set the leaderboard zone cookie `pipn_31823107_3`), with the dashboard `bellnewyork.org` host as one fallback. `app/ad-frame` falls back once on script error or when no creative paints in 5 s. Banner has the same fallback pair. | Local `/ad-frame?unit=leaderboard` HTML contains both authorized URLs; typecheck/lint/build pass. Live network fill needs post-deploy production verification. |
| TikTok bodyless 422 | Kept the bodyless 422 contract (Chrome saves any body as a file). Added `X-Lamptik-Error` reason headers (`tiktok_stream_expired`, `upstream_unavailable`, `rate_limited`, `invalid_input`, `range_unsupported`). The existing one-shot TikWM re-resolve now retries once with `allowHeal=false` and maps a failed heal to `tiktok_stream_expired` with a failure log. Result panel adds a TikTok-only single HEAD probe after hand-off; on 422 it shows an inline `role="alert"` actionable message and triggers one bounded re-resolve per href. | Local invalid download: 422, 0-byte body, `x-lamptik-error: invalid_input`. One retry is enforced by `allowHeal=false`; no recursive heal path. |
| Duplicate downloads | Same-file guard increased from 1.5 s to 5 s per href with an info toast; different format/server hrefs still start immediately. | Code review; build/lint pass. |
| Instagram restriction detection | Generic login-wall HTML no longer throws `VIDEO_PRIVATE`; the oEmbed probe always runs before classification and distinguishes 404 removed, 400 geoblock/age/private, 200 public-but-no-stream (→ provider unavailable), and 429/5xx rate limit. Only an explicit oEmbed private signal maps to private. | Typecheck/lint pass; live Instagram classification not retested from the DO IP (existing public sample resolves; private sample sampled previously). |
| Runtime TypeScript missing in release | `typescript@5.9.3` moved from `devDependencies` to `dependencies` (package-lock updated); release workflow now asserts `require('typescript')` after `npm ci --omit=dev`. | `npm ls typescript --omit=dev` shows 5.9.3; local `next start` from built tree runs. GitHub Actions release run on the pushed branch verifies the packaged artifact. |

## Priority 2 — international organic growth

Competitor review (public pages, 2026-12-24):
- SaveFrom (savesfrom.com) advertises TikTok/Instagram/Facebook, MP4/MP3/Photo/Story/Thumbnail/Cover and shows daily download counts.
- SaveFromMedia (savefrommedia.com/tiktok-video-downloader) advertises TikTok photo posts as slideshow MP4 (1080×1920) and ZIP of all photos up to 35.
- GoDownloader (godownloader.com/tiktok-photo-downloader) advertises per-slide JPG/WebP, "Download all" batch and slideshow music MP3, accepting `vt.tiktok.com`/`vm.tiktok.com`.
- SSSTikTok comparison page (ssstiktok.me) claims 4K, slideshow→video, shopping-tag videos; these are competitor claims, not verified by LampTik.
- FastDL/FDown/SaveFrom earlier snapshots in `docs/COMPETITOR_GAP_ANALYSIS.md` remain valid as discovery checks.

Edits made to existing pages only (no new location pages, no duplicate locales):
- `/tiktok-photo-downloader`: added honest FAQs for "slideshow to MP4" and "why no ZIP" (CapCut route; numbered per-slide files; original JPG/WebP). This matches a real competitor feature gap without claiming unsupported output.
- `/tiktok-video-download-iphone`: added FAQ for Safari opening the video instead of saving (use the Download button, Files → On My iPhone → Downloads, Share → Save to Files) and Chrome/Firefox on iPhone behaviour.
- `/vt-tiktok-com-downloader`: added FAQs for extra share-sheet text and shortened links from other apps (server-side redirect, public destination only).
- `/instagram-reels-audio`, `/tiktok-mp3-downloader`: retained honest no-fake-MP3 and Files-not-Music copy; used in the social pack.

Sitemap duplicate verification (public HTTP, 2026-12-24):
- `https://www.lamptik.online/sitemap.xml/` → 308 to `/sitemap.xml`
- `https://www.lamptik.online/sitemap-priority.xml/` → 308 to `/sitemap-priority.xml`
- `https://www.lamptik.online/sitemap-en-core.xml/` → 308 to `/sitemap-en-core.xml`
All three trailing-slash entries are confirmed redundant redirects of the canonical sitemaps. No GSC removal was performed: the local service-account key file named by `.env.local` (`GSC_KEY_FILE`) is not present on disk, so the Search Console API is unavailable; removal needs owner approval in the GSC UI or the key restored. No new indexing requests were sent.

## Priority 3 — private automated reporting

New `scripts/business-report.mjs` (npm script `report:business`) reads only local aggregate exports and server logs; it never calls a network API and never fills missing data.
- Tracks genuine visitors (all channels + organic share), GSC clicks/impressions, indexed pages, resolves by platform, completed server transfers, failures by error code, Adsterra impressions/clicks/earnings, compatible page RPM (only when genuine GA4 and Adsterra date sets match exactly), revenue by country/device, bandwidth and operating costs, milestone progress ($6/$50/$100/$500/$2000–$2500).
- Separates automated/test activity using CSV `scope` markers (`test`, `verification`, `qa` by default), `--test-attempt` prefixes, and `--test-start/--test-end` UTC windows. Log lines with neither timestamp nor attempt are reported as unattributed, not as genuine.
- Outputs JSON (`--out`) and a Markdown summary (`--markdown`). Missing inputs are listed in `dataGaps`.
- Validation: a synthetic fixture in `.scratch/report-test` reproduced the known Dec 20–23 magnitudes (53 impressions, 4 clicks, 7.547% CTR, $0.039412 unrounded revenue, 33 pageviews → compatible page RPM $1.1943; 1 genuine transfer vs 1 excluded verification transfer; fixed cost prorated $0.7742 for 4 days). Actual reporting still needs matching GA4/Adsterra/GSC exports; the GA4 Data API service-account key is still absent (`.scratch/ga4-key.json`), so UI/CSV exports remain the only source.
- Website advertising and social income stay separate; the report does not include social income.

## Priority 4 — 30-day growth execution

- Original English social content pack prepared for the nine priority markets with UTM-tagged LampTik landing pages: `docs/SOCIAL_CONTENT_PACK_2026-12-24.md` (8 posts; no Pakistan campaign; no fabricated proof; website ads and social income kept separate).
- Existing pages improved (above) instead of creating thin pages. No paid traffic, fake backlinks, outreach, AI-generated claims, or new hosting.
- Baseline unchanged from `docs/ORGANIC_ACQUISITION_PLAN_2026-12-24.md`: $6/month fixed host cost; corrected compatible page RPM $1.19 on Dec 20–23 (tiny sample); priority-market ad earnings were $0 there. Milestone progress in the report uses observed run-rate only.

## Remaining blockers / needs follow-up

1. Production deployment needs separate owner approval; the fixes above are not live yet. Live fill for the leaderboard fallback, real Social Bar layout and CLS must be re-measured after deploy.
2. GSC trailing-slash sitemap removal needs owner approval (and API key or UI access); indexing changes remain subject to Google crawl lag.
3. GA4 Data API key missing; Adsterra placement-level export and DO bandwidth baseline missing. The report marks these unavailable.
4. Real-network Instagram classification and TikTok rare 422 should be re-sampled from production after deploy.
5. Physical iPhone Files/Photos flow still not verified on a physical device; copy states the Safari/Files path only.
