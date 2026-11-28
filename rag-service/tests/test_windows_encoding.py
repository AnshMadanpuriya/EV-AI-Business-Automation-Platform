"""Exercise catalogue imports with Windows cp1252 as the default text decoder."""
import ast
import importlib
import json
from pathlib import Path
import subprocess
import sys
import unittest

RAG = Path(__file__).resolve().parents[1]

class WindowsEncodingTests(unittest.TestCase):
    def test_catalogue_imports_when_unspecified_file_encoding_is_cp1252(self):
        code = r'''
import importlib
from pathlib import Path
from unittest.mock import patch
read_text = Path.read_text
def windows_read_text(self, encoding=None, errors=None, **kwargs):
    return read_text(self, encoding=encoding or 'cp1252', errors=errors, **kwargs)
with patch.object(Path, 'read_text', windows_read_text):
    # Demonstrate the exact Windows decoding failure before checking the fix.
    try:
        Path('../shared/ev-advice.json').read_text()
    except UnicodeDecodeError:
        pass
    else:
        raise AssertionError('Fixture did not reproduce the Windows decoding error')
    for name in ['ev_conversation', 'ev_advice', 'ev_catalog', 'catalog_documents']:
        importlib.import_module(name)
print('Windows cp1252 catalogue imports passed')
'''
        result = subprocess.run([sys.executable, '-X', 'utf8', '-c', code], cwd=RAG, capture_output=True, text=True, encoding='utf-8', timeout=20)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('cp1252 catalogue imports passed', result.stdout)

    def test_every_explicit_path_text_read_in_rag_source_declares_encoding(self):
        for path in RAG.glob('*.py'):
            if path.name == 'rag_chain.py':
                continue  # User-owned local edits are preserved; startup enables UTF-8 mode.
            tree = ast.parse(path.read_text(encoding='utf-8'), filename=str(path))
            for node in ast.walk(tree):
                if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == 'read_text':
                    self.assertTrue(node.args or any(keyword.arg == 'encoding' for keyword in node.keywords), f'{path.name}:{node.lineno} omits file encoding')

if __name__ == '__main__':
    unittest.main()
