"""Build an offline Pyramid Crew ZIP from a local checkout of Pyramid Task."""

from __future__ import annotations

import argparse
import io
from pathlib import Path
import subprocess
import tarfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
PYRAMID_REV = "db2844c0a7e81641e82f0efbdf3fabf11af52ac6"  # v5.3.0
PLUGIN = "plugins/pyramid-task/"
RUNTIME = ("scripts", "schemas", "references", "assets", "hosts", "skills",
           ".codex-plugin/plugin.json", ".claude-plugin/plugin.json")
SKILL = "bot/skills/pyramid-crew"
TEMPLATE = (
    "LICENSE", "README.md", "README.zh-CN.md", "README.en.md", "CLI.md",
    *(f"docs/readme/{figure}{lang}.svg" for figure in ("cover", "architecture")
      for lang in ("", ".zh-CN", ".en")),
    "prepare.py", "crew_check.py", "core_reader.py", "core_profile.py", "handoffs.py", "orca_run.py",
    "schemas/preview.schema.json", "schemas/handoff.schema.json", "bot/SOUL.md", f"{SKILL}/SKILL.md", f"{SKILL}/agents/openai.yaml",
    *(f"{SKILL}/references/{name}.md" for name in ("core", "planning", "dispatch", "verification", "orca", "recovery", "feedback")),
    *(f"teams/pyramid-{name}.team.json" for name in ("plan", "investigate", "verify", "retrospective")),
)


def bundle(destination: Path, pyramid_repo: Path) -> None:
    # Read the pinned tree, never local Pyramid edits, caches or project data.
    tar = subprocess.check_output(
        ["git", "--no-replace-objects", "archive", "--format=tar", PYRAMID_REV, "LICENSE",
         *(PLUGIN + name for name in RUNTIME)],
        cwd=pyramid_repo,
    )
    entries = {}
    with tarfile.open(fileobj=io.BytesIO(tar)) as archive:
        for item in archive:
            if item.isdir():
                continue
            if not item.isfile() or not (item.name == "LICENSE" or item.name.startswith(PLUGIN)):
                raise ValueError(f"Unexpected runtime entry {item.name}")
            entries["pyramid-task/" + item.name.removeprefix(PLUGIN)] = archive.extractfile(item).read()
    for name in TEMPLATE:
        path = ROOT / name
        if path.resolve() != path:
            raise ValueError(f"Unexpected template link at {name}")
        entries[name] = path.read_bytes()

    destination.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(destination, "w") as output:
        for name, data in sorted(entries.items()):
            entry = zipfile.ZipInfo("Pyramid-Crew/" + name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pyramid-repo", type=Path, required=True, metavar="PATH",
                        help="Pyramid Task Git repository containing the v5.3.0 commit")
    args = parser.parse_args()
    path = ROOT / "dist" / "Pyramid-Crew.zip"
    try:
        bundle(path, args.pyramid_repo.expanduser())
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Packaging failed. {error}\n")
    print(path)
