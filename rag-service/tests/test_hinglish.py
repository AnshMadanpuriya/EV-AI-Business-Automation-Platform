"""Shared customer examples, tested without LangChain, credentials or network."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ev_catalog import reference_knowledge, reference_answer
from ev_conversation import budget_from

FIXTURE = json.loads((Path(__file__).resolve().parents[2] / 'tests/fixtures/hinglish-buying.json').read_text(encoding='utf-8'))

class HinglishTests(unittest.TestCase):
    def test_shared_customer_examples(self):
        with patch('ev_catalog.urlopen', side_effect=AssertionError('No network')) as network:
            for row in FIXTURE['cases']:
                with self.subTest(q=row['q']):
                    k = reference_knowledge(row['q'])
                    self.assertEqual(k['intent']['kind'], 'recommendation')
                    self.assertEqual(k['intent']['category'], row['category'])
                    self.assertEqual(k['intent']['budget_inr'], row['budget'])
                    self.assertEqual(bool(k['needs_clarification']), row['clarify'])
                    self.assertIn(row['contains'], reference_answer(row['q'], k))
                    self.assertTrue(all(row['budget'] is None or not v.get('price_reference') or v['price_reference']['amount_inr'] <= row['budget'] for v in k['vehicles']))
            network.assert_not_called()

    def test_short_answers_keep_budget_and_category(self):
        history = []
        for q, budget, category in [('mujhe acchi budget me E vehicle leni hai', None, None), ('scooty chahiye', None, 'two_wheeler'), ('mera budget ek lakh hai', 100000, 'two_wheeler')]:
            k = reference_knowledge(q, history)
            self.assertEqual(k['intent']['category'], category)
            self.assertEqual(k['intent']['budget_inr'], budget)
            history.extend([{'role':'user','content':q}, {'role':'assistant','content':reference_answer(q,k)}])
        self.assertIn('TVS Orbiter', history[-1]['content'])
        other = reference_knowledge('mujhe accha laptop lena hai', history)
        self.assertNotEqual(other.get('intent', {}).get('kind'), 'recommendation')

    def test_money_is_not_a_model_number_or_specification(self):
        for text, amount in FIXTURE['amounts'].items():
            self.assertEqual(budget_from(text), amount, text)
        for text in FIXTURE['not_amounts']:
            self.assertIsNone(budget_from(text), text)
