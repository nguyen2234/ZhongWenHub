"""Prepare reviewable HSK payloads offline. This command never connects to a DB."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import unicodedata
import uuid
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def canonical_pinyin(value: str) -> str:
    """Match VocabularyKeyNormalizer's separators and NFC normalization."""
    return re.sub(r"[\s'’\-·•.,/()]+", "", unicodedata.normalize("NFC", value.strip()).lower())


def vocabulary_key(record: dict) -> tuple:
    return (record.get("level"), (record.get("hanzi") or "").strip(),
            canonical_pinyin(record.get("pinyin") or ""), "")


def vocabulary_source_id(key: tuple) -> str:
    digest = hashlib.sha256(json.dumps(key, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
    return "HSK20-V-" + digest[:32]


def required_fields(record: dict, names: tuple[str, ...]) -> list[str]:
    return [f"missing:{name}" for name in names if not record.get(name)]


def length_issues(record: dict, limits: dict[str, int]) -> list[str]:
    # SQL Server nvarchar limits count UTF-16 code units.
    return [f"length:{name}" for name, limit in limits.items()
            if isinstance(record.get(name), str) and len(record[name].encode("utf-16-le")) // 2 > limit]


def prepare_vocabulary(records: list[dict]) -> list[dict]:
    keys = Counter(vocabulary_key(record) for record in records)
    result = []
    for record in records:
        key = vocabulary_key(record)
        issues = required_fields(record, ("hanzi", "pinyin", "meaningVi", "exampleHanzi", "examplePinyin", "exampleMeaningVi", "sources"))
        issues.extend(length_issues(record, {"hanzi": 50, "traditional": 50, "pinyin": 100,
                                            "meaningVi": 255, "meaningEn": 255, "partOfSpeech": 50}))
        if record.get("level") not in range(1, 5):
            issues.append("invalid:level")
        if keys[key] > 1:
            issues.append("duplicate:canonical-vocabulary-key")
        if record.get("verificationStatus") != "VERIFIED":
            issues.append("review:source-verification")
        entity = {
            "hskLevel": record.get("level"), "hanzi": record.get("hanzi"),
            "traditional": record.get("traditional"), "pinyin": record.get("pinyin"),
            "normalizedPinyin": key[2], "normalizedHomograph": "",
            "meaningVi": record.get("meaningVi"), "meaningEn": record.get("meaningEn"),
            "partOfSpeech": record.get("partOfSpeech"),
            "examplesJson": json.dumps([{"hanzi": record.get("exampleHanzi"), "pinyin": record.get("examplePinyin"),
                                         "meaningVi": record.get("exampleMeaningVi")}], ensure_ascii=False),
            "sourceDataset": "HSK_2_0", "sourceEntryId": vocabulary_source_id(key), "status": "DRAFT",
        }
        result.append({"entity": entity, "sourceReviewStatus": record.get("reviewStatus"),
                       "sources": record.get("sources", []), "issues": issues})
    return result


def prepare_grammar(records: list[dict]) -> list[dict]:
    codes = Counter(record.get("code") for record in records)
    result = []
    for record in records:
        issues = required_fields(record, ("code", "title", "structure", "explanationVi", "examples", "sources"))
        issues.extend(length_issues(record, {"code": 50, "title": 150, "pinyinTitle": 150, "structure": 255}))
        if record.get("level") not in range(1, 5):
            issues.append("invalid:level")
        if codes[record.get("code")] > 1:
            issues.append("duplicate:grammar-code")
        # The source has no Chinese pinyin title. Do not synthesize one from the English title.
        if not record.get("pinyinTitle"):
            issues.append("missing:pinyinTitle")
        if not record.get("category") or len(record["category"]) > 50:
            issues.append("invalid:category-length")
        for example in record.get("examples") or []:
            if not all(example.get(field) for field in ("chinese", "pinyin", "meaningVi")):
                issues.append("invalid:example")
                break
        entity = {
            "code": record.get("code"), "title": record.get("title"), "pinyinTitle": record.get("pinyinTitle") or "",
            "hskLevel": record.get("level"), "category": record.get("category"),
            "structureFormula": record.get("structure"), "explanation": record.get("explanationVi"),
            "examplesJson": json.dumps(record.get("examples") or [], ensure_ascii=False),
            "sourceDataset": "HSK_2_0", "sourceEntryId": record.get("code"), "status": "DRAFT",
        }
        result.append({"entity": entity, "sourceReviewStatus": record.get("reviewStatus"),
                       "sources": record.get("sources", []), "issues": issues})
    return result


def prepare_exercises(records: list[dict], level: int) -> list[dict]:
    ids = Counter(str(record.get("id", "")).lower() for record in records)
    result = []
    for record in records:
        issues = required_fields(record, ("id", "lessonId", "title", "instruction", "promptHanzi", "explanation"))
        issues.extend(length_issues(record, {"type": 50, "skill": 50, "title": 255, "instruction": 500,
                                            "promptHanzi": 500, "promptPinyin": 500, "promptVietnamese": 500,
                                            "audioUrl": 500, "correctAnswer": 500, "explanation": 1000}))
        if ids[str(record.get("id", "")).lower()] > 1:
            issues.append("duplicate:exercise-id")
        for field in ("id", "lessonId"):
            try:
                uuid.UUID(str(record.get(field)))
            except (ValueError, TypeError, AttributeError):
                issues.append(f"invalid:{field}")
        if record.get("hskLevel") != level:
            issues.append("invalid:level")
        if record.get("type") != "multiple-choice":
            issues.append("unsupported:type")
        options = record.get("options")
        try:
            serialized_options = json.loads(record.get("optionsJson") or "null")
        except (ValueError, TypeError):
            serialized_options = None
            issues.append("invalid:options-json")
        if options is None:
            options = serialized_options
        elif serialized_options is not None and options != serialized_options:
            issues.append("mismatch:options-json")
        index = record.get("correctOptionIndex")
        if not isinstance(options, list) or len(options) < 2 or not all(isinstance(v, str) and v.strip() for v in options):
            issues.append("invalid:options")
        elif type(index) is not int or not 0 <= index < len(options):
            issues.append("invalid:correctOptionIndex")
        elif record.get("correctAnswer") != options[index]:
            issues.append("mismatch:correctAnswer")
        entity = {field: record.get(field) for field in (
            "type", "skill", "hskLevel", "title", "instruction", "promptHanzi", "promptPinyin", "promptVietnamese",
            "audioUrl", "correctOptionIndex", "correctAnswer", "explanation", "xpReward")}
        entity.update({"optionsJson": json.dumps(options or [], ensure_ascii=False), "status": "DRAFT",
                       "reviewStatus": "DRAFT", "humanAcademicReviewStatus": "PENDING_HUMAN_REVIEW",
                       "sourceId": "HSK30-STAGING-" + str(record.get("id", ""))})
        # Source lesson IDs must be resolved against the target DB before any write.
        result.append({"entity": entity, "sourceId": record.get("id"), "sourceLessonId": record.get("lessonId"),
                       "lessonNumber": record.get("lessonNumber"), "sourceStatus": record.get("status"), "issues": issues})
    return result


def prepare(root: Path = ROOT, dataset: str = "all") -> dict:
    groups = {}
    if dataset in ("all", "hsk20"):
        staging = root / "data/hsk20/staging"
        groups["hsk20Vocabulary"] = prepare_vocabulary(load_json(staging / "hsk20_vocabulary_standard.json")["vocabulary"])
        groups["hsk20Grammar"] = prepare_grammar(load_json(staging / "hsk20_grammar_standard.json")["grammarPoints"])
    if dataset in ("all", "hsk30"):
        staging = root / "data/hsk30/staging"
        for level in (2, 3):
            groups[f"hsk30ExercisesLevel{level}"] = prepare_exercises(load_json(staging / f"hsk{level}_exercises.json"), level)
    return {"mode": "OFFLINE_REVIEW_ONLY", "databaseWrites": 0,
            "databaseReconciliationRequired": True, "groups": groups}


def summarize(plan: dict) -> dict:
    return {key: value for key, value in plan.items() if key != "groups"} | {
        "groups": {name: {"records": len(records), "withMappingIssues": sum(bool(r["issues"]) for r in records),
                           "issues": dict(Counter(issue for r in records for issue in r["issues"]))}
                   for name, records in plan["groups"].items()}}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", choices=("all", "hsk20", "hsk30"), default="all")
    parser.add_argument("--json", action="store_true", help="Include mapped records and provenance in JSON output")
    parser.add_argument("--strict", action="store_true", help="Return a nonzero exit code if mapping issues remain")
    args = parser.parse_args()
    plan = prepare(dataset=args.dataset)
    print(json.dumps(plan if args.json else summarize(plan), ensure_ascii=True, indent=2))
    return int(args.strict and any(record["issues"] for group in plan["groups"].values() for record in group))


if __name__ == "__main__":
    raise SystemExit(main())
