"""Offline tests for the pieces of Auto Release's build of the new page (web/ -> house/static/next/): when the
committed build is out of date, and the real build_web with a fake `npm` standing in. Real throwaway git
repositories (tests/release_repos.py).
Run from the project folder:  python3 -m unittest discover tests
"""
import io
import json
import os
import stat
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import webbuild                  # noqa: E402
from release_repos import FakeBuild, git, make_repo     # noqa: E402
from tools import release                   # noqa: E402


class HostedScriptTests(unittest.TestCase):
    def test_the_public_sites_build_writes_where_the_deploy_looks_unless_it_is_only_tried(self):
        package = Path(__file__).resolve().parent.parent / "web" / "package.json"
        scripts = json.loads(package.read_text(encoding="utf-8"))["scripts"]
        self.assertEqual(scripts["build:hosted"].count("--outDir ${ONAIR_PAGE_DIR:-../hosted/build/page}"), 2)
        self.assertIn("npm run try:hosted", scripts["check"])
        self.assertIn("ONAIR_PAGE_DIR=node_modules/", scripts["try:hosted"])


class WebStaleTests(unittest.TestCase):
    def test_stale_until_built_and_again_when_web_or_the_node_pin_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = make_repo(Path(tmp))
            self.assertTrue(release.web_stale(work), "never built")
            self.assertIsNone(FakeBuild()(work))
            self.assertTrue(release.commit_build(work))
            self.assertFalse(release.web_stale(work))
            (work / "README.md").write_text("docs", encoding="utf-8")
            git(work, "add", "README.md")
            git(work, "commit", "-m", "docs")
            self.assertFalse(release.web_stale(work), "a change outside web/ is not a reason to build")
            (work / ".node-version").write_text("24.6.0\n", encoding="utf-8")
            git(work, "commit", "-am", "node")
            self.assertTrue(release.web_stale(work))

    def test_a_repository_with_no_web_is_never_stale(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            git(work, "init", "-b", "main")
            (work / "a.txt").write_text("x")
            git(work, "add", "a.txt")
            git(work, "commit", "-m", "one")
            self.assertFalse(release.web_stale(work))

    def test_the_command_the_workflow_asks(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = make_repo(Path(tmp))
            with mock.patch.object(release, "HERE", work), mock.patch.object(sys, "argv", ["release.py", "web-stale"]), \
                 mock.patch("builtins.print") as printed:
                self.assertEqual(release.main(), 0)
            printed.assert_called_once_with("stale=true")


class BuildWebTests(unittest.TestCase):
    """The real build_web, with a stand-in `npm` that is a shell script, and without the sandbox (which only
    GitHub's runner has): tests/test_release_sandbox.py is about that."""

    def setUp(self):
        patch = mock.patch.object(release, "SANDBOX", ())
        patch.start()
        self.addCleanup(patch.stop)

    def fake_npm(self, tmp: Path, body: str) -> Path:
        path = tmp / "bin" / "npm"
        path.parent.mkdir()
        path.write_text("#!/bin/sh\n" + body, encoding="utf-8")
        path.chmod(path.stat().st_mode | stat.S_IEXEC)
        return path

    def repo(self, tmp: Path) -> Path:
        _, work = make_repo(tmp)
        (work / "web" / "package.json").write_text("{}", encoding="utf-8")
        git(work, "add", "web")                # the build is made from the commit, not from what lies around
        git(work, "commit", "-m", "package.json")
        return work

    def test_it_installs_without_install_scripts_builds_and_stamps(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            work = self.repo(tmp_path)
            log = tmp_path / "calls.txt"
            seen = tmp_path / "env.txt"
            npm = self.fake_npm(tmp_path, f'echo "$@" >> {log}\nenv >> {seen}\nif [ "$1" = run ]; then mkdir -p dist/assets; '
                                          'echo "<!doctype html>" > dist/index.html; echo "x" > dist/assets/a-12345678.js; fi\n')
            with mock.patch.object(release.shutil, "which", return_value=str(npm)), \
                 mock.patch.dict(os.environ, {"GH_TOKEN": "not-a-real-token", "GITHUB_TOKEN": "not-a-real-token"}):
                self.assertIsNone(release.build_web(work))
            self.assertEqual(log.read_text().splitlines(), ["ci --no-audit --no-fund --ignore-scripts", "run build"])
            self.assertNotIn("not-a-real-token", seen.read_text(), "the build is not handed the release token")
            self.assertEqual(git(work, "status", "--porcelain", "--ignored", "web"), "", "nothing is built in the checkout")
            self.assertEqual(sorted(p.name for p in (work / webbuild.FOLDER).iterdir()), [".gitkeep", "assets", "build.json", "index.html"])
            self.assertTrue(release.commit_build(work))
            self.assertFalse(release.web_stale(work))

    def test_a_failing_install_or_build_says_what_failed_and_keeps_the_old_build(self):
        for failing, wording in (("ci", "`npm ci` failed"), ("run", "`npm run build` failed")):
            with self.subTest(failing), tempfile.TemporaryDirectory() as tmp:
                tmp_path = Path(tmp)
                work = self.repo(tmp_path)
                (work / webbuild.FOLDER / "index.html").write_text("old build", encoding="utf-8")
                npm = self.fake_npm(tmp_path, f'if [ "$1" = {failing} ]; then echo "it broke" >&2; exit 1; fi\n'
                                              'mkdir -p dist; echo new > dist/index.html\n')
                with mock.patch.object(release.shutil, "which", return_value=str(npm)):
                    why = release.build_web(work)
                self.assertIn(wording, why)
                self.assertIn("it broke", why)
                self.assertEqual((work / webbuild.FOLDER / "index.html").read_text(encoding="utf-8"), "old build")

    def test_no_npm_and_a_build_that_made_no_page(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            work = self.repo(tmp_path)
            with mock.patch.object(release.shutil, "which", return_value=None):
                self.assertIn("npm is not installed", release.build_web(work))
            npm = self.fake_npm(tmp_path, "exit 0\n")
            with mock.patch.object(release.shutil, "which", return_value=str(npm)):
                self.assertIn("packing web/dist failed", release.build_web(work))
            npm.write_text("#!/bin/sh\nmkdir -p dist; echo x > dist/a.js\n", encoding="utf-8")
            with mock.patch.object(release.shutil, "which", return_value=str(npm)):
                self.assertIn("could not be put in", release.build_web(work))

    def test_the_public_sites_page_is_built_the_same_way_and_leaves_the_macs_alone(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            work, out, log = self.repo(tmp_path), tmp_path / "page", tmp_path / "calls.txt"
            npm = self.fake_npm(tmp_path, f'echo "$@" >> {log}\nif [ "$1" = run ]; then mkdir -p ../hosted/build/page; '
                                          'echo "<!doctype html>" > ../hosted/build/page/index.html; fi\n')
            out.mkdir()
            (out / "left-over.js").write_text("old", encoding="utf-8")
            with mock.patch.object(release.shutil, "which", return_value=str(npm)):
                self.assertIsNone(release.build_hosted(out, work))
                self.assertEqual([p.name for p in out.iterdir()], ["index.html"])
                npm.write_text("#!/bin/sh\nmkdir -p ../hosted/build/page; echo x > ../hosted/build/page/a.js\n", encoding="utf-8")
                self.assertIn("no index.html", release.build_hosted(out, work))
            self.assertEqual(log.read_text().splitlines(), ["ci --no-audit --no-fund --ignore-scripts", "run build:hosted"])
            self.assertEqual(git(work, "status", "--porcelain", "--ignored"), "", "nothing is built in the checkout")

    def test_only_the_public_sites_page_may_have_a_well_known_folder(self):
        def packed(name):
            made = io.BytesIO()
            with tarfile.open(fileobj=made, mode="w") as tar:
                tar.addfile(tarfile.TarInfo(name), io.BytesIO())
            return made.getvalue()
        with tempfile.TemporaryDirectory() as tmp:
            release.unpack_build(packed("./.well-known/security.txt"), Path(tmp), hidden=(".well-known",))
            self.assertTrue((Path(tmp) / ".well-known" / "security.txt").is_file())
            for name, hidden in (("./.well-known/security.txt", ()), (".well-known/.env", (".well-known",)), (".env", (".well-known",)),
                                 (".well-known/../../a", (".well-known",)), ("assets/.well-known/a", (".well-known",))):
                with self.subTest(name), self.assertRaises(ValueError):
                    release.unpack_build(packed(name), Path(tmp), hidden=hidden)

    def test_no_package_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = make_repo(Path(tmp))
            self.assertEqual(release.build_web(work), "web/package.json is missing")


if __name__ == "__main__":
    unittest.main()
