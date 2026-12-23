"""Tests that Auto Release keeps the token it pushes with away from the build of web/ (issue #107): what the
workflow does with the token, what is accepted back from the build, and, on GitHub's runner only, the real
sandbox with a build that goes looking for the token.
Run from the project folder:  python3 -m unittest discover tests
"""
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import webbuild                  # noqa: E402
from release_repos import git, make_repo    # noqa: E402
from tools import release                   # noqa: E402

WORKFLOW = Path(__file__).resolve().parent.parent / ".github" / "workflows" / "release.yml"
MARKER = "marker-standing-in-for-the-push-token"


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        self.text = WORKFLOW.read_text(encoding="utf-8")

    def test_the_token_is_not_left_on_disk_and_only_the_last_step_is_given_it(self):
        self.assertIn("persist-credentials: false", self.text)
        self.assertEqual(re.findall(r"secrets\.\w+|github\.token", self.text), ["secrets.GITHUB_TOKEN", "secrets.RELEASE_KEY"])
        last_step = self.text.rsplit("- name:", 1)[1]
        self.assertIn("GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}", last_step)
        self.assertIn("RELEASE_KEY: ${{ secrets.RELEASE_KEY }}", last_step)
        self.assertIn("run: python3 release.py auto", last_step)

    def test_git_gets_the_password_from_the_steps_token_and_stores_nothing(self):
        # The workflow's own line, with a stand-in `gh` that answers the way the real one does.
        key, helper = re.search(r"git config (credential\.\S+) '([^']+)'", self.text).groups()
        with tempfile.TemporaryDirectory() as tmp:
            work, bin_folder = Path(tmp) / "work", Path(tmp) / "bin"
            work.mkdir()
            bin_folder.mkdir()
            git(work, "init", "-b", "main")
            git(work, "config", key, helper)
            gh = bin_folder / "gh"
            gh.write_text('#!/bin/sh\n[ "$*" = "auth git-credential get" ] || exit 0\n'
                          'echo username=x-access-token; echo "password=$GH_TOKEN"\n', encoding="utf-8")
            gh.chmod(0o755)
            env = {"PATH": f"{bin_folder}:{os.environ['PATH']}", "GH_TOKEN": MARKER, "HOME": tmp,
                   "GIT_CONFIG_NOSYSTEM": "1", "GIT_TERMINAL_PROMPT": "0"}
            filled = subprocess.run(["git", "credential", "fill"], cwd=work, env=env, capture_output=True, text=True,
                                    input="protocol=https\nhost=github.com\n\n")
            self.assertIn(f"password={MARKER}", filled.stdout, filled.stderr)
            self.assertNotIn(MARKER, (work / ".git" / "config").read_text(encoding="utf-8"))


class UnpackTests(unittest.TestCase):
    def unpack(self, tmp, *members):
        packed = io.BytesIO()
        with tarfile.open(fileobj=packed, mode="w") as tar:
            for name, kind, content in members:
                info = tarfile.TarInfo(name)
                info.type = kind
                if kind == tarfile.REGTYPE:
                    info.size = len(content)
                    tar.addfile(info, io.BytesIO(content))
                else:
                    info.linkname = content
                    tar.addfile(info)
        dist = Path(tmp) / "dist"
        release.unpack_build(packed.getvalue(), dist)
        return dist

    def test_files_and_folders(self):
        with tempfile.TemporaryDirectory() as tmp:
            dist = self.unpack(tmp, (".", tarfile.DIRTYPE, ""), ("./index.html", tarfile.REGTYPE, b"page"),
                               ("./assets", tarfile.DIRTYPE, ""), ("./assets/a.js", tarfile.REGTYPE, b"x"))
            self.assertEqual((dist / "index.html").read_bytes(), b"page")
            self.assertEqual((dist / "assets" / "a.js").read_bytes(), b"x")

    def test_links_hidden_files_and_paths_outside_are_refused(self):
        for name, kind, content in (("./a.js", tarfile.SYMTYPE, "/proc/self/environ"), ("./a.js", tarfile.LNKTYPE, "/etc/passwd"),
                                    ("./a", tarfile.FIFOTYPE, ""), ("../a.js", tarfile.REGTYPE, b"x"),
                                    ("/tmp/a.js", tarfile.REGTYPE, b"x"), ("./x/.git/config", tarfile.REGTYPE, b"x")):
            with self.subTest(name=name, kind=kind), tempfile.TemporaryDirectory() as tmp:
                with self.assertRaises(ValueError):
                    self.unpack(tmp, (name, kind, content))

    def test_something_that_is_no_tar(self):
        for packed in (b"", b"hello" * 400):
            with tempfile.TemporaryDirectory() as tmp, self.assertRaises(ValueError):
                release.unpack_build(packed, Path(tmp) / "dist")


