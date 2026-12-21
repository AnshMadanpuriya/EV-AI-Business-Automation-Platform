# Deploy EV Motion Labs on Render (free)

Use the existing Dockerfile and the root `render.yaml`; no paid Render database or persistent disk is provisioned. Node serves the built React UI and API, Python runs on loopback port 8000. The same HTTPS origin is used for browser API calls and microphone permission.

## First deployment

1. Sign in to https://dashboard.render.com/ with your GitHub account.
2. New > Blueprint, select AnshMadanpuriya/EV-AI-Business-Automation-Platform, choose the branch `updates/ev-support-sync-20261128`, and root Blueprint Path `render.yaml`. Prefer repository-specific GitHub App access.
3. Confirm the service is Free and region Singapore. Do not select a paid compute, paid database, or disk.
4. Enter the real `MONGODB_URI` securely in Render, using a dedicated Atlas database user with readWrite access only to the intended EV database. Keep existing database records and credentials private; do not create a new empty database with the same name accidentally. Render generates the JWT signing secret for its own deployment. Existing local JWTs will not transfer.
5. Deploy Blueprint. From the service page, open Connect > Outbound, copy its documented shared egress CIDR ranges into the Atlas project's IP access list (do not open 0.0.0.0/0). Use a strong unique password and existing TLS connection string. Render may initially show a database health check failure until the Atlas ranges are configured; retry the deployment after that.
6. The service's generated onrender.com address is the public link. Wait for successful deploy status and check /api/ready and /api/assistant/status. Don't share the link as a completed deployment until the landing page, login, booking and provider integrations are verified.

## Provider settings

Set existing credentials in Render > Environment, never source control, frontend env, chat, or build logs:

- MISTRAL_API_KEY and optional MISTRAL_CHAT_MODEL (generative chat; without the key the source-backed catalog remains available).
- Existing charging directory/provider keys used by the repository, if configured locally.
- BOOKING_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_JSON (service-account JSON, not a local Windows path), and existing tab names.
- N8N_AUTOMATION_WEBHOOK_URL, N8N_BOOKING_WEBHOOK_URL, N8N_LEAD_WEBHOOK_URL and N8N_WEBHOOK_SECRET as appropriate. n8n must itself have a public HTTPS endpoint.
- ELEVENLABS_BOOKING_SECRET only if the server-webhook voice integration is used. Use the already configured public agent ID and run the one-time client booking tool setup documented in docs/VOICE_BOOKING_2026-12-09.md. ELEVENLABS_API_KEY is for that setup; never put it into frontend variables.
- Only when bootstrapping an empty database: EV_OWNER_EMAIL, EV_OWNER_PASSWORD (12+ chars) and EV_OWNER_NAME. Existing admin and customer accounts are retained.

If custom RAG files or a local vector index have not been published, they are not magically transferred by deploying this repository. Free Render disk is ephemeral. Confirm catalog, model and retrieval capabilities in the live service before selling; choose durable vector storage or regenerate an index under the data provider's quota if needed.

## Smoke and regression checks

After deploy, run /api/ready and /api/assistant/status, inspect browser on desktop and mobile, test EV explorer/compare, Hinglish chat, charging map, calculator, account permission boundaries, website and voice booking (with a designated test record), and confirm the expected Sheets/n8n events using test targets, not real customer messaging. Inspect Render logs and memory; the Free service has 512 MB RAM, can sleep after 15 idle minutes, and provider/API limits are separate. Do not promise uninterrupted uptime or claim the Docker image was built until Render reports a successful build and real requests are verified.

Official references: https://render.com/docs/free ; https://render.com/docs/outbound-ip-addresses ; https://render.com/docs/configure-environment-variables .
