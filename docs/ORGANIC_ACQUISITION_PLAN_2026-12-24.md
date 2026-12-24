# 30-day organic acquisition plan (private working document, 2026-12-24)

Local/private plan for LampTik. No paid tools, no purchased traffic, no artificial impressions or
clicks, no duplicate country pages, no visitor blocking, and no active targeting of Pakistan.
Existing translations stay live and indexable. Public deployment and `main` merge still require
owner approval.

## Baseline to beat (same UTC windows)

| Signal | Latest observed baseline | Source / caveat |
| --- | --- | --- |
| Hosting cost | $6.00 / month | Fixed host cost; DO overage model $0.01/GiB if exceeded |
| GA4 traffic | 33 views, 7 active users, 196 events, 1m23s engagement, 0 key events, $0 revenue, 20–23 Dec | Signed-in GA4 UI; 4-day window |
| Weekly view run-rate | ~58 views / week (33 / 4 × 7) | Derived from the 4-day window; not a forecast |
| Adsterra | 53 impressions, 4 clicks, 7.547% CTR, $0.755 CPM, $0.04 revenue, 20–24 Dec | Signed-in dashboard; tiny sample; $0.15 balance |
| Adsterra mix | Pakistan 48 impressions / 4 clicks / $0.04; Saudi 1 / $0; US 1 / $0; mobile 39 imp / 4 clicks; desktop 14 imp / $0 | Dashboard; placement breakdown not captured |
| Compatible page RPM | $1.19 (≈$0.039412 daily-CPM-derived / 33 GA4 views × 1000) | Matched complete UTC days 20–23 Dec for GA4 and Adsterra; displayed revenue $0.04 gives $1.21, so old $1.21 is invalid as a precise metric (cent rounding + prior mislabeled 20–24 window); tiny sample; NOT ad CPM ($0.755) |
| Indexing | 24 indexed / 87 not indexed (64 crawled-not-indexed, 19 discovered-not-indexed, 4 redirects) | GSC snapshot last updated 18 Dec 2026 |
| Search performance | 37 clicks, 680 impressions, 5.4% CTR, average position 17.7, 17 Oct–21 Dec | GSC; almost all impressions from localized pages |
| Sitemap | 91 URLs, all HTTP 200 locally | Live sitemap reads lagged in GSC; temporary processing errors on inspected URLs |

**Cost recovery math.** At the corrected tiny-sample page RPM of $1.19, $6/month needs about 5,042
compatible pageviews/month (≈1,176/week). At $2 page RPM it needs 3,000/month; at $5 it needs
1,200/month. Current run-rate is ~248 views/month. Therefore $6 recovery in the first 30 days is
not assumed: Month 1 targets indexing and qualified organic growth, while measuring the RPM path.
All revenue targets are operating calculations, not guarantees. Actual page RPM must be recomputed
on a larger sample with matching GA4 pageviews and Adsterra earnings; matched Dec 20–23 earnings
were $0 in the priority markets and $0.04 in Pakistan.

## Weekly measurable objectives

Use Monday–Sunday UTC windows. Report actuals; keep misses visible. Leading indicators are checked
every week, and page RPM is only recomputed when the pageview denominator is large enough to state.

