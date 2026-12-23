"""Offline tests of how Auto Release pushes to main (#125): with the release key when there is one, through a real ssh-agent
and a stand-in `ssh` that leads to a throwaway repository, and with the job's token when there is none.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from release_repos import FakeBuild, git, make_repo, push_fragment, push_web_change    # noqa: E402
from tools import release                   # noqa: E402


class ReleaseKeyTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.tmp = Path(folder.name)
        self.origin, self.work = make_repo(self.tmp)

    def make_key(self):
        path = self.tmp / "key"
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(path)], check=True, capture_output=True)
        return path.read_text(encoding="utf-8"), path.with_suffix(".pub").read_text(encoding="utf-8").split()[1]

    def stand_in_ssh(self, refuses=False):
        """Notes how it was called, what the agent holds and what it was handed, then is GitHub."""
        folder = self.tmp / "bin"
        folder.mkdir()
        ssh = folder / "ssh"
        ssh.write_text(f"""#!/bin/sh
echo "$@" >> '{self.tmp}/called'
ssh-add -L >> '{self.tmp}/agent'
env >> '{self.tmp}/env'
for word in "$@"; do case "$word" in UserKnownHostsFile=*) cat "${{word#*=}}" >> '{self.tmp}/hosts';; esac; done
{'echo "Permission denied (publickey)." >&2; exit 255' if refuses else f"exec git-receive-pack '{self.origin}'"}
""", encoding="utf-8")
        ssh.chmod(0o755)
        exec_path = subprocess.run(["git", "--exec-path"], capture_output=True, text=True).stdout.strip()
        return mock.patch.dict(os.environ, {"PATH": f"{folder}:{os.environ['PATH']}:{exec_path}"})

    def read(self, name):
        return (self.tmp / name).read_text(encoding="utf-8")

    def push(self, key):
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            created = release.stamp_and_push(root=self.work, day=date(2026, 12, 22), key=key)
        return created, said.getvalue()

    def test_with_a_key_it_pushes_over_ssh_and_says_so(self):
        key, public = self.make_key()
        push_fragment(self.work)
        with self.stand_in_ssh():
            created, said = self.push(key.strip())      # a secret may come back without its last newline
        self.assertEqual(git(self.origin, "log", "-1", "--format=%s", "main"), "Release v2: Faster")
        self.assertEqual(created[0][1], git(self.origin, "rev-parse", "main"))
        self.assertIn(f"::notice title=Auto Release::{release.KEY_USED}", said)
        self.assertIn(public, self.read("agent"), "the agent held the key while git pushed")
        called = self.read("called")
        self.assertIn("StrictHostKeyChecking=yes", called)
        self.assertIn(f"git-receive-pack '/{release.REPO}.git'", called)
        self.assertEqual(self.read("hosts").strip(), release.GITHUB_HOST)
        secret = key.splitlines()[1]
        for seen in (called, self.read("env"), said):
            self.assertNotIn(secret, seen)

    def test_a_key_that_is_refused_ends_the_job_and_does_not_fall_back_to_the_token(self):
        key, _ = self.make_key()
        push_fragment(self.work)
        before = git(self.origin, "rev-parse", "main")
        with self.stand_in_ssh(refuses=True), self.assertRaises(SystemExit) as stopped:
            self.push(key)
        self.assertIn("Permission denied", str(stopped.exception))
        self.assertIn("refused the release key", str(stopped.exception))
        self.assertEqual(git(self.origin, "rev-parse", "main"), before)
        self.assertTrue(release.fragment_files(self.work / "changelog.d"), "still pending, for the next run")

    def test_something_that_is_no_key_ends_the_job_too(self):
        push_fragment(self.work)
        with self.stand_in_ssh(), self.assertRaises(SystemExit):
            self.push("not a key")
        self.assertFalse((self.tmp / "called").exists(), "git was not even started")

    def test_without_a_key_it_pushes_as_before(self):
        push_fragment(self.work)
        with self.stand_in_ssh():
            _, said = self.push("")
        self.assertEqual(git(self.origin, "log", "-1", "--format=%s", "main"), "Release v2: Faster")
        self.assertEqual(said, "")
        self.assertFalse((self.tmp / "called").exists())

    def test_every_commit_it_pushes_starts_no_workflow_and_a_revert_of_one_does(self):
        push_web_change(self.work, "two")
        push_fragment(self.work)
        release.stamp_and_push(root=self.work, day=date(2026, 12, 22), build=FakeBuild())
        for commit in ("main", "main~1"):
            subject, body = git(self.origin, "log", "-1", "--format=%s%x00%b", commit).split("\0")
            self.assertEqual(body.strip(), release.QUIET)
            self.assertNotIn(release.QUIET, subject)
        git(self.work, "revert", "--no-edit", "HEAD")
        self.assertNotIn(release.QUIET, git(self.work, "log", "-1", "--format=%B"))

    def test_the_command_takes_the_key_out_of_its_environment(self):
        seen = []

        def auto(**given):
            seen.append((given["key"], os.environ.get(release.KEY)))
            return []
        with mock.patch.dict(os.environ, {release.KEY: "a key"}), mock.patch.object(release, "auto_release", auto), \
             mock.patch.object(sys, "argv", ["release.py", "auto"]):
            self.assertEqual(release.main(), 0)
        self.assertEqual(seen, [("a key", None)])


if __name__ == "__main__":
    unittest.main()
