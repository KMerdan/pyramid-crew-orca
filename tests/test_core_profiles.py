"""Exercise reviewed Core CLIs in disposable, private projects and homes."""

import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from core_reader import READERS, V3_CREATORS, _runtime, reader
from crew_check import check

RELEASE = "db2844c0a7e81641e82f0efbdf3fabf11af52ac6"
IDENTITY_53 = "e94b34743fa6ce362fbbdea22edcb3a017ad20e6"
MAIN = "54710c40925420f76eda0ad239a3477824590d1d"
AFTER = "f2078d48cfca2f30f9dc4f685d0c57f303ac8454"
EARLY = "784faa7ec689ce5799a46b7da72f5042e13e5fdb"
EARLY_31 = "3885e145753c432ea81659fcb1c479acf926acee"
EARLY_32 = "9fbf87b514bbba099e22437f202ab9d33c403857"
HEADED = "ca44d40703a614b35cce7baf3f27226dad08c0a5"
CREATORS = {
    EARLY: "3.0.0",
    EARLY_31: "3.1.0",
    EARLY_32: "3.2.0",
    HEADED: "3.3.0",
    "14d1368c67ebc7ed42a5adb02350e362e91c0ebe": "4.6.0",
    "37788b371de9612e25d86579ce7f28c490b46537": "5.0.0",
    "1dc959eec3a4307a642b83cc89d83952dae63a53": "5.1.0",
    "a33b23e4b123e4fc0469ce5c20ef4929403ddfc9": "5.1.1",
    "92e41e9371005cc0e5e8e3a006a2d8080e25d3c0": "5.2.0",
}
# revision: version, identity, rules, reselect, coverage planning, snapshot/collection
PROFILES = {
    RELEASE: ("5.3.0", False, False, False, False, False),
    IDENTITY_53: ("5.3.0", True, False, False, False, False),
    "99c77d3e3eb65c9d00f9dd2f4f4ca91dffc07ecd": ("5.3.0", False, False, False, True, False),
    "a04007208dd39ec7933eff77478e33715e2adba5": ("5.3.0", False, False, False, True, True),
    AFTER: ("5.4.0", True, False, True, False, False),
    MAIN: ("5.4.0", True, True, True, False, False),
}


def runtime(revision, folder):
    payload = subprocess.check_output(
        ["git", "--no-replace-objects", "archive", "--format=zip", revision, "plugins/pyramid-task"],
        cwd=os.environ["PYRAMID_REPO"])
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        archive.extractall(folder)
    # The reader invokes the canonical CLI path. macOS TMPDIR can start with the /var alias.
    return (folder / "plugins/pyramid-task").resolve()


def snapshot(folder):
    return {p.relative_to(folder): (p.lstat().st_mtime_ns, p.lstat().st_ctime_ns, p.lstat().st_ino,
                                    p.read_bytes() if p.is_file() else None)
            for p in [folder, *folder.rglob("*")]}


