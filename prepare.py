"""Check this portable bundle offline and optionally install project team presets."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


HERE = Path(__file__).resolve().parent
TEAMS = HERE / "teams"
PRESETS = ("plan", "investigate", "verify", "retrospective")


def check_runtime(runtime: Path) -> str:
    cli = runtime / "scripts" / "pyramid.py"
    plan = runtime / "assets" / "example-plan.json"
    if not cli.is_file() or not plan.is_file() or not (runtime / "skills").is_dir():
        raise ValueError("Use --runtime PATH to select a trusted Pyramid Task plugin folder "
                         "containing scripts, assets and skills, or unpack the full ZIP.")
    with tempfile.TemporaryDirectory(prefix="pyramid crew ") as demo:
        def run(*args: str) -> dict:
            result = subprocess.run(
                [sys.executable, "-B", str(cli), *args, "--project", demo, "--json"],
                env={**os.environ, "PYRAMID_USAGE": "off", "PYTHONIOENCODING": "utf-8"}, cwd=demo,
                capture_output=True, text=True, encoding="utf-8",
            )
            if result.returncode:
                raise ValueError(result.stderr or result.stdout or "Pyramid demo failed")
            return json.loads(result.stdout)

        run("create", "--actor", "demo", "--plan", str(plan))
        if not run("validate").get("valid"):
            raise ValueError("Pyramid rejected its example project.")
        ready = run("inspect", "--ready")["tasks"]
        frontier = run("inspect", "--parallel-ready", "--max-agents", "3")
        if len(ready) != 1 or frontier["candidate_count"] != 1:
            raise ValueError("Unexpected initial frontier in the example project.")
        return ready[0]["id"]


def install_teams(project: Path, agent: str, presets=PRESETS, assignments=()) -> None:
    selected = tuple(dict.fromkeys(presets))
    if not selected or not set(selected).issubset(PRESETS):
        raise ValueError("Choose at least one available preset.")
    overrides = {}
    for entry in assignments:
        role, separator, host = entry.partition("=")
        if not separator or not role or role in overrides:
            raise ValueError("Use each role at most once as ROLE=AGENT.")
        overrides[role] = host
    if any(not re.fullmatch(r"[a-z0-9][a-z0-9-]*", host)
           for host in (agent, *overrides.values())):
        raise ValueError("Choose an agent ID from the target machine's Orca agent list.")
    folder = project.expanduser().resolve(strict=True)
    for part in (".agents", "teams"):
        folder = folder / part
        if folder.is_symlink() or (folder.exists() and not folder.is_dir()):
            raise ValueError(f"Expected a normal directory at {folder}")
    pending = {}
    known = {"lead"}
    for mode in selected:
        name = f"pyramid-{mode}.team.json"
        team = json.loads((TEAMS / name).read_text(encoding="utf-8"))
        team["lead"]["agent"] = overrides.get("lead", agent)
        for role in team["roles"]:
            known.add(role["name"])
            role["agent"] = overrides.get(role["name"], agent)
        target = folder / name
        if target.is_symlink():
            raise ValueError(f"Refusing to follow {target}")
        if target.exists():
            if json.loads(target.read_text(encoding="utf-8")) != team:
                raise ValueError(f"Preserving your existing preset at {target}. No presets written.")
        else:
            pending[target] = json.dumps(team, indent=2, ensure_ascii=False) + "\n"
    if overrides.keys() - known:
        raise ValueError("Unknown role in selected presets. Choose from " + ", ".join(sorted(known)))
    folder.mkdir(parents=True, exist_ok=True)
    for path, text in pending.items():
        with path.open("x", encoding="utf-8") as handle:
            handle.write(text)
    print(f"Added {len(pending)} preset(s) in {folder}. No existing preset changed.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", type=Path, default=HERE / "pyramid-task", metavar="PATH",
                        help="Trusted Pyramid Task plugin directory (default: bundled pyramid-task)")
    parser.add_argument("--teams", type=Path, metavar="PROJECT", help="Add optional Ensemble presets")
    parser.add_argument("--agent", help="Default installed agent ID")
    parser.add_argument("--preset", action="append", choices=PRESETS,
                        help="Add one preset, repeat for several (default: all four)")
    parser.add_argument("--role-agent", action="append", metavar="ROLE=AGENT",
                        help="Override an agent for a selected role, e.g. integration=claude")
    args = parser.parse_args()
    if (args.teams is None) != (args.agent is None):
        parser.error("Use --teams and --agent together.")
    if (args.preset or args.role_agent) and not args.teams:
        parser.error("--preset and --role-agent require --teams and --agent.")
    if sys.version_info < (3, 10):
        parser.error("Use Python 3.10 or newer.")
    try:
        runtime = args.runtime.expanduser().resolve()
        node = check_runtime(runtime)
        print(f"Local Pyramid demo passed. One task is ready ({node}).")
        if args.teams is not None:
            install_teams(args.teams, args.agent, args.preset or PRESETS, args.role_agent or ())
    except (OSError, ValueError, KeyError) as exc:
        parser.exit(1, f"Setup stopped. {exc}\n")
    print("After importing Pyramid Crew in Orca, paste this into its chat and name your workspace.\n")
    print(f"Use pyramid-crew. My Pyramid Task folder on this host is {runtime}. "
          "Keep any existing project pin. Inspect my selected workspace read-only, "
          "identify the next gate and propose a crew. Do not claim tasks or start workers.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
