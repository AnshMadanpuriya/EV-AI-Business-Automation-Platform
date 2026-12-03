# Showroom functionality and release review — 3 December 2026

This review targets the existing single-dealership application on PR #5. Source changes, the runnable updater and the matching GitHub Actions execution are the deliverables. A passing automated suite is not certification of every physical device or external provider.

## Changes

- Removed implementation-stack advertising from the public footer, voice section, assistant statuses, EV catalogue and customer-facing errors. Removed database-engine references from staff analytics. Kept useful station attribution, data dates, privacy notices, operational delivery status and financing limitations.
- Replaced software-sales and unsupported automatic-confirmation claims with the actual customer journey: explore, compare, estimate, enquire and request a test drive. A request remains pending until the showroom confirms it. Reference specifications and historical prices are not labelled real-time prices.
- Added bounded, finite reducing-balance EMI validation, including zero interest and very small rates. A down payment above the purchase price now shows an error instead of silently changing the input. Removed the unsupported income/eligibility rule. Starting calculator figures are labelled examples.
- Added browser-safe request timeouts and cancellation without depending on AbortSignal.any/timeout. Disabled browser storage no longer crashes the public site; sign-in gives an actionable storage message. Added accessible account-field labels and password-toggle labels.
- Prevented old lead, booking and conversation filter responses from replacing a newer view. Resetting chat aborts the previous request and clears the old save status. Closing a voice panel does not wait for a stalled provider; late connections after unmount are ended.
- Public contact, booking and lead submissions no longer overwrite an existing CRM record merely by claiming its email or phone. New unverified requests are separate intake records for staff review; staff's authenticated identity-merge/edit flow remains available. Chat contact capture is scoped to the opaque chat session. New booking intakes are cleaned up after a confirmed failed booking insert only if no booking references them.
- Concurrent retries of the same chat message return the committed answer and store only one message pair. Corrected the combination of lead-attention and search filters. Increased mobile map zoom targets to 44px.
- Reserved mobile hero space above the floating support controls so they cannot cover the three slide tabs. Browser geometry checks include the visible slide controls as well as the launchers and open panels.
- Updated the router lockfile from the audited vulnerable version to compatible 7.18.7. Production-dependency audits report zero advisories at review time; this does not replace later security updates.

## Module coverage

| Module | Verification | Remaining boundary |
|---|---|---|
| Public homepage/navigation/hero | Automated phone/tablet/laptop layouts, overflow checks, keyboard access, smooth 3-second captions and touch direction tests | Physical hardware and older unsupported browsers need owner acceptance |
| EV catalogue/comparison | Frontend focus/input checks, offline/backend coverage, provider denial/timeout handling, real manufacturer-source linking | Current vehicle price, stock and exact variant still need verified supplier data |
| EMI calculator | Independent formula tests, invalid/blank/non-finite inputs, zero-interest and small-rate cases; browser flow at phone/laptop widths | Illustration only; lender fees, eligibility and approval are not promised |
| Charging finder | Mobile Map/List, selected pins, filters, source dates, source links, outage/retry and actual visible OSM tiles in CI | No free/busy feed or measured station uptime; saved-directory date remains visible |
| Website chat/RAG gateway | Frontend reset/cancellation, continuity, bounded history, safe source links, backend domain questions and persistence | Live model quality/latency and the user's modified Python chain are not proven by contract mocks |
| Python RAG API | Eight isolated API/Windows UTF-8 contract checks | Full ingestion, embeddings and live provider credentials require deployment acceptance |
| Voice assistant | Mocked SDK start/mute/end, transcript, permission rejection, insecure-origin handling, stalled close and late connection cleanup | No real microphone/WebRTC call was completed in this review |
| WhatsApp | Launcher URL/number configuration and geometry; consent-aware backend follow-up handling | The externally hosted WhatsApp agent's replies and actual message delivery require a separate live acceptance conversation |
| Test-drive booking | Client validation, receipt, retries, concurrent duplicates, status transitions, reschedule/cancel, authenticated voice entry | Real notifications/Sheets delivery are separate from successful database persistence |
| Enquiries/leads | Validation, durable records, unverified-contact overwrite protection, staff qualification/edit/handoff/archive permissions | Contact identity is not verified by an OTP; staff should review separate intakes before merging |
| Admin/manager/viewer/customer | Real isolated accounts, inactive-user rejection, privilege escalation tests, role-specific read/write checks | Production credentials/owner provisioning are managed locally; no shared/default admin password is published |
| Analytics/conversations | Recorded metrics, filters, layouts, pagination and latest-request behaviour | No successful remote production monitoring session was available |
| Sheets/automation | Durable event queue, idempotent turns, retry/backoff and integration status | No real customer email, WhatsApp message or sheet write was sent during this review |
| Legacy subscriptions | Customer-facing plan route redirects to charging; signature and webhook rejection tests remain | Live subscription payments are outside this showroom customer release |
| Update workflow | Known-revision preflight, custom CI preservation, CRLF, backups, repeat application and guarded rollback | Unknown local source edits intentionally stop before any write |

