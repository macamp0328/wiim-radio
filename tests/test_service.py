"""Offline tests for service.py: the launchd job and the git hook that restarts the dashboard.
Run from the project folder:  python3 -m unittest discover tests
"""
import ast
import contextlib
import fcntl
import io
import os
import json
import plistlib
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from house import service                   # noqa: E402

ROOT = Path("/Users/someone/dev/wiim-radio")
_SCRATCH = tempfile.TemporaryDirectory()
_DEPLOY = mock.patch.object(service, "deploy_file", lambda: Path(_SCRATCH.name) / "deploy.json")


def setUpModule():
    # No test here may read or write the real main folder's deploy.json. Tests about it use their own.
    _DEPLOY.start()


def tearDownModule():
    _DEPLOY.stop()
    _SCRATCH.cleanup()


class AgentTests(unittest.TestCase):
    def test_runs_the_main_folder_dashboard_with_the_pinned_python(self):
        job = service.agent(ROOT)
        self.assertEqual(service.PYTHON, "/opt/homebrew/bin/python3.14")
        self.assertEqual(job["ProgramArguments"], [service.PYTHON, "-u", f"{ROOT}/dashboard.py"])
        self.assertEqual(job["WorkingDirectory"], str(ROOT))

    def test_starts_at_login_and_comes_back(self):
        job = service.agent(ROOT)
        self.assertTrue(job["RunAtLoad"])
        self.assertTrue(job["KeepAlive"])
        self.assertGreaterEqual(job["ThrottleInterval"], 10)

    def test_marks_the_dashboard_as_hosted_so_it_may_update_itself(self):
        self.assertEqual(service.agent(ROOT)["EnvironmentVariables"], {"ONAIR_HOSTED": "1"})

    def test_is_a_valid_property_list(self):
        self.assertEqual(plistlib.loads(plistlib.dumps(service.agent(ROOT)))["Label"], service.LABEL)

    def test_python_falls_back_when_pinned_binary_is_missing(self):
        with mock.patch.object(service, "PYTHON", "/nonexistent/python3.14"), \
                mock.patch.object(service.shutil, "which", lambda name: None):
            self.assertEqual(service._python(), sys.executable)

    def test_service_stays_parseable_on_python_3_9(self):
        # Hammerspoon's onair.lua may still invoke service.py with macOS /usr/bin/python3 (3.9).
        for path in (service.HERE / "service.py", Path(service.__file__)):
            src = path.read_text(encoding="utf-8")
            ast.parse(src, filename=str(path), feature_version=(3, 9))


class HookTests(unittest.TestCase):
    def setUp(self):
        self.text = service.hook_script(ROOT)

    def test_is_marked_as_ours_so_it_can_be_replaced_and_removed(self):
        self.assertIn(service.HOOK_MARK, self.text)
        self.assertTrue(self.text.startswith("#!/bin/sh\n"))

    def test_only_acts_in_the_main_folder_on_main(self):
        self.assertIn(f'= "{ROOT}" ] || exit 0', self.text)      # not in a worktree
        self.assertIn('= "main" ] || exit 0', self.text)         # not on another branch

    def test_restarts_quietly_where_the_service_is_not_installed(self):
        self.assertIn(f'"{ROOT}/service.py" restart --if-installed', self.text)

    def test_covers_merge_commit_and_rebase(self):
        self.assertEqual(set(service.HOOKS), {"post-merge", "post-commit", "post-rewrite"})


class ReportTests(unittest.TestCase):
    def say(self, now, head="abc1234", reachable=()):
        with mock.patch.object(service, "_git", lambda *a: head), \
                mock.patch.object(service, "blocked_from_streamers", lambda: list(reachable)), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            code = service.report(now)
        return code, out.getvalue()

    def test_latest_commit_but_blocked_from_the_local_network_says_how_to_allow_it(self):
        code, text = self.say({"commit": "abc1234", "started": 0, "folder": str(service.ROOT)},
                              reachable=["BeatBaton", "newnewnew"])
        self.assertEqual(code, 2)
        self.assertIn("this command can reach BeatBaton, newnewnew", text)
        self.assertIn("Privacy & Security > Local Network", text)

    def test_running_the_latest_commit(self):
        code, text = self.say({"commit": "abc1234", "started": 0, "folder": str(service.ROOT)})
        self.assertEqual(code, 0)
        self.assertIn("running commit abc1234, the latest", text)

    def test_running_an_older_commit_is_not_ok(self):
        code, text = self.say({"commit": "0000000", "started": 0, "folder": str(service.ROOT)})
        self.assertEqual(code, 1)
        self.assertIn("the main folder is at abc1234", text)

    def test_running_from_somewhere_else_is_not_ok(self):
        code, text = self.say({"commit": "abc1234", "started": 0, "folder": "/tmp/worktree"})
        self.assertEqual(code, 1)
        self.assertIn("not the main folder", text)

    def test_not_answering_is_not_ok(self):
        code, text = self.say(None)
        self.assertEqual(code, 1)
        self.assertIn("NOT answering", text)



