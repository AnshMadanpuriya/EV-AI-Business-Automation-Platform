# Compact assistant and original services — 28 November 2026

The previous update stretched chat and voice panels across short/zoomed laptop viewports, removed the original public ElevenLabs agent ID, and removed the default local Python RAG URL while bypassing Python for catalogue fast answers.

Chat now stays capped at 360 CSS pixels wide and 460px high on normal desktops; voice is capped at 360x300. Mobile chat/voice height caps are 400/280. Short screens and keyboards retain the width cap and use smaller panels above a horizontal 48px dock. Internal content scrolls.

The original public agent agent_6701knpzdtj4fjy85jkrc0kbqye9 is restored. Its public widget configuration returned HTTP 200 during verification. REACT_APP_ELEVENLABS_AGENT_ID overrides it; REACT_APP_VOICE_ENABLED=false disables voice. This configuration check does not establish microphone/audio or an actual call.

Development defaults to http://127.0.0.1:8000, including blank optional URL settings. RAG_ENABLED=false disables Python. Production requires explicitly configured URLs. Node tries Python first for normal questions, including charging and model lists, and persists answers through the existing history/Sheets pipeline. catalogOnly=true explicitly requests the local fallback. /api/assistant/status checks actual Python health; the header reports when Python is offline.

npm start reuses a running local Python service or starts uvicorn through an installed active/root/rag-service .venv or available Python. Packages are not installed automatically. Remote URLs do not spawn a local process; production autostart is off by default. RAG_AUTOSTART=false opts out. Missing dependencies produce terminal instructions while the website/local fallback stay available. User env files, rag_chain.py, accounts and database records are preserved.

Before the execution environment became unavailable: 79 backend, 17 frontend, 14 real disposable MongoDB integration and 5 workflow/startup tests plus the production build passed. Thirteen static CSS cascade regression cases were subsequently checked against the actual stylesheet in a fallback JavaScript runtime; the old CSS failed those checks. CommonJS syntax and package JSON were checked again. The fresh browser attempt was blocked by browser policy, so this fix has no fresh rendered-browser pass. Live voice calls and the user's private Python service require local acceptance.

The single-file updater targets the reviewed v3 contents (4c34aaf). It backs up code and refuses unknown source conflicts. It runs current checks/builds locally before starting the application.