| Week | Organic acquisition work | Measurable week-end objective |
| --- | --- | --- |
| Week 1 (days 1–7) | Deployed 2026-12-24; resubmitted the 3 sitemaps, requested indexing for the 7 priority pages and `/youtube-downloader` (all 8 confirmed), verified all 91 URLs self-canonical/200 and 33 localized pages with 13 hreflang; remove trailing-slash duplicates next; fix any crawl/index errors found in GSC | GSC indexed count ≥30 (from 24); sitemap temporary processing errors cleared or explained; ≥2 of the 8 inspected URLs moved out of "Crawled/Discovered – currently not indexed"; GA4 views ≥70 (baseline ~58/week); resolve failure rate not worse than pre-deploy |
| Week 2 (days 8–14) | Improve only existing pages with real gaps: Facebook/Instagram result-limit copy, TikTok iPhone Files workflow, `vt.tiktok.com` short-link explanation, TikTok photo vs video boundary; link the 2 highest-impression localized pages to the matching English tools | Indexed URLs ≥35; ≥2 priority pages show impressions in GSC; GA4 views ≥90; weekly successful resolves recorded; zero fake-availability claims or newly generated country pages |
| Week 3 (days 15–21) | Add one genuinely useful workflow update or original tutorial each for iPhone save and Reels audio (only with verified device/browser evidence); add internal links from `/tools` and relevant guides; keep ad density unchanged; check mobile search snippets and CTR | Indexed URLs ≥42; ≥1 priority page has GSC clicks; GA4 views ≥110; ≥50% of resolved sessions reach download handoff where measurable; one action reviewed from actual GSC query/page data |
| Week 4 (days 22–30) | Review 28-day comparable GSC/GA4 data by priority country (US, UK, CA, AU, DE, FR, NL, UAE, SA); strengthen the best existing page per intent; review ad placement evidence and RPM with the larger denominator | Indexed URLs ≥50; GA4 views ≥130 (≈18–19/day; stretch ≥300/month); ≥7 GSC clicks/week; at least one of the 7 priority pages indexed and earning impressions; document page RPM and whether traffic mix is moving toward the priority markets |

Stretch path, not a promise: at a $5 page RPM, $6/month requires ~1,200 pageviews/month (~300/week).
At the current $1.21 page RPM, ~1,158 pageviews/week is needed. Both require sustained growth well
above the current run-rate; keep the fixed $6 cost and change one variable at a time.

## Priority markets and honest page actions

| Priority market | Existing asset to use | Organic action / check |
| --- | --- | --- |
| United States | English core pages, Twitter 4K page, TikTok short-link/photo/iPhone pages | Target English search intent with measured examples and accurate limitations; check US GSC impressions; do not add country clones |
| United Kingdom | English core pages, iPhone workflow | Check GBP/US GSC queries separately; keep UK spelling/device guidance where useful after real query evidence |
| Canada | English core, existing `/fr/*` pages | Track English vs French queries in GSC; emphasize French only if Canada French impressions support it |
| Australia | English core pages | Treat as validation market; use GSC impressions before changing copy; no AU-specific page yet |
| Germany | Existing `/de/*` localized pages | Keep indexable; link from localized pages to core tools; add German copy only from actual query evidence |
| France | Existing `/fr/*` pages and guides | Strengthen internal links and check Reels/TikTok queries; no new thin locale |
| Netherlands | English core pages (no Dutch locale) | Validate Dutch search demand in GSC; serve English until evidence justifies more |
| UAE | Existing `/ar/*` pages and English | Keep Arabic pages indexable; track UAE queries/impressions; link Arabic pages to relevant tools |
| Saudi Arabia | Existing `/ar/*` pages | Track Arabic/iPhone/photo queries; keep mobile workflows and truthful availability |

## Competitor comparison used for page decisions

Snapshot from public-page reviews (17 and 21 Dec 2026; browser-policy limits noted). Competitive
pages were observed only for public workflows, not copied, and their private earnings are unknown.

