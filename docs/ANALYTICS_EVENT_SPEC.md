# Measurement contract

Use one GA4 destination per report. The code can configure two properties and mirror to GTM. Never sum the properties or configure a second GA event tag on the same trigger. Verify live container rules and enhanced measurement separately. Automatic page_view may send cookieless signals under denied storage. Initial GA config strips query and fragment and reduces referrer to origin. Check automatic history, deep-link paths and outbound tagging before production. No raw user data in application event parameters.

| Event | Trigger and denominator |
|---|---|
| page_view, tool_view | Automatic view vs mounted downloader after analytics grant |
| paste_attempt, paste_success | Clipboard interaction vs successful paste action, no text |
| platform_detected, resolve_request | Valid detected link and submission, exclude filled example |
| resolve_success, resolve_error | Accepted payload or terminal failure by code and elapsed time |
| result_view | Resolved panel for that attempt, exclude sample and tab restore |
| format_selected, download_handoff | Selected format vs dispatch to native download manager. Neither proves completion |
| stream_start, stream_error | Server only. Map proxy stream-start on first nonempty chunk and transfer outcome error. Separate redirects, ranges and cancellations |
| download_another | Reset for a new link |
| sample_started, sample_completed | Example filled and example successfully resolved |
| creator_tool_opened, creator_tool_completed | Mode selection and first valid review per mounted mode, or successful metadata read |
| sponsor_link_clicked | Explicit sponsored anchor click |
| ad_slot_requested, ad_slot_result, ad_slot_visible | Mounted frame, one observed creative-or-timeout outcome per request, and visibility. Never publisher revenue |
| ad_slot_late_fill | A creative that painted after the 10s timeout was already reported; never emits a second ad_slot_result for that request |
| pwa_install, return_visit | appinstalled if supported, or first consented load on a later UTC date on this browser |

Custom events require granted consent. Deduplicate by ephemeral attempt_id within client funnel. Avoid registering these high-cardinality values as report dimensions. No person-level join to publisher or server. Browser or network failure can omit events. Report a distinct attempt with a handoff once for conversion, separately count extra formats. Old download_start and resolve_failure series should be separated at the release boundary. The historical push-zone script remains on its old event.

Use native country, device, browser, language, landing path, source, referrer domain and new/returning breakdowns. Add platform, format, placement, outcome and reason where available. Never fill absent values by inference. Consent-ineligible cohorts cannot be reconstructed from custom events. Use isolated QA with vendor traffic blocked and exclude staff and sample sessions from production analysis.
