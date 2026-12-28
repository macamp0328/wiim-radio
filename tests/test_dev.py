"""Offline tests for dev.py guardrails and dashboard.py --trial / CLI flags.
Run from the project folder:  python3 -m unittest discover tests
"""
import ast
import contextlib
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard  # noqa: E402
from tools import dev        # noqa: E402
from house import service    # noqa: E402
import runtests              # noqa: E402


class ForbiddenPathTests(unittest.TestCase):
    def test_blocks_local_state_and_secret_files(self):
        blocked = [
            "config.json",
            "saved.jsonl",
            "youtube_cache.json",
            "refusals.json",
            "deploy.json",
            "deploy.lock",
            "backups/BeatBaton-2026.xml",
            "history/2026-12-19.jsonl",
            ".env",
            ".env.local",
            "client_secret_12345.json",
            "certs/server.key",
            "certs/ca.pem",
            ".claude/settings.local.json",
            ".claude/worktrees/feat/dashboard.py",
        ]
        for path in blocked:
            self.assertIsNotNone(dev.is_forbidden_path(path), path)

    def test_allows_normal_project_files(self):
        allowed = [
            "config.example.json",
            "dashboard.py",
            "house/dashboard.py",
            "README.md",
            ".claude/settings.json",
            ".github/workflows/ci.yml",
        ]
        for path in allowed:
            self.assertIsNone(dev.is_forbidden_path(path), path)


class SecretScannerTests(unittest.TestCase):
    def test_catches_real_looking_tokens_and_keys(self):
        samples = [
            ("Google OAuth client secret", "secret = '" + "GOCSPX-" + "aBcDeFgHiJkLmNoPq" + "'"),
            ("Google API key", "key = '" + "AIza" + "SyA1234567890abcdefGHIJKLMN01234567" + "'"),
            ("Google OAuth access token", "tok = '" + "ya29." + "a0AfH6SMBx1234567890abcdef" + "'"),
            ("Google OAuth refresh token", "ref = '" + "1//" + "04abcdef1234567890ghijklm" + "'"),
            ("GitHub token", "gh = '" + "ghp_" + "1234567890abcdef1234567890abcdef1234" + "'"),
            ("AWS access key", "aws = '" + "AKIA" + "IOSFODNN7EXAMPLE" + "'"),
            ("private key block", "-----BEGIN " + "RSA PRIVATE KEY-----"),
            ("hardcoded refresh_token", '{"refresh_token": "' + "a1b2c3d4e5f6g7h8i9j0k1l2" + '"}'),
        ]
        for expected, line in samples:
            findings = dev.scan_text_for_secrets(line, "sample.py")
            self.assertTrue(any(expected in f for f in findings), (expected, findings))

    def test_ignores_placeholders_and_explicit_allow_markers(self):
        clean = "\n".join([
            '{"refresh_token": "your_example_placeholder_token"}',
            "tok = '" + "GOCSPX-" + "aBcDeFgHiJkLmNoPq" + "'  # secrets: ignore",
            "tok = '" + "ghp_" + "1234567890abcdef1234567890abcdef1234" + "'  # gitleaks:allow",
        ])
        self.assertEqual(dev.scan_text_for_secrets(clean, "sample.py"), [])

    def test_real_repo_has_no_secrets_or_forbidden_files(self):
        self.assertEqual(dev.scan_secrets(staged=False, root=dev.HERE), [])

    def test_staged_scan_reads_text_and_steps_over_pictures(self):
        # A staged JPEG used to raise UnicodeDecodeError and stop the commit (seen 21 Dec 2026,
        # the first time pictures were committed). A picture is skipped; text beside it is read.
        if not shutil.which("git"):
            self.skipTest("git not installed")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
            subprocess.run(["git", "init", "-q", str(root)], check=True, env=env, capture_output=True)
            (root / "picture.jpg").write_bytes(b"\xff\xd8\xff\xe0" + bytes(range(256)))
            (root / "notes.py").write_text("aws = '" + "AKIA" + "IOSFODNN7EXAMPLE" + "'\n", encoding="utf-8")
            (root / "clean.md").write_text("Nothing to see.\n", encoding="utf-8")
            subprocess.run(["git", "-C", str(root), "add", "."], check=True, env=env, capture_output=True)
            findings = dev.scan_secrets(staged=True, root=root)
        self.assertEqual(len(findings), 1, findings)
        self.assertIn("notes.py:1: possible AWS access key", findings[0])

    def test_staged_scan_lets_main_bring_its_built_page_in_a_merge_but_nothing_else(self):
        # Merging main into a pull request stages main's built page (house/static/next/). The hook
        # refused that as "committed by hand" and stopped four merges at once on 21 Dec 2026. What
        # the other branch holds may come in as it is; a built file changed by hand may not.
        if not shutil.which("git"):
            self.skipTest("git not installed")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}

            def git(*args):
                subprocess.run(["git", "-C", str(root), *args], check=True, env=env, capture_output=True)

            subprocess.run(["git", "init", "-q", "-b", "main", str(root)], check=True, env=env, capture_output=True)
            git("config", "user.name", "On Air tests")
            git("config", "user.email", "tests@example.invalid")
            built = root / dev.BUILT_DIR
            (built / "assets").mkdir(parents=True)
            (built / "index.html").write_text("<p>first build</p>\n", encoding="utf-8")
            (root / "notes.md").write_text("Start.\n", encoding="utf-8")
            git("add", ".")
            git("commit", "-q", "-m", "start")
            git("switch", "-q", "-c", "feature")
            (root / "feature.md").write_text("A feature.\n", encoding="utf-8")
            git("add", ".")
            git("commit", "-q", "-m", "a feature")
            git("switch", "-q", "main")
            (built / "index.html").write_text("<p>second build</p>\n", encoding="utf-8")
            (built / "assets" / "index-abc123.js").write_text("console.log(2)\n", encoding="utf-8")
            git("add", ".")
            git("commit", "-q", "-m", "the release job builds the page")
            git("switch", "-q", "feature")
            git("merge", "-q", "--no-commit", "--no-ff", "main")

            self.assertEqual(dev.scan_secrets(staged=True, root=root), [])

            (built / "index.html").write_text("<p>built by hand</p>\n", encoding="utf-8")
            (built / "extra.js").write_text("console.log('by hand')\n", encoding="utf-8")
            git("add", ".")
            by_hand = dev.scan_secrets(staged=True, root=root)
            self.assertEqual(len(by_hand), 2, by_hand)
            self.assertTrue(all("built files are written by the release job" in f for f in by_hand), by_hand)

            # and with no merge underway, a built file is refused as before
            git("merge", "--abort")
            (built / "index.html").write_text("<p>built by hand</p>\n", encoding="utf-8")
            git("add", ".")
            alone = dev.scan_secrets(staged=True, root=root)
            self.assertEqual(len(alone), 1, alone)


