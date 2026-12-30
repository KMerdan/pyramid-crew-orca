"""Read one bound V3 project with the trusted Core CLI. Never initiate recovery."""

from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from typing import Callable
import json
import os
from pathlib import Path
import runpy
import stat
import subprocess
import sys

try:
    import fcntl
except ImportError:
    fcntl = None


# Creation history is not permission to execute a historical CLI. Only the
# selected, reviewed reader can decide whether the current V3 data is valid.
READERS = ("5.3.0", "5.4.0")
PRE_HEAD = ("3.0.0", "3.1.0", "3.2.0")
V3_CREATORS = PRE_HEAD + (
    "3.3.0", "3.4.0", "3.5.0", "3.6.0", "3.7.0", "3.7.1", "3.8.0", "3.8.1", "3.9.0",
    "4.0.0", "4.1.0", "4.2.0", "4.2.1", "4.2.2", "4.3.0", "4.3.1", "4.4.0", "4.5.0", "4.6.0",
    "5.0.0", "5.1.0", "5.1.1", "5.2.0",
) + READERS


@dataclass(frozen=True)
class Binding:
    run: Callable
    query: Callable
    project: Path
    manifest: dict
    plan: dict
    state: dict
    head: dict | None
    pinned: bool
    version: str
    fingerprint: tuple


def _read_only(event, args):
    """Tripwire for the reviewed Python CLIs, including the gap after a marker check.

    This is not a sandbox for untrusted Python. Stop even if Core would catch a
    permission error and return an apparently successful partial result.
    """
    if event == "open":
        if args[2] & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND):
            os._exit(77)
    elif event == "fcntl.flock":
        # Storage may pin a directory read-only while resolving a snapshot.
        if args[1] not in (fcntl.LOCK_SH | fcntl.LOCK_NB, fcntl.LOCK_UN):
            os._exit(77)
    elif event == "subprocess.Popen":
        # Identity checks the administrative registration of a Git worktree.
        exe, argv = args[:2]
        if not (exe == "git" and argv[1:2] == ["-C"] and argv[3:4] == ["rev-parse"]):
            os._exit(77)
    elif event in {
        "os.mkdir", "os.remove", "os.rename", "os.rmdir", "os.symlink", "os.link",
        "os.truncate", "os.chmod", "os.chown", "os.utime", "os.system", "os.exec",
        "os.posix_spawn", "socket.connect", "socket.bind",
    }:
        os._exit(77)


if __name__ == "__main__":
    # Start isolated (-I -S -B), without importing modules from the project.
    sys.argv.pop(0)
    sys.addaudithook(_read_only)
    sys.path.insert(0, str(Path(sys.argv[0]).parent))
    runpy.run_path(sys.argv[0], run_name="__main__")


def _stat(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return None
    if not (stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode)):
        raise ValueError("Linked or special project metadata. Verify the authoritative root.")
    return info


def _check_pending(meta):
    for directory, marker, action in (
        ("model-runs", "reselection.pending.json", "model reselection"),
        ("local-v1", "switch.json", "storage switch"),
    ):
        try:
            folder = _stat(meta / directory)
            if folder is not None and not stat.S_ISDIR(folder.st_mode):
                raise ValueError("Unexpected metadata directory.")
            (meta / directory / marker).lstat()  # Including dangling links.
        except FileNotFoundError:
            continue
        except (OSError, ValueError):
            pass
        raise ValueError(f"Pending or unreadable {action}. Stop and have the owner recover with Core.")


def _runtime(selected, project, manifest):
    """Use the pin launcher even if given its nested plugin directory."""
    root = selected.resolve(strict=True)
    if root.name == "plugin" and any(_stat(root.parent / n) for n in ("pinned.py", "runtime.json")):
        root = root.parent
    if root.is_relative_to(project):
        raise ValueError("Select a trusted runtime outside the project.")
    pinned = any(_stat(root / n) for n in ("pinned.py", "runtime.json"))
    plugin = root / "plugin" if pinned else root
    cli = root / "pinned.py" if pinned else plugin / "scripts/pyramid.py"
    if pinned and not (root / "runtime.json").is_file():
        raise ValueError("Incomplete runtime pin. Check the original binding.")
    if not cli.is_file() or cli.resolve() != cli:
        raise ValueError("Select the project's trusted plugin or original Core pin.")
    created = manifest["runtime_version"]
    if (manifest["schema"] != "pyramid-project-v1" or manifest["format_version"] != 3
            or created not in V3_CREATORS):
        raise ValueError("Unknown project runtime or format. Check the original binding.")
    files = [plugin / host / "plugin.json" for host in (".codex-plugin", ".claude-plugin")]
    version = json.loads(files[0].read_bytes())["version"]
    if version not in READERS or created == "5.4.0" and version == "5.3.0":
        raise ValueError("Unsupported runtime or downgrade. Select the bound Core without changing the project.")
    for path in files:
        info = json.loads(path.read_bytes())
        if info["name"] != "pyramid-task" or info["version"] != version:
            raise ValueError("Runtime mismatch. Use the project's bound version without switching it.")
    return cli, [cli, *files, *([root / "runtime.json"] if pinned else [])], pinned, version


