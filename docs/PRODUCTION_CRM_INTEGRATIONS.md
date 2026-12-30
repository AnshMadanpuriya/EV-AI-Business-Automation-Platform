# Production CRM and AI integration upgrade

This branch targets the active root `backend/`, `frontend/`, `rag-service/` and `n8n-samples/`. The older nested `tata-motors-ev/` snapshot is not a second deployment target.

## What changed

- Website contact form now checks a real backend response instead of treating an opaque Google Sheets request as a success. New enquiries, bookings, manual manager entry, opted-in chatbot/voice details, and inbound WhatsApp texts feed the existing MongoDB CRM.
- Managers have source filters, lead notes/consent editing, activity history, scheduling, a refresh button, channel-specific follow-up state and manual reconciliation. Staff owners can create agents or viewers. No third-party CRM subscription is required.
- Node owns conversation identity and MongoDB history. Browser chat calls Node only; Node asks the Python RAG service, then Mistral, then the historical local fallback. Voice tools can access the same browser session using a purpose-bound, expiring token. The last 200 stored messages are retained, last eight supplied as model history. No customer-supplied session ID is trusted.
- Follow-up scheduling is persisted in MongoDB. A worker runs every five seconds, claims due email or WhatsApp jobs atomically, rechecks consent and paused/closed status, and records provider outcomes. A call is a manual reminder, not an automated phone call.
- One in-flight follow-up per lead. Unknown results block retries until reconciled. Each state change is added to lead activities. The latest follow-up has its own correlation ID. Older provider callbacks are ignored after a new follow-up replaces it.
- Dealership filters cover manager leads, enquiries, bookings, chat inbox, analytics and staff. Tenant identity comes from the stored authenticated user, never request body. Existing records lacking dealershipId belong only to the original `default` dealership; legacy nested controllers are not mounted by the root server.
- Source manifest requires reviewed, unexpired, unchanged document contents. Unreviewed legacy files remain for manual review, but are excluded from new indexing. No volatile price or stock is asserted as live.

## Run the application

From root, install Node dependencies and Python requirements, then copy environment examples to local .env files (never commit real keys).

```bash
npm run setup:node
npm run setup:rag
npm run dev:all
npm test
npm --prefix frontend run build
```

Use a local or dedicated test MongoDB. For the opt-in database integration test, set `TEST_MONGO_URI` to a test MongoDB server. It creates a random database and drops only that database at the end:

```bash
cd backend
TEST_MONGO_URI=mongodb://127.0.0.1:27017 node --test test/production-mongo.test.js
```

The production bootstrap requires a long `OWNER_BOOTSTRAP_SECRET` via `X-TataEV-Bootstrap-Secret` on the very first registration. Create the owner privately, then remove the bootstrap secret. Keep public registration off unless deliberately enabling isolated dealer signups. Never put this secret in the frontend.

## n8n Gmail follow-ups

1. Import **n8n-samples/lead-followup-gmail-workflow.json** into your n8n instance. It starts inactive.
2. On the webhook, configure a Header Auth credential with header `X-TataEV-Followup-Secret` and a random secret (at least 24 characters). Use that same value for backend `N8N_FOLLOWUP_SECRET`.
3. Connect a Gmail OAuth2 credential to the Gmail node, activate, copy the production webhook URL into `N8N_FOLLOWUP_WEBHOOK_URL`. Use a secure HTTPS connection (localhost is fine for development).
4. Start the backend, add a test lead with an email address you own and explicit email consent. Schedule an email in Leads. Refresh the dashboard after the worker runs.
5. Gmail's returned message ID records **sent**, not inbox delivery/read. If n8n does not return a matching event ID and provider ID, the worker records **unknown**, not a false success. Review the n8n run or mailbox before resolving or resending.
6. For a delivery-capable email provider, connect its verified delivery/bounce webhook to a workflow that sends `{eventId, providerId, status:"delivered"|"failed"}` to `POST /api/integrations/email/receipt` using the same secret header. Never fabricate delivery events. Gmail itself does not provide a general inbox-delivery callback. The workflow does not enable this automatically.

Earlier sample gateway and booking workflows now require a header-auth credential `X-TataEV-Webhook-Secret` with the value in `N8N_WEBHOOK_SECRET`. Reconfigure imported flows before activating. Existing legacy booking automation status "delivered" refers to webhook acceptance only; it is not a delivery receipt. The booking notification sample is specifically for booking.created, not all booking lifecycle events.

## Meta WhatsApp Cloud API

Set the public dealership number in `REACT_APP_WHATSAPP_NUMBER` (country code, digits only). Configure backend `WA_GRAPH_VERSION`, `WA_PHONE_NUMBER_ID`, `WA_ACCESS_TOKEN`, `WA_TEMPLATE_NAME`, `WA_TEMPLATE_LANGUAGE`, `WA_APP_SECRET` and `WA_VERIFY_TOKEN` (at least 24 characters). Choose the current Graph API version supported by your Meta app; the template must be approved and have no required variables. The website button remains a convenient click-to-chat link, while the backend handles actual provider messaging.

