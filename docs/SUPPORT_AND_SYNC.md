> Updated panel/RAG/voice compatibility: see [COMPACT_ASSISTANT_HOTFIX.md](COMPACT_ASSISTANT_HOTFIX.md).

# Support and access update — 28 November 2026

## What changed

The WhatsApp, chat and voice controls share one responsive support dock. Chat and voice have mutually exclusive panels. Touch targets are at least 44px; panels fit narrow phones and short landscape screens. Keyboard-aware sizing and reduced-motion styles are included. The voice SDK is loaded only when the voice panel opens; its 668kB minified chunk remains a performance cost on first use.

The official ElevenLabs React SDK runs inside our contained panel. Opening it does not request the microphone or start a paid call. Start call requires HTTPS or localhost and a public agent. The original project agent is restored by default; an environment variable can override or explicitly disable it. Closing an unstarted call handles the SDK's synchronous cleanup return without crashing the page. WebRTC is selected explicitly.

Browser chat now goes through `/api/chat`. Node tries the original local or configured Python RAG first for all normal questions with the existing local catalogue/Mistral fallback, and saves the resulting answer to the dashboard history and MongoDB Sheets outbox. Message IDs make repeat delivery idempotent. The UI reports saved/queued/unavailable rather than claiming that a configured provider delivered a message.

A separate `ChatMessages` worksheet keeps customer messages away from booking columns. RAW writes prevent formulas in customer text. A leased worker retries failed writes with backoff; stable event IDs are checked before appending after ambiguous delivery failures. Do not rename/delete/reorder rows during worker writes, and do not run independent writers against this tab.

Staff can inspect queued, synced and failed counts at `/dashboard/integrations`. Admin and manager can retry failed messages. Existing signed ElevenLabs booking requests and the booking Sheets worker remain supported.

## Accounts on your own database

Run `npm run accounts:setup`, or include `--accounts` in maintain. MongoDB must be available. Missing accounts are created with separate random passwords printed once in your terminal; existing passwords are preserved. The example IDs work only after this command creates them on your database.

| Account ID | Access |
| --- | --- |
| admin@ev-platform.test | Owner CRM, users list, administration, operational changes, Sheets retries |
| manager@ev-platform.test | CRM/analytics, bookings, leads, follow-up and message sync retries; no admin user list or lead archive |
| client@ev-platform.test | Customer account, EV tools and booking entry points; no dealership CRM or Sheets records |

Trusted existing `viewer` staff retain read access; they cannot mutate records. Public signup always creates `user` even if a client submits an admin/manager role. Inactive accounts cannot log in. Never put the printed passwords in Git or customer documentation. Replace test accounts with named business staff before handover; the customer dashboard currently provides account/tools links, not an authenticated personal booking-history page.

## Google Sheets connection

Use your own Google service account JSON, stored outside tracked source (for example `.credentials/google-service-account.json`). Enable the Sheets API and share your target spreadsheet with that service account as Editor. In the existing `backend/.env` set:

```dotenv
BOOKING_SHEET_ID=your_spreadsheet_id
GOOGLE_SERVICE_ACCOUNT_FILE=.credentials/google-service-account.json
BOOKING_SHEET_TAB=Bookings
CHAT_SHEET_TAB=ChatMessages
RAG_SERVICE_URL=http://127.0.0.1:8000
```

The credentials path resolves relative to the project root when using `npm start`. Create a dedicated empty `Bookings` tab as expected by the existing writer. The message writer creates `ChatMessages` if missing and refuses unrelated nonempty headers. Existing env files are never replaced by the updater. `npm run check:sheets` confirms read access only. Send a synthetic chat and test booking, then check the actual worksheet rows and synced counts in the staff dashboard to confirm delivery. Failed records remain in MongoDB for retry. Chat storage has no retention policy yet; agree and implement one before onboarding customer data.

For the optional Python service install `npm run setup:rag`, ingest your reference documents with `npm run rag:ingest`, then run `npm run rag:start` in a second terminal. Configuration alone is not proof that Chroma or the model is ready.

## Windows terminal workflow

After applying the reviewed single-file updater, use this in the project root:

```powershell
cd "D:\EV-AI-Business-Automation-Platform"
npm run maintain -- --accounts --publish --start
```

The publishing step requires Git authentication and write access to the named GitHub repository. It creates an `updates/ev-<timestamp>` branch and prints its URL; it does not merge into main. The script excludes env files (including locally edited examples), service accounts, builds, logs and dependency folders; it checks common credential shapes. Inspect your Git diff before publishing—pattern scanning cannot guarantee the absence of secrets. Unrelated staged files stop publication. A failed push can leave a local commit ready to retry. After a successful first push, rerunning the same command can push the same updates branch if no new source edits exist.

Missing MongoDB/provider settings are configuration work, not evidence of a successful live integration. The updater preserves the two reported local edits, `backend/.env.example` and `rag-service/rag_chain.py`, as well as every real env file. Other unknown source conflicts stop the update before any writes; no reset or force overwrite is used.

## Phone testing

`npm start` prints LAN mobile URLs. Keep laptop and phone on the same Wi-Fi, leave the server running, and allow Node on the private network if Windows asks. Use the printed address on the phone. The maintained build overrides old localhost API settings with same-origin `/api`. LAN HTTP supports UI/chat/booking tests; microphone calls require an HTTPS deployment or HTTPS tunnel. No public tunnel or full backend deployment is created by this update.

## Verification and release limits

Automated verification covers backend validation/auth/booking/payment contracts, real disposable MongoDB persistence/roles, RAG gateway fallback, message retry/deduplication, Sheets request contracts, UI components and the build. Cloud-browser QA used synthetic data at 320/360/390/768/1366 widths plus 768×320 landscape: support controls/panels stayed in the viewport, voice-to-chat no longer crashed, chat persisted to the outbox, staff sync showed the queued record, manager navigation and client separation worked. These are browser viewport checks, not physical Android/iPhone testing or sustained load results.

Live ElevenLabs calls, the user's modified Python chain, real Google writes, WhatsApp Business inbound messages, email/n8n delivery, payment settlement and production hosting were not verified with credentials. The wa.me link opens WhatsApp; it does not capture WhatsApp conversations. The voice panel displays provider transcripts but does not archive them; signed voice bookings use the booking queue. Those gaps must be configured/implemented and accepted before selling them as included functionality.

The app remains a single-dealership MVP. Tenant isolation, enforced paid-plan entitlements/quotas, automated contact verification, booking resource capacity, notification outboxes, monitoring/alerts, backup restore drills, data retention/deletion and external security/load testing remain release work. Do not describe this review as production certification.
