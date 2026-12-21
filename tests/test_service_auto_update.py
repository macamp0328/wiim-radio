"""Offline tests for service.auto_update: the dashboard taking GitHub's main by itself, through the test gate.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import os
import subprocess
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import service                   # noqa: E402
from service_repos import DeployTestCase, git, keep_off_the_real_deploy_file    # noqa: E402

setUpModule, tearDownModule = keep_off_the_real_deploy_file()


class AutoUpdateTests(DeployTestCase):
    """What the dashboard does every few seconds: `auto_update`."""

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

    def test_the_look_fetches_nothing_when_there_is_nothing_new(self):
        # It is taken every few seconds: one question to GitHub, and nothing written in the main folder.
        asked = []
        real = service._git_run

        def watching(*args, **kwargs):
            asked.append(args[0] if args[0] != "--no-optional-locks" else args[1])
            return real(*args, **kwargs)

        with mock.patch.object(service, "_git_run", watching):
            self.assertEqual(service.auto_update()["result"], "up to date")
        self.assertIn("ls-remote", asked)
        self.assertNotIn("fetch", asked)
        self.assertFalse((self.mac / ".git" / "FETCH_HEAD").exists())

    def test_the_look_fetches_nothing_for_a_version_that_is_held_or_refused(self):
        self.commit(self.github, "broken")
        self.passes = False
        service.auto_update()                              # refused: fetched and tested once
        (self.mac / ".git" / "FETCH_HEAD").unlink()
        self.assertEqual(service.auto_update()["result"], "the newest version failed its tests here")
        self.assertFalse((self.mac / ".git" / "FETCH_HEAD").exists())
        self.assertEqual(len(self.gate), 1)

    def test_what_is_taken_is_what_was_fetched_even_if_github_moved_after_the_look(self):
        self.commit(self.github, "two")
        real = service._peek

        def peek_then_github_moves():
            found = real()
            self.commit(self.github, "three")
            return found

        with mock.patch.object(service, "_peek", peek_then_github_moves):
            self.assertTrue(service.auto_update()["moved"])
        newest = self.full(self.github)
        self.assertEqual((self.full(self.mac), self.gate), (newest, [newest]))

    def test_a_look_that_gets_no_answer_in_time_is_a_problem(self):
        hung = subprocess.TimeoutExpired("git", service.LOOK_WAIT)
        real = service._git_run
        with mock.patch.object(service, "_git_run",
                               lambda *a, **k: (_ for _ in ()).throw(hung) if a[0] == "ls-remote" else real(*a, **k)):
            found = service.auto_update()
        self.assertEqual(found, {"moved": False, "problem": True, "result": "GitHub did not answer in time"})

    def test_it_is_told_what_is_under_way_before_the_tests_start(self):
        self.commit(self.github, "two")
        said = []
        service.auto_update(doing=said.append)
        self.assertEqual(said, [f"testing {self.head(self.github)}"])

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


if __name__ == "__main__":
    unittest.main()
