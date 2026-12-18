"""Offline tests for service.py: the launchd job and the git hook that restarts the dashboard.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import os
import plistlib
import sys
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

    def test_hook_restart_does_nothing_where_not_installed(self):
        with mock.patch.object(service, "installed", lambda: False):
            self.assertEqual(service.restart(only_if_installed=True), 0)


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


class VersionTests(unittest.TestCase):
    def test_dashboard_reports_its_commit_start_time_and_folder(self):
        version = dashboard.running_version()
        self.assertEqual(set(version), {"commit", "started", "folder"})
        self.assertEqual(version["folder"], str(dashboard.HERE))
        self.assertRegex(version["commit"], r"^([0-9a-f]{7,})?$")     # empty outside a git checkout


if __name__ == "__main__":
    unittest.main()
