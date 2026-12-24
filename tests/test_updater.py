"""Offline tests for the dashboard updating itself (dashboard.Updater) and for the gate's promise
that the suite passes in a bare copy.  Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from house import dashboard                 # noqa: E402
from house import service                   # noqa: E402
from release_repos import sealed_env        # noqa: E402


class UpdaterTestCase(unittest.TestCase):
    def setUp(self):
        self.updater = dashboard.Updater()
        self.config = {}
        self.found = {"moved": False, "problem": False, "result": "up to date"}
        self.looks = 0
        self.busy_with = ""                       # what a look says it is doing before it answers

        def look(doing=None):
            self.looks += 1
            if isinstance(self.found, Exception):
                raise self.found
            if self.busy_with and doing:
                doing(self.busy_with)
                self.seen_while_busy = self.updater.status()["doing"]
            return dict(self.found)

        for patch in (mock.patch.dict(os.environ, {service.HOSTED: "1"}),
                      mock.patch.object(dashboard, "HERE", service.ROOT),
                      mock.patch.object(dashboard.wiim, "read_config", lambda path: self.config),
                      mock.patch.object(service, "auto_update", look),
                      mock.patch.object(service, "in_force", lambda: {}),
                      mock.patch.object(service, "back_target", lambda: ""),
                      mock.patch.object(service, "label", lambda commit: (commit or "")[:7])):
            patch.start()
            self.addCleanup(patch.stop)

    def check(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            moved = self.updater.check()
        return moved, out.getvalue()


class WhoUpdatesTests(UpdaterTestCase):
    def test_a_hosted_copy_in_the_main_folder_does(self):
        self.assertEqual(self.updater.why_off(), "")

    def test_a_copy_started_by_hand_does_not(self):
        with mock.patch.dict(os.environ):
            del os.environ[service.HOSTED]
            self.assertIn("started by hand", self.updater.why_off())

    def test_a_copy_outside_the_main_folder_does_not(self):
        with mock.patch.object(dashboard, "HERE", service.ROOT / ".claude" / "worktrees" / "x"):
            self.assertIn("does not run from the main folder", self.updater.why_off())

    def test_it_can_be_switched_off_in_the_config_and_only_by_false(self):
        self.config = {"auto_update": False}
        self.assertIn('"auto_update": false', self.updater.why_off())
        for value in (True, None, 0, "no"):
            self.config = {"auto_update": value}
            self.assertEqual(self.updater.why_off(), "", value)

    def test_the_real_copies_in_this_checkout_are_told_apart(self):
        # Unpatched: this test run is not hosted, so whatever folder it is in, it must not update.
        with mock.patch.dict(os.environ):
            os.environ.pop(service.HOSTED, None)
            self.assertTrue(dashboard.Updater().why_off())


class CheckTests(UpdaterTestCase):
    def test_a_look_is_recorded_for_the_status_page(self):
        moved, _ = self.check()
        status = self.updater.status()
        self.assertFalse(moved)
        self.assertEqual((status["on"], status["why"], status["result"], status["problem"]), (True, "", "up to date", False))
        self.assertIsNotNone(status["checked"])

    def test_before_the_first_look(self):
        status = self.updater.status()
        self.assertEqual((status["checked"], status["result"]), (None, ""))

    def test_the_log_gets_a_line_only_when_the_answer_changes(self):
        lines = [self.check()[1] for _ in range(3)]
        self.assertIn("Update check: up to date", lines[0])
        self.assertEqual(lines[1:], ["", ""])
        self.found = {"moved": False, "problem": True, "result": "could not reach GitHub (x)"}
        self.assertIn("could not reach GitHub", self.check()[1])

    def test_a_look_that_blows_up_is_a_problem_not_a_crash(self):
        self.found = RuntimeError("boom")
        moved, _ = self.check()
        status = self.updater.status()
        self.assertFalse(moved)
        self.assertEqual((status["problem"], status["result"]), (True, "the check failed (RuntimeError: boom)"))

    def test_what_a_look_is_busy_with_shows_while_it_is_and_goes_in_the_log(self):
        self.busy_with = "testing v23 (ab12cd3)"
        self.found = {"moved": True, "problem": False, "result": "updated from v22 (aaaaaaa) to v23 (ab12cd3)"}
        _, text = self.check()
        self.assertEqual((self.seen_while_busy, self.updater.status()["doing"]), ("testing v23 (ab12cd3)", ""))
        self.assertRegex(text, r"\d\d:\d\d:\d\d  Update check: testing v23 \(ab12cd3\)\n\d\d:\d\d:\d\d  Update check: updated from")

    def test_status_carries_what_is_held_refused_and_where_back_goes(self):
        state = {"held": "aaaaaaaaaa", "refused": "bbbbbbbbbb", "refused_why": "FAILED (failures=1)"}
        with mock.patch.object(service, "in_force", lambda: state), mock.patch.object(service, "back_target", lambda: "cccccccccc"):
            status = self.updater.status()
        self.assertEqual((status["held"], status["refused"], status["refused_why"], status["back"]),
                         ("aaaaaaa", "bbbbbbb", "FAILED (failures=1)", "ccccccc"))


class WatchTests(UpdaterTestCase):
    def setUp(self):
        super().setUp()
        self.made_way = 0
        patch = mock.patch.object(self.updater, "make_way", lambda: setattr(self, "made_way", self.made_way + 1))
        patch.start()
        self.addCleanup(patch.stop)

    def watch_until(self, looks, nudge_at=()):
        """Run the watch until it returns by itself, or stop it after this many waits. A wait named
        in `nudge_at` (counting from 0) is one the watch is nudged out of, so it takes no time."""
        naps = []

        def wait(seconds):
            if len(naps) in nudge_at:
                self.updater.nudge()
                seconds = 0
            naps.append(seconds)
            if len(naps) > looks:
                raise StopIteration
            return self.updater._nudged.is_set()

        with mock.patch.object(self.updater._nudged, "wait", wait), contextlib.redirect_stdout(io.StringIO()):
            try:
                self.updater.watch()
            except StopIteration:
                pass
        return naps

    def test_it_waits_first_then_keeps_looking_every_few_seconds(self):
        naps = self.watch_until(3)
        self.assertEqual((naps[:3], self.looks, self.made_way), ([15, 15, 15], 3, 0))
        self.assertEqual((dashboard.UPDATE_FIRST, dashboard.UPDATE_SECONDS), (15, 15))

    def test_when_main_moved_it_makes_way_once_and_stops_looking(self):
        self.found = {"moved": True, "problem": False, "result": "updated from a to b"}
        self.watch_until(5)
        self.assertEqual((self.looks, self.made_way), (1, 1))

    def test_a_copy_that_does_not_update_never_looks(self):
        self.config = {"auto_update": False}
        self.watch_until(3)
        self.assertEqual((self.looks, self.made_way), (0, 0))

    def test_switching_it_back_on_needs_no_restart(self):
        self.config = {"auto_update": False}
        self.watch_until(2)
        self.config = {}
        self.watch_until(2)
        self.assertGreater(self.looks, 0)

    def test_a_look_that_cannot_be_answered_slows_the_looking_down(self):
        # The Mac off the network, or a version that was refused: once a minute is plenty.
        self.found = {"moved": False, "problem": True, "result": "could not reach GitHub (x)"}
        naps = self.watch_until(3)
        self.assertEqual(naps[:3], [15, dashboard.UPDATE_SLOW, dashboard.UPDATE_SLOW])

    def test_it_looks_again_sooner_while_a_release_commit_is_on_its_way(self):
        self.found = {"moved": False, "problem": False, "result": "waiting for the release commit that follows v22 (a)",
                      "again": 5}
        naps = self.watch_until(2)
        self.assertEqual(naps[:2], [15, 5])
        self.found = {"moved": False, "problem": False, "result": "up to date"}
        self.assertEqual(self.watch_until(2)[:2], [15, 15])       # and goes back to the usual once it has it

    def test_a_nudge_makes_the_next_look_happen_now(self):
        naps = self.watch_until(3, nudge_at=(1,))
        self.assertEqual((naps[:3], self.looks), ([15, 0, 15], 3))
        self.assertFalse(self.updater._nudged.is_set(), "one nudge, one look")

    def test_a_nudge_really_ends_the_wait(self):
        # Unpatched: the real wait, against the clock.
        began = time.monotonic()
        threading.Timer(0.05, self.updater.nudge).start()
        self.updater._pause(30)
        self.assertLess(time.monotonic() - began, 5)


class MakeWayTests(UpdaterTestCase):
    def make_way(self, switching):
        """`switching` is what DEVICES.switching answers on each look, in turn."""
        answers = iter(switching)
        with mock.patch.object(type(dashboard.DEVICES), "switching", new_callable=mock.PropertyMock,
                               side_effect=lambda: next(answers)), \
                mock.patch.object(dashboard.time, "sleep") as nap, \
                mock.patch.object(dashboard.os, "kill") as kill, \
                contextlib.redirect_stdout(io.StringIO()) as out:
            self.updater.make_way()
        return nap.call_count, kill.call_args, out.getvalue()

    def test_it_asks_itself_to_exit_tidily(self):
        naps, kill, text = self.make_way([None])
        self.assertEqual((naps, kill.args), (0, (os.getpid(), dashboard.signal.SIGTERM)))
        self.assertIn("Restarting onto the new version", text)

    def test_it_waits_for_a_station_switch_to_end(self):
        hold = {"slot": 2, "name": "KEXP 90.3", "started": 1.0}
        naps, kill, _ = self.make_way([hold, hold, None])
        self.assertEqual((naps, kill.args[1]), (2, dashboard.signal.SIGTERM))

    def test_a_switch_that_never_ends_does_not_block_it_for_ever(self):
        hold = {"slot": 2, "name": "KEXP 90.3", "started": 1.0}
        with mock.patch.object(dashboard, "SWITCH_PATIENCE", 0):
            naps, kill, _ = self.make_way([hold] * 5)
        self.assertEqual(naps, 0)
        self.assertIsNotNone(kill)


class StartTests(unittest.TestCase):
    def test_only_a_hosted_dashboard_starts_the_watch(self):
        source = (ROOT / "house" / "dashboard.py").read_text(encoding="utf-8")
        self.assertRegex(source, r"if os\.environ\.get\(service\.HOSTED\):[^\n]*\n\s+threading\.Thread\(target=UPDATER\.watch")
        self.assertEqual(source.count("UPDATER.watch"), 1)

    def test_a_dashboard_on_its_way_out_ends_a_test_run_in_flight(self):
        # The gate runs on a thread that dies with the program; main() has to end the tests and
        # wait for their copy to be cleared (service.stop_preflight), whatever else goes wrong.
        source = (ROOT / "house" / "dashboard.py").read_text(encoding="utf-8")
        self.assertRegex(source, r"finally:\n\s+try:\n\s+local_name\.stop\(\)\n\s+finally:\n\s+service\.stop_preflight\(\)")

    def test_the_signal_that_means_look_now_is_heard_and_said_to_be(self):
        # `service.py wait` only sends it to a dashboard that says it understands: to one that
        # does not, the same signal means stop.
        source = (ROOT / "house" / "dashboard.py").read_text(encoding="utf-8")
        self.assertRegex(source, r"signal\.signal\(getattr\(signal, service\.NUDGE\), lambda \*_: UPDATER\.nudge\(\)\)")
        self.assertIs(dashboard.running_version()["nudge"], True)

    def test_the_menu_hosted_run_marks_itself_hosted(self):
        source = (ROOT / "house" / "service.py").read_text(encoding="utf-8")
        self.assertIn('os.environ[HOSTED] = "1"', source)


class BareCopyTests(unittest.TestCase):
    """The gate tests new code in a copy with no `.git` folder (service.preflight). A test that
    only passes inside a checkout would make every update be refused, so prove the whole suite
    passes in such a copy. Inside the copy itself this is skipped, which also stops it recursing."""

    @unittest.skipUnless((ROOT / ".git").exists(), "this is already a bare copy")
    def test_the_whole_suite_passes_with_no_git_folder(self):
        listed = subprocess.run(["git", "-C", str(ROOT), "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
                                capture_output=True)
        self.assertEqual(listed.returncode, 0, listed.stderr)
        env = sealed_env()                                  # the copy's tests push only to folders of their own (#348)
        env.pop(service.HOSTED, None)
        with tempfile.TemporaryDirectory(prefix="onair-bare-") as copy:
            for name in filter(None, listed.stdout.decode().split("\0")):
                source, target = ROOT / name, Path(copy) / name
                if source.is_file():                       # a file deleted but not yet committed is listed too
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(str(source), str(target))
            # Run as the gate runs it: the copy's own runner, one process per test file.
            ran = subprocess.run([sys.executable, service.RUNNER], cwd=copy, env=env,
                                 capture_output=True, text=True, timeout=300)
        self.assertEqual(ran.returncode, 0, "\n".join((ran.stdout + ran.stderr).splitlines()[-40:]))
        self.assertRegex(ran.stdout, r"Ran \d{3,} tests in ", "the runner found the suite")


if __name__ == "__main__":
    unittest.main()