class PythonCheckTests(unittest.TestCase):
    def test_accepts_stdlib_and_local_imports_and_flags_third_party(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "helper.py").write_text("import json\nimport os\n", encoding="utf-8")
            (root / "ok.py").write_text("import helper\nfrom pathlib import Path\n", encoding="utf-8")
            (root / "bad_import.py").write_text("import definitely_not_stdlib_pkg_xyz\n", encoding="utf-8")
            (root / "bad_syntax.py").write_text("def broken(:\n", encoding="utf-8")

            self.assertEqual(dev.check_python_files([root / "helper.py", root / "ok.py"], root), [])
            bad_imp = dev.check_python_files([root / "bad_import.py"], root)
            self.assertTrue(any("non-stdlib import 'definitely_not_stdlib_pkg_xyz'" in p for p in bad_imp), bad_imp)
            bad_syn = dev.check_python_files([root / "bad_syntax.py"], root)
            self.assertTrue(any("syntax error" in p for p in bad_syn), bad_syn)

    def test_hosted_tests_run_in_check_and_not_in_the_macs_preflight(self):
        every = runtests.test_files(dev.HERE, ("tests", dev.HOSTED_TESTS))
        self.assertIn("hosted/tests/test_store.py", every)
        self.assertEqual([f for f in runtests.test_files(dev.HERE) if not f.startswith("tests/")], [])

    def test_stdlib_scope_excludes_future_hosted_apps_and_onair_never_imports_house(self):
        self.assertTrue(dev.is_stdlib_python_path("dashboard.py"))
        self.assertTrue(dev.is_stdlib_python_path("onair/stations.py"))
        self.assertTrue(dev.is_stdlib_python_path("house/wiim.py"))
        self.assertTrue(dev.is_stdlib_python_path("tools/dev.py"))
        self.assertFalse(dev.is_stdlib_python_path("web/api/app.py"))
        self.assertFalse(dev.is_stdlib_python_path("apps/hosted/server.py"))
        self.assertFalse(dev.is_stdlib_python_path("hosted/store.py"))

        import ast
        for path in sorted((dev.HERE / "onair").glob("*.py")):
            tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        self.assertNotEqual(alias.name.split(".")[0], "house", f"{path.name} imports house")
                elif isinstance(node, ast.ImportFrom) and node.module:
                    self.assertNotEqual(node.module.split(".")[0], "house", f"{path.name} imports house")


