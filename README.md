# EV Business Automation Platform

Single-dealership EV enquiry, lead and test-drive management MVP. React 18/Vite frontend, Node/Express API and MongoDB. Optional Mistral/RAG, n8n and Razorpay integrations need separate provider configuration and acceptance testing.

## Start on Windows, macOS or Linux

Use Node.js **22.12 or newer** and MongoDB locally or Atlas.

```sh
npm run setup:node
npm run setup
```

Set `MONGODB_URI` in `backend/.env` if using Atlas. Existing env files are preserved. Create the first owner from the terminal, never through public signup:

```sh
npm run owner:create
npm run build
npm start
```

Open `http://localhost:5000`. `npm start` also reuses or starts the local Python RAG service when its existing Python environment is ready; it preserves your Python chain and env files. For development, `npm run dev` starts Vite on port 3000 and the API on port 5000. Public registration creates customer accounts (`user`), never staff/admin; set `ALLOW_PUBLIC_REGISTRATION=false` to close signup. Customer accounts cannot read dealership CRM data. Owner creation never overwrites an existing owner.

## Phone testing

The API uses `/api` on the same origin by default. On the same Wi-Fi, open `http://YOUR_LAPTOP_LAN_IP:5000` from the phone after `npm run build` and `npm start`. Use the mobile URL printed by the supplied update installer. Avoid a frontend `REACT_APP_API_URL=http://localhost:5000/api` for mobile/hosted builds: on a phone, localhost points to the phone. Leave it blank when Node serves both UI and API.

The separately hosted private UI preview is for layout/calculator testing. Its database, sign-in and provider features are unavailable until a backend is connected; it is not a full production deployment.

## Checks

```sh
npm test                 # Node unit and offline HTTP tests; no database needed
npm run test:integration  # Disposable MongoDB 7.0.24; downloaded once, no real data
npm run test:e2e          # Browser scenarios against an isolated backend/database
npm run doctor           # Real configuration/database/index readiness; no secrets printed
node scripts/validate-source.cjs
python -m unittest discover -s rag-service/tests
```

Install the Playwright browser once with `npx playwright install chromium`. The review workflow runs the isolated browser suite and uploads screenshots/results for each published revision. See [the showroom readiness review](docs/SHOWROOM_READINESS_REVIEW_2026-12-03.md) and the matching GitHub Actions run for module coverage and remaining live-provider acceptance checks. Browser viewport tests do not establish physical iPhone/Android performance or delivery to a real notification provider. Python API/Windows UTF-8 contract tests stub the model provider; they do not certify live retrieval quality. `npm run verify` runs source, backend/frontend, isolated MongoDB integration, workflow checks and build. Playwright and Python tests also run in the review workflow.

## Structure

- `frontend/src/pages/LandingPage.jsx`: active landing page; `Landing/EvFeatures.jsx` and `Landing/BookingForm.jsx`: EV tools and booking dialog.
- `frontend/src/pages/DashboardPage.jsx` and `components/Dashboard/`: staff screens.
- `backend/server.js`: the single API entry point. Models, validation and services are shared here.
- `rag-service/`: optional Python assistant and reference documents.
- `n8n-samples/`: workflow starters, not proof of successful email/WhatsApp delivery.
- `scripts/`: setup, owner provisioning, diagnostics and syntax checks.
- `tests/`: isolated integration, browser and benchmark scenarios.

Customer dashboards, EV catalogue and authenticated voice/Sheets booking features are retained. Software subscriptions are outside the showroom customer journey. Public submissions create separate intakes rather than replacing staff-managed contacts based on an unverified email or phone; staff can review and merge records. Reviewed updaters preserve local env files and the user-owned Python RAG chain.

The old nested `tata-motors-ev/`, unused MVC auth routes and unused frontend components were retired so there is one supported application path.

## Deployment

Build the frontend and run `node backend/server.js`. Node serves the built SPA and API together, including deep links. Set a unique `JWT_SECRET` of at least 32 characters, `NODE_ENV=production`, `MONGODB_URI`, and your HTTPS origin in `FRONTEND_URLS`. Set `TRUST_PROXY_HOPS` only to the actual number of trusted reverse proxies. Set `RAG_SERVICE_URL` in backend/.env for a separately hosted Python assistant. Browser chat uses the Node gateway; Python does not need direct browser access.

`/api/health` is liveness/configuration information. `/api/ready` returns 503 until MongoDB and required model indexes are ready. Existing duplicate bookings can block the unique index; resolve them through a reviewed migration rather than deleting customer records. SIGTERM/SIGINT stop the HTTP server and database connection gracefully.

Do not enable live paid subscriptions before provider sandbox acceptance, entitlement/quota enforcement and reconciliation are complete. This code has one shared dealership dataset; use a dedicated instance/database per dealership until tenant isolation is implemented. See `docs/REVIEW_2026-11-28.md` for evidence and remaining release blockers.

## Support, Sheets and terminal updates

See [SUPPORT_AND_SYNC.md](docs/SUPPORT_AND_SYNC.md) for account IDs, Google Sheets setup, verified behavior and live-provider acceptance limits. After the reviewed update is installed:

```sh
npm run maintain -- --accounts --publish --start
```

This installs locked dependencies, preserves env files, runs checks, builds a same-origin frontend, creates missing local accounts, publishes eligible changed source to a new GitHub branch using your existing Git authentication, and starts the application. It stops on test/auth/conflict failures. It never force-pushes. Omit `--publish` to run without GitHub.

See [compact assistant hotfix](docs/COMPACT_ASSISTANT_HOTFIX.md) for the latest panel and RAG compatibility changes.

### Hosted deployment (one container)

Use the root `Dockerfile` and `railway.toml`. The container runs Node on the platform's `PORT` and Python on loopback port 8000; clients use the same HTTPS origin, never localhost. `/api/ready` verifies MongoDB and indexes, `/api/assistant/status` reports Python availability. The development `npm start` command is unchanged.

Required hosting variables: `MONGODB_URI` (private persistent MongoDB or restricted Atlas user), a random `JWT_SECRET` (32+ characters), and `NODE_ENV=production`. Optional first-owner creation: `EV_OWNER_EMAIL`, `EV_OWNER_PASSWORD` (strong, 12+ characters), `EV_OWNER_NAME`; existing accounts are never overwritten. Set frontend/API origins to the deployed HTTPS address. Keep all credentials in hosting variables, never the Git repository. For Google Sheets use `BOOKING_SHEET_ID` and `GOOGLE_SERVICE_ACCOUNT_JSON` (full service-account JSON); the container creates a restricted temporary credentials file. `MISTRAL_API_KEY` enables model answers; a persistent vector index or explicit ingestion is needed for vector retrieval. `ELEVENLABS_API_KEY` is required for the one-time local agent tool setup, not for the public agent ID. Add your external n8n webhook URLs/signature and charging provider credentials as appropriate. Free hosting sleeps or stops at resource limits; AI/voice/API quota and availability are separate. Do not expose MongoDB or Python to the public internet.


For the ₹0 Render + MongoDB Atlas deployment option, see [Render deployment guide](docs/RENDER_FREE_DEPLOYMENT.md) and the root `render.yaml` Blueprint. Use the current update branch, not the older main branch.
