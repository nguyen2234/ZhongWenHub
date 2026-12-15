import json
import tempfile
import unittest
from pathlib import Path

from export_lesson_reading_candidates import build_candidates, compare_snapshot_questions


class ReadingCandidateTests(unittest.TestCase):
    def test_repository_candidates_remain_unaligned_and_pending(self):
        result = build_candidates()
        self.assertEqual(len(result["candidates"]), 55)
        self.assertEqual(result["unmatched"], [])
        self.assertEqual(sum(c["snapshotQuestionCount"] > 0 for c in result["candidates"]), 15)
        self.assertEqual(sum(len(c["exactPromptMatchIndices"]) for c in result["candidates"]), 0)
        for candidate in result["candidates"]:
            self.assertEqual(candidate["reviewStatus"], "PENDING_HUMAN_REVIEW")
            self.assertIsNone(candidate["targetQuestionIndex"])
            self.assertIn("NO_VERIFIED_QUESTION_ALIGNMENT", candidate["issues"])
            self.assertEqual(len(candidate["provenance"]["exerciseSha256"]), 64)

    def test_literal_matches_are_evidence_only(self):
        lesson = {"dialogueJson": json.dumps({"readingPassage": {"comprehensionQuestions": [
            {"questionZh": "你好"}, {"questionZh": "谢谢"}
        ]}})}
        self.assertEqual(compare_snapshot_questions(lesson, " 你好 "), (2, [0]))
        self.assertEqual(compare_snapshot_questions(lesson, ""), (2, []))
        self.assertEqual(compare_snapshot_questions({}, "你好"), (0, []))

    def test_ambiguous_lesson_is_not_matched(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            hsk20 = root / "data/hsk20/staging"
            hsk30 = root / "data/hsk30/staging"
            hsk20.mkdir(parents=True)
            hsk30.mkdir(parents=True)
            (hsk20 / "pre_import_test_db_snapshot.json").write_text(json.dumps({"lessons": [
                {"id": "a", "titleZh": "你好"}, {"id": "b", "titleZh": "你好"}
            ]}), encoding="utf-8")
            levels = {f"HSK{n}": {"lessons": [{"lessonNumber": 1, "currentTitleZh": "你好"}]}
                      for n in (2, 3, 4)}
            (hsk20 / "hsk20_curriculum_mapping_70_lessons.json").write_text(
                json.dumps({"levels": levels}), encoding="utf-8")
            for n in (2, 3, 4):
                (hsk30 / f"hsk{n}_exercises.json").write_text(json.dumps([{
                    "id": str(n), "skill": "reading", "lessonNumber": 1, "lessonTitle": "你好"
                }]), encoding="utf-8")
            result = build_candidates(root)
            self.assertEqual(result["candidates"], [])
            self.assertEqual(len(result["unmatched"]), 3)


if __name__ == "__main__":
    unittest.main()