class EmDashTests(unittest.TestCase):
    def test_flags_em_dash_in_docs_and_html_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "README.md").write_text("Good line\nBad \u2014 line\n", encoding="utf-8")
            (root / "changelog.d").mkdir()
            (root / "changelog.d" / "note.md").write_text("# Title\n\n- New: bad \u2014 note\n", encoding="utf-8")
            (root / "web").mkdir()
            (root / "web" / "index.html").write_text("<p>Bad \u2014 ui</p>\n", encoding="utf-8")
            (root / "code.py").write_text("x = '\u2014'\n", encoding="utf-8")

            found = dev.check_em_dashes(["README.md", "changelog.d/note.md", "web/index.html", "code.py"], root)
            self.assertEqual(len(found), 3)
            self.assertTrue(any("README.md:2" in f for f in found))
            self.assertTrue(any("changelog.d/note.md:3" in f for f in found))
            self.assertTrue(any("web/index.html:1" in f for f in found))


class WorktreeAndHookTests(unittest.TestCase):
    def test_parses_porcelain_worktree_list(self):
        sample = (
            "worktree /repo\nHEAD 1111111\nbranch refs/heads/main\n\n"
            "worktree /repo/.claude/worktrees/feat\nHEAD 2222222\nbranch refs/heads/feat\n"
        )
        parsed = dev.parse_worktrees(sample)
        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]["worktree"], "/repo")
        self.assertEqual(parsed[1]["branch"], "refs/heads/feat")

    def test_pre_commit_hook_is_marked_and_safe_across_worktrees(self):
        script = dev.pre_commit_hook_script()
        self.assertTrue(script.startswith("#!/bin/sh\n"))
        self.assertIn(dev.HOOK_MARK, script)
        self.assertIn('dev.py" pre-commit', script)
        self.assertIn('[ -f "$TOP/dev.py" ] || exit 0', script)


class PruneTests(unittest.TestCase):
    """--prune takes only what is left behind: a session that has just begun is clean and "merged" too."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.top = Path(tmp.name).resolve()
        self.repo = self.top / "repo"
        self.git("init", "-q", "-b", "main", str(self.repo), cwd=self.top)
        self.git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--allow-empty", "-m", "one")
        self.tree = self.top / "feat"
        self.git("worktree", "add", "-q", "-b", "feat", str(self.tree))

    def git(self, *args, cwd=None):
        return subprocess.run(["git", *args], cwd=cwd or self.repo, check=True, capture_output=True, text=True).stdout

    def age(self, hours):
        where = Path(self.git("rev-parse", "--absolute-git-dir", cwd=self.tree).strip())
        then = time.time() - hours * 3600
        for name in dev.GIT_WRITES:
            if (where / name).exists():
                os.utime(where / name, (then, then))

    def prune(self, in_use):
        real = dev._git
        out = io.StringIO()
        with mock.patch.object(dev, "_git", lambda *a, cwd=self.repo, **k: real(*a, cwd=cwd, **k)), \
                mock.patch.object(dev, "folders_in_use", return_value=in_use), contextlib.redirect_stdout(out):
            self.assertEqual(dev.run_worktrees(prune=True), 0)
        return out.getvalue()

    def test_takes_an_old_merged_one(self):
        self.age(dev.IDLE_HOURS + 1)
        self.assertIn("removed merged worktree feat", self.prune(set()))
        self.assertFalse(self.tree.exists())

    def test_leaves_one_that_a_program_stands_in(self):
        self.age(dev.IDLE_HOURS + 1)
        self.assertIn("in use", self.prune({self.tree / "web"}))
        self.assertTrue(self.tree.exists())

    def test_leaves_one_made_a_moment_ago(self):
        self.assertIn("recent", self.prune(set()))
        self.assertTrue(self.tree.exists())

    def test_one_without_a_log_of_head_is_told_by_the_other_files(self):
        log = Path(self.git("rev-parse", "--absolute-git-dir", cwd=self.tree).strip()) / "logs" / "HEAD"
        log.unlink(missing_ok=True)
        self.assertIn("recent", self.prune(set()))
        self.age(dev.IDLE_HOURS + 1)
        self.assertIn("removed merged worktree feat", self.prune(set()))

    def test_leaves_all_when_it_cannot_tell_who_is_there(self):
        self.age(dev.IDLE_HOURS + 1)
        self.assertIn("unknown", self.prune(None))
        self.assertTrue(self.tree.exists())

    @unittest.skipUnless(shutil.which("lsof"), "no lsof here")
    def test_finds_the_folder_this_test_runs_in(self):
        self.assertIn(Path.cwd().resolve(), dev.folders_in_use())


class CheckTurnTests(unittest.TestCase):
    """Only so many full checks at a time on one Mac."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.out = io.StringIO()
        quiet = contextlib.redirect_stdout(self.out)
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)

    def test_the_third_waits_and_then_goes_on_without(self):
        with dev.check_turn(self.folder, at_once=2) as one, dev.check_turn(self.folder, at_once=2) as two:
            with dev.check_turn(self.folder, at_once=2, wait=0.05, pause=0.01) as three:
                self.assertEqual((one, two, three), (True, True, False))
        self.assertEqual(self.out.getvalue().count("waiting for a turn"), 1)

    def test_a_turn_is_free_again_when_a_check_ends_even_badly(self):
        with self.assertRaises(ValueError):
            with dev.check_turn(self.folder, at_once=1):
                raise ValueError
        with dev.check_turn(self.folder, at_once=1, wait=0) as again:
            self.assertTrue(again)

    def test_a_bare_copy_never_waits(self):
        with dev.check_turn(None) as turn:
            self.assertFalse(turn)
        self.assertEqual(self.out.getvalue(), "")
        self.assertIsNone(dev._common_git_dir(self.folder))


