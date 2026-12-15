"""Export existing staged reading questions for human review without changing sources."""

import argparse
import json
import re
from pathlib import Path


SOURCE_DIR = Path(__file__).resolve().parents[2] / "data" / "hsk30" / "staging"
OPTION_SUFFIX = re.compile(r"^(.+?)\s*(?:\(([^()]+)\)|（([^（）]+)）)\s*$")
HANZI = re.compile(r"[\u3400-\u9fff]")


def split_option(value):
    """Separate an existing Chinese option and its parenthesized romanization."""
    if not isinstance(value, str):
        return None, None
    match = OPTION_SUFFIX.fullmatch(value.strip())
    if not match:
        return None, None
    zh, pinyin = match.group(1).strip(), (match.group(2) or match.group(3)).strip()
    if not HANZI.search(zh) or HANZI.search(pinyin) or not re.search(r"[A-Za-zā-ǜ]", pinyin):
        return None, None
    return zh, pinyin


def build_review(source_dir):
    records = []
    for level in range(1, 5):
        source = source_dir / f"hsk{level}_reading_passages.json"
        lessons = json.loads(source.read_text(encoding="utf-8-sig"))
        for lesson in lessons:
            for index, question in enumerate(lesson.get("comprehensionQuestions", []), 1):
                options = question.get("options", [])
                parts = [split_option(option) for option in options]
                issues = []
                if not question.get("questionZh") or not question.get("questionPinyin"):
                    issues.append("MISSING_QUESTION_ZH_OR_PINYIN")
                if len(options) < 2 or any(zh is None for zh, _ in parts):
                    issues.append("CHECK_OPTION_ZH_AND_PINYIN")
                correct = question.get("correctIndex")
                if type(correct) is not int or not 0 <= correct < len(options):
                    issues.append("INVALID_CORRECT_INDEX")
                if not question.get("optionsVi"):
                    issues.append("MISSING_OPTIONS_VI")
                records.append({
                    "source": source.name, "hskLevel": level,
                    "unitNumber": lesson.get("unitNumber"), "lessonNumber": lesson.get("lessonNumber"),
                    "questionNumber": index, "passageZh": lesson.get("passageZh"),
                    "questionZh": question.get("questionZh"), "questionPinyin": question.get("questionPinyin"),
                    "questionVi": question.get("questionVi"), "originalOptions": options,
                    "optionsZhProposal": [zh for zh, _ in parts],
                    "optionsPinyinProposal": [pinyin for _, pinyin in parts],
                    "optionsVi": question.get("optionsVi"), "correctIndex": correct,
                    "reviewStatus": "PENDING_HUMAN_REVIEW", "issues": issues,
                })
    return records


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=SOURCE_DIR)
    parser.add_argument("--output", type=Path, help="New JSON review file; existing files are never overwritten")
    args = parser.parse_args()
    records = build_review(args.source_dir)
    if args.output:
        with args.output.open("x", encoding="utf-8") as output:
            json.dump(records, output, ensure_ascii=False, indent=2)
            output.write("\n")
    print(json.dumps({
        "questions": len(records),
        "byLevel": {str(level): sum(r["hskLevel"] == level for r in records) for level in range(1, 5)},
        "options": sum(len(r["originalOptions"]) for r in records),
        "needsReview": sum(bool(r["issues"]) for r in records),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