class MenuHostTests(unittest.TestCase):
    """With no launchd job, the menu bar item is the host: it starts `run` again whenever it exits."""

    def setUp(self):
        self.asked, self.waited = [], []
        self.now = {"commit": "abc1234", "started": 1.0, "folder": str(service.ROOT), "pid": 4242}
        for name, fake in (("installed", lambda: False), ("running", lambda: self.now),
                           ("_ask_to_exit", self.asked.append), ("_git", lambda *a: "abc1234"),
                           ("blocked_from_streamers", lambda rows=None: []),
                           ("wait_for_start", lambda after: self.waited.append(after) or self.now)):
            patch = mock.patch.object(service, name, fake)
            patch.start()
            self.addCleanup(patch.stop)

    def quietly(self, call, *args):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = call(*args)
        return code, out.getvalue()

    def test_restart_asks_the_running_dashboard_to_exit_and_waits_for_the_next(self):
        code, _ = self.quietly(service.restart)
        self.assertEqual((code, self.asked, len(self.waited)), (0, [self.now], 1))

    def test_restart_leaves_a_copy_running_from_another_folder_alone(self):
        self.now = dict(self.now, folder="/tmp/some-worktree")
        code, text = self.quietly(service.restart)
        self.assertEqual((code, self.asked), (1, []))
        self.assertIn("not the main folder", text)

    def test_hook_restart_does_nothing_where_nothing_hosts_the_dashboard(self):
        self.now = None
        code, _ = self.quietly(service.restart, True)
        self.assertEqual((code, self.asked, self.waited), (0, [], []))

    def test_restart_from_the_menu_waits_for_it_to_be_started_when_it_was_down(self):
        self.now = None
        self.quietly(service.restart)
        self.assertEqual((self.asked, len(self.waited)), ([], 1))

    def test_stop_is_for_the_menu_hosted_dashboard_only(self):
        with mock.patch.object(service, "installed", lambda: True):
            service.stop()
        self.assertEqual(self.asked, [])

    def test_run_refuses_to_start_a_second_copy_beside_launchd(self):
        with mock.patch.object(service, "installed", lambda: True), \
                mock.patch.object(service.os, "execv") as become:
            code, _ = self.quietly(service.run)
        self.assertEqual(code, service.HOSTED_ELSEWHERE)
        become.assert_not_called()

    def test_the_permission_is_named_after_whoever_hosts_it(self):
        self.assertEqual(service.permission_name(), "Hammerspoon")
        with mock.patch.object(service, "installed", lambda: True):
            self.assertEqual(service.permission_name(), "Python")


class BlockedTests(unittest.TestCase):
    """Telling "macOS is blocking the service" apart from "the streamers are all switched off"."""

    def ask(self, rows, reachable):
        answer = mock.MagicMock()
        answer.__enter__.return_value = io.StringIO(__import__("json").dumps({"devices": rows}))
        found = [mock.Mock(ip=ip) for ip in reachable]
        for f in found:
            f.name = {"10.0.0.1": "BeatBaton", "10.0.0.2": "old funk"}[f.ip]
        with mock.patch.object(service.urllib.request, "urlopen", return_value=answer), \
                mock.patch.object(service.wiim, "probe_known", lambda ips, **kw: found):
            return service.blocked_from_streamers()

    ROWS_ALL_OFF = [{"ip": "10.0.0.1", "name": "BeatBaton", "ok": False}, {"ip": "10.0.0.2", "name": "old funk", "ok": False}]

    def test_dashboard_sees_none_but_this_command_reaches_some(self):
        self.assertEqual(self.ask(self.ROWS_ALL_OFF, ["10.0.0.1"]), ["BeatBaton"])

    def test_everything_really_is_switched_off(self):
        self.assertEqual(self.ask(self.ROWS_ALL_OFF, []), [])

    def test_dashboard_reaching_even_one_streamer_is_not_blocked(self):
        rows = [dict(self.ROWS_ALL_OFF[0], ok=True), self.ROWS_ALL_OFF[1]]
        self.assertEqual(self.ask(rows, ["10.0.0.1"]), [])


class SnapshotTests(unittest.TestCase):
    """What the menu bar item is told."""

    def take(self, now, rows, head="abc1234", reachable=()):
        with mock.patch.object(service, "running", lambda: now), \
                mock.patch.object(service, "installed", lambda: True), \
                mock.patch.object(service, "_git", lambda *a: head), \
                mock.patch.object(service, "seen_streamers", lambda: rows), \
                mock.patch.object(service, "permission_name", lambda: "Hammerspoon"), \
                mock.patch.object(service.wiim, "probe_known",
                                  lambda ips, **kw: [mock.Mock(**{"name": n}) for n in reachable]):
            return service.snapshot()

    def test_serving_the_latest_code_with_one_streamer_off(self):
        got = self.take({"commit": "abc1234", "started": 86400.0, "folder": str(service.ROOT), "pid": 7},
                        [{"ip": "10.0.0.1", "name": "BeatBaton", "ok": True},
                         {"ip": "10.0.0.2", "name": "old funk", "ok": False}])
        self.assertTrue(got["serving"] and got["latest"] and got["launchd"])
        self.assertEqual(got["streamers"], [{"name": "BeatBaton", "on": True}, {"name": "old funk", "on": False}])
        self.assertEqual(got["blocked"], [])
        self.assertTrue(got["since"])
        json.dumps(got)                                   # it is printed as JSON

    def test_serving_older_code_is_not_latest(self):
        got = self.take({"commit": "0000000", "started": 1.0, "folder": str(service.ROOT), "pid": 7}, [])
        self.assertTrue(got["serving"])
        self.assertFalse(got["latest"])
        self.assertEqual(got["wanted"], "abc1234")

    def test_not_answering(self):
        got = self.take(None, None)
        self.assertFalse(got["serving"] or got["latest"])
        self.assertEqual((got["commit"], got["since"], got["streamers"], got["blocked"]), ("", "", [], []))