Subscribe your Meta app to the WhatsApp messages webhook at `/api/integrations/whatsapp/webhook`. The GET verifies the subscription; POST verifies the exact raw request HMAC and phone-number ID. Inbound Indian customer text messages create leads and populate a WhatsApp conversation, without granting marketing consent. Optional deterministic replies, only in a recent customer-initiated conversation, are off until `WA_INBOUND_AUTO_REPLY=true`. Inbound provider IDs are uniquely indexed; replayed webhooks do not send a second reply. Unknown inbound processing requires staff reconciliation; do not silently auto-retry a possibly sent message. Outbound automated follow-up requires explicit consent and uses the approved template. Real provider callbacks update sent/delivered/read/failed states. Test with your Meta test recipient and your own consent before any public deployment.

## ElevenLabs server tools

Set `REACT_APP_ELEVENLABS_AGENT_ID` and `ELEVENLABS_TOOL_SECRET` (24+ random characters). The existing widget now passes a signed `session_token` dynamic variable, scoped to the browser tab's conversation and expiring after 12 hours. Enable the following server-side webhook tools in the ElevenLabs dashboard; authenticate each request with the server-only header `X-TataEV-Voice-Secret`. Never place that secret inside widget config or model prompts.

| Tool | Request body | Behavior |
| --- | --- | --- |
| `POST /api/integrations/voice/turn` | `sessionToken` = dynamic variable, `message`, optional stable `turnId` | Ask about EVs via the same RAG/memory path; speak the returned response. |
| `POST /api/integrations/voice/lead` | `sessionToken`, confirmed=true, name, email/phone, optional city/vehicle/interest/budget/purchaseTimeline, explicit `consent.email` and `consent.whatsapp` booleans | Confirm contact request, do not claim a sale or booking. |
| `POST /api/integrations/voice/booking` | `sessionToken`, confirmed=true, validated booking fields from the website (name, email, phone, date, timeSlot, city, pincode, vehicle, type, privacy consent, drive preference/address if home) | Create a pending booking only after reading back details and getting confirmation; never promise availability. |

Configure `sessionToken` as a fixed mapping from the dynamic variable, not an LLM-generated identifier. Use a private/test agent before publishing, restrict overrides, and ensure every EV question invokes the turn tool. The tool stores its answer; it does not claim to be a verbatim recording of everything ElevenLabs says. Full call-transcript ingestion would require a separately authenticated post-call webhook and record-consent policy. Resetting the text chat starts a new shared browser session. Cross-device/customer identity linking requires verified contact authentication. Server tools must be actually added in the ElevenLabs dashboard; repository changes alone cannot activate them.

## Dealership data boundary and migration

- Back up the database. Existing records without dealershipId stay visible only to the default dealership. For a clean explicit migration, set missing dealershipId to "default" in users, leads, bookings, enquiries and chat sessions after validating that the database belonged to one dealership.
- Additional accounts created by public registration (when enabled) receive a new unique dealership ID. Admin-created agent/viewer accounts inherit the admin's ID. Their JWT is looked up against the persisted account on every protected route.
- Public storefront routing is deployment-configured with `PUBLIC_DEALERSHIP_ID`; a customer cannot select arbitrary tenant via a header, body or query. Run a deployment per dealership for provider routing or implement trusted server-side domain-to-dealership mapping and encrypted per-tenant credentials before multi-tenant hosting.
- Other tenants' CRM data is isolated on the same database but outbound providers refuse traffic for tenants other than the configured public dealership. Do not use a global provider credential to send other dealers' customer data.
- Public repeat submissions do not overwrite existing contact details or consent; managers reconcile existing records and conflicting email/phone matches. Concurrent duplicate submissions still need stronger unique canonical identity indexes and a reviewed deduplication migration before high-volume deployment.
- Legacy pending follow-ups without an event ID are not sent by the new worker. Review them manually; cancel/recreate after consent is verified.
- Existing bookings have a global idempotency-key index; preserve it until a reviewed tenant-aware migration. Same key across tenants cannot expose data but can collide.

## Verified EV knowledge

Run `python rag-service/knowledge.py` to check review expiry and hashes. Initial reviewed snapshots cite Ather's official 450 specifications and Tata's official model directory. The dates refer to the indexed manufacturer references inspected for this upgrade; they do not guarantee live pricing or current stock.

For another brand: review an official source, write your own concise factual summary, add filename/source URL/review date/review-by date/SHA-256 to knowledge_manifest.json, then stop the RAG service, back up Chroma and run `npm run rag:ingest`, restart. Ingestion stages the new index before replacing the previous one. Retrieval filters old/unreviewed vectors even if an old index is present. A source review is manual, not automatic web scraping; renew before expiry. Verify local static explorer data separately.

## Launch gates

- Connect real MongoDB test instance and run the opt-in integration test.
- Test Gmail OAuth2, Meta signed callbacks/template and ElevenLabs tool calls with your own test contacts. No live email/WhatsApp/call was sent by this change.
- Provider delivery needs a live event; Gmail does not prove delivery. Latest-follow-up snapshot plus activity history is not an immutable notification ledger.
- Production hardening remains: customer identity verification, concurrent lead deduplication, per-tenant provider credential provisioning/rotation, audit/retention policies, job reconciliation, load testing, data migration staging, and reviewing old workflow samples. The CRM does not scrape external contacts or send unsolicited marketing.
- No production deployment, database migration or merge is performed by this branch.
