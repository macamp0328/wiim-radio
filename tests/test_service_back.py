"""Offline tests for service.back: going back one version and holding there.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import json
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import service                   # noqa: E402
from service_repos import DeployTestCase, git, keep_off_the_real_deploy_file    # noqa: E402

setUpModule, tearDownModule = keep_off_the_real_deploy_file()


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


if __name__ == "__main__":
    unittest.main()
