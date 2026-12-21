"""Offline tests for `python3 service.py wait`: after a merge, wait until the dashboard runs GitHub's main.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import os
import signal
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import service                   # noqa: E402

OLD, MERGE, RELEASE = "a" * 40, "b" * 40, "c" * 40


class WaitTests(unittest.TestCase):
    """A pretend dashboard and a pretend GitHub, moved on by hand; the clock is the test's own."""

    def setUp(self):
        self.clock = 1000.0
        self.github = MERGE                       # where GitHub's main is
        self.commit = OLD[:7]                     # what the dashboard runs
        self.answering = True
        self.understands_nudges = True
        self.updates = {"on": True, "why": "", "result": "up to date", "doing": "", "held": "", "refused": "",
                        "refused_why": ""}
        self.signals = []
        self.story = []                           # things to do, one per second of waiting
        self.reported = []

        def sleep(seconds):
            self.clock += seconds
            if self.story:
                self.story.pop(0)()

        def fake_report(now):
            self.reported.append(now)
            return 0 if now else 1

        for target, name, fake in (
                (service.time, "time", lambda: self.clock), (service.time, "sleep", sleep),
                (service, "running", self.running), (service, "_peek", lambda: (self.github, "")),
                (service, "_updates", lambda: dict(self.updates) if self.answering else None),
                (service, "ROOT", service.Path("/main/folder")), (service, "report", fake_report),
                (service.os, "kill", lambda pid, sig: self.signals.append((pid, sig)))):
            patch = mock.patch.object(target, name, fake)
            patch.start()
            self.addCleanup(patch.stop)

    def running(self):
        if not self.answering:
            return None
        return {"commit": self.commit, "started": 1.0, "folder": "/main/folder", "pid": 4242,
                "nudge": self.understands_nudges}

    def wait(self, **kwargs):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = service.wait(**kwargs)
        return code, out.getvalue()

    def set(self, **changes):
        return lambda: [setattr(self, name, value) for name, value in changes.items()]

    def say(self, **changes):
        return lambda: self.updates.update(changes)

    def test_already_running_githubs_main(self):
        self.commit = MERGE[:7]
        code, text = self.wait()
        self.assertEqual((code, self.signals), (0, []))
        self.assertIn("The dashboard is running it.", text)
        self.assertEqual(self.reported[0]["commit"], MERGE[:7], "and it says what is running, as `status` does")

    def test_a_merge_is_followed_until_it_is_running(self):
        self.story = [self.say(doing="testing v23 (bbbbbbb)"), lambda: None,
                      self.say(doing="", result="updated from v22 (aaaaaaa) to v23 (bbbbbbb)"),
                      self.set(answering=False), lambda: None, self.set(answering=True, commit=MERGE[:7])]
        code, text = self.wait()
        self.assertEqual(code, 0)
        self.assertEqual(self.signals, [(4242, signal.SIGUSR1)], "asked to look now, once")
        lines = text.splitlines()
        self.assertRegex(lines[0], r"^\s+0 s  GitHub's main is at bbbbbbb\.$")
        self.assertIn("Asked the dashboard to look now.", lines[1])
        self.assertIn("   1 s  Dashboard: testing v23 (bbbbbbb).", text)
        self.assertIn("   3 s  Dashboard: updated from v22 (aaaaaaa) to v23 (bbbbbbb).", text)
        self.assertRegex(lines[-1], r"^\s+6 s  The dashboard is running it\.$")

    def test_the_release_commit_landing_meanwhile_is_followed_too(self):
        self.updates["result"] = "waiting for the release commit that follows v22 (bbbbbbb)"
        self.story = [lambda: None, lambda: None, self.set(github=RELEASE), lambda: None, lambda: None,
                      self.say(doing="testing v23 (ccccccc)"), lambda: None, self.set(commit=RELEASE[:7])]
        code, text = self.wait()
        self.assertEqual(code, 0)
        self.assertEqual(len(self.signals), 2, "asked to look again when GitHub's main moved")
        self.assertIn("GitHub's main is at bbbbbbb.", text)
        self.assertIn("Dashboard: waiting for the release commit that follows v22 (bbbbbbb).", text)
        self.assertIn("GitHub's main is at ccccccc.", text)
        self.assertEqual(self.reported[0]["commit"], RELEASE[:7])

    def test_a_refused_version_ends_the_wait_with_the_reason(self):
        self.story = [self.say(doing="testing v23 (bbbbbbb)"),
                      self.say(doing="", result="the newest version failed its tests here", refused="v23 (bbbbbbb)",
                               refused_why="FAILED in tests/test_cache.py")]
        code, text = self.wait()
        self.assertEqual((code, self.reported), (1, []))
        self.assertIn("It did not take v23 (bbbbbbb): its tests failed on this Mac (FAILED in tests/test_cache.py).", text)
        self.assertIn("a fix in a new pull request", text)

    def test_an_older_refusal_does_not_end_a_wait_for_a_newer_version(self):
        self.updates.update(refused="v22 (aaaaaaa)", refused_why="FAILED (failures=1)")
        self.story = [self.set(commit=MERGE[:7])]
        self.assertEqual(self.wait()[0], 0)

    def test_a_version_being_held_back_from_ends_the_wait(self):
        self.updates.update(result="holding one version back", held="v23 (bbbbbbb)")
        code, text = self.wait()
        self.assertEqual(code, 1)
        self.assertIn("holding one version back from v23 (bbbbbbb)", text)

    def test_a_dashboard_that_does_not_update_itself_is_not_waited_for(self):
        self.updates.update(on=False, why='Switched off with "auto_update": false in config.json.')
        code, text = self.wait()
        self.assertEqual((code, self.signals), (1, []))
        self.assertIn('not updating itself: Switched off with "auto_update": false', text)
        self.assertIn("python3 service.py update", text)

    def test_it_gives_up_after_the_limit_and_says_where_things_stand(self):
        code, text = self.wait(limit=5)
        self.assertEqual(code, 1)
        self.assertIn("Gave up after 5 seconds: the dashboard is still on aaaaaaa and GitHub's main is at bbbbbbb.", text)
        self.assertEqual(service.WAIT_LIMIT, 180)

    def test_nothing_answering_is_reported_not_waited_for(self):
        self.answering = False
        code, _ = self.wait()
        self.assertEqual((code, self.reported, self.signals), (1, [None], []))

    def test_a_dashboard_from_another_folder_is_not_waited_for_or_signalled(self):
        with mock.patch.object(service, "ROOT", service.Path("/another/folder")):
            code, _ = self.wait()
        self.assertEqual((code, self.signals, len(self.reported)), (0, [], 1))

    def test_an_older_dashboard_is_never_sent_the_signal(self):
        # To a dashboard from before it understood, SIGUSR1 means stop. It is still waited for.
        self.understands_nudges = False
        self.story = [self.set(commit=MERGE[:7])]
        code, text = self.wait()
        self.assertEqual((code, self.signals), (0, []))
        self.assertNotIn("Asked the dashboard", text)

    def test_github_out_of_reach_is_said_and_then_times_out(self):
        with mock.patch.object(service, "_peek", lambda: ("", "could not reach GitHub (no network).")):
            code, text = self.wait(limit=4)
        self.assertEqual(code, 1)
        self.assertEqual(text.count("could not reach GitHub (no network)."), 2, "said at each look, not every second")
        self.assertIn("GitHub's main is at an unknown commit", text)


class CommandTests(unittest.TestCase):
    def test_wait_is_a_command(self):
        with mock.patch.object(service, "wait", lambda: 7), mock.patch.object(service.sys, "platform", "darwin"):
            self.assertEqual(service.main(["service.py", "wait"]), 7)
        self.assertIn("python3 service.py wait", service.__doc__)


if __name__ == "__main__":
    unittest.main()