## Execution and evidence

The matching GitHub Actions run on [PR #5](https://github.com/AnshMadanpuriya/EV-AI-Business-Automation-Platform/pull/5) contains source checks, frontend/backend tests, isolated database integration, installer safety tests, eight Python contract checks, dependency audits, the production build and browser screenshots/results. Read the run for the exact published revision; do not reuse an older run as proof of new code.

One local synthetic performance run seeded 500 leads and performed 50 analytics requests at concurrency 5: zero failures, 44ms median and 82ms p95, approximately 486ms total. These are measurements of this test environment, not a customer SLA. They exclude LLM, voice, external automation, public tiles and mobile-network costs.

The supplied live Quick Tunnel URL was attempted in the cloud browser and failed with ERR_HTTP2_PROTOCOL_ERROR. Its content and live workflows were therefore not certified. This was not evidence that the user's own browser was blocked. Write operations were tested against disposable databases, without changing real customer records or sending external notifications.

## Before a paid rollout

Use this as a tested pilot candidate. Complete the following acceptance checks on the actual deployment:

1. Set the actual showroom's authorised name, branding, contact details, inventory and privacy/booking policies. This review does not establish manufacturer affiliation.
2. Use stable HTTPS hosting and appropriate provider plans; a temporary Quick Tunnel is a demo link. Keep a separate application/database per dealership until tenant isolation is implemented.
3. With test-customer consent, verify a complete real booking, staff review, sheet row and notification receipt. Run a real voice call and WhatsApp-agent conversation on Android and iPhone.
4. Verify backups and restoration, access ownership, alerting and operational support. Review provider terms and data attribution, and recheck advisories before deployment.
5. Confirm current catalogue, price and charging-data provenance. Directory operation reports are not guarantees of charger availability or a sales quotation.

The updater preserves real env files, service-account credentials, user accounts, database contents, the user's rag_chain.py and the local GitHub Actions workflow. It does not silently switch databases, replace credentials or delete customer records.

## Live follow-up — 4 December 2026 (IST)

The owner supplied a new active Quick Tunnel. Direct live checks returned readiness/database connected, Tata Nexon search results, a Tata/MG comparison, and two charging stations in provider mode with stale=false near central Indore. The Python assistant status reported reachable/ready. Unauthenticated leads, bookings and owner analytics returned 401; no customer records were read or changed. The approximately 7–9 second remote round trips include the temporary tunnel and are not local API latency measurements.

Live browser inspection exposed a deployment gap: HTML returned 200, while module/CSS requests carrying the actual HTTPS Origin were rejected with 403. The Node origin server sees HTTP behind the tunnel. The repair accepts only browser-declared same-origin HTTPS requests matching the exact request Host; unrelated hosts, cross-site metadata and spoofed forwarding headers remain rejected. Explicitly configured origins and trusted-proxy configuration continue to work. Older browsers without Fetch Metadata must use an explicitly configured public origin or a correctly configured trusted proxy.

A dedicated browser regression routes a public HTTPS page, its module assets and a chat POST through the actual HTTP test server. This deployment check supplements the earlier LAN HTTP and layout tests. Real voice/WhatsApp/Sheets delivery and physical-device acceptance remain separate checks.
