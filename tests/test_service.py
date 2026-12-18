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
    def say(self, now, head="abc1234"):
        with mock.patch.object(service, "_git", lambda *a: head), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            code = service.report(now)
        return code, out.getvalue()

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


class VersionTests(unittest.TestCase):
    def test_dashboard_reports_its_commit_start_time_and_folder(self):
        version = dashboard.running_version()
        self.assertEqual(set(version), {"commit", "started", "folder"})
        self.assertEqual(version["folder"], str(dashboard.HERE))
        self.assertRegex(version["commit"], r"^([0-9a-f]{7,})?$")     # empty outside a git checkout


if __name__ == "__main__":
    unittest.main()
