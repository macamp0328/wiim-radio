"""Offline tests for service.py: the launchd job and the git hook that restarts the dashboard.
Run from the project folder:  python3 -m unittest discover tests
"""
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

import dashboard                 # noqa: E402
import service                   # noqa: E402

ROOT = Path("/Users/someone/dev/wiim-radio")


class AgentTests(unittest.TestCase):
    def test_runs_the_main_folder_dashboard_with_the_system_python(self):
        job = service.agent(ROOT)
        self.assertEqual(job["ProgramArguments"], ["/usr/bin/python3", "-u", f"{ROOT}/dashboard.py"])
        self.assertEqual(job["WorkingDirectory"], str(ROOT))

    def test_starts_at_login_and_comes_back(self):
        job = service.agent(ROOT)
        self.assertTrue(job["RunAtLoad"])
        self.assertTrue(job["KeepAlive"])
        self.assertGreaterEqual(job["ThrottleInterval"], 10)

    def test_is_a_valid_property_list(self):
        self.assertEqual(plistlib.loads(plistlib.dumps(service.agent(ROOT)))["Label"], service.LABEL)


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


class UpdateTests(unittest.TestCase):
    """`update` against real throwaway repositories: a stand-in for GitHub and a clone of it."""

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

    def fake_restart(self):
        self.restarts += 1
        self.serving = self.head(self.mac)
        return 0

    def update(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = service.update()
        return code, out.getvalue()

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


class VersionTests(unittest.TestCase):
    def test_dashboard_reports_its_commit_start_time_and_folder(self):
        version = dashboard.running_version()
        self.assertEqual(set(version), {"commit", "started", "folder", "pid"})
        self.assertEqual(version["pid"], os.getpid())
        self.assertEqual(version["folder"], str(dashboard.HERE))
        self.assertRegex(version["commit"], r"^([0-9a-f]{7,})?$")     # empty outside a git checkout


if __name__ == "__main__":
    unittest.main()
