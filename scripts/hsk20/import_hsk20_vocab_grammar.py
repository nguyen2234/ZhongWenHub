"""Legacy HSK importer entry point. Provides an offline preview only."""

import argparse
import json
import sys

from audit_local_sources import audit_sources


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Audit local staging files (default)")
    mode.add_argument("--execute", action="store_true", help="Unavailable for the legacy importer")
    parser.add_argument("--json", action="store_true", help="Print the local audit as JSON")
    args = parser.parse_args()

    if args.execute:
        print(
            "Write blocked: this legacy importer targeted a shared database. "
            "A reviewed, guarded import implementation is required for disposable databases.",
            file=sys.stderr,
        )
        return 1

    report = audit_sources()
    if args.json:
        print(json.dumps(report, ensure_ascii=True, indent=2))
    else:
        print("Offline HSK 2.0 preview. No database connection or writes.")
        for level, counts in report["levels"].items():
            print(f"HSK {level}: {counts}")
        print(f"Vocabulary flagged for review: {len(report['reviewQueue'])}")
        print(f"Structural errors: {len(report['errors'])}")
        for error in report["errors"]:
            print(f"ERROR: {error}")
        print("Academic approval is not implied by this preview.")
    return int(bool(report["errors"]))


if __name__ == "__main__":
    raise SystemExit(main())
