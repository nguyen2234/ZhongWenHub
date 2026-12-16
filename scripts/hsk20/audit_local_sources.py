"""Audit the checked-in HSK 2.0 source and staging files without network or DB access."""

from __future__ import annotations

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def audit_sources(root: Path = REPO_ROOT) -> dict:
    source_dir = root / "data" / "hsk20" / "sources"
    staging = root / "data" / "hsk20" / "staging"
    errors: list[str] = []
    sources = {}
    levels = {}
    review_queue = []
    manifest = read_json(source_dir / "source_verification_manifest.json")

    for name, entry in manifest["sources"].items():
        # Manifest paths were written on Windows. Reject paths outside the source directory.
        relative = Path(entry["local_path"].replace("\\", "/"))
        path = (root / relative).resolve()
        if not path.is_relative_to(source_dir.resolve()) or not path.is_file():
            errors.append(f"{name}: missing or out-of-directory source")
            continue
        try:
            if path.suffix.lower() == ".json":
                count = len(read_json(path))
                observed = {"items_count": count}
            elif name.startswith("allset_grammar_"):
                with path.open(encoding="utf-8", newline="") as stream:
                    rows = list(csv.reader(stream))
                observed = {
                    "examples_count": len(rows),
                    "distinct_points": len({row[7].strip() for row in rows if len(row) >= 8}),
                }
            else:
                count = sum(bool(line.strip()) for line in path.read_text(encoding="utf-8").splitlines())
                observed = {"items_count": count}
            sources[name] = observed
            for field, value in observed.items():
                if entry.get(field) != value:
                    errors.append(f"{name}: {field} manifest={entry.get(field)} actual={value}")
        except (OSError, ValueError, TypeError) as exc:
            errors.append(f"{name}: cannot read source ({type(exc).__name__})")

    vocabulary = read_json(staging / "hsk20_vocabulary_standard.json")["vocabulary"]
    grammar = read_json(staging / "hsk20_grammar_standard.json")["grammarPoints"]
    for level in range(1, 5):
        words = [word for word in vocabulary if word.get("level") == level]
        points = [point for point in grammar if point.get("level") == level]
        word_file = read_json(staging / f"hsk20_vocab_hsk{level}.json")
        grammar_file = read_json(staging / f"hsk20_grammar_hsk{level}.json")
        if words != word_file["words"] or len(words) != word_file["totalCount"]:
            errors.append(f"HSK {level}: vocabulary aggregate and level file differ")
        if points != grammar_file["grammarPoints"] or len(points) != grammar_file["totalCount"]:
            errors.append(f"HSK {level}: grammar aggregate and level file differ")
        # Compare actual entries, preserving repeated Hanzi for distinct senses.
        vocab_source = source_dir / f"plaktos_hsk{level}.csv"
        grammar_source = source_dir / f"allset_grammar_hsk{level}.csv"
        if vocab_source.is_file():
            with vocab_source.open(encoding="utf-8", newline="") as stream:
                expected_words = Counter(row[0].strip() for row in csv.reader(stream) if row)
            if expected_words != Counter(word.get("hanzi") for word in words):
                errors.append(f"HSK {level}: vocabulary differs from Plaktos word list")
        if grammar_source.is_file():
            with grammar_source.open(encoding="utf-8", newline="") as stream:
                expected_titles = {row[7].strip() for row in csv.reader(stream) if len(row) >= 8}
            if expected_titles != {point.get("titleEn") for point in points}:
                errors.append(f"HSK {level}: grammar titles differ from AllSet source")
        for kind, records, required in (
            ("vocabulary", words, ("hanzi", "pinyin", "meaningVi", "exampleHanzi", "examplePinyin", "exampleMeaningVi", "sources")),
            ("grammar", points, ("code", "title", "structure", "explanationVi", "examples", "sources")),
        ):
            for index, record in enumerate(records):
                missing = [field for field in required if not record.get(field)]
                if missing:
                    errors.append(f"HSK {level} {kind}[{index}]: missing {', '.join(missing)}")
        levels[str(level)] = {
            "vocabulary": len(words),
            "grammar": len(points),
            "vocabularyReview": dict(Counter(w.get("reviewStatus", "MISSING") for w in words)),
            "vocabularyVerification": dict(Counter(w.get("verificationStatus", "MISSING") for w in words)),
            "grammarReview": dict(Counter(p.get("reviewStatus", "MISSING") for p in points)),
        }
        review_queue.extend(
            {"level": level, "hanzi": word.get("hanzi"), "pinyin": word.get("pinyin")}
            for word in words if word.get("verificationStatus") == "NEEDS_REVIEW"
        )
    if any(item.get("level") not in range(1, 5) for item in vocabulary + grammar):
        errors.append("Aggregate contains an unsupported or missing level")
    return {"sources": sources, "levels": levels, "reviewQueue": review_queue, "errors": errors}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true", help="Print the complete audit as JSON")
    args = parser.parse_args()
    report = audit_sources()
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f"Source files checked: {len(report['sources'])}")
        for level, values in report["levels"].items():
            print(f"HSK {level}: {values}")
        print(f"Vocabulary flagged for review: {len(report['reviewQueue'])}")
        for error in report["errors"]:
            print(f"ERROR: {error}")
        print(f"Structural errors: {len(report['errors'])}. Academic approval is not implied.")
    return int(bool(report["errors"]))


if __name__ == "__main__":
    raise SystemExit(main())
