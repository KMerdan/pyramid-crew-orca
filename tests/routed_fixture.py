"""Build synthetic routed data or interrupt a real Core publication. No model host."""
from pathlib import Path
import json
import os
import sys
from unittest.mock import patch


def fixture(runtime, project, action):
    sys.path.insert(0, str(runtime / "scripts"))
    import pyramid
    import pyramid_cli_models as models

    def core(*args):
        parsed = pyramid.build_parser().parse_args([*map(str, args), "--project", str(project)])
        return pyramid.run(parsed)[0]

    if action == "create":
        policy = project.parent / "policy.json"
        policy.write_text(json.dumps({"host": "codex", "roles": dict(zip(
            ("plan", "execute", "check", "advise"), "abcd"))}))
        draft = project.parent / "draft.json"
        source = runtime / "assets/example-plan.json"
        receipt = {"requested": "a", "effective": "a", "session": "synthetic", "turn": "1"}
        with patch.object(models, "run_worker", return_value=(source.read_text(), receipt)):
            core("models", "run", "--operation", "plan", "--host", "codex", "--policy", policy,
                 "--input", source, "--output", draft)
        core("create", "--plan", draft, "--actor", "private-planner", "--mode", "greenfield")
        return

    replace = os.replace

    def interrupt(src, dest):
        is_head = Path(dest) == project / ".pyramid/head.json"
        if is_head and action == "before-head":
            os._exit(73)
        replace(src, dest)
        if is_head and action == "after-head":
            os._exit(73)

    with patch.object(models, "available_models", return_value=[dict(label=k, value=k) for k in "abcde"]):
        args = ["models", "reselect", "--host", "codex", "--actor", "owner", "--reason", "fixture",
                "--plan", "e", "--execute", "b", "--check", "c", "--advise", "d",
                "--expected-catalog", core("models", "catalog", "--host", "codex")["catalog_sha256"]]
        preview = core(*args, "--preview")
        with patch("os.replace", side_effect=interrupt):
            core(*args, "--apply", "--expected-preview", preview["preview_sha256"],
                 "--expected-version", preview["graph_version"], "--expected-context", preview["context"]["id"])


if __name__ == "__main__":
    fixture(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3])
