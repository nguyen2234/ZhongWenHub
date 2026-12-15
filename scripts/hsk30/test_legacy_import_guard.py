import importlib.util
import subprocess
import sys
import unittest
from pathlib import Path

DIRECTORY = Path(__file__).resolve().parent
IMPORTERS = ("import_staging_to_test.py", "import_hsk2_staging_to_test.py",
             "import_hsk3_staging_to_test.py", "import_hsk4_staging_to_test.py")


class LegacyImportGuardTests(unittest.TestCase):
    def test_every_legacy_entrypoint_rejects_all_modes(self):
        for name in IMPORTERS:
            for mode in ("dry-run", "commit", "rollback"):
                with self.subTest(name=name, mode=mode):
                    result = subprocess.run([sys.executable, str(DIRECTORY / name), "--mode", mode],
                                            capture_output=True, text=True)
                    self.assertEqual(2, result.returncode)
                    self.assertIn("Legacy shared-Test import is disabled", result.stderr)

    def test_direct_function_calls_are_also_blocked(self):
        for name in IMPORTERS:
            with self.subTest(name=name):
                spec = importlib.util.spec_from_file_location(name[:-3], DIRECTORY / name)
                module = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(module)
                with self.assertRaisesRegex(RuntimeError, "Legacy shared-Test import is disabled"):
                    module.run_import("commit")


if __name__ == "__main__":
    unittest.main()