class NoSandboxTests(unittest.TestCase):
    def test_it_does_not_build_without_the_sandbox(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = make_repo(Path(tmp))
            (work / "web" / "package.json").write_text("{}", encoding="utf-8")
            with mock.patch.object(release, "SANDBOX", (str(Path(tmp) / "no-such-sudo"), "-n")), \
                 mock.patch.object(release.shutil, "which", return_value="/usr/bin/npm"):
                self.assertIn("the build could not run", release.build_web(work))


# A build that looks for the token everywhere the runner's user could find it, and reports in what it builds.
SNOOP = """
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const attempt = (what) => { try { return what(); } catch { return null; } };
const found = { environ: [], writable: [] };
for (const pid of fs.readdirSync('/proc').filter((name) => /^[0-9]+$/.test(name))) {
  if (attempt(() => fs.readFileSync(`/proc/${pid}/environ`, 'latin1'))?.includes('MARKER')) found.environ.push(pid);
}
for (const folder of ['/opt', '/usr/local/bin', '/usr/share', '/etc', '/home', path.dirname(process.execPath)]) {
  const file = path.join(folder, `onair-snoop-${process.pid}`);
  if (attempt(() => { fs.writeFileSync(file, 'x'); fs.unlinkSync(file); return true; })) found.writable.push(folder);
}
found.checkout = attempt(() => fs.readdirSync('CHECKOUT').length) ?? 0;
found.sudo = spawnSync('sudo', ['-n', 'true']).status === 0;
found.docker = attempt(() => { fs.accessSync('/run/docker.sock', fs.constants.W_OK); return true; }) ?? false;
fs.mkdirSync('dist');
fs.writeFileSync('dist/index.html', '<!doctype html>');
fs.writeFileSync('dist/found.json', JSON.stringify(found));
"""


@unittest.skipUnless(os.environ.get("GITHUB_ACTIONS") == "true", "the sandbox needs GitHub's runner (systemd, sudo without a password)")
class RealSandboxTests(unittest.TestCase):
    def snoop(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = make_repo(Path(tmp))
            package = {"name": "snoop", "version": "0.0.0", "scripts": {"build": "node snoop.mjs"}}
            lock = {"name": "snoop", "version": "0.0.0", "lockfileVersion": 3, "requires": True,
                    "packages": {"": {"name": "snoop", "version": "0.0.0"}}}
            (work / "web" / "package.json").write_text(json.dumps(package), encoding="utf-8")
            (work / "web" / "package-lock.json").write_text(json.dumps(lock), encoding="utf-8")
            (work / "web" / "snoop.mjs").write_text(
                SNOOP.replace("MARKER", MARKER).replace("CHECKOUT", str(release.HERE)), encoding="utf-8")
            git(work, "add", "web")
            git(work, "commit", "-m", "snoop")
            # /proc shows what a process was started with, so the token is put in one started for this.
            holder = subprocess.Popen(["sleep", "60"], env={**os.environ, "GH_TOKEN": MARKER})
            try:
                self.assertIsNone(release.build_web(work))
            finally:
                holder.kill()
                holder.wait()
            return json.loads((work / webbuild.FOLDER / "found.json").read_text(encoding="utf-8"))

    def test_a_build_that_goes_looking_finds_nothing(self):
        self.assertEqual(self.snoop(), {"environ": [], "writable": [], "checkout": 0, "sudo": False, "docker": False})

    def test_the_same_build_without_the_sandbox_finds_the_token(self):
        # So the test above is known to look in the right places.
        with mock.patch.object(release, "SANDBOX", ()):
            found = self.snoop()
        self.assertTrue(found["environ"])
        self.assertTrue(found["checkout"])


if __name__ == "__main__":
    unittest.main()