| LampTik priority page | SnapTik / SSSTik | FastDL / FDown | SaveFrom / Cobalt | Genuine gap or defensible difference |
| --- | --- | --- | --- | --- |
| `/facebook-video-downloader` | TikTok-focused | FDown is Facebook-focused: paste/download, "Video with No Audio" fallback, iPhone guide, extension; direct browser returned 403 to the audit reader | SaveFrom was blocked by browser policy; Cobalt supports many platforms through an API that is bot-protected/not licensed for third-party hosted use | LampTik has measured Facebook examples and in-tool MP4/audio buttons; document public-link/no-audio limits and measured outputs, avoid promising private/age-gated media (one such sample is provider-unavailable) |
| `/instagram-reels-downloader` | SSSTik offers MP4 and MP3 choice and an iOS Safari note | FastDL is Instagram-focused: quality list, carousels/photos, iOS Files guidance, public API links | SaveFrom blocked; Cobalt multi-platform API only | LampTik separates Reels MP4 from the audio tool and states when only video-with-audio is available; keep carousel/photo limits explicit and do not claim unsupported media |
| `/twitter-video-downloader` | TikTok-focused | Facebook/Instagram-focused | Cobalt covers many platforms but has hosted-use restrictions and self-host AGPL obligations | LampTik has a verified 3840×2160 X/NASA sample and 4K-oriented title; keep public-post limits and one canonical page; validate X demand before expansion |
| `/youtube-downloader` | TikTok-focused | Facebook/Instagram-focused | Cobalt supports YouTube among many platforms; SaveFrom blocked | YouTube remains Limited/degraded because datacenter IP gets bot challenge; be explicit about availability, do not promise downloads, defer YouTube SEO push until independent delivery is demonstrated |
| `/tiktok-video-download-iphone` | SnapTik shows iOS Safari guidance; SSSTik notes iOS 13+ Safari | FDown exposes iPhone/iPad help; FastDL has iOS Files guidance | Cobalt API not a consumer save guide | LampTik explains the Files path and measured 576×1024 output; physical iPhone verification/screenshots remain pending before stronger claims |
| `/vt-tiktok-com-downloader` | SnapTik/SSSTik accept paste-and-download TikTok links (short-link handling not explicitly advertised in the snapshot) | Not their primary focus | Cobalt accepts many URL forms but API restrictions apply | LampTik has dedicated short-link explanation and tested public examples; verify short-link redirect/expiry behavior and keep instructions accurate |
| `/tiktok-photo-downloader` | SnapTik has slideshow-to-MP4; SSSTik focuses MP4/MP3 selection | FastDL handles carousels/photos for Instagram, not TikTok | Cobalt multi-platform API; SaveFrom blocked | LampTik rejects `/video/` URLs on the photo tool with `UNSUPPORTED_URL` and explains photo-vs-video boundary; document actual photo-output behavior, do not dress up unsupported media |

## Weekly operating cadence (30 days)

1. Monday: record the same UTC windows from GSC, GA4 and Adsterra (views, active users, indexed
   count, priority-page impressions/clicks, ad impressions/clicks/earnings, page RPM only when the
   denominator is usable). Compare like for like; never mix ad CPM with page RPM.
2. Pick one search-intent improvement per week from actual queries; edit existing pages only.
3. Check search snippets, canonicals, internal links and 91-URL sitemap discovery after each deploy.
4. Check resolve success and download handoff rate so SEO growth does not hide reliability loss.
5. Keep one ad network and current placement density; review conversion and layout before any ad
   change. Do not install new infrastructure or buy APIs at current revenue.
6. Friday: note what changed, what measurement is missing (for example GA4 service-account key),
   and the single next experiment. Do not fill gaps with invented traffic or estimates.

## Guardrails

- No paid traffic, bots, click farms, fake reviews, or artificial ad impressions/clicks.
- No new country clone pages or keyword stuffing; keep all existing translations and do not block
  Pakistan or any other country.
- No AdSense, no APK publication, no Bridge install, no infrastructure purchase, no backup deletion.
- Keep private reports out of public GitHub; never expose credentials or signed media URLs.

## 2026-12-24 production execution note

Candidate `9c70a96` was deployed blue-green on 2026-12-24T21:40:11Z with old `ce46fcc` kept for rollback; 91/91 live sitemap URLs passed status/canonical/H1 checks; all 3 sitemaps were resubmitted and all 8 priority/YouTube URLs received confirmed indexing requests. GA4 and Adsterra were matched to complete UTC 20–23 Dec: 33 GA4 views vs 53 ad impressions, 4 clicks, $0.039412 daily-CPM-derived / $0.04 displayed revenue, corrected page RPM $1.19; priority-market earnings $0.00 (Pakistan $0.04). Organic successful download transfers logged after excluding verification tests: 0 in the observed window; verification transfers were 25 events / 96,516,528 bytes. See `docs/COMMERCIAL_GROWTH_PHASE_2026-12-23.md` 2026-12-24 addendum for evidence and remaining defects.
