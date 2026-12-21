"""Offline tests for the dashboard taking a merge and its `Release vN` commit together (service.auto_update).
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import service                   # noqa: E402
from service_repos import DeployTestCase, git, keep_off_the_real_deploy_file    # noqa: E402

setUpModule, tearDownModule = keep_off_the_real_deploy_file()


class ReleaseCommitTests(DeployTestCase):
    """A merge moves GitHub's main twice: the merge, then Auto Release's `Release vN` commit a few
    seconds later, which stamps the change log fragment and removes it. The dashboard takes the two
    together, in one test run and one restart."""

    def merge_with_a_fragment(self, name="faster.md"):
        (self.github / "changelog.d").mkdir(exist_ok=True)
        (self.github / "changelog.d" / name).write_text("# Faster\n\n- Changed: it is faster.\n")
        git(self.github, "add", "changelog.d")
        git(self.github, "commit", "--quiet", "-m", "Merge pull request")
        return self.full(self.github)

    def release(self, name="faster.md"):
        git(self.github, "rm", "--quiet", f"changelog.d/{name}")
        (self.github / "CHANGELOG.md").write_text("# Log\n\n## v23 (21 Dec 2026): Faster\n")
        git(self.github, "add", "CHANGELOG.md")
        git(self.github, "commit", "--quiet", "-m", "Release v23: Faster")
        return self.full(self.github)

    def test_a_merge_with_a_fragment_is_left_until_its_release_commit_lands(self):
        old, merge = self.full(self.mac), self.merge_with_a_fragment()
        found = service.auto_update()
        self.assertEqual(found, {"moved": False, "problem": False, "again": service.RELEASE_LOOK,
                                 "result": f"waiting for the release commit that follows {merge[:7]}"})
        self.assertEqual((self.full(self.mac), self.gate, service.deploy_state()), (old, [], {}))
        release = self.release()
        found = service.auto_update()
        self.assertEqual(found["result"], f"updated from {old[:7]} to v23 ({release[:7]})")
        self.assertEqual((self.full(self.mac), self.gate), (release, [release]), "one test run, of the release commit")

    def test_it_does_not_wait_for_ever_for_a_release_commit_that_never_comes(self):
        merge = self.merge_with_a_fragment()
        self.assertFalse(service.auto_update()["moved"])
        with mock.patch.object(service.time, "time", lambda now=time.time(): now + service.RELEASE_WAIT + 1):
            found = service.auto_update()
        self.assertTrue(found["moved"])
        self.assertEqual((self.full(self.mac), self.gate), (merge, [merge]), "taken as it is, and still tested first")

    def test_giving_up_the_wait_is_said_in_the_log_and_on_the_status_page(self):
        merge, said = self.merge_with_a_fragment(), []
        service.auto_update(doing=said.append)
        self.assertEqual(said, [], "nothing slow happens while it waits")
        with mock.patch.object(service.time, "time", lambda now=time.time(): now + service.RELEASE_WAIT + 1):
            service.auto_update(doing=said.append)
        self.assertEqual(said, [f"testing {merge[:7]} as it is: no release commit came in {service.RELEASE_WAIT} seconds"])

    def test_a_release_commit_that_came_in_time_is_tested_with_no_such_remark(self):
        self.merge_with_a_fragment()
        service.auto_update()
        release, said = self.release(), []
        service.auto_update(doing=said.append)
        self.assertEqual(said, [f"testing v23 ({release[:7]})"])

    def test_what_it_ends_up_taking_untested_is_nothing(self):
        self.merge_with_a_fragment()
        service.auto_update()
        self.release()
        self.passes = False
        self.assertEqual(service.auto_update()["result"], "the newest version failed its tests here")
        self.assertEqual(self.head(self.mac), self.serving)

    def test_a_merge_with_no_fragment_is_taken_at_once(self):
        self.commit(self.github, "docs only")
        self.assertTrue(service.auto_update()["moved"])

    def test_the_readme_in_the_fragments_folder_is_not_a_fragment(self):
        (self.github / "changelog.d").mkdir()
        (self.github / "changelog.d" / "README.md").write_text("# Pending change log fragments\n")
        (self.github / "changelog.d" / ".gitkeep").write_text("")
        git(self.github, "add", "changelog.d")
        git(self.github, "commit", "--quiet", "-m", "the folder")
        self.assertFalse(service._release_pending(self.full(self.github)))
        self.assertTrue(service.auto_update()["moved"])

    def test_two_merges_in_a_row_share_one_wait(self):
        # The wait is counted from the first fragment seen, so a run of merges cannot hold the Mac back for long.
        self.merge_with_a_fragment("one.md")
        service.auto_update()
        first_seen = service._pending_since
        self.release("one.md")
        second = self.merge_with_a_fragment("two.md")
        self.assertEqual(service.auto_update()["again"], service.RELEASE_LOOK)
        self.assertEqual(service._pending_since, first_seen)
        with mock.patch.object(service.time, "time", lambda now=time.time(): now + service.RELEASE_WAIT + 1):
            self.assertTrue(service.auto_update()["moved"])
        self.assertEqual(self.full(self.mac), second)

    def test_a_wait_is_over_once_the_mac_is_up_to_date(self):
        self.merge_with_a_fragment()
        service.auto_update()
        self.release()
        service.auto_update()
        self.assertIsNone(service._pending_since)

    def test_update_by_hand_does_not_wait(self):
        merge = self.merge_with_a_fragment()
        code, _ = self.update()
        self.assertEqual((code, self.full(self.mac)), (0, merge))


if __name__ == "__main__":
    unittest.main()
