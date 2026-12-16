"""Retired shared-Test importer. Use the offline HSK preparation tool instead."""

import sys

MESSAGE = (
    "Legacy shared-Test import is disabled, including its old dry-run and rollback modes. "
    "Use python scripts/hsk20/prepare_hsk_import.py --dataset hsk30 for an offline preview "
    "of HSK 3.0 levels 2 and 3. Other levels require a guarded import implementation."
)


def run_import(mode="dry-run"):
    raise RuntimeError(MESSAGE)


if __name__ == "__main__":
    print(MESSAGE, file=sys.stderr)
    raise SystemExit(2)
