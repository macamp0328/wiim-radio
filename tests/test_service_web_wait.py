"""Offline tests for the dashboard taking a merge that changed the new page (web/) together with the commit
that builds it (house/static/next/), in one test run and one restart. The merge has no change log fragment,
so what it waits for is told from the commit's contents: web/ changed since what the Mac runs, and the
committed build's stamp does not name that source yet.
Run from the project folder:  python3 -m unittest discover tests
"""
import json
import os
import sys
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import service, webbuild         # noqa: E402
from service_repos import DeployTestCase, git, keep_off_the_real_deploy_file    # noqa: E402

setUpModule, tearDownModule = keep_off_the_real_deploy_file()


class BuildCommitTests(DeployTestCase):
    def merge_web(self, text="page one"):
        """A pull request merged: web/ changed, no fragment, no build."""
        (self.github / "web").mkdir(exist_ok=True)
        (self.github / "web" / "app.tsx").write_text(text)
        (self.github / ".node-version").write_text("24.5.0\n")
        git(self.github, "add", "web", ".node-version")
        git(self.github, "commit", "--quiet", "-m", "Merge pull request: " + text)
        return self.full(self.github)

    def build(self):
        """What the release job commits after it: the build, stamped with the source it was built from."""
        listing = git(self.github, "ls-tree", "HEAD", "--", *webbuild.SOURCE_PATHS)
        folder = self.github / webbuild.FOLDER
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text("<!doctype html>")
        (folder / webbuild.STAMP).write_text(json.dumps({"source": webbuild.source_id(listing), "files": {}}))
        git(self.github, "add", "-A", webbuild.FOLDER)
        git(self.github, "commit", "--quiet", "-m", "Build web/ for the preview")
        return self.full(self.github)

    def test_a_web_only_merge_is_left_until_its_build_commit_lands(self):
        old, merge = self.full(self.mac), self.merge_web()
        found = service.auto_update()
        self.assertEqual(found, {"moved": False, "problem": False, "again": service.RELEASE_LOOK,
                                 "result": f"waiting for the release commit that follows {merge[:7]}"})
        self.assertEqual((self.full(self.mac), self.gate), (old, []))
        built = self.build()
        found = service.auto_update()
        self.assertEqual(found["result"], f"updated from {old[:7]} to {built[:7]}")
        self.assertEqual((self.full(self.mac), self.gate), (built, [built]), "one test run, of the build commit")
        self.assertIsNone(service._pending_since)

    def test_a_merge_and_its_build_that_arrive_together_are_taken_at_once(self):
        self.merge_web()
        built = self.build()
        self.assertTrue(service.auto_update()["moved"])
        self.assertEqual(self.gate, [built])

    def test_it_does_not_wait_for_ever_for_a_build_that_never_comes(self):
        merge = self.merge_web()
        self.assertFalse(service.auto_update()["moved"])
        with mock.patch.object(service.time, "time", lambda now=time.time(): now + service.RELEASE_WAIT + 1):
            found = service.auto_update()
        self.assertTrue(found["moved"])
        self.assertEqual((self.full(self.mac), self.gate), (merge, [merge]), "taken as it is, and still tested first")

    def test_a_merge_that_leaves_web_alone_is_never_held_up_by_an_old_missing_build(self):
        # The build failed for the last web/ merge (or the page was never built): main is out of date with its
        # build. A docs-only merge after that changes nothing in web/, so it is taken at once.
        self.merge_web()
        self.assertFalse(service.auto_update()["moved"], "the web merge itself waits ...")
        with mock.patch.object(service.time, "time", lambda now=time.time(): now + service.RELEASE_WAIT + 1):
            self.assertTrue(service.auto_update()["moved"])       # ... until the wait ends, taken without a build
        self.commit(self.github, "docs only")
        self.assertTrue(service.auto_update()["moved"])
        self.assertEqual(len(self.gate), 2)

    def test_a_second_web_merge_waits_again_after_the_first_was_built(self):
        self.merge_web()
        self.build()
        service.auto_update()
        second = self.merge_web("page two")
        self.assertEqual(service.auto_update()["again"], service.RELEASE_LOOK)
        self.assertNotEqual(self.full(self.mac), second)
        built = self.build()
        self.assertTrue(service.auto_update()["moved"])
        self.assertEqual(self.full(self.mac), built)

    def test_a_build_of_an_older_source_does_not_count(self):
        self.merge_web()
        self.build()
        service.auto_update()
        self.merge_web("page two")
        git(self.mac, "fetch", "--quiet", "origin", "main")        # what auto_update has done by the time it asks
        self.assertTrue(service._release_pending(self.full(self.github), self.full(self.mac)))
        self.assertFalse(service._release_pending(self.full(self.github)), "without `here` only fragments count")

    def test_no_web_folder_at_all_is_nothing_to_wait_for(self):
        self.commit(self.github, "docs only")
        self.assertFalse(service._release_pending(self.full(self.github), self.full(self.mac)))
        self.assertTrue(service.auto_update()["moved"])


if __name__ == "__main__":
    unittest.main()