def git(folder, *args):
    done = subprocess.run(["/usr/bin/git", "-C", str(folder), "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                           *args], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    return done.stdout.strip()


class TwoRepositories(unittest.TestCase):
    """Real throwaway repositories: a stand-in for GitHub and a clone of it standing in for the Mac."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name).resolve()
        self.github, self.mac = base / "github", base / "mac"
        self.github.mkdir()
        git(self.github, "init", "--quiet", "-b", "main")
        self.commit(self.github, "one")
        git(base, "clone", "--quiet", str(self.github), str(self.mac))
        self.restarts = 0
        self.serving = self.head(self.mac)                # the commit the pretend dashboard is running
        for name, fake in (("ROOT", self.mac), ("running", self.fake_running),
                           ("restart", self.fake_restart), ("blocked_from_streamers", lambda rows=None: [])):
            patch = mock.patch.object(service, name, fake)
            patch.start()
            self.addCleanup(patch.stop)
        self.addCleanup(self.tmp.cleanup)

    def commit(self, folder, text):
        (folder / "file.txt").write_text(text)
        git(folder, "add", "file.txt")
        git(folder, "commit", "--quiet", "-m", text)

    def head(self, folder):
        return git(folder, "rev-parse", "--short", "HEAD")

    def fake_running(self):
        return {"commit": self.serving, "started": 1.0, "folder": str(self.mac), "pid": 4242}

    def fake_restart(self, only_if_installed=False, note=True):
        self.restarts += 1
        self.restart_noted = note
        self.serving = self.head(self.mac)
        return 0

    def update(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = service.update()
        return code, out.getvalue()


class UpdateTests(TwoRepositories):
    """`update`, the menu's "Update to latest main"."""

    def test_already_on_the_latest_leaves_the_dashboard_running(self):
        code, text = self.update()
        self.assertEqual((code, self.restarts), (0, 0))
        self.assertIn("Already on the latest main", text)

    def test_new_commits_are_pulled_and_the_dashboard_restarted_once(self):
        self.commit(self.github, "two")
        self.commit(self.github, "three")
        marker = self.mac / "hook-ran"
        hook = self.mac / ".git" / "hooks" / "post-merge"
        hook.write_text(f"#!/bin/sh\ntouch '{marker}'\n")
        hook.chmod(0o755)
        code, text = self.update()
        self.assertEqual((code, self.restarts), (0, 1))
        self.assertIn("2 new commits", text)
        self.assertEqual(self.head(self.mac), self.head(self.github))
        self.assertFalse(marker.exists(), "the post-merge hook would have restarted it a second time")

    def test_latest_code_that_is_not_running_yet_is_started(self):
        self.serving = "0000000"
        code, _ = self.update()
        self.assertEqual((code, self.restarts), (0, 1))

    def test_uncommitted_changes_stop_it(self):
        self.commit(self.github, "two")
        before = self.head(self.mac)
        (self.mac / "file.txt").write_text("edited by hand")
        code, text = self.update()
        self.assertEqual((code, self.restarts, self.head(self.mac)), (1, 0, before))
        self.assertIn("changes that are not committed", text)

    def test_another_branch_stops_it(self):
        git(self.mac, "checkout", "--quiet", "-b", "experiment")
        code, text = self.update()
        self.assertEqual((code, self.restarts), (1, 0))
        self.assertIn("not on the main branch", text)

    def test_local_commits_github_does_not_have_are_kept(self):
        self.commit(self.mac, "local work")
        self.serving = self.head(self.mac)
        code, text = self.update()
        self.assertEqual((code, self.restarts), (0, 0))
        self.assertIn("ahead of GitHub", text)

    def test_histories_that_split_stop_it(self):
        self.commit(self.github, "theirs")
        self.commit(self.mac, "ours")
        before = self.head(self.mac)
        code, text = self.update()
        self.assertEqual((code, self.restarts, self.head(self.mac)), (1, 0, before))
        self.assertIn("separate ways", text)

    def test_github_out_of_reach_stops_it(self):
        git(self.mac, "remote", "set-url", "origin", str(self.github) + "-gone")
        code, text = self.update()
        self.assertEqual((code, self.restarts), (1, 0))
        self.assertIn("could not reach GitHub", text)


class DeployTestCase(TwoRepositories):
    """The same two repositories, with a deploy.json of their own and a test gate that is faked."""

    def setUp(self):
        super().setUp()
        self.gate = []                                    # every commit the test gate was asked about
        self.passes = True
        for name, fake in (("deploy_file", lambda: self.mac / "deploy.json"), ("preflight", self.fake_preflight)):
            patch = mock.patch.object(service, name, fake)
            patch.start()
            self.addCleanup(patch.stop)

    def fake_preflight(self, commit):
        self.gate.append(commit)
        return (True, "") if self.passes else (False, "FAILED (failures=1)")

    def full(self, folder):
        return git(folder, "rev-parse", "HEAD")

    def back(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = service.back()
        return code, out.getvalue()

    def pull_by_hand(self):
        """Main moved in the main folder without `update` or the dashboard: a `git pull` typed there."""
        git(self.mac, "pull", "--quiet", "--ff-only", "origin", "main")

    @contextlib.contextmanager
    def someone_else_moving_main(self):
        """Another program holds the deploy lock, as `update`, `back` or the dashboard would."""
        with open(service.deploy_file().with_name("deploy.lock"), "a") as handle:
            fcntl.flock(handle, fcntl.LOCK_EX)
            try:
                with mock.patch.object(service, "LOCK_WAIT", 0.3):
                    yield
            finally:
                fcntl.flock(handle, fcntl.LOCK_UN)


class DeployStateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "deploy.json"
        patch = mock.patch.object(service, "deploy_file", lambda: self.path)
        patch.start()
        self.addCleanup(patch.stop)

    def test_nothing_remembered_at_first(self):
        self.assertEqual(service.deploy_state(), {})

    def test_remembers_and_forgets(self):
        service._remember(previous="aaa", held="bbb")
        service._remember(held=None, refused="ccc")
        self.assertEqual(service.deploy_state(), {"previous": "aaa", "refused": "ccc"})
        self.assertEqual(json.loads(self.path.read_text()), {"previous": "aaa", "refused": "ccc"})
        self.assertEqual([f.name for f in Path(self.tmp.name).iterdir()], ["deploy.json"])     # no temp file left

    def test_forgetting_what_was_never_there_writes_nothing(self):
        service._remember(held=None, refused=None)
        self.assertFalse(self.path.exists())

    def test_a_damaged_file_reads_as_nothing(self):
        for text in ("{not json", "[1, 2]", ""):
            self.path.write_text(text)
            self.assertEqual(service.deploy_state(), {}, text)

    def test_a_write_that_fails_leaves_the_old_file_and_no_temporary_one(self):
        service._remember(previous="aaa")
        with mock.patch.object(service.os, "replace", side_effect=OSError("disk full")), self.assertRaises(OSError):
            service._remember(held="bbb")
        self.assertEqual(service.deploy_state(), {"previous": "aaa"})
        self.assertEqual([f.name for f in Path(self.tmp.name).iterdir()], ["deploy.json"])

    def test_each_write_uses_a_temporary_file_of_its_own(self):
        # Two programs writing at once must not share one temporary name (review of pull request 5).
        names = []
        real = service.os.replace
        with mock.patch.object(service.os, "replace", lambda a, b: (names.append(a), real(a, b))[1]):
            service._remember(previous="aaa")
            service._remember(previous="bbb")
        self.assertEqual(len(set(names)), 2)

    def test_the_lock_lets_one_in_at_a_time_and_is_given_back(self):
        with service._deploy_lock(0) as first:
            with service._deploy_lock(0.2) as second:
                self.assertEqual((first, second), (True, False))
        with service._deploy_lock(0) as again:
            self.assertTrue(again)


class GitTests(unittest.TestCase):
    def test_a_git_command_that_hangs_reads_as_failed_not_as_a_wait_for_ever(self):
        hung = subprocess.TimeoutExpired("git", service.GIT_WAIT)
        with mock.patch.object(service.subprocess, "run", side_effect=hung) as run:
            done = service._git_run("status")
            self.assertEqual((done.returncode, done.stdout), (124, ""))
            self.assertEqual(run.call_args.kwargs["timeout"], service.GIT_WAIT)
            self.assertEqual(service._git("rev-parse", "HEAD"), "")

    def test_a_caller_that_names_its_own_limit_hears_when_it_runs_out(self):
        with mock.patch.object(service.subprocess, "run", side_effect=subprocess.TimeoutExpired("git", 60)):
            with self.assertRaises(subprocess.TimeoutExpired):
                service._git_run("fetch", timeout=60)


class AutoUpdateTests(DeployTestCase):
    """What the dashboard does every few minutes: `auto_update`."""

    def test_nothing_new(self):
        self.assertEqual(service.auto_update(), {"moved": False, "problem": False, "result": "up to date"})
        self.assertEqual((self.gate, service.deploy_state()), ([], {}))

    def test_new_code_that_passes_is_taken_and_the_old_noted(self):
        old = self.full(self.mac)
        self.commit(self.github, "two")
        marker = self.mac / "hook-ran"
        hook = self.mac / ".git" / "hooks" / "post-merge"
        hook.write_text(f"#!/bin/sh\ntouch '{marker}'\n")
        hook.chmod(0o755)
        found = service.auto_update()
        new = self.full(self.github)
        self.assertEqual((found["moved"], found["problem"]), (True, False))
        self.assertEqual(found["result"], f"updated from {old[:7]} to {new[:7]}")
        self.assertEqual((self.full(self.mac), self.gate), (new, [new]))
        self.assertEqual(service.deploy_state(), {"previous": old})
        self.assertEqual(self.restarts, 0, "restarting is the dashboard's own job")
        self.assertFalse(marker.exists(), "the post-merge hook would restart it as well")

    def test_new_code_that_fails_its_tests_is_refused_and_not_tried_again(self):
        old = self.full(self.mac)
        self.commit(self.github, "broken")
        self.passes = False
        first, second = service.auto_update(), service.auto_update()
        new = self.full(self.github)
        self.assertEqual(first, {"moved": False, "problem": True, "result": "the newest version failed its tests here"})
        self.assertEqual(second, first)
        self.assertEqual((self.full(self.mac), self.gate), (old, [new]))
        self.assertEqual(service.deploy_state(), {"refused": new, "refused_why": "FAILED (failures=1)"})

    def test_a_fix_after_a_refusal_is_tried_and_clears_it(self):
        self.commit(self.github, "broken")
        self.passes = False
        service.auto_update()
        self.commit(self.github, "fixed")
        self.passes = True
        self.assertTrue(service.auto_update()["moved"])
        self.assertEqual(self.full(self.mac), self.full(self.github))
        self.assertNotIn("refused", service.deploy_state())
        self.assertNotIn("refused_why", service.deploy_state())

    def test_uncommitted_changes_stop_it_before_anything_is_fetched_or_tested(self):
        self.commit(self.github, "two")
        before = self.full(self.mac)
        (self.mac / "file.txt").write_text("edited by hand")
        found = service.auto_update()
        self.assertEqual((found["moved"], found["problem"]), (False, True))
        self.assertIn("has changes that are not committed", found["result"])
        self.assertEqual((self.full(self.mac), self.gate), (before, []))

    def test_another_branch_stops_it(self):
        git(self.mac, "checkout", "--quiet", "-b", "experiment")
        found = service.auto_update()
        self.assertEqual((found["moved"], found["problem"], self.gate), (False, True, []))
        self.assertIn("is not on the main branch", found["result"])

    def test_github_out_of_reach_is_a_problem_but_changes_nothing(self):
        git(self.mac, "remote", "set-url", "origin", str(self.github) + "-gone")
        found = service.auto_update()
        self.assertEqual((found["moved"], found["problem"]), (False, True))
        self.assertIn("could not reach GitHub", found["result"])

    def test_being_ahead_of_github_is_not_a_problem(self):
        self.commit(self.mac, "local work")
        self.assertEqual(service.auto_update(), {"moved": False, "problem": False, "result": "this Mac's main is ahead of GitHub"})

    def test_histories_that_split_are_a_problem(self):
        self.commit(self.github, "theirs")
        self.commit(self.mac, "ours")
        found = service.auto_update()
        self.assertEqual((found["moved"], found["problem"], self.gate), (False, True, []))
        self.assertIn("separate ways", found["result"])

    def test_a_refusal_ends_when_main_is_moved_onto_that_version_by_hand(self):
        self.commit(self.github, "broken")
        self.passes = False
        service.auto_update()
        refused = self.full(self.github)
        self.assertEqual(service.in_force().get("refused"), refused)
        self.pull_by_hand()                               # no `update`, no dashboard: nothing has cleared the file
        self.assertEqual(service.deploy_state().get("refused"), refused)
        self.assertEqual(service.in_force(), {})          # yet nothing shows it as refused any more
        with contextlib.redirect_stdout(io.StringIO()) as out, mock.patch.object(service, "installed", lambda: False):
            service.status()
        self.assertNotIn("did not take", out.getvalue())
        self.assertEqual(service.auto_update()["result"], "up to date")
        self.assertEqual(service.deploy_state(), {})      # and the next look forgets it in the file too

    def test_update_by_hand_while_the_tests_run_is_not_undone_or_repeated(self):
        self.commit(self.github, "two")
        old, new = self.full(self.mac), self.full(self.github)

        def update_meanwhile(commit):
            self.gate.append(commit)
            self.update()
            return True, ""
        with mock.patch.object(service, "preflight", update_meanwhile):
            found = service.auto_update()
        self.assertEqual((found["moved"], found["problem"]), (False, False))
        self.assertIn("main moved here while", found["result"])
        self.assertEqual((self.full(self.mac), service.deploy_state()), (new, {"previous": old}))

    def test_failed_tests_are_not_held_against_a_version_when_main_moved_meanwhile(self):
        self.commit(self.github, "two")

        def fail_after_a_move(commit):
            self.update()
            return False, "FAILED (failures=1)"
        with mock.patch.object(service, "preflight", fail_after_a_move):
            found = service.auto_update()
        self.assertFalse(found["problem"])
        self.assertNotIn("refused", service.deploy_state())

    def test_another_program_moving_main_is_waited_for_then_left_to_it(self):
        self.commit(self.github, "two")
        old = self.full(self.mac)
        with self.someone_else_moving_main():
            found = service.auto_update()
            code, text = self.update()
        self.assertEqual((found["moved"], found["problem"], self.full(self.mac)), (False, False, old))
        self.assertEqual(self.gate, [self.full(self.github)])     # it tested, then found main was not its to move
        self.assertEqual((code, self.restarts), (1, 0))
        self.assertIn("something else is updating or going back", text)
        self.assertEqual(self.update()[0], 0)                      # and once the other is done, it goes through

    def test_being_stopped_mid_test_is_not_a_refusal(self):
        self.commit(self.github, "two")
        with mock.patch.object(service, "preflight", lambda commit: (False, service.STOPPED)):
            found = service.auto_update()
        self.assertEqual(found, {"moved": False, "problem": False, "result": "stopped while testing the newest version"})
        self.assertEqual(service.deploy_state(), {})

    def test_the_result_names_versions_when_the_change_log_does(self):
        for folder, text in ((self.github, "# Log\n\n## v4 (1 Jan 2027): Older\n"),):
            (folder / "CHANGELOG.md").write_text(text)
            git(folder, "add", "CHANGELOG.md")
            git(folder, "commit", "--quiet", "-m", "v4")
        service.auto_update()
        (self.github / "CHANGELOG.md").write_text("# Log\n\n## v5 (2 Jan 2027): Newer\n\n## v4 (1 Jan 2027): Older\n")
        git(self.github, "add", "CHANGELOG.md")
        git(self.github, "commit", "--quiet", "-m", "v5")
        old, found = self.head(self.mac), service.auto_update()
        self.assertEqual(found["result"], f"updated from v4 ({old}) to v5 ({self.head(self.github)})")


class BackTests(DeployTestCase):
    """`back`: go back one version and hold there."""

    def setUp(self):
        super().setUp()
        self.old = self.full(self.mac)
        self.commit(self.github, "two")
        service.auto_update()                             # the Mac is now on "two", with "one" noted
        self.new = self.full(self.mac)
        self.serving = self.head(self.mac)
        self.gate.clear()

    def test_goes_back_holds_and_restarts_without_noting_the_bad_version(self):
        code, text = self.back()
        self.assertEqual((code, self.full(self.mac), self.restarts, self.restart_noted), (0, self.old, 1, False))
        self.assertEqual(service.deploy_state(), {"held": self.new})
        self.assertIn(f"Gone back from {self.new[:7]} to {self.old[:7]}", text)
        self.assertEqual(self.full(self.github), self.new, "GitHub is not touched")

    def test_the_version_gone_back_from_is_not_taken_again(self):
        self.back()
        found = service.auto_update()
        self.assertEqual(found, {"moved": False, "problem": False, "result": "holding one version back"})
        self.assertEqual((self.full(self.mac), self.gate), (self.old, []))

    def test_updating_resumes_when_github_has_something_newer(self):
        self.back()
        self.commit(self.github, "three")
        self.assertTrue(service.auto_update()["moved"])
        self.assertEqual(self.full(self.mac), self.full(self.github))
        self.assertEqual(service.deploy_state(), {"previous": self.old})

    def test_update_by_hand_lifts_the_hold(self):
        self.back()
        code, _ = self.update()
        self.assertEqual((code, self.full(self.mac)), (0, self.new))
        self.assertEqual(service.deploy_state(), {"previous": self.old})

    def test_update_by_hand_forgets_a_refusal_and_asks_no_tests(self):
        self.commit(self.github, "broken")
        self.passes = False
        service.auto_update()
        self.gate.clear()
        code, _ = self.update()
        self.assertEqual((code, self.full(self.mac), self.gate), (0, self.full(self.github), []))
        self.assertNotIn("refused", service.deploy_state())

    def test_going_back_while_the_tests_run_wins_over_the_update(self):
        # The review's case: `back` is clicked during the 20 seconds a newer version is being tested.
        self.commit(self.github, "three")

        def go_back_meanwhile(commit):
            self.gate.append(commit)
            self.back()
            return True, ""
        with mock.patch.object(service, "preflight", go_back_meanwhile):
            found = service.auto_update()
        self.assertFalse(found["moved"])
        self.assertEqual(self.full(self.mac), self.old, "main stays where `back` put it")
        self.assertEqual(service.deploy_state(), {"held": self.new}, "and the hold is not written over")

    def test_a_hold_ends_when_main_is_moved_onto_that_version_by_hand(self):
        self.back()
        self.pull_by_hand()                               # back onto the held version, with no `update`
        self.assertEqual(service.deploy_state(), {"held": self.new})
        self.assertEqual(service.in_force(), {})
        with mock.patch.object(service, "installed", lambda: False), mock.patch.object(service, "seen_streamers", lambda: []):
            self.assertEqual(service.snapshot()["held"], "")
        with contextlib.redirect_stdout(io.StringIO()) as out, mock.patch.object(service, "installed", lambda: False):
            service.status()
        self.assertNotIn("Gone back one version", out.getvalue())
        self.assertEqual(service.auto_update()["result"], "up to date")
        self.assertEqual(service.deploy_state(), {})

    def test_a_hold_ends_when_main_is_moved_past_that_version_by_hand(self):
        self.back()
        self.commit(self.github, "three")
        self.pull_by_hand()
        self.assertEqual(service.in_force(), {})

    def test_the_restart_after_a_move_by_hand_forgets_the_hold_and_notes_where_it_was(self):
        self.back()
        self.serving = self.head(self.mac)                # the dashboard is running the version gone back to
        self.pull_by_hand()                               # the post-merge hook then runs `restart`
        service._note_previous(self.fake_running())
        self.assertEqual(service.deploy_state(), {"previous": self.old})

    def test_a_hold_still_in_force_is_left_alone_by_a_restart(self):
        self.back()
        self.serving = self.head(self.mac)
        service._note_previous(self.fake_running())
        self.assertEqual(service.deploy_state(), {"held": self.new})

    def test_another_program_moving_main_stops_it(self):
        with self.someone_else_moving_main():
            code, text = self.back()
        self.assertEqual((code, self.full(self.mac), self.restarts), (1, self.new, 0))
        self.assertIn("something else is updating or going back", text)

    def test_not_knowing_what_github_has_stops_it(self):
        # No origin/main to compare with: git answers 128, not 1, and that must not read as "safe".
        git(self.mac, "update-ref", "-d", "refs/remotes/origin/main")
        code, text = self.back()
        self.assertEqual((code, self.full(self.mac), self.restarts), (1, self.new, 0))
        self.assertIn("could not tell whether GitHub has everything", text)
        self.assertEqual(service.deploy_state(), {"previous": self.old})

    def test_a_version_is_named_by_asking_git_once(self):
        with mock.patch.object(service, "_LABELS", {}):
            first = service.label(self.new)
            with mock.patch.object(service, "_git_run", side_effect=AssertionError("asked git again")):
                self.assertEqual(service.label(self.new), first)
                self.assertEqual(service.label(""), "")
            self.assertEqual(service.label("f" * 40), "fffffff")      # not a commit here
            self.assertNotIn((str(self.mac), "f" * 40), service._LABELS, "an unknown commit is not remembered as one")
            service.label(self.new[:7])
            self.assertNotIn((str(self.mac), self.new[:7]), service._LABELS, "a short id could come to mean another commit")

    def test_there_is_only_one_step_back(self):
        self.back()
        code, text = self.back()
        self.assertEqual((code, self.full(self.mac), self.restarts), (1, self.old, 1))
        self.assertIn("no earlier version is noted", text)

    def test_nothing_noted_means_nothing_to_go_back_to(self):
        service._remember(previous=None)
        code, _ = self.back()
        self.assertEqual((code, self.full(self.mac), self.restarts), (1, self.new, 0))

    def test_a_noted_version_that_is_not_behind_this_one_is_ignored(self):
        self.commit(self.github, "elsewhere")
        service._remember(previous=self.full(self.github))        # ahead of the Mac, not behind it
        self.assertEqual(service.back_target(), "")
        self.assertEqual(self.back()[0], 1)

    def test_uncommitted_changes_stop_it(self):
        (self.mac / "file.txt").write_text("edited by hand")
        code, text = self.back()
        self.assertEqual((code, self.full(self.mac), self.restarts), (1, self.new, 0))
        self.assertIn("changes that are not committed", text)
        self.assertEqual((self.mac / "file.txt").read_text(), "edited by hand")

    def test_another_branch_stops_it(self):
        git(self.mac, "checkout", "--quiet", "-b", "experiment")
        code, text = self.back()
        self.assertEqual((code, self.restarts), (1, 0))
        self.assertIn("not on the main branch", text)

    def test_commits_github_does_not_have_are_not_dropped(self):
        self.commit(self.mac, "local work")
        here = self.full(self.mac)
        code, text = self.back()
        self.assertEqual((code, self.full(self.mac), self.restarts), (1, here, 0))
        self.assertIn("commits GitHub does not have", text)

    def test_files_git_does_not_track_survive(self):
        (self.mac / "config.json").write_text("{}")
        self.back()
        self.assertEqual((self.mac / "config.json").read_text(), "{}")

    def test_the_menu_is_told_what_back_would_do_and_what_is_held(self):
        def snapshot():
            with mock.patch.object(service, "installed", lambda: False), \
                    mock.patch.object(service, "seen_streamers", lambda: []):
                return service.snapshot()
        before = snapshot()
        self.assertEqual((before["back"], before["held"]), (self.old[:7], ""))
        self.back()
        after = snapshot()
        self.assertEqual((after["back"], after["held"]), ("", self.new[:7]))
        self.assertTrue(after["latest"])
        json.dumps(after)

    def test_status_says_when_it_is_held(self):
        self.back()
        with contextlib.redirect_stdout(io.StringIO()) as out, mock.patch.object(service, "installed", lambda: False):
            service.status()
        self.assertIn(f"will not update itself onto {self.new[:7]} again", out.getvalue())


class NotePreviousTests(DeployTestCase):
    """A restart after main moved in the main folder (the git hooks) notes what was running."""

    def test_what_was_running_is_noted(self):
        old = self.full(self.mac)
        self.commit(self.mac, "merged by hand")
        service._note_previous(self.fake_running())
        self.assertEqual(service.deploy_state(), {"previous": old})

    def test_nothing_is_noted_when_it_already_runs_this_code(self):
        service._note_previous(self.fake_running())
        self.assertEqual(service.deploy_state(), {})

    def test_a_copy_from_another_folder_or_nothing_running_notes_nothing(self):
        self.commit(self.mac, "merged by hand")
        service._note_previous(dict(self.fake_running(), folder="/tmp/some-worktree"))
        service._note_previous(None)
        service._note_previous(dict(self.fake_running(), commit=""))
        service._note_previous(dict(self.fake_running(), commit="fffffff"))        # not a commit here
        self.assertEqual(service.deploy_state(), {})

    def test_a_commit_this_one_did_not_grow_out_of_is_not_noted(self):
        git(self.mac, "checkout", "--quiet", "--orphan", "other")
        self.commit(self.mac, "unrelated")
        service._note_previous(self.fake_running())
        self.assertEqual(service.deploy_state(), {})


class PreflightTests(unittest.TestCase):
    """The gate itself, against a real throwaway repository with a real test in it."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo = Path(self.tmp.name).resolve() / "repo"
        (self.repo / "tests").mkdir(parents=True)
        git(self.repo, "init", "--quiet", "-b", "main")
        for patch in (mock.patch.object(service, "ROOT", self.repo), mock.patch.object(service, "PYTHON", sys.executable),
                      mock.patch.object(service, "_stopping", False)):
            patch.start()
            self.addCleanup(patch.stop)

    def commit(self, body):
        (self.repo / "tests" / "test_it.py").write_text(
            "import os\nimport unittest\n\n\nclass T(unittest.TestCase):\n    def test_it(self):\n        " + body + "\n")
        git(self.repo, "add", "tests/test_it.py")
        git(self.repo, "commit", "--quiet", "-m", "x")
        return git(self.repo, "rev-parse", "HEAD")

    def test_passing_tests_pass_the_gate(self):
        self.assertEqual(service.preflight(self.commit("self.assertTrue(True)")), (True, ""))

    def test_failing_tests_are_refused_with_the_reason(self):
        self.assertEqual(service.preflight(self.commit("self.fail('no')")), (False, "FAILED (failures=1)"))

    def test_the_commit_asked_about_is_tested_not_the_folder(self):
        good = self.commit("self.assertTrue(True)")
        self.commit("self.fail('newer and broken')")
        self.assertEqual(service.preflight(good), (True, ""))

    def test_the_copy_is_bare_and_not_marked_as_hosted(self):
        body = "self.assertFalse(os.path.exists('.git')); self.assertNotIn('ONAIR_HOSTED', os.environ); " \
               "self.assertFalse([k for k in os.environ if k.startswith('GIT_')]); import tempfile; " \
               "self.assertEqual(os.path.realpath(tempfile.gettempdir()), os.path.realpath('.tmp'))"   # cleared with the copy
        with mock.patch.dict(os.environ, {"ONAIR_HOSTED": "1", "GIT_DIR": str(self.repo / ".git")}):
            self.assertEqual(service.preflight(self.commit(body)), (True, ""))

    def test_tests_that_never_finish_are_refused(self):
        commit = self.commit("import time; time.sleep(30)")
        with mock.patch.object(service, "PREFLIGHT_WAIT", 1):
            self.assertEqual(service.preflight(commit), (False, "its tests did not finish in 1 seconds"))

    def test_tests_that_never_finish_are_ended_along_with_what_they_started(self):
        note = self.repo.parent / "child.pid"
        body = ("import subprocess, sys, time; child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)']); "
                f"open({str(note)!r}, 'w').write(str(child.pid)); time.sleep(60)")
        commit = self.commit(body)
        with mock.patch.object(service, "PREFLIGHT_WAIT", 2):
            self.assertEqual(service.preflight(commit), (False, "its tests did not finish in 2 seconds"))
        self.assertGone(int(note.read_text()))

    def assertGone(self, pid):
        deadline = time.time() + 5
        while time.time() < deadline:
            try:
                os.kill(pid, 0)
            except ProcessLookupError:
                return
            time.sleep(0.1)
        self.fail(f"process {pid} is still running")

    def test_a_dashboard_that_exits_ends_the_test_run_and_clears_its_copy(self):
        note = self.repo.parent / "where.txt"
        commit = self.commit(f"import time; open({str(note)!r}, 'w').write(str(os.getpid()) + ' ' + os.getcwd()); time.sleep(60)")
        answers = []
        gate = threading.Thread(target=lambda: answers.append(service.preflight(commit)))
        gate.start()
        deadline = time.time() + 20
        while not note.exists() or not note.read_text().strip().count(" "):
            self.assertLess(time.time(), deadline, "the test run never started")
            time.sleep(0.05)
        pid, folder = note.read_text().split(" ", 1)
        self.assertTrue(os.path.isdir(folder))
        began = time.time()
        service.stop_preflight()                          # what the dashboard does on its way out
        self.assertLess(time.time() - began, 5)
        self.assertFalse(os.path.exists(folder), "the copy is cleared away before the dashboard goes")
        gate.join(5)
        self.assertEqual(answers, [(False, service.STOPPED)])
        self.assertGone(int(pid))
        self.assertEqual(service.preflight(commit), (False, service.STOPPED), "and no new run starts on the way out")

    def test_stopping_with_no_test_run_in_flight_returns_at_once(self):
        began = time.time()
        service.stop_preflight()
        self.assertLess(time.time() - began, 1)

    def test_something_that_is_not_a_commit_is_refused(self):
        self.commit("self.assertTrue(True)")
        self.assertEqual(service.preflight("0" * 40), (False, "could not make a copy of it to test"))


class VersionTests(unittest.TestCase):
    def test_dashboard_reports_its_commit_start_time_and_folder(self):
        version = dashboard.running_version()
        self.assertEqual(set(version), {"commit", "started", "folder", "pid"})
        self.assertEqual(version["pid"], os.getpid())
        self.assertEqual(version["folder"], str(dashboard.HERE))
        self.assertRegex(version["commit"], r"^([0-9a-f]{7,})?$")     # empty outside a git checkout


if __name__ == "__main__":
    unittest.main()
