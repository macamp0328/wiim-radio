"""Offline tests for Auto Release building the new page (web/ -> house/static/next/) and committing the
result in the push it already makes: a web-only merge, a fragment with it, a build that fails, a push that
races another merge. Real throwaway git repositories; the build itself is faked (tests/release_repos.py).
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import webbuild                  # noqa: E402
from release_repos import FakeBuild, git, make_repo, push_fragment, push_web_change    # noqa: E402
from tools import release                   # noqa: E402


class AutoReleaseBuildTests(unittest.TestCase):
    def run_release(self, work, build, **kw):
        with mock.patch.object(release, "publish", side_effect=lambda e, at, cwd=None: f"{e.tag} published") as publish, \
             mock.patch.object(release, "on_github", return_value={"v1": "v1: First version"}):
            try:
                messages = release.auto_release(root=work, day=date(2026, 12, 21), build=build, **kw)
                return messages, publish, None
            except release.BuildFailed as failed:
                return failed.messages, publish, failed

    def test_a_web_only_merge_is_built_in_a_commit_of_its_own_and_publishes_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            origin, work = make_repo(Path(tmp))
            push_web_change(work, "two")
            build = FakeBuild()
            messages, publish, failed = self.run_release(work, build)
            self.assertIsNone(failed)
            self.assertEqual(build.calls, 1)
            publish.assert_not_called()
            self.assertEqual(len(messages), 1)
            self.assertIn("Built the new page", messages[0])
            self.assertEqual(git(work, "rev-parse", "origin/main"), git(origin, "rev-parse", "main"))
            self.assertEqual(git(origin, "log", "-1", "--format=%s", "main").split(" (")[0], "Build web/ for the preview at /next/")
            self.assertEqual(git(origin, "show", "--name-only", "--format=", "main").splitlines(),
                             [f"{webbuild.FOLDER}/build.json", f"{webbuild.FOLDER}/index.html"])
            self.assertEqual(webbuild.problems(work / webbuild.FOLDER), [])
            self.assertFalse(release.web_stale(work))

    def test_it_builds_once_and_then_leaves_a_built_main_alone(self):
        with tempfile.TemporaryDirectory() as tmp:
            origin, work = make_repo(Path(tmp))
            build = FakeBuild()
            self.run_release(work, build)
            first = git(origin, "rev-parse", "main")
            messages, publish, _ = self.run_release(work, build)       # a second run, say a workflow_dispatch
            self.assertEqual((build.calls, git(origin, "rev-parse", "main")), (1, first))
            self.assertEqual(messages, ["v1 published"], "nothing to build: it syncs the newest release as it always did")

    def test_a_fragment_and_a_web_change_ship_together_in_one_push(self):
        with tempfile.TemporaryDirectory() as tmp:
            origin, work = make_repo(Path(tmp))
            push_web_change(work, "two")
            push_fragment(work)
            messages, publish, failed = self.run_release(work, FakeBuild())
            self.assertIsNone(failed)
            log = git(origin, "log", "--format=%s", "-3", "main").splitlines()
            self.assertEqual(log[1], "Release v2: Faster")
            self.assertTrue(log[0].startswith("Build web/"))
            self.assertEqual(messages[0], "Built the new page into house/static/next/ (commit %s)" % git(origin, "rev-parse", "--short=7", "main"))
            self.assertEqual(messages[1:], ["v2 published"])
            self.assertEqual(release.fragment_files(work / "changelog.d"), [])

    def test_a_fragment_alone_does_not_build_when_the_build_is_current(self):
        with tempfile.TemporaryDirectory() as tmp:
            origin, work = make_repo(Path(tmp))
            build = FakeBuild()
            self.run_release(work, build)
            push_fragment(work)
            before = build.calls
            messages, _, _ = self.run_release(work, build)
            self.assertEqual((build.calls, messages), (before, ["v2 published"]))

    def test_a_failed_build_does_not_hold_back_the_release_and_leaves_the_old_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            origin, work = make_repo(Path(tmp))
            self.run_release(work, FakeBuild())                     # a good build to be left standing
            old_page = (work / webbuild.FOLDER / "index.html").read_text(encoding="utf-8")
            push_web_change(work, "broken")
            push_fragment(work)
            messages, publish, failed = self.run_release(work, FakeBuild(fails="`npm ci` failed:\nboom"))
            self.assertIsNotNone(failed)
            self.assertEqual(failed.why, "`npm ci` failed:\nboom")
            self.assertEqual(messages, ["v2 published"], "the release was stamped and published")
            self.assertEqual(git(origin, "log", "-1", "--format=%s", "main"), "Release v2: Faster")
            self.assertEqual(release.fragment_files(work / "changelog.d"), [])
            self.assertEqual(git(origin, "show", f"main:{webbuild.FOLDER}/index.html"), old_page)
            self.assertTrue(release.web_stale(work), "still out of date, so the next release tries again")

    def test_a_failed_build_with_nothing_to_stamp_pushes_nothing_and_still_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            origin, work = make_repo(Path(tmp))
            before = git(origin, "rev-parse", "main")
            messages, publish, failed = self.run_release(work, FakeBuild(fails="no npm"))
            self.assertIsNotNone(failed)
            self.assertEqual((messages, git(origin, "rev-parse", "main")), ([], before))
            publish.assert_not_called()

    def test_without_a_build_argument_nothing_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            origin, work = make_repo(Path(tmp))
            before = git(origin, "rev-parse", "main")
            messages, _, failed = self.run_release(work, None)
            self.assertEqual((git(origin, "rev-parse", "main"), failed, messages), (before, None, ["v1 published"]))

    def test_another_merge_between_checkout_and_push_is_built_from_the_newer_main(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            origin, work = make_repo(tmp_path)
            push_web_change(work, "two")
            other = tmp_path / "other"
            git(tmp_path, "clone", str(origin), str(other))
            real_run, raced = subprocess.run, {"done": False}

            def racing_run(cmd, *args, **kwargs):
                if not raced["done"] and isinstance(cmd, list) and cmd[:2] == ["git", "push"]:
                    raced["done"] = True
                    push_web_change(other, "three")
                return real_run(cmd, *args, **kwargs)

            build = FakeBuild()
            with mock.patch.object(release.subprocess, "run", side_effect=racing_run):
                self.run_release(work, build)
            self.assertTrue(raced["done"])
            self.assertEqual(build.calls, 2, "the first build was of a main that moved on")
            self.assertEqual(git(origin, "show", "main:web/app.tsx"), "three")
            self.assertFalse(release.web_stale(work))


if __name__ == "__main__":
    unittest.main()