def private_env(folder):
    env = {"HOME": str(folder), "PATH": os.environ["PATH"], "PYTHONDONTWRITEBYTECODE": "1",
           "PYRAMID_USAGE": "off", "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}
    for key in ("PYRAMID_INVENTORY_DIR", "PYRAMID_CHECKPOINT_DIR", "PYRAMID_USAGE_DIR",
                "XDG_STATE_HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "TMPDIR"):
        env[key] = str(folder / key)
    Path(env["TMPDIR"]).mkdir()
    return env


@unittest.skipUnless(os.environ.get("PYRAMID_REPO"), "set PYRAMID_REPO to a full Core checkout")
class CoreProfiles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.plugins = {key: runtime(key, Path(tmp.name) / key) for key in (*PROFILES, *CREATORS)}

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.box = Path(tmp.name).resolve()
        self.env = private_env(self.box)
        self.project = self.box / "private project"
        self.project.mkdir()

    def core(self, revision, *args):
        return json.loads(subprocess.check_output(
            [sys.executable, "-B", self.plugins[revision] / "scripts/pyramid.py", *args,
             "--project", self.project, "--json"], env=self.env, cwd=self.box))

    def create(self, revision=MAIN):
        self.core(revision, "create", "--actor", "private-planner", "--plan",
                  self.plugins[revision] / "assets/example-plan.json")

    def preview(self, plugin, *args, failure=None, project=None):
        before = snapshot(self.box)
        reply = subprocess.run([sys.executable, "-B", ROOT / "crew_check.py", "--project",
                                project or self.project, "--runtime", plugin, "--json", *args],
                               cwd=self.box, env=self.env, capture_output=True, text=True, timeout=25)
        self.assertEqual(before, snapshot(self.box))
        self.assertNotRegex(reply.stdout + reply.stderr, r"GUARD-|CTX-|private-|private project|/Users/|/home/")
        if failure:
            self.assertEqual(reply.returncode, 1, reply.stdout)
            self.assertEqual(reply.stdout, "")
            self.assertIn(failure, reply.stderr)
            return
        self.assertEqual(reply.returncode, 0, reply.stderr)
        result = json.loads(reply.stdout)
        schema = json.loads((ROOT / "schemas/preview.schema.json").read_bytes())
        self.assertEqual(result["schema"], schema["properties"]["schema"]["const"])
        self.assertTrue(set(schema["required"]) <= result.keys() <= schema["properties"].keys())
        return result

    def test_identity_rules_and_coverage_discovery(self):
        for key, expected in PROFILES.items():
            with self.subTest(commit=key):
                self.project = self.box / key
                self.project.mkdir()
                self.create(key)
                result = self.preview(self.plugins[key])
                flags = result["advertised"]
                self.assertEqual((result["runtime_version"], flags["inspect --identity"], flags["inspect --rules"],
                                  flags["models reselect"], flags["models run --coverage-gate"],
                                  flags["inspect --snapshot"]), expected)
                self.assertEqual(flags["coverage --collect"], expected[-1])
                self.assertEqual(result["identity_observation"], "verified_live" if expected[1] else "unsupported")
                self.assertEqual(result["rules"]["status"], "observed" if key == MAIN else "unsupported")
                self.assertEqual(result["handoff"]["action"], "resolve_hold" if key == AFTER else "serial")
                self.assertEqual(result["worker_ceiling"], 0)
                self.assertEqual(result["intent"], "INTENT-001")
                self.assertEqual(result["next_outcome"], "OUTCOME-010")
                self.assertEqual(result["continuity"], "not_compared")
                self.assertEqual(result["awaiting_verification"], [])
                self.assertEqual(result["pending_gates"], [{"node": "GATE-290", "implemented": False,
                                                           "blocked_by": ["CONTRACT-102", "TASK-201"]}])

    def test_historical_projects_keep_the_original_manifest(self):
        schema = json.loads((ROOT / "schemas/preview.schema.json").read_bytes())
        self.assertEqual(schema["$defs"]["reader_version"]["enum"], list(READERS))
        self.assertEqual(schema["$defs"]["creator_version"]["enum"], list(V3_CREATORS))
        for key, created in CREATORS.items():
            with self.subTest(version=created):
                self.project = self.box / created
                self.project.mkdir()
                self.create(key)
                for revision in (RELEASE, MAIN):
                    self.assertTrue(self.core(revision, "validate")["valid"])
                    result = self.preview(self.plugins[revision])
                    self.assertEqual(result["project_runtime_version"], created)
                    self.assertEqual(result["runtime_version"], PROFILES[revision][0])
                    self.assertEqual(result["continuity"], "not_compared")
                    self.assertTrue(result["handoff"]["requires_original_root"])
                    self.assertIn("original root", result["advice"])
                    self.assertNotIn("Take the next", result["advice"])
                    self.assertEqual(result["head_present"], (self.project / ".pyramid/head.json").exists())
                    if key in (EARLY, EARLY_31, EARLY_32):
                        self.assert_legacy_hold(result)
                    else:
                        self.assertEqual(result["handoff"]["action"], "serial")
                    if key in (EARLY, EARLY_31, EARLY_32, HEADED) and revision == MAIN:
                        self.assertEqual(result["history_observation"], "history-missing")
                self.preview(self.plugins[key], failure="Unsupported runtime")

    def assert_legacy_hold(self, row):
        self.assertFalse(row["head_present"])
        self.assertEqual(row["handoff"]["action"], "resolve_hold")
        self.assertEqual(row["handoff"]["targets"], [])
        self.assertEqual(row["worker_ceiling"], 0)
        self.assertIn("head.json", row["handoff"]["reason"])

    def test_unpublished_state_rollback_and_mixed_events_never_suggest_action(self):
        self.create(EARLY)
        prior = self.box / "prior.json"
        prior.write_text(json.dumps(self.core(MAIN, "inspect", "--identity")))
        old = shutil.copytree(self.project, self.box / "old")
        self.core(EARLY, "take", "--next", "--actor", "private-worker")
        # Combine unchanged snapshots of the same task before and after a claim.
        shutil.copy2(old / ".pyramid/state.json", self.project / ".pyramid/state.json")
        self.assert_legacy_hold(self.preview(self.plugins[RELEASE]))
        row = self.preview(self.plugins[MAIN], "--prior", prior)
        self.assertEqual(row["continuity"], "continuous")
        self.assert_legacy_hold(row)
        skipped = self.preview(self.plugins[MAIN], "--prior", prior, "--run", "run_aabbccddeeff")
        self.assert_legacy_hold(skipped)
        self.assertEqual(skipped["run_observation"], "not_read")
        self.assertIn("Run not read", skipped["advice"])
        self.project = self.box / "other"
        self.project.mkdir()
        self.create(EARLY)
        shutil.copytree(self.project / ".pyramid/events", old / ".pyramid/events", dirs_exist_ok=True)
        for revision in (RELEASE, MAIN):
            self.assert_legacy_hold(self.preview(self.plugins[revision], project=old))

    def test_early_active_claim_cannot_supply_continuation(self):
        for creator in (EARLY, EARLY_31):
            with self.subTest(creator=creator):
                self.project = self.box / creator
                self.project.mkdir()
                self.create(creator)
                self.core(creator, "take", "--next", "--actor", "private-worker")
                for revision in (RELEASE, MAIN):
                    self.preview(self.plugins[revision], failure="Core read failed")

    def test_unknown_version_format_and_runtime_remain_blocked(self):
        self.create(RELEASE)
        manifest = json.loads((self.project / ".pyramid/project.json").read_bytes())
        before = snapshot(self.box)
        for change in ({"format_version": 2}, {"format_version": 4}, {"schema": "unknown"},
                       {"runtime_version": "5.9.0"}, {"runtime_version": "unknown"}):
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, "Unknown project"):
                _runtime(self.plugins[MAIN], self.project, {**manifest, **change})
        self.assertEqual(before, snapshot(self.box))
        plugin = self.box / "unsupported"
        (plugin / "scripts").mkdir(parents=True)
        (plugin / "scripts/pyramid.py").write_text("raise AssertionError()")
        (plugin / ".codex-plugin").mkdir()
        (plugin / ".codex-plugin/plugin.json").write_text('{"name":"pyramid-task","version":"99.0.0"}')
        self.preview(plugin, failure="Unsupported runtime")

    def test_head_loss_after_upgrade_and_context_bound_events(self):
        for revision in (RELEASE, MAIN):
            with self.subTest(writer=revision):
                self.project = self.box / revision
                self.project.mkdir()
                self.create(EARLY)
                self.assertFalse((self.project / ".pyramid/head.json").exists())
                # Retain the original unbound fixture and simulate a partial restore
                # by combining unmodified, real before/after artifacts.
                early = shutil.copytree(self.project, self.box / ("early-" + revision))
                task, = self.core(revision, "inspect", "--ready")["tasks"]
                self.core(revision, "take", "--node", task["id"], "--actor", "fixture",
                          "--expected-guard", task["mutation_guards"]["task"])
                self.assertTrue((self.project / ".pyramid/head.json").is_file())
                damaged = shutil.copytree(self.project, self.box / ("lost-" + revision),
                                          ignore=shutil.ignore_patterns("head.json"))
                for target in (MAIN, RELEASE):
                    self.preview(self.plugins[target], project=damaged, failure="Missing project head")
                for event in (self.project / ".pyramid/events").glob("*.json"):
                    if not (early / ".pyramid/events" / event.name).exists():
                        shutil.copy2(event, early / ".pyramid/events")
                for target in (MAIN, RELEASE):
                    self.preview(self.plugins[target], project=early, failure="bound events")

    def test_head_required_from_33_and_stable_during_read(self):
        self.create(HEADED)
        head = self.project / ".pyramid/head.json"
        damaged = shutil.copytree(self.project, self.box / "missing", ignore=shutil.ignore_patterns("head.json"))
        for target in (RELEASE, MAIN):
            self.preview(self.plugins[target], project=damaged, failure="Missing project head")
        early = self.box / "early"
        early.mkdir()
        original = self.project
        self.project = early
        self.create(EARLY)
        self.project = original
        with self.assertRaisesRegex(ValueError, "Project moved"), reader(early, self.plugins[MAIN]) as binding:
            shutil.copy2(head, early / ".pyramid/head.json")
            binding.query("validate")
        replacement = shutil.copy2(head, self.box / "replacement")
        with self.assertRaisesRegex(ValueError, "changed"), reader(self.project, self.plugins[MAIN]) as binding:
            os.replace(replacement, head)
            binding.query("validate")

    def test_creation_version_is_not_a_pin(self):
        self.create(RELEASE)
        result = self.preview(self.plugins[MAIN])
        self.assertEqual((result["project_runtime_version"], result["runtime_version"]), ("5.3.0", "5.4.0"))
        self.assertFalse(result["runtime_pin"])
        self.assertEqual(result["identity_observation"], "verified_live")
        self.assertEqual(self.preview(self.plugins[RELEASE])["identity_observation"], "unsupported")

    def test_copy_and_explicit_runtime_pin(self):
        subprocess.run(["git", "init", "-q", self.project], check=True, env=self.env)
        self.create()
        prior = self.box / "prior.json"
        prior.write_text(json.dumps(self.core(MAIN, "inspect", "--identity")))
        other = shutil.copytree(self.project, self.box / "private-copy")
        for path in (self.project, other):
            local = self.preview(self.plugins[MAIN], project=path)
            self.assertEqual(local["continuity"], "not_compared")
            self.assertTrue(local["handoff"]["requires_original_root"])
            self.assertIn("original root", local["handoff"]["reason"])
            self.assertNotIn("Take the next", local["advice"])
        source = self.preview(self.plugins[MAIN], "--prior", prior)
        self.assertEqual((source["continuity"], source["worktree"]), ("continuous", "main"))
        self.assertNotIn("requires_original_root", source["handoff"])
        self.preview(self.plugins[MAIN], "--prior", prior, failure="uncertain worktree", project=other)
        self.preview(self.plugins[RELEASE], failure="downgrade")
        pin = self.box / "pin"
        self.core(MAIN, "models", "pin", "--host", "codex", "--directory", pin)
        self.assertTrue(self.preview(pin)["runtime_pin"])
        self.preview(pin / "plugin", project=other, failure="pin")
        (pin / "plugin/assets/example-plan.json").write_text("{}")
        self.preview(pin, failure="pin")

    def test_rule_source_and_missing_rule_capability(self):
        self.create()
        source = self.project / "design.md"
        statement = "Run every test offline."
        source.write_text(statement)
        plan = json.loads((self.plugins[MAIN] / "assets/example-plan.json").read_bytes())
        plan["rule_proposals"] = [{
            "id": "RULE-OFFLINE", "action": "record", "base_revision": 0, "statement": statement,
            "source": {"kind": "document", "location": source.name, "quote": statement},
            "decision": {"maker": "private-owner", "basis": "Synthetic test"},
            "scope": {"level": "project", "components": [], "paths": ["src/**"]},
            "authority": "mandatory", "obligation": "Save logs.", "reason": "Isolate tests",
        }]
        draft = self.box / "proposed.json"
        draft.write_text(json.dumps(plan))
        args = ["replan", "--plan", draft, "--actor", "private-planner", "--reason", "Test rules"]
        preview = self.core(MAIN, *args, "--preview")["rules"]
        self.core(MAIN, *args, "--apply", "--approved-by", "private-owner",
                  "--approval-reference", "fixture-decision", "--approved-rules-sha256", preview["rules_sha256"])
        report = self.preview(self.plugins[MAIN])
        self.assertEqual(report["rules"]["mandatory"], 1)
        self.assertNotIn(statement, json.dumps(report))
        self.preview(self.plugins[AFTER], failure="rule-capable")
        source.write_text("Changed.")
        self.preview(self.plugins[MAIN], failure="rule source")
        source.unlink()
        self.preview(self.plugins[MAIN], failure="rule source")

    def test_real_route_and_reselection_interruptions(self):
        rt = self.plugins[MAIN]
        fixture = ROOT / "tests/routed_fixture.py"

        def setup(project, action, expected):
            reply = subprocess.run([sys.executable, "-B", fixture, rt, project, action],
                                   cwd=self.box, env=self.env, capture_output=True, timeout=15)
            self.assertEqual(reply.returncode, expected, reply.stderr)

        setup(self.project, "create", 0)
        report = self.preview(rt)
        self.assertEqual(report["routing"], {"status": "routed", "host": "codex",
                                             "roles": {"RESEARCH-101": "advise"}})
        self.assertEqual(report["worker_ceiling"], 0)
        self.assertEqual(report["handoff"]["action"], "resolve_hold")
        for stage in ("before-head", "after-head"):
            with self.subTest(stage=stage):
                root = shutil.copytree(self.project, self.box / stage)
                setup(root, stage, 73)
                self.assertTrue((root / ".pyramid/model-runs/reselection.pending.json").is_file())
                self.preview(rt, project=root, failure="model reselection")
                # Simulate a journal becoming visible to Core alone, immediately
                # after the parent's final check. Never edit the real journal.
                before = snapshot(self.box)
                with patch.dict(os.environ, self.env, clear=True), patch("core_reader._check_pending"):
                    with reader(root, rt) as binding:
                        for args in [("validate",), ("inspect", "--status")]:
                            with self.assertRaisesRegex(ValueError, "write, lock"):
                                binding.query(*args)
                self.assertEqual(before, snapshot(self.box))

    def test_mid_read_marker_lock_and_failed_query(self):
        self.create()
        rt = self.plugins[MAIN]
        marker = self.project / ".pyramid/model-runs/reselection.pending.json"
        marker.parent.mkdir(exist_ok=True)
        run = subprocess.run
        saved = {}

        def interrupted(*args, **kwargs):
            marker.write_text("{")
            saved.update(snapshot(self.box))
            return run(*args, **kwargs)

        with patch.dict(os.environ, self.env, clear=True):
            with self.assertRaisesRegex(ValueError, "Core read failed"), reader(self.project, rt) as binding:
                binding.query("inspect", "--node", "MISSING")
            before = snapshot(self.box)
            with reader(self.project, rt) as binding:
                import fcntl
                with (self.project / ".pyramid/lock").open("rb") as handle:
                    with self.assertRaises(BlockingIOError):
                        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.assertEqual(before, snapshot(self.box))
            with self.assertRaisesRegex(ValueError, "model reselection"), reader(self.project, rt) as binding:
                with patch("core_reader.subprocess.run", side_effect=interrupted):
                    binding.query("validate")
            self.assertEqual(saved, snapshot(self.box))

    def test_no_transfer_to_an_unregistered_linked_copy(self):
        git = lambda *args: subprocess.run(["git", "-C", self.project, *args], cwd=self.box,
                                           env=self.env, check=True, capture_output=True)
        git("init", "-q")
        git("-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture",
            "commit", "-q", "--allow-empty", "-m", "fixture")
        linked = self.box / "linked"
        git("worktree", "add", "--detach", linked)
        self.project = linked
        self.create()
        source = self.preview(self.plugins[MAIN])
        self.assertEqual(source["worktree"], "linked")
        copy = shutil.copytree(linked, self.box / "unregistered")
        self.preview(self.plugins[MAIN], project=copy, failure="Unverified")

    @unittest.skipIf(not hasattr(os, "geteuid") or os.geteuid() == 0, "needs non-root POSIX permissions")
    def test_unreadable_parent_then_restored(self):
        parent = self.project
        self.project = parent / "child"
        self.project.mkdir()
        self.create()
        rt = self.plugins[MAIN]
        initial = self.preview(rt)
        before = snapshot(self.project)
        parent.chmod(0)
        try:
            reply = subprocess.run([sys.executable, "-B", ROOT / "crew_check.py", "--project",
                                    self.project, "--runtime", rt, "--json"], cwd=self.box, env=self.env,
                                   capture_output=True, timeout=5)
            self.assertEqual((reply.returncode, reply.stdout), (1, b""))
            self.assertNotIn(b"private project", reply.stderr)
        finally:
            parent.chmod(0o700)
        self.assertEqual(self.preview(rt), initial)
        self.assertEqual(snapshot(self.project), before)

    def test_processes_are_only_guarded_cli_reads(self):
        self.create()
        rt = self.plugins[MAIN]
        before = snapshot(self.box)
        run = subprocess.run
        calls = []

        def inspect(argv, **opts):
            self.assertEqual(argv[1:6], ["-I", "-S", "-B", "-X", "utf8"])
            self.assertEqual(argv[6:8], [str(ROOT / "core_reader.py"), str(rt / "scripts/pyramid.py")])
            self.assertEqual(opts["env"]["PYRAMID_USAGE"], "off")
            action = argv[8:]
            if action[-1] != "--help":
                self.assertIn(action[0], ("validate", "inspect"))
                self.assertEqual(action[-3:], ["--project", str(self.project), "--json"])
                calls.append(action[0] if action[0] == "validate" else action[1])
            return run(argv, **opts)

        args = SimpleNamespace(project=self.project, runtime=rt, prior=None, run=None, watch=[], join=None,
                               batch=[], budget=3, capacity=3, isolated_writers=0, occupied=0)
        with patch.dict(os.environ, self.env, clear=True), patch("subprocess.run", side_effect=inspect):
            report = check(args)
        self.assertEqual(report["authority"], "advisory_only")
        self.assertEqual(calls, ["--identity", "validate", "--rules", "--status", "--continuation",
                                 "--summary", "--parallel-ready", "--ready", "--pending-audits", "--identity"])
        self.assertEqual(before, snapshot(self.box))

    def run_args(self, plugin, prior=None):
        return SimpleNamespace(project=self.project, runtime=plugin, prior=prior, run="run_abcdef123456",
                               watch=[], join=None, batch=[], budget=3, capacity=3, isolated_writers=0, occupied=0)

    def test_no_shared_lock_or_unmatched_root_never_reads_orca(self):
        self.create()
        prior = self.box / "prior.json"
        prior.write_text(json.dumps(self.core(MAIN, "inspect", "--identity")))
        copy = shutil.copytree(self.project, self.box / "copy")
        before = snapshot(self.box)
        args = self.run_args(self.plugins[MAIN])
        with patch.dict(os.environ, self.env, clear=True), patch("crew_check.observe") as observe:
            with patch("core_reader.fcntl", None), patch("core_reader.subprocess.run") as cli:
                with self.assertRaisesRegex(ValueError, "shared project lock"):
                    check(args)
                cli.assert_not_called()
            with self.assertRaisesRegex(ValueError, "--prior"):
                check(args)
            args.project, args.prior = copy, prior
            with self.assertRaisesRegex(ValueError, "uncertain worktree"):
                check(args)
            observe.assert_not_called()
        self.assertEqual(snapshot(self.box), before)

    def test_run_without_identity_never_reads_orca_at_either_root(self):
        self.create(RELEASE)
        copy = shutil.copytree(self.project, self.box / "copy")
        before = snapshot(self.box)
        with patch.dict(os.environ, self.env, clear=True), patch("crew_check.observe") as observe:
            for path in (self.project, copy):
                args = self.run_args(self.plugins[RELEASE])
                args.project = path
                args.watch = ["task_112233aabbcc"]
                row = check(args)
                self.assertEqual(row["run_observation"], "not_read")
                self.assertEqual(row["continuity"], "not_compared")
                self.assertEqual(row["handoff"]["action"], "resolve_hold")
                self.assertEqual(row["handoff"]["targets"], [])
                self.assertEqual(row["worker_ceiling"], 0)
                self.assertIn("Run not read", row["advice"])
                self.assertIn("original coordinator", row["advice"])
                self.assertIn("original chat", row["advice"])
                self.assertNotIn(args.watch[0], json.dumps(row))
            observe.assert_not_called()
        self.assertEqual(before, snapshot(self.box))

    def test_identity_capable_53_distinguishes_empty_run_from_skipped(self):
        self.create(IDENTITY_53)
        prior = self.box / "prior.json"
        prior.write_text(json.dumps(self.core(IDENTITY_53, "inspect", "--identity")))
        args = self.run_args(self.plugins[IDENTITY_53], prior)
        before = snapshot(self.box)
        with patch.dict(os.environ, self.env, clear=True), patch("crew_check.observe", return_value={}) as observe:
            row = check(args)
            observe.assert_called_once_with(args.run, [])
            self.assertEqual(row["run_observation"], "observed")
            self.assertEqual(row["continuity"], "continuous")
            self.assertEqual(row["handoff"]["action"], "serial")
        self.assertEqual(before, snapshot(self.box))

    def test_orca_read_unlocks_then_rechecks_prior_and_original_worktree(self):
        import fcntl
        self.create()
        prior = self.box / "prior.json"
        prior.write_text(json.dumps(self.core(MAIN, "inspect", "--identity")))
        args = self.run_args(self.plugins[MAIN], prior)

        def unlocked(*unused):
            with (self.project / ".pyramid/lock").open("rb") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return dict(action="assign_existing", targets=["task_112233aabbcc"],
                        owner="coordinator", reason="Check the saved assignment.")

        def replace(*unused):
            replacement = shutil.copy2(prior, self.box / "duplicate")
            os.replace(replacement, prior)
            return unlocked()

        with patch.dict(os.environ, self.env, clear=True):
            before = snapshot(self.box)
            with patch("crew_check.observe", side_effect=unlocked):
                report = check(args)
                self.assertEqual(report["handoff"]["action"], "assign_existing")
                self.assertEqual(report["run_observation"], "observed")
                self.assertEqual(report["continuity"], "continuous")
            self.assertEqual(before, snapshot(self.box))
            with patch("crew_check.observe", side_effect=ValueError("Orca read failed")):
                with self.assertRaisesRegex(ValueError, "Orca read failed"):
                    check(args)
            self.assertEqual(before, snapshot(self.box))
            with patch("crew_check.observe", side_effect=replace):
                with self.assertRaisesRegex(ValueError, "changed during the Run"):
                    check(args)

    def test_bound_run_rejects_switch_to_identical_copy_or_other_runtime(self):
        self.create(IDENTITY_53)
        prior = self.box / "prior.json"
        prior.write_text(json.dumps(self.core(IDENTITY_53, "inspect", "--identity")))
        other = shutil.copytree(self.project, self.box / "same-files")
        args = self.run_args(self.plugins[IDENTITY_53], prior)
        alias = self.box / "alias"
        for field, path, replacement in (("project", self.project, other),
                                          ("runtime", self.plugins[IDENTITY_53], self.plugins[MAIN])):
            with self.subTest(field=field), patch.dict(os.environ, self.env, clear=True):
                alias.symlink_to(path)
                setattr(args, field, alias)

                def swap(*unused):
                    alias.unlink()
                    alias.symlink_to(replacement)
                    return {}

                with patch("crew_check.observe", side_effect=swap):
                    with self.assertRaisesRegex(ValueError, "changed during the Run"):
                        check(args)
                alias.unlink()
                setattr(args, field, path)

    def test_moved_project_stops_even_in_legacy_mode(self):
        self.create(RELEASE)
        alias = self.box / "alias"
        alias.symlink_to(self.project)
        other = shutil.copytree(self.project, self.box / "replacement")
        with self.assertRaisesRegex(ValueError, "Project moved"), reader(alias, self.plugins[RELEASE]) as binding:
            alias.unlink()
            alias.symlink_to(other)
            binding.query("validate")

    def test_missing_lock_busy_writer_and_unreadable_marker(self):
        import fcntl
        self.create()
        meta = self.project / ".pyramid"
        with (meta / "lock").open("rb") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            self.preview(self.plugins[MAIN], failure="busy")
        marker = meta / "model-runs/reselection.pending.json"
        marker.parent.mkdir(exist_ok=True)
        marker.symlink_to("absent")
        self.preview(self.plugins[MAIN], failure="model reselection")
        marker.unlink()
        if os.geteuid() != 0:
            marker.parent.chmod(0)
            try:
                self.preview(self.plugins[MAIN], failure="model reselection")
            finally:
                marker.parent.chmod(0o700)
        (meta / "lock").unlink()
        self.preview(self.plugins[MAIN], failure="Missing project lock")
        self.assertFalse((meta / "lock").exists())


if __name__ == "__main__":
    unittest.main()