@contextmanager
def reader(location, selected, prior=None):
    """Hold a nonblocking shared lock for this Core read phase. Never create a lock."""
    project = location.resolve(strict=True)
    meta = project / ".pyramid"
    if (not project.is_dir() or _stat(meta) is None or not _stat(meta / "project.json")
            or any(p.name == ".pyramid" for p in project.parents)):
        raise ValueError("Provide the existing authoritative V3 project root.")
    if fcntl is None:
        raise ValueError("Cannot guarantee a shared project lock on this host.")
    _check_pending(meta)
    lock = meta / "lock"
    if not _stat(lock):
        raise ValueError("Missing project lock. Verify the original worktree with the owner.")
    with lock.open("rb") as handle:
        try:
            fcntl.flock(handle, fcntl.LOCK_SH | fcntl.LOCK_NB)
        except OSError:
            raise ValueError("Core is busy or locking is unavailable. Retry after the writer finishes.")
        canonical = [meta / name for name in ("project.json", "plan.json", "state.json")]
        head_file = meta / "head.json"
        has_head = _stat(head_file) is not None
        paths = [project, meta, lock, *canonical, *([prior] if prior else [])]
        if has_head:
            paths.append(head_file)
        else:
            # An unreadable directory must not look like empty legacy history.
            # Pin each event for the read. Core validates the chain itself.
            events = meta / "events"
            if not _stat(events):
                raise ValueError("Missing project head and event history.")
            paths.append(events)
            event_files = [events / name for name in os.listdir(events) if name.endswith(".json")]
            paths.extend(event_files)

        def stamp():
            if (location.resolve(strict=True) != project or (_stat(head_file) is not None) != has_head
                    or not os.path.samestat(os.fstat(handle.fileno()), lock.lstat())):
                raise ValueError("Project moved. Reconcile the authoritative worktree.")
            _check_pending(meta)
            entries = []
            for path in paths:
                info = _stat(path)
                if info is None:
                    raise ValueError("Missing binding or canonical metadata.")
                entries.append((info.st_dev, info.st_ino, info.st_ctime_ns, info.st_mtime_ns))
            return entries

        start = stamp()
        manifest, plan, state = (json.loads(path.read_bytes()) for path in canonical)
        head = json.loads(head_file.read_bytes()) if has_head else None
        if has_head and not isinstance(head, dict):
            raise ValueError("Invalid project head. Verify the original history.")
        if not has_head:
            if manifest["runtime_version"] not in PRE_HEAD or "context_id" in state or not event_files:
                raise ValueError("Missing project head. Verify the authoritative worktree.")
            bound_fields = {"context_id", "previous_event_id", "previous_event_sha256"}
            if any(bound_fields.intersection(json.loads(path.read_bytes())) for path in event_files):
                raise ValueError("Missing project head for bound events. Verify the original history.")
        runtime = selected.resolve(strict=True)
        cli, files, pinned, version = _runtime(runtime, project, manifest)
        paths.extend(files)
        initial = stamp()
        if initial[:len(start)] != start:
            raise ValueError("Project changed while establishing the binding.")

        def confirm():
            if stamp() != initial or selected.resolve(strict=True) != runtime:
                raise ValueError("Project or runtime changed. Discard this preview.")

        def run(*command):
            confirm()
            proc = subprocess.run(
                [sys.executable, "-I", "-S", "-B", "-X", "utf8", str(Path(__file__).resolve()),
                 str(cli), *command], cwd=cli.parent, timeout=15, stdin=subprocess.DEVNULL,
                env={**os.environ, "PYRAMID_USAGE": "off", "PYTHONDONTWRITEBYTECODE": "1"},
                capture_output=True, encoding="utf-8",
            )
            confirm()
            if proc.returncode == 77:
                raise ValueError("Core requested a write, lock or external action. Preview stopped.")
            if proc.returncode:
                raise ValueError("Core read failed. Check the pin, project health and compatibility.")
            return proc.stdout

        def query(*command):
            if command[0] not in ("inspect", "validate"):
                raise ValueError("Unsupported preview operation.")
            return json.loads(run(*command, "--project", str(project), "--json"))

        # Retain the actual paths as well as inode/timestamp pairs across a slow Run read.
        fingerprint = (runtime, tuple(zip(paths, initial)))
        yield Binding(run, query, project, manifest, plan, state, head, pinned, version, fingerprint)
        confirm()
