import json
import shutil
import tempfile
import unittest
from pathlib import Path

from audit_local_sources import REPO_ROOT, audit_sources


class LocalSourceAuditTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        source = self.root / "data/hsk20/sources"
        staging = self.root / "data/hsk20/staging"
        shutil.copytree(REPO_ROOT / "data/hsk20/sources", source)
        staging.mkdir(parents=True)
        for pattern in ("hsk20_vocab_hsk*.json", "hsk20_grammar_hsk*.json",
                        "hsk20_vocabulary_standard.json", "hsk20_grammar_standard.json"):
            for path in (REPO_ROOT / "data/hsk20/staging").glob(pattern):
                shutil.copy2(path, staging / path.name)

    def test_checked_in_sources_match_staging(self):
        report = audit_sources(self.root)
        self.assertEqual([], report["errors"])
        self.assertEqual(1200, sum(level["vocabulary"] for level in report["levels"].values()))
        self.assertEqual(311, sum(level["grammar"] for level in report["levels"].values()))
        self.assertEqual(1200, sum(sum(level["vocabularyReview"].values())
                                   for level in report["levels"].values()))

    def test_changed_manifest_count_and_path_are_reported(self):
        manifest = self.root / "data/hsk20/sources/source_verification_manifest.json"
        data = json.loads(manifest.read_text(encoding="utf-8"))
        data["sources"]["plaktos_hsk1"]["items_count"] = 1
        data["sources"]["plaktos_hsk2"]["local_path"] = "../../outside.csv"
        manifest.write_text(json.dumps(data), encoding="utf-8")
        errors = audit_sources(self.root)["errors"]
        self.assertTrue(any("plaktos_hsk1: items_count" in error for error in errors))
        self.assertTrue(any("plaktos_hsk2: missing or out-of-directory" in error for error in errors))

    def test_level_file_drift_and_missing_example_are_reported(self):
        path = self.root / "data/hsk20/staging/hsk20_vocab_hsk1.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        data["words"][0]["meaningVi"] = ""
        path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        aggregate = self.root / "data/hsk20/staging/hsk20_vocabulary_standard.json"
        data = json.loads(aggregate.read_text(encoding="utf-8"))
        data["vocabulary"][0]["examplePinyin"] = ""
        aggregate.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        errors = audit_sources(self.root)["errors"]
        self.assertTrue(any("vocabulary aggregate and level file differ" in error for error in errors))
        self.assertTrue(any("missing examplePinyin" in error for error in errors))

    def test_same_count_source_change_is_reported(self):
        source = self.root / "data/hsk20/sources/plaktos_hsk1.csv"
        lines = source.read_text(encoding="utf-8").splitlines()
        lines[0] = "测试词,cè shì cí,test"
        source.write_text("\n".join(lines), encoding="utf-8")
        grammar = self.root / "data/hsk20/sources/allset_grammar_hsk1.csv"
        content = grammar.read_text(encoding="utf-8").replace(
            'Expressing actions in progress with ""zai""', 'Changed grammar title'
        )
        grammar.write_text(content, encoding="utf-8")
        errors = audit_sources(self.root)["errors"]
        self.assertTrue(any("vocabulary differs from Plaktos" in error for error in errors))
        self.assertTrue(any("grammar titles differ from AllSet" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
