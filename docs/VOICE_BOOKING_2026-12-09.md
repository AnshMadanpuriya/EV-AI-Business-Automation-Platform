# ElevenLabs website test-drive booking

The supplied ElevenLabs Tools screenshot shows **No tools found / This agent has no attached tools yet**. The assistant could collect details and talk about submission but had no attached booking action. Its generic “temporary system issue” did not establish a backend error. The app also previously registered no client booking handler. The backend already supported authenticated server webhook bookings and stored `source=elevenlabs`, but the dashboard did not offer a voice-source filter.

## Website flow

The website registers `book_test_drive_website` and the older client name `book_test_drive`. After the customer approves the read-back and storage consent, the client gets a short-lived, intake-only capability from `POST /api/voice/session`, then submits to the current site's `POST /api/voice/website-bookings`. There is no hardcoded Cloudflare URL or master ElevenLabs key in the browser. The same flow works behind the development proxy, on localhost and through an HTTPS tunnel. Microphone startup, voice, model and original agent ID remain unchanged.

All booking writes and validation run on the backend. These are anonymous **pending requests**, equivalent to the existing public website form: a capability is not proof of customer identity or of a verified ElevenLabs conversation. The server records `voiceTransport=website-sdk` separately from authenticated `server-webhook`; browser conversation IDs are unverified correlation only. A client tool is never authority for payment, identity, permission or appointment confirmation. Staff dashboard rows come from the database, not a tool's browser-reported receipt.

Name, real email, Indian phone, EV model, future India date, allowed time slot, city, PIN, visit preference and explicit consent are validated. Home visits require the address. One capability identifies one booking; identical retries reuse its reference, including concurrent requests or a lost response. Changed details cannot silently replace a saved request. A bounded network retry uses the same payload/capability. Once persistence succeeds, notification bookkeeping failure cannot turn that saved request into a generic booking failure.

The voice panel shows the actual returned reference and pending status. Staff Bookings has **All channels / ElevenLabs voice / Website form**, source badges and existing lifecycle actions. It refreshes on focus, a same-tab saved-booking event and every 15 seconds while visible, without replacing cards with loading skeletons on background refresh. Manager/staff permissions remain in force; customers cannot list other bookings. Existing booking/Sheet sync queues remain shared.

## One-time ElevenLabs attachment

Website source changes alone cannot attach a private account's agent tool. Choose either route below. The tool must be attached and, if the ElevenLabs UI requires it, published before testing a new call.

### Automatic from the project terminal

Keep an ElevenLabs API key **only locally** in `backend/.env` as `ELEVENLABS_API_KEY=...`, with permission to read/edit the selected agent and create/read tools. Never paste the key into chat or any `REACT_APP_` variable. Use the same `REACT_APP_ELEVENLABS_AGENT_ID` as the website. The original public agent is the fallback; the key must own or have edit access to it. An optional `ELEVENLABS_BRANCH_ID` scopes a specific agent branch.

```
npm run voice:setup -- --check
npm run voice:setup
```

The first is read-only. Setup saves a private local agent snapshot in `.ev-agent-backups/`, adds a versioned prompt section and attaches the new client tool while preserving existing tool IDs, unrelated prompt/knowledge settings and voice/model configuration. It reads back the attachment to verify it. It does not delete or change shared legacy tools, start a paid conversation, or certify model behavior. A different existing schema is refused for manual review. Backups are ignored by Git and no key is printed. If ElevenLabs shows an unpublished change, use Publish in that agent's UI; end any old call and begin a new website call.

### Manual in the ElevenLabs dashboard

1. Agent → Tools → Add tool → Client. Use the exact definition in `docs/elevenlabs-website-booking.tool.json` (name `book_test_drive_website`, **Wait for response enabled**, 40-second response timeout, all parameters including nested consent).
2. Append `docs/ELEVENLABS_WEBSITE_BOOKING_PROMPT.md` to the existing instructions. Add dynamic-variable defaults `ev_channel=other`, `ev_today_india=` and `ev_booking_time_zone=Asia/Kolkata`; the website supplies its current values.
3. Save/Publish if required. Test on the website, where the handler exists; ElevenLabs' standalone preview does not contain the website client handler.

## Verification and limits

Tests cover real isolated MongoDB persistence, simultaneous same-key retries, lost-response retries, consent/date/slot validation, notification failures after save, source filters and denied customer access. Component tests execute the mocked SDK's tool callback through the HTTP client and assert the visible server receipt. Browser checks at 390px and 1366px create a voice-channel request through the real test backend and inspect the manager dashboard. These checks do not use live microphones or paid model calls.

Deployment acceptance still requires attaching the private agent tool and making a real customer-approved test call. Confirm the returned reference in Dashboard → Bookings → ElevenLabs voice; pending is correct until staff confirms. A queued Sheet status is not evidence of delivery to Google Sheets, WhatsApp or email. Do not report a fully working live agent before this acceptance check.

## Driver security update

The release audit on 9 December found GHSA-qmhq-mh7j-xr7c in the previous MongoDB driver. Backend dependencies now pin Mongoose 9.13.3 with a patched driver (lockfile: MongoDB driver 7.9.1; advisory fix starts at 7.8.0). User/password and booking save hooks use promise-compatible middleware; account login and booking/Sheet lifecycle integration are rechecked. The installer installs the changed backend lockfile before testing. Existing database records and password hashes are not migrated or reset. Reference: https://github.com/advisories/GHSA-qmhq-mh7j-xr7c and https://mongoosejs.com/docs/migrating_to_9.html .
