"""Stage only the reviewed editor files in a fresh directory for an Orca version tag."""

import argparse
from pathlib import Path
from shutil import copyfile


ROOT = Path(__file__).resolve().parents[1]
FILES = (
    "LICENSE", "orca-plugin.json", "README.md",
    "view/index.html", "view/snapshot.js", "view/style.css", "view/view.js",
    "marketplace/icon.png", "marketplace/cover.png",
    "marketplace/board-ja.png", "marketplace/board-en.png",
)


def package(destination):
    destination.mkdir(parents=True, exist_ok=False)
    for name in FILES:
        source = ROOT / ("marketplace/README.md" if name == "README.md" else name)
        if source.resolve() != source or not source.is_file():
            raise ValueError(f"Unexpected editor entry {name}")
        target = destination / name
        target.parent.mkdir(exist_ok=True)
        copyfile(source, target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="New directory outside the source tree")
    package(parser.parse_args().destination)
