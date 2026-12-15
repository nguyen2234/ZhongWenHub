import json
import tempfile
import unittest
from pathlib import Path

from export_reading_review import SOURCE_DIR, build_review, split_option


class ReadingReviewTests(unittest.TestCase):
    def test_splits_only_existing_chinese_and_romanization(self):
        self.assertEqual(split_option("你好 (Nǐ hǎo)"), ("你好", "Nǐ hǎo"))
        self.assertEqual(split_option("你好（Nǐ hǎo）"), ("你好", "Nǐ hǎo"))
        for value in ("Xin chào", "你好", "你好 (你好)", None):
            self.assertEqual(split_option(value), (None, None))

    def test_invalid_question_remains_pending(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory)
            for level in range(1, 5):
                (source / f"hsk{level}_reading_passages.json").write_text(json.dumps([{
                    "unitNumber": 1, "lessonNumber": 1,
                    "comprehensionQuestions": [{"options": ["你好 (Nǐ hǎo)", "unknown"], "correctIndex": 5}],
                }]), encoding="utf-8")
            records = build_review(source)
            self.assertEqual(len(records), 4)
            self.assertEqual(records[0]["reviewStatus"], "PENDING_HUMAN_REVIEW")
            self.assertIsNone(records[0]["optionsVi"])
            self.assertIn("INVALID_CORRECT_INDEX", records[0]["issues"])
            self.assertIn("CHECK_OPTION_ZH_AND_PINYIN", records[0]["issues"])

    def test_repository_sources_keep_original_options(self):
        records = build_review(SOURCE_DIR)
        self.assertTrue(records)
        for record in records:
            self.assertEqual(record["reviewStatus"], "PENDING_HUMAN_REVIEW")
            self.assertEqual(len(record["originalOptions"]), len(record["optionsZhProposal"]))
            self.assertEqual(len(record["originalOptions"]), len(record["optionsPinyinProposal"]))


if __name__ == "__main__":
    unittest.main()