class DashboardTrialModeTests(unittest.TestCase):
    def test_parse_args_defaults_and_trial_flags(self):
        default = dashboard.parse_args([])
        self.assertFalse(default.check)
        self.assertFalse(default.trial)
        self.assertIsNone(default.port)
        self.assertIsNone(default.host)
        self.assertIsNone(default.data_dir)
        self.assertFalse(default.no_bonjour)

        trial = dashboard.parse_args(["--trial", "--port", "8899", "--host", "127.0.0.1", "--data-dir", "/tmp/x"])
        self.assertTrue(trial.trial)
        self.assertEqual(trial.port, 8899)
        self.assertEqual(trial.host, "127.0.0.1")
        self.assertEqual(trial.data_dir, "/tmp/x")

    def test_prepare_trial_config_strips_youtube_secrets_and_disables_auto_join(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "real_config.json"
            dst = root / "trial_config.json"
            src.write_text(json.dumps({
                "devices": [{"ip": "192.168.86.57", "name": "BeatBaton", "model": "WiiM Pro"}],
                "leader": "BeatBaton",
                "auto_join": True,
                "youtube": {
                    "client_id": "id.apps.googleusercontent.com",
                    "client_secret": "do-not-copy-secret",
                    "refresh_token": "do-not-copy-refresh",
                },
            }), encoding="utf-8")

            dashboard._prepare_trial_config(src, dst)
            copied = json.loads(dst.read_text(encoding="utf-8"))
            self.assertEqual(copied["leader"], "BeatBaton")
            self.assertEqual(len(copied["devices"]), 1)
            self.assertFalse(copied["auto_join"])
            self.assertFalse(copied["auto_update"])
            self.assertNotIn("youtube", copied)
            self.assertEqual(stat.S_IMODE(dst.stat().st_mode), 0o600)

    def test_startup_lines_for_single_port_trial_omits_default_port(self):
        lines = dashboard.startup_lines("BeatBaton", "127.0.0.1", 54321, None, also_port=None)
        self.assertEqual(len(lines), 2)
        self.assertIn("http://127.0.0.1:54321", lines[1])
        self.assertNotIn("8377", "\n".join(lines))


class VersionPinTests(unittest.TestCase):
    def test_python_and_node_version_files_are_exact_semver_pins(self):
        py_ver = dev.pinned_python_version(dev.HERE)
        self.assertRegex(py_ver, r"^\d+\.\d+\.\d+$")
        node_ver = (dev.HERE / ".node-version").read_text(encoding="utf-8").strip()
        self.assertRegex(node_ver, r"^\d+\.\d+\.\d+$")

    def test_service_and_ruff_match_python_version_pin(self):
        major, minor = dev.pinned_python_version(dev.HERE).split(".")[:2]
        self.assertTrue(service.PYTHON.endswith(f"python{major}.{minor}"), service.PYTHON)
        ruff_cfg = (dev.HERE / ".ruff.toml").read_text(encoding="utf-8")
        self.assertIn(f'target-version = "py{major}{minor}"', ruff_cfg)

    def test_auto_release_runs_on_the_runners_own_python(self):
        # The Mac waits for Auto Release's commit before it updates itself, and downloading the pinned
        # Python was more than half of that job. So release.py has to run on the runner's Python 3.12.
        # This catches newer syntax; the CI workflow runs the release tests on that Python for the rest.
        workflows = dev.HERE / ".github" / "workflows"
        self.assertNotIn("actions/setup-python", (workflows / "release.yml").read_text(encoding="utf-8"))
        self.assertIn('/usr/bin/python3 -m unittest discover -s tests -p "test_release*.py"',
                      (workflows / "ci.yml").read_text(encoding="utf-8"))
        # What Auto Release runs: the shim, the release tool, and house/webbuild.py (which builds web/ into the Mac's folder).
        for name in ("release.py", "tools/release.py", "house/webbuild.py"):
            ast.parse((dev.HERE / name).read_text(encoding="utf-8"), feature_version=(3, 12))

    def test_workflows_pin_actions_runners_and_tools(self):
        workflows = sorted((dev.HERE / ".github" / "workflows").glob("*.yml"))
        self.assertTrue(workflows)
        for wf in workflows:
            text = wf.read_text(encoding="utf-8")
            self.assertNotIn("ubuntu-latest", text, wf.name)
            self.assertNotRegex(text, r"^\s*python-version:", wf.name)
            self.assertNotRegex(text, r"^\s*node-version:", wf.name)
            for match in re.finditer(r"uses:\s*([^\s#]+)", text):
                ref = match.group(1)
                if not ref.startswith("./"):
                    self.assertRegex(ref, r"^[^@]+@[0-9a-f]{40}$", f"{wf.name}: unpinned action {ref}")
            for match in re.finditer(r"pip install[^\n]*?\bruff(\S*)", text):
                self.assertEqual(match.group(1), "==$(cat", f"{wf.name}: ruff's version is .ruff-version's")

    def test_each_linter_is_pinned_in_one_file_that_ci_reads(self):
        ci = (dev.HERE / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        self.assertRegex((dev.HERE / ".ruff-version").read_text(encoding="utf-8"), r"^\d+\.\d+\.\d+\n$")
        self.assertRegex((dev.HERE / ".actionlint-version").read_text(encoding="utf-8"),
                         r"^\d+\.\d+\.\d+ [0-9a-f]{64}\n$")
        self.assertIn('"ruff==$(cat .ruff-version)"', ci)
        self.assertIn("read -r version sum < .actionlint-version", ci)
        self.assertIn("sha256sum -c", ci)


class LintCheckTests(unittest.TestCase):
    """`dev.py check` runs ruff and actionlint where they are installed. The tools here are stand-ins:
    the Mac and the bare copy that gates an update have neither."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / ".ruff-version").write_text("1.2.3\n", encoding="utf-8")
        (self.root / ".actionlint-version").write_text("4.5.6 " + "0" * 64 + "\n", encoding="utf-8")
        (self.root / ".github" / "workflows").mkdir(parents=True)
        (self.root / ".github" / "workflows" / "ci.yml").write_text("name: CI\n", encoding="utf-8")
        self.bin = self.root / "bin"
        self.bin.mkdir()

    def tool(self, name, version, exit_code=0):
        path = self.bin / name
        path.write_text(f'#!/bin/sh\ncase "$1" in *version) echo "{name} {version}"; exit 0;; esac\n'
                        f'echo "asked: $*"\nexit {exit_code}\n', encoding="utf-8")
        path.chmod(0o755)

    def run_lint(self):
        with mock.patch.dict(os.environ, {"PATH": str(self.bin)}):
            return dev.lint_checks(self.root)

    def test_a_missing_tool_is_skipped_and_says_how_to_get_it(self):
        ruff, actionlint = self.run_lint()
        self.assertTrue(ruff[0].startswith("skipped ruff: not installed (pipx install ruff==1.2.3)"), ruff[0])
        self.assertIn("brew install actionlint", actionlint[0])
        self.assertIn("4.5.6", actionlint[0])
        self.assertEqual((ruff[1], actionlint[1]), ([], []))

    def test_the_pinned_version_passes(self):
        self.tool("ruff", "1.2.3")
        self.tool("actionlint", "4.5.6")
        self.assertEqual(self.run_lint(), [("ruff", []), ("actionlint", [])])

    def test_another_version_is_named_and_is_not_a_failure(self):
        self.tool("ruff", "9.9.9")
        label, problems = self.run_lint()[0]
        self.assertEqual((label, problems), ("ruff 9.9.9 here, CI runs 1.2.3 (.ruff-version)", []))

    def test_what_a_tool_finds_is_a_failure(self):
        self.tool("actionlint", "4.5.6", exit_code=1)
        self.assertEqual(self.run_lint()[1], ("actionlint", ["asked: .github/workflows/ci.yml"]))


class WebFolderTests(unittest.TestCase):
    """web/ (the new page, epic #61) has its own toolchain: it is left out of the stdlib-only rule,
    kept in the secret scan, held to the no em dash rule, and its checks run only when they can."""

    def test_is_left_out_of_the_stdlib_rule_but_not_the_secret_scan(self):
        self.assertFalse(dev.is_stdlib_python_path("web/tools/build.py"))
        self.assertEqual(dev.scan_text_for_secrets("key = 'AKIA" + "ABCDEFGHIJKLMNOP'", "web/src/api/x.ts")[0][:16],
                         "web/src/api/x.ts")
        self.assertIsNotNone(dev.is_forbidden_path("web/.env.local"))

    def test_installed_packages_the_build_and_screenshots_are_never_scanned(self):
        for rel in ("web/node_modules/react/index.js", "web/dist/index.html", "web/.shots/63.png"):
            self.assertTrue(dev.is_web_unscanned(rel), rel)
        self.assertFalse(dev.is_web_unscanned("web/src/main.tsx"))
        self.assertFalse(dev.is_web_unscanned("web/node_modules_notes.md"))
        with tempfile.TemporaryDirectory() as tmp:        # a bare copy has no .git: the scan walks the folder
            root = Path(tmp)
            for rel in ("web/src/main.tsx", "web/node_modules/a/index.js", "web/dist/index.html", "web/.shots/a.png"):
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text("x", encoding="utf-8")
            self.assertEqual(dev.repo_files(root), ["web/src/main.tsx"])

    def test_a_bare_copy_walk_never_enters_the_unscanned_folders(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            kept = ["a/z.txt", "a-b.txt", "web/node_modules_notes.md", "web/src/main.tsx"]
            skipped = ["web/node_modules/a/index.js", "web/dist/index.html", "web/.shots/a.png",
                       "house/static/next/index.html", "onair/__pycache__/x.cpython-314.pyc", "onair/x.pyc"]
            for rel in kept + skipped:
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text("x", encoding="utf-8")
            walked = []
            real_walk = os.walk

            def spy(top):
                for folder, subfolders, names in real_walk(top):
                    walked.append(Path(folder).relative_to(root).as_posix())
                    yield folder, subfolders, names
            with mock.patch.object(dev.os, "walk", spy):
                found = dev.repo_files(root)
            self.assertEqual(found, ["a/z.txt", "a-b.txt", "web/node_modules_notes.md", "web/src/main.tsx"])
            self.assertIn("web/src", walked)
            for folder in ("web/node_modules", "web/dist", "web/.shots", "house/static/next", "onair/__pycache__"):
                self.assertNotIn(folder, walked)

    def test_packages_are_installed_again_when_the_lockfile_has_moved_on(self):
        locked = {
            "": {"name": "web"},
            "node_modules/react": {"version": "1.0.0", "resolved": "r", "integrity": "i"},
            "node_modules/other-platform": {"version": "1.0.0", "optional": True, "os": ["aix"]},
        }
        installed = {"node_modules/react": dict(locked["node_modules/react"])}
        with tempfile.TemporaryDirectory() as tmp:
            web = Path(tmp)

            def write(rel, packages):
                (web / rel).write_text(json.dumps({"lockfileVersion": 3, "packages": packages}), encoding="utf-8")
            write("package-lock.json", locked)
            self.assertTrue(dev._web_install_stale(web), "nothing installed")
            (web / "node_modules").mkdir()
            self.assertTrue(dev._web_install_stale(web), "npm left no record of what it installed")
            write("node_modules/.package-lock.json", installed)
            self.assertFalse(dev._web_install_stale(web), "no root entry and no other platform's package is normal")
            write("package-lock.json", {**locked, "node_modules/react": {**installed["node_modules/react"],
                                                                         "version": "1.0.1"}})
            self.assertTrue(dev._web_install_stale(web), "a locked version changed")
            write("package-lock.json", {**locked, "node_modules/new": {"version": "2.0.0"}})
            self.assertTrue(dev._web_install_stale(web), "a package was added")
            write("package-lock.json", {"": locked[""]})
            self.assertTrue(dev._web_install_stale(web), "a package was removed")
            write("package-lock.json", locked)
            (web / "node_modules" / ".package-lock.json").write_text("{half", encoding="utf-8")
            self.assertTrue(dev._web_install_stale(web), "a broken record")

    def test_a_backslash_path_to_the_kept_built_file_is_still_kept(self):
        from unittest import mock
        with mock.patch.object(dev, "staged_files", return_value=["house\\static\\next\\.gitkeep"]):
            self.assertEqual(dev.scan_secrets(staged=True, root=dev.HERE), [])

    def test_no_em_dashes_in_the_words_on_screen(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            files = {
                "web/src/features/more/index.tsx": "export const t = 'a \u2014 b';\n",
                "web/src/theme/theme.css": "/* a \u2014 b */\n",
                "web/index.html": "<title>a \u2014 b</title>\n",
                "web/README.md": "a \u2014 b\n",
                "web/node_modules/x/README.md": "a \u2014 b\n",
                "web/dist/index.html": "a \u2014 b\n",
                "web/package.json": '{"description": "a \u2014 b"}\n',
            }
            for rel, text in files.items():
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(text, encoding="utf-8")
            found = dev.check_em_dashes(list(files), root)
            self.assertEqual(sorted(f.split(":")[0] for f in found),
                             ["web/README.md", "web/index.html", "web/src/features/more/index.tsx", "web/src/theme/theme.css"])

    def test_checks_are_skipped_when_they_cannot_run_and_say_so(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            label, problems = dev.web_checks(root)
            self.assertIn("skipped", label)
            self.assertIn("no web/ folder", label)
            (root / "web").mkdir()
            (root / "web" / "package.json").write_text("{}", encoding="utf-8")
            from unittest import mock
            ran = []

            def fake_run(cmd, **kwargs):                                    # Node is here, the packages are not
                ran.append(cmd[1:])
                return subprocess.CompletedProcess(cmd, 0, "", "")
            with mock.patch.object(dev.shutil, "which", return_value="/usr/bin/fake"), \
                    mock.patch.object(dev.subprocess, "run", fake_run):
                label, problems = dev.web_checks(root)
            self.assertEqual(ran, [["ci"], ["run", "check"]], "installs first, then checks")
            self.assertEqual(problems, [])

            def failing_install(cmd, **kwargs):
                return subprocess.CompletedProcess(cmd, 1, "", "offline")
            with mock.patch.object(dev.shutil, "which", return_value="/usr/bin/fake"), \
                    mock.patch.object(dev.subprocess, "run", failing_install):
                label, problems = dev.web_checks(root)
            self.assertIn("`npm ci` failed", label)
            self.assertEqual(problems, ["offline"])                         # a failed install is a failure

            def hanging_install(cmd, **kwargs):
                raise subprocess.TimeoutExpired(cmd, kwargs["timeout"])
            with mock.patch.object(dev.shutil, "which", return_value="/usr/bin/fake"), \
                    mock.patch.object(dev.subprocess, "run", hanging_install), \
                    mock.patch.object(dev, "_node_too_old", return_value=""):
                label, problems = dev.web_checks(root)
            self.assertIn("`npm ci` failed", label)
            self.assertIn("did not finish", problems[0])                    # a hung install ends, as a failure

            (root / ".node-version").write_text("26.15.1\n", encoding="utf-8")

            def node_version(text):
                return lambda cmd, **kw: subprocess.CompletedProcess(cmd, 0, text, "")
            with mock.patch.object(dev.subprocess, "run", node_version("v24.5.0\n")):
                self.assertIn("older than the pinned 26.15.1", dev._node_too_old("/usr/bin/fake", root))
            with mock.patch.object(dev.subprocess, "run", node_version("v26.15.1\n")):
                self.assertEqual(dev._node_too_old("/usr/bin/fake", root), "")
            with mock.patch.object(dev.subprocess, "run", node_version("v27.0.0\n")):
                self.assertEqual(dev._node_too_old("/usr/bin/fake", root), "")
            with mock.patch.object(dev.shutil, "which", return_value="/usr/bin/fake"), \
                    mock.patch.object(dev.subprocess, "run", node_version("v24.5.0\n")):
                label, problems = dev.web_checks(root)                      # too old: stops with a clear sentence
            self.assertIn("Node is too old", label)
            self.assertIn("brew upgrade node", problems[0])
            with mock.patch.object(dev.shutil, "which", return_value=None):
                label, problems = dev.web_checks(root)                      # a bare copy with no Node on the path
            self.assertIn("Node not found", label)
            label, problems = dev.web_checks(root, enabled=False)
            self.assertIn("CI runs them", label)
            self.assertEqual(problems, [])

    def test_the_project_is_pinned_and_built_to_run_anywhere(self):
        web = dev.HERE / "web"
        package = json.loads((web / "package.json").read_text(encoding="utf-8"))
        for group in ("dependencies", "devDependencies"):
            for name, version in package.get(group, {}).items():
                self.assertRegex(version, r"^\d+\.\d+\.\d+$", f"web/package.json: {name} is not an exact version")
        self.assertTrue((web / "package-lock.json").is_file())
        self.assertIn("save-exact=true", (web / ".npmrc").read_text(encoding="utf-8"))
        self.assertIn("base: './'", (web / "vite.config.ts").read_text(encoding="utf-8"))   # relative links
        ignored = (dev.HERE / ".gitignore").read_text(encoding="utf-8").splitlines()
        for entry in ("web/node_modules/", "web/dist/", "web/.shots/"):
            self.assertIn(entry, ignored)

    def test_a_merge_does_not_stop_the_checks_of_the_one_before(self):
        text = (dev.HERE / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        self.assertIn("group: ci-${{ github.event_name == 'push' && github.sha || github.ref }}", text)

    def test_ci_is_still_one_job_that_runs_the_web_checks_when_web_changed(self):
        text = (dev.HERE / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        self.assertEqual(len(re.findall(r"^\s+runs-on:", text, re.M)), 1, "ci.yml must stay one billed job")
        self.assertIn("working-directory: web", text)
        self.assertIn("npm ci", text)
        self.assertIn("npm run check", text)
        self.assertIn("steps.web.outputs.changed == 'true'", text)
        self.assertIn("cache: npm", text)
        self.assertIn("dev.py check --python current --no-web", text)


class CommandMentionTests(unittest.TestCase):
    """A `python3 ...` command that the pages, the tools' own messages, the docs, or the GitHub
    workflows name must be a script or module that exists. v26 moved tls.py, youtube.py and traits.py
    into packages, and the /https page went on telling people to run `python3 tls.py status`."""

    PACKAGES = ("onair", "house", "tools")
    COMMAND = re.compile(r"python3(?:\.\d+)?\s+(-m\s+)?([\w./-]+)")

    def _mentions(self):
        root = dev.HERE
        files = [root / name for name in ("README.md", "AGENTS.md", "CLAUDE.md", "changelog.d/README.md")]
        files.extend(sorted(root.glob("*.py")))  # the root scripts' own usage lines and messages
        # tests/ is left out: these tests have to name the old command to say it must not come back.
        for folder, patterns in (("onair", ("*.py",)), ("house", ("*.py", "*.html")), ("tools", ("*.py",)),
                                 (".agents/skills", ("*.md",)), (".claude/commands", ("*.md",)),
                                 ("docs/agents", ("*.md",)),
                                 (".github", ("*.yml", "*.md", "*.py"))):
            for pattern in patterns:
                files.extend(sorted((root / folder).rglob(pattern)))
        for path in files:
            if not path.is_file():
                continue
            text = path.read_text(encoding="utf-8")
            for lineno, line in enumerate(text.splitlines(), 1):
                for as_module, target in self.COMMAND.findall(line):
                    yield f"{path.relative_to(root).as_posix()}:{lineno}", bool(as_module), target.rstrip(".")

    def test_every_mentioned_command_exists(self):
        root = dev.HERE
        seen = 0
        for where, as_module, target in self._mentions():
            if as_module:
                if target.split(".")[0] not in self.PACKAGES:
                    continue                     # python3 -m unittest and the like
                found = (root / (target.replace(".", "/") + ".py")).is_file()
            elif target.endswith(".py") and not target.startswith(("/", "~")):
                found = (root / target).is_file()
            else:
                continue
            seen += 1
            self.assertTrue(found, f"{where}: `python3 {'-m ' if as_module else ''}{target}` names nothing that exists")
        self.assertGreater(seen, 20)             # the scan itself still finds the commands


if __name__ == "__main__":
    unittest.main()
