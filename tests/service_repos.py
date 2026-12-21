"""Shared by the tests of service.py: real throwaway git repositories, and a guard that keeps
every one of those tests off the real main folder's deploy.json.

Not a test file itself (its name does not start with test_). The tests of service.py are spread
over several files so that `runtests.py` can run them side by side: they are the slowest in the
suite, because each one builds real repositories with git.
"""
import contextlib
import fcntl
import io
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import service                   # noqa: E402


def keep_off_the_real_deploy_file():
    """A test module's setUpModule and tearDownModule: no test in it may read or write the real main
    folder's deploy.json. Tests about that file use their own.

        setUpModule, tearDownModule = keep_off_the_real_deploy_file()
    """
    scratch = tempfile.TemporaryDirectory()
    patch = mock.patch.object(service, "deploy_file", lambda: Path(scratch.name) / "deploy.json")

    def tear_down():
        patch.stop()
        scratch.cleanup()

    return patch.start, tear_down


def git(folder, *args):
    done = subprocess.run(["/usr/bin/git", "-C", str(folder), "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                           *args], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    return done.stdout.strip()


class TwoRepositories(unittest.TestCase):
    """Real throwaway repositories: a stand-in for GitHub and a clone of it standing in for the Mac."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name).resolve()
        self.github, self.mac = base / "github", base / "mac"
        self.github.mkdir()
        git(self.github, "init", "--quiet", "-b", "main")
        self.commit(self.github, "one")
        git(base, "clone", "--quiet", str(self.github), str(self.mac))
        self.restarts = 0
        self.serving = self.head(self.mac)                # the commit the pretend dashboard is running
        for name, fake in (("ROOT", self.mac), ("running", self.fake_running),
                           ("restart", self.fake_restart), ("blocked_from_streamers", lambda rows=None: [])):
            patch = mock.patch.object(service, name, fake)
            patch.start()
            self.addCleanup(patch.stop)
        self.addCleanup(self.tmp.cleanup)

    def commit(self, folder, text):
        (folder / "file.txt").write_text(text)
        git(folder, "add", "file.txt")
        git(folder, "commit", "--quiet", "-m", text)

    def head(self, folder):
        return git(folder, "rev-parse", "--short", "HEAD")

    def fake_running(self):
        return {"commit": self.serving, "started": 1.0, "folder": str(self.mac), "pid": 4242}

    def fake_restart(self, only_if_installed=False, note=True):
        self.restarts += 1
        self.restart_noted = note
        self.serving = self.head(self.mac)
        return 0

    def update(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = service.update()
        return code, out.getvalue()


class DeployTestCase(TwoRepositories):
    """The same two repositories, with a deploy.json of their own and a test gate that is faked."""

    def setUp(self):
        super().setUp()
        self.gate = []                                    # every commit the test gate was asked about
        self.passes = True
        for name, fake in (("deploy_file", lambda: self.mac / "deploy.json"), ("preflight", self.fake_preflight),
                           ("_pending_since", None)):       # no release commit is being waited for when a test starts
            patch = mock.patch.object(service, name, fake)
            patch.start()
            self.addCleanup(patch.stop)

    def fake_preflight(self, commit):
        self.gate.append(commit)
        return (True, "") if self.passes else (False, "FAILED (failures=1)")

    def full(self, folder):
        return git(folder, "rev-parse", "HEAD")

    def back(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = service.back()
        return code, out.getvalue()

    def pull_by_hand(self):
        """Main moved in the main folder without `update` or the dashboard: a `git pull` typed there."""
        git(self.mac, "pull", "--quiet", "--ff-only", "origin", "main")

    @contextlib.contextmanager
    def someone_else_moving_main(self):
        """Another program holds the deploy lock, as `update`, `back` or the dashboard would."""
        with open(service.deploy_file().with_name("deploy.lock"), "a") as handle:
            fcntl.flock(handle, fcntl.LOCK_EX)
            try:
                with mock.patch.object(service, "LOCK_WAIT", 0.3):
                    yield
            finally:
                fcntl.flock(handle, fcntl.LOCK_UN)
