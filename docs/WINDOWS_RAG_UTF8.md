# Windows Python RAG UTF-8 fix

The reported crash occurs before the Python API starts: Windows Python 3.13 uses cp1252 for Path.read_text() when no encoding is provided, but the shared EV JSON contains UTF-8 text. Both ev_conversation.py and the fast-answer JSON loader in ev_catalog.py omitted their encoding.

The JSON reads now explicitly use UTF-8. The two domain-test JSON reads do the same. Automatic Python startup and the manual rag:start/rag:ingest commands enable Python UTF-8 mode with -X utf8, and the managed child receives PYTHONUTF8=1. This also covers default text reads in the user's preserved rag_chain.py. No env, account, database or private Python-chain content is replaced.

Verification: two Python regression checks passed, including a reproduction of the exact cp1252 decoding failure followed by successful catalogue imports under simulated Windows defaults; all 22 Python EV domain tests passed; both startup tests passed with assertions on UTF-8 arguments/environment; source/JSON validation passed. This simulates Windows decoding rather than executing on a physical Windows machine. It does not verify live Mistral credentials or Chroma readiness.

The small fix-windows-utf8.cjs updater targets the compact-fix revision 38c5833, backs up source, refuses unknown edits and reruns the encoding/domain/startup checks before starting. It does not install dependencies or rebuild the frontend.

Temporary current-terminal workaround after Ctrl+C: set $env:PYTHONUTF8="1", then npm start. Persistent source changes are in this branch.
