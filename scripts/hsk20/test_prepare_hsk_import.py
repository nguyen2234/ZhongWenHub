import json
import subprocess
import sys
import unittest
from pathlib import Path

from prepare_hsk_import import ROOT, canonical_pinyin, prepare, prepare_exercises, prepare_grammar, prepare_vocabulary, summarize


class PrepareHskImportTests(unittest.TestCase):
    def test_checked_in_inputs_are_mapped_without_approval_or_writes(self):
        plan = prepare()
        summary = summarize(plan)
        self.assertEqual(0, summary["databaseWrites"])
        self.assertTrue(summary["databaseReconciliationRequired"])
        self.assertEqual([1200, 311, 60, 80], [len(group) for group in plan["groups"].values()])
        self.assertEqual(14, summary["groups"]["hsk20Vocabulary"]["issues"]["duplicate:canonical-vocabulary-key"])
        self.assertEqual(16, summary["groups"]["hsk20Vocabulary"]["issues"]["review:source-verification"])
        for group in plan["groups"].values():
            self.assertTrue(all(row["entity"]["status"] == "DRAFT" for row in group))
        for name in ("hsk30ExercisesLevel2", "hsk30ExercisesLevel3"):
            self.assertTrue(all(row["entity"]["humanAcademicReviewStatus"] == "PENDING_HUMAN_REVIEW"
                                for row in plan["groups"][name]))

    def test_duplicate_keys_are_flagged_without_silent_merging(self):
        a = {"level": 1, "hanzi": "字", "pinyin": "zì", "meaningVi": "chữ"}
        b = dict(a, pinyin="Zi\u0300", meaningVi="tự")
        self.assertEqual(canonical_pinyin(a["pinyin"]), canonical_pinyin(b["pinyin"]))
        rows = prepare_vocabulary([a, b])
        self.assertEqual(2, len(rows))
        self.assertTrue(all("duplicate:canonical-vocabulary-key" in row["issues"] for row in rows))
        self.assertEqual(rows[0]["entity"]["sourceEntryId"], rows[1]["entity"]["sourceEntryId"])

    def test_grammar_does_not_invent_pinyin_and_flags_oversized_fields(self):
        row = prepare_grammar([{"level": 1, "code": "G1", "category": "x" * 51}])[0]
        self.assertIn("missing:pinyinTitle", row["issues"])
        self.assertIn("invalid:category-length", row["issues"])
        self.assertEqual("", row["entity"]["pinyinTitle"])

    def test_exercise_rejects_wrong_answer_and_malformed_options(self):
        source = {"id": "00000000-0000-0000-0000-000000000001", "lessonId": "00000000-0000-0000-0000-000000000002",
                  "hskLevel": 2, "type": "multiple-choice", "optionsJson": '["A", "B"]',
                  "correctOptionIndex": 0, "correctAnswer": "B"}
        row = prepare_exercises([source], 2)[0]
        self.assertIn("mismatch:correctAnswer", row["issues"])
        source["optionsJson"] = "{"
        self.assertIn("invalid:options-json", prepare_exercises([source], 2)[0]["issues"])
        self.assertEqual("DRAFT", row["entity"]["status"])

    def test_strict_cli_reports_unresolved_mapping_issues(self):
        result = subprocess.run([sys.executable, str(ROOT / "scripts/hsk20/prepare_hsk_import.py"),
                                 "--dataset", "hsk20", "--strict"], capture_output=True, text=True)
        self.assertEqual(1, result.returncode)
        self.assertEqual("OFFLINE_REVIEW_ONLY", json.loads(result.stdout)["mode"])


if __name__ == "__main__":
    unittest.main()
