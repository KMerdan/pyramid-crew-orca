"""Stage only the reviewed plugin files in a fresh directory for local use or an Orca version tag."""

import argparse
from pathlib import Path
from shutil import copyfile


ROOT = Path(__file__).resolve().parents[1]
FILES = (
    "LICENSE", "orca-plugin.json", "README.md",
    # The sidebar reads Pyramid only through the write-blocking reader.
    "core_reader.py", "crew_board.py",
    # The coordinator's first step runs the guarded intake.
    "crew_check.py", "core_profile.py", "handoffs.py", "orca_run.py",
    "view/index.html", "view/snapshot.js", "view/style.css", "view/view.js",
    "marketplace/icon.png", "marketplace/cover.png",
    "marketplace/board-ja.png", "marketplace/board-en.png",
)
# Runtime sources of the sidebar, and the coordinator's instructions it hands over.
TREES = (("panel", (".ts", ".css", ".html")), ("bot/skills/pyramid-crew", (".md",)))


def entries():
    yield from FILES
    for folder, suffixes in TREES:
        for path in sorted((ROOT / folder).rglob("*")):
            if path.is_file() and path.suffix in suffixes and not path.name.endswith((".test.ts", ".d.ts")):
                yield path.relative_to(ROOT).as_posix()


def package(destination):
    destination.mkdir(parents=True, exist_ok=False)
    for name in entries():
        source = ROOT / ("marketplace/README.md" if name == "README.md" else name)
        if source.resolve() != source or not source.is_file():
            raise ValueError(f"Unexpected editor entry {name}")
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(source, target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="New directory outside the source tree")
    package(parser.parse_args().destination)
