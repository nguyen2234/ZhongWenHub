import contextlib
import io
import json
import sys
import unittest
from unittest.mock import patch

import import_hsk20_vocab_grammar as importer


class LegacyImporterSafetyTests(unittest.TestCase):
    def test_execute_is_blocked_before_any_audit_or_connection(self):
        output = io.StringIO()
        with patch.object(sys, "argv", ["importer", "--execute"]), \
             patch.object(importer, "audit_sources", side_effect=AssertionError("Unexpected access")), \
             contextlib.redirect_stderr(output):
            self.assertEqual(1, importer.main())
        self.assertIn("Write blocked", output.getvalue())

    def test_default_preview_reports_actual_local_counts(self):
        output = io.StringIO()
        with patch.object(sys, "argv", ["importer", "--json"]), contextlib.redirect_stdout(output):
            self.assertEqual(0, importer.main())
        report = json.loads(output.getvalue())
        self.assertEqual(1200, sum(level["vocabulary"] for level in report["levels"].values()))
        self.assertEqual(311, sum(level["grammar"] for level in report["levels"].values()))
        self.assertEqual([], report["errors"])


if __name__ == "__main__":
    unittest.main()
