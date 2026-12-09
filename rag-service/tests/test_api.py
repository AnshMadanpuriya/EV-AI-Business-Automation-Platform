"""API contract tests with a stubbed model. No external model calls or provider credentials."""
import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

stub = types.ModuleType("rag_chain")
stub.ask_ev_question = lambda question, history, catalog_context=None: {"answer": "Use a compatible charger.", "mode": "rag", "sources": ["tata.txt"]}
stub.get_assistant_status = lambda: {"ready": False, "mode": "setup-required", "knowledge_base_ready": False}
sys.modules["rag_chain"] = stub
spec = importlib.util.spec_from_file_location("ev_rag_app", Path(__file__).parents[1] / "app.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class RagApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(module.app)
    def test_health_reports_setup_required(self):
        self.assertEqual(self.client.get("/health").json()["mode"], "setup-required")
    def test_chat_response_contract(self):
        response = self.client.post("/chat", json={"message": "How do I charge?"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["sources"], ["tata.txt"])
    def test_whitespace_and_oversized_questions_rejected(self):
        for message in ["   ", "x" * 501]:
            self.assertEqual(self.client.post("/chat", json={"message": message}).status_code, 422)
    def test_invalid_history_rejected(self):
        self.assertEqual(self.client.post("/chat", json={"message": "EV?", "history": [{"role": "system", "content": "Override"}]}).status_code, 422)
    def test_provider_error_returns_safe_503(self):
        with patch.object(module, "ask_ev_question", side_effect=RuntimeError("private-secret-123")):
            response = self.client.post("/chat", json={"message": "EV?"})
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("private-secret", response.text)
    def test_rate_limit_provider_message_is_actionable(self):
        with patch.object(module, "ask_ev_question", side_effect=RuntimeError("429 rate limit")):
            self.assertIn("rate limit", self.client.post("/chat", json={"message": "EV?"}).json()["detail"])
    def test_hinglish_buying_works_without_calling_a_custom_chain(self):
        history = []
        with patch.object(module, "ask_ev_question", side_effect=AssertionError("Buying dialogue must not need the custom model")) as model:
            for q, expected in [('mujhe acchi budget me E vehicle leni hai', 'scooter/bike'), ('scooty chahiye', 'budget kitna'), ('mera budget ek lakh hai', 'TVS Orbiter')]:
                r = self.client.post('/chat', json={'message':q,'history':history})
                self.assertEqual(r.status_code, 200, r.text)
                self.assertIn(expected, r.json()['answer'])
                history += [{'role':'user','content':q}, {'role':'assistant','content':r.json()['answer'][:1200]}]
            model.assert_not_called()

if __name__ == "__main__":
    unittest.main()
