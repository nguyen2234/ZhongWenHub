"""Collect locally sourced reading exercises for human comparison with lesson questions.

An exercise linked by lesson title is supplemental material. It is not a verified
translation or replacement for a lesson's missing comprehension questions.
"""

import argparse
import hashlib
import json
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def load_source(path):
    raw = path.read_bytes()
    return json.loads(raw.decode("utf-8-sig")), hashlib.sha256(raw).hexdigest()


def compare_snapshot_questions(lesson, prompt):
    """Return literal matches for review; never infer a question alignment."""
    dialogue = json.loads(lesson.get("dialogueJson") or "{}")
    passage = dialogue.get("readingPassage") or {}
    questions = passage.get("comprehensionQuestions") or []
    normalized = " ".join((prompt or "").split())
    matches = [i for i, question in enumerate(questions)
               if normalized and " ".join((question.get("questionZh") or "").split()) == normalized]
    return len(questions), matches


def build_candidates(root=ROOT):
    snapshot_path = root / "data/hsk20/staging/pre_import_test_db_snapshot.json"
    mapping_path = root / "data/hsk20/staging/hsk20_curriculum_mapping_70_lessons.json"
    snapshot, snapshot_hash = load_source(snapshot_path)
    mapping, mapping_hash = load_source(mapping_path)
    lessons_by_title = defaultdict(list)
    for lesson in snapshot["lessons"]:
        lessons_by_title[lesson.get("titleZh")].append(lesson)

    candidates, unmatched = [], []
    for level in (2, 3, 4):
        source_path = root / f"data/hsk30/staging/hsk{level}_exercises.json"
        exercises, source_hash = load_source(source_path)
        numbered = defaultdict(list)
        for lesson in mapping["levels"][f"HSK{level}"]["lessons"]:
            numbered[lesson.get("lessonNumber")].append(lesson)
        for exercise in exercises:
            if exercise.get("skill") != "reading":
                continue
            number = exercise.get("lessonNumber")
            mapped = numbered[number]
            title = exercise.get("lessonTitle")
            matches = lessons_by_title[title]
            if (not title or len(mapped) != 1 or mapped[0].get("currentTitleZh") != title
                    or len(matches) != 1):
                unmatched.append({"level": level, "lessonNumber": number,
                                  "exerciseId": exercise.get("id"), "reason": "AMBIGUOUS_OR_MISSING_LESSON"})
                continue
            try:
                options = json.loads(exercise.get("optionsJson") or "[]")
            except (TypeError, json.JSONDecodeError):
                options = None
            index = exercise.get("correctOptionIndex")
            question_count, exact_matches = compare_snapshot_questions(matches[0], exercise.get("promptHanzi"))
            issues = ["NO_VERIFIED_QUESTION_ALIGNMENT", "CHINESE_OPTIONS_REQUIRE_REVIEW"]
            if not isinstance(options, list) or len(options) < 2 or type(index) is not int or not 0 <= index < len(options):
                issues.append("INVALID_OPTIONS_OR_ANSWER")
            elif options[index] != exercise.get("correctAnswer"):
                issues.append("ANSWER_TEXT_MISMATCH")
            candidates.append({
                "hskLevel": level, "lessonNumber": number, "snapshotLessonId": matches[0].get("id"),
                "lessonTitleZh": title, "sourceExerciseId": exercise.get("id"),
                "promptHanzi": exercise.get("promptHanzi"), "promptPinyin": exercise.get("promptPinyin"),
                "promptVietnamese": exercise.get("promptVietnamese"), "sourceOptions": options,
                "correctOptionIndex": index, "sourceCorrectAnswer": exercise.get("correctAnswer"),
                "sourceStatus": exercise.get("status"),
                "snapshotQuestionCount": question_count, "exactPromptMatchIndices": exact_matches,
                "targetQuestionIndex": None, "reviewStatus": "PENDING_HUMAN_REVIEW", "issues": issues,
                "provenance": {"exerciseFile": source_path.relative_to(root).as_posix(), "exerciseSha256": source_hash,
                               "mappingFile": mapping_path.relative_to(root).as_posix(), "mappingSha256": mapping_hash,
                               "snapshotFile": snapshot_path.relative_to(root).as_posix(), "snapshotSha256": snapshot_hash},
            })
    return {"candidates": candidates, "unmatched": unmatched}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, help="New JSON file; existing files are never overwritten")
    args = parser.parse_args()
    result = build_candidates()
    if args.output:
        with args.output.open("x", encoding="utf-8") as output:
            json.dump(result, output, ensure_ascii=False, indent=2)
            output.write("\n")
    print(json.dumps({"candidates": len(result["candidates"]), "unmatched": len(result["unmatched"]),
                      "byLevel": {str(n): sum(c["hskLevel"] == n for c in result["candidates"]) for n in (2, 3, 4)}},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
