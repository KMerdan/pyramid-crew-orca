"""Compare a dedicated recipient export to the reviewed bot text, without opening Orca."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKILL = Path("skills/pyramid-crew")
BRIEFS = ("core", "dispatch", "feedback", "orca", "planning", "recovery", "verification")
TEXT = (Path("SOUL.md"), SKILL / "SKILL.md", *(SKILL / "references" / (x + ".md") for x in BRIEFS))
FOLDERS = {parent for item in TEXT for parent in item.parents}


def inventory(folder: Path) -> tuple[set[Path], int]:
    """Reject unexpected entries before reading any contents. No descent into unknown folders."""
    if folder.is_symlink() or not folder.is_dir():
        raise ValueError("Select a separate folder containing only the nine imported documents.")
    found = set()
    extras = 0
    for sub in sorted(FOLDERS, key=lambda name: len(name.parts)):
        directory = folder / sub
        if not directory.is_dir():
            continue
        for path in directory.iterdir():
            relative = path.relative_to(folder)
            if path.is_symlink():
                raise ValueError("Export plain files and directories without links.")
            if relative in TEXT and path.is_file():
                found.add(relative)
            elif relative not in FOLDERS or not path.is_dir():
                extras += 1
    return found, extras


def compare(folder: Path, source: Path = ROOT / "bot") -> dict:
    found, extras = inventory(folder)
    changed = []
    expected = {}
    for name in TEXT:
        original = source / name
        if original.resolve() != original.absolute():
            raise ValueError("Expected regular files in the reference template.")
        content = original.read_bytes()
        if not content.strip():
            raise ValueError("Empty reference document.")
        expected[name.as_posix()] = hashlib.sha256(content).hexdigest()
        if name in found:
            candidate = folder / name
            if candidate.samefile(original):
                raise ValueError("Compare a separate recipient copy to the source.")
            if candidate.stat().st_size != len(content) or candidate.read_bytes() != content:
                changed.append(name.as_posix())
    missing = [name.as_posix() for name in TEXT if name not in found]
    return {"documents_match": not (missing or changed or extras), "expected_sha256": expected,
            "missing": missing, "changed": changed, "unexpected_count": extras}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("recipient", type=Path, help="Dedicated text export rooted at SOUL.md")
    args = parser.parse_args()
    try:
        result = compare(args.recipient)
    except (ValueError, OSError) as error:
        parser.exit(2, f"Unable to verify export ({type(error).__name__}). Check the paths and file types.\n")
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0 if result["documents_match"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
