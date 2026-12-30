"""Only explicitly reviewed, unchanged, unexpired sources enter production RAG."""
import hashlib
import json
from datetime import date
from pathlib import Path

BASE = Path(__file__).resolve().parent
def verified_sources(today=None):
    today = today or date.today()
    manifest = json.loads((BASE / "knowledge_manifest.json").read_text(encoding="utf-8"))
    result = {}
    for item in manifest:
        name = item["file"]
        if Path(name).name != name or not item["source_url"].startswith("https://"):
            continue
        path = BASE / "data" / name
        if not path.is_file() or not date.fromisoformat(item["reviewed_on"]) <= today <= date.fromisoformat(item["review_by"]):
            continue
        if hashlib.sha256(path.read_bytes()).hexdigest() != item["sha256"]:
            continue
        result[name] = item
    return result

if __name__ == "__main__":
    sources = verified_sources()
    print("Approved, current sources:", ", ".join(sorted(sources)) or "none")
    if not sources:
        raise SystemExit(1)
