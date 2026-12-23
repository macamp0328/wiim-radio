"""Offline tests for service.py: the launchd job, the git hook, `update`, and what updating remembers.
Its other tests are in test_service_auto_update.py, test_service_back.py and test_service_preflight.py.
Run from the project folder:  python3 -m unittest discover tests
"""
import ast
import contextlib
import io
import os
import json
import plistlib
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from house import service                   # noqa: E402

from service_repos import DeployTestCase, TwoRepositories, git, keep_off_the_real_deploy_file    # noqa: E402

ROOT = Path("/Users/someone/dev/wiim-radio")
setUpModule, tearDownModule = keep_off_the_real_deploy_file()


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


class FetchTests(unittest.TestCase):
    """Two fetches that meet: every worktree shares origin/main (#324)."""
    # The line with the reason is not the last one git prints.
    LOCKED = subprocess.CompletedProcess([], 1, "", "error: cannot lock ref 'refs/remotes/origin/main': is at 3a64a22 but expected 7f28efe\n"
                                                    " ! 7f28efe..3a64a22  main -> origin/main  (unable to update local ref)\n")
    FINE = subprocess.CompletedProcess([], 0, "", "")

    def fetch(self, *answers):
        """What `_fetch` returned when git answered so, how often it fetched, and its sleeps."""
        with mock.patch.object(service, "_git_run", side_effect=answers) as run, \
                mock.patch.object(service, "_git", return_value="abc"), mock.patch.object(service.time, "sleep") as sleep:
            return service._fetch(), run.call_count, [call.args[0] for call in sleep.call_args_list]

    def test_a_fetch_that_met_another_is_made_again(self):
        self.assertEqual(self.fetch(self.LOCKED, self.FINE), (("abc", ""), 2, [1]))

    def test_a_lock_that_never_clears_is_given_up_on(self):
        (commit, problem), tries, naps = self.fetch(*[self.LOCKED] * 3)
        self.assertEqual((commit, tries, naps), ("", 3, [1, 1]))
        self.assertIn("unable to update local ref", problem)

    def test_any_other_failure_is_not_tried_again(self):
        gone = subprocess.CompletedProcess([], 128, "", "fatal: unable to access GitHub\n")
        self.assertEqual(self.fetch(gone), (("", "could not reach GitHub (fatal: unable to access GitHub)."), 1, []))
        self.assertEqual(self.fetch(subprocess.TimeoutExpired("git", 60)), (("", "GitHub did not answer in time."), 1, []))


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


class VersionTests(unittest.TestCase):
    def test_dashboard_reports_its_commit_start_time_and_folder(self):
        version = dashboard.running_version()
        self.assertEqual(set(version), {"commit", "started", "folder", "pid", "nudge"})
        self.assertEqual(version["pid"], os.getpid())
        self.assertEqual(version["folder"], str(dashboard.HERE))
        self.assertRegex(version["commit"], r"^([0-9a-f]{7,})?$")     # empty outside a git checkout


if __name__ == "__main__":
    unittest.main()
