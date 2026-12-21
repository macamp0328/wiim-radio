"""Offline tests for service.preflight: the gate that tests new code in a bare copy before the dashboard takes it.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import service                   # noqa: E402
from service_repos import git, keep_off_the_real_deploy_file    # noqa: E402

setUpModule, tearDownModule = keep_off_the_real_deploy_file()


class PreflightTests(unittest.TestCase):
    """The gate itself, against a real throwaway repository with a real test in it."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo = Path(self.tmp.name).resolve() / "repo"
        (self.repo / "tests").mkdir(parents=True)
        git(self.repo, "init", "--quiet", "-b", "main")
        for patch in (mock.patch.object(service, "ROOT", self.repo), mock.patch.object(service, "PYTHON", sys.executable),
                      mock.patch.object(service, "_stopping", False)):
            patch.start()
            self.addCleanup(patch.stop)

    def commit(self, body):
        (self.repo / "tests" / "test_it.py").write_text(
            "import os\nimport unittest\n\n\nclass T(unittest.TestCase):\n    def test_it(self):\n        " + body + "\n")
        git(self.repo, "add", "tests/test_it.py")
        git(self.repo, "commit", "--quiet", "-m", "x")
        return git(self.repo, "rev-parse", "HEAD")

    def test_passing_tests_pass_the_gate(self):
        self.assertEqual(service.preflight(self.commit("self.assertTrue(True)")), (True, ""))

    def test_failing_tests_are_refused_with_the_reason(self):
        self.assertEqual(service.preflight(self.commit("self.fail('no')")), (False, "FAILED (failures=1)"))

    def test_new_code_with_the_parallel_runner_is_tested_by_it(self):
        # What the real project has: runtests.py at the top, one process per test file.
        runner = (Path(service.__file__).resolve().parent / "runtests.py").read_text(encoding="utf-8")
        (self.repo / "runtests.py").write_text(runner, encoding="utf-8")
        (self.repo / "tests" / "test_other.py").write_text(
            "import os\nimport unittest\n\n\nclass T(unittest.TestCase):\n    def test_it(self):\n"
            "        self.assertTrue(os.path.exists('runtests.py'))\n")
        git(self.repo, "add", "runtests.py", "tests/test_other.py")
        self.assertEqual(service.preflight(self.commit("self.assertTrue(True)")), (True, ""))
        self.assertEqual(service.preflight(self.commit("self.fail('no')")), (False, "FAILED in tests/test_it.py"))

    def test_the_parallel_runner_is_what_ran(self):
        seen = self.repo.parent / "seen"
        (self.repo / "runtests.py").write_text(f"import sys\nopen({str(seen)!r}, 'w').write(' '.join(sys.argv))\n")
        git(self.repo, "add", "runtests.py")
        self.assertEqual(service.preflight(self.commit("self.fail('never run: the runner decides')")), (True, ""))
        self.assertEqual(seen.read_text(), "runtests.py")

    def test_the_commit_asked_about_is_tested_not_the_folder(self):
        good = self.commit("self.assertTrue(True)")
        self.commit("self.fail('newer and broken')")
        self.assertEqual(service.preflight(good), (True, ""))

    def test_the_copy_is_bare_and_not_marked_as_hosted(self):
        body = "self.assertFalse(os.path.exists('.git')); self.assertNotIn('ONAIR_HOSTED', os.environ); " \
               "self.assertFalse([k for k in os.environ if k.startswith('GIT_')]); import tempfile; " \
               "self.assertEqual(os.path.realpath(tempfile.gettempdir()), os.path.realpath('../tmp')); " \
               "self.assertEqual(sorted(os.listdir('..')), ['copy', 'tmp'])"      # beside the copy, and cleared with it
        with mock.patch.dict(os.environ, {"ONAIR_HOSTED": "1", "GIT_DIR": str(self.repo / ".git")}):
            self.assertEqual(service.preflight(self.commit(body)), (True, ""))

    def test_the_tests_temporary_files_are_not_inside_the_copy(self):
        # The test files run side by side. One scans the whole copy for secrets and forbidden
        # files (tests/test_dev.py) while others write throwaway certificate keys to the temporary
        # folder: with that folder inside the copy, a good version was refused (21 Dec 2026).
        body = "import tempfile; open(os.path.join(tempfile.gettempdir(), 'server.key'), 'w').close(); " \
               "found = [os.path.join(d, f) for d, _, fs in os.walk('.') for f in fs if f.endswith('.key')]; " \
               "self.assertEqual(found, [])"
        self.assertEqual(service.preflight(self.commit(body)), (True, ""))

    def test_tests_that_never_finish_are_refused(self):
        commit = self.commit("import time; time.sleep(30)")
        with mock.patch.object(service, "PREFLIGHT_WAIT", 1):
            self.assertEqual(service.preflight(commit), (False, "its tests did not finish in 1 seconds"))

    def test_tests_that_never_finish_are_ended_along_with_what_they_started(self):
        note = self.repo.parent / "child.pid"
        body = ("import subprocess, sys, time; child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)']); "
                f"open({str(note)!r}, 'w').write(str(child.pid)); time.sleep(60)")
        commit = self.commit(body)
        with mock.patch.object(service, "PREFLIGHT_WAIT", 2):
            self.assertEqual(service.preflight(commit), (False, "its tests did not finish in 2 seconds"))
        self.assertGone(int(note.read_text()))

    def assertGone(self, pid):
        deadline = time.time() + 5
        while time.time() < deadline:
            try:
                os.kill(pid, 0)
            except ProcessLookupError:
                return
            time.sleep(0.1)
        self.fail(f"process {pid} is still running")

    def test_a_dashboard_that_exits_ends_the_test_run_and_clears_its_copy(self):
        note = self.repo.parent / "where.txt"
        commit = self.commit(f"import time; open({str(note)!r}, 'w').write(str(os.getpid()) + ' ' + os.getcwd()); time.sleep(60)")
        answers = []
        gate = threading.Thread(target=lambda: answers.append(service.preflight(commit)))
        gate.start()
        deadline = time.time() + 20
        while not note.exists() or not note.read_text().strip().count(" "):
            self.assertLess(time.time(), deadline, "the test run never started")
            time.sleep(0.05)
        pid, folder = note.read_text().split(" ", 1)
        self.assertTrue(os.path.isdir(folder))
        began = time.time()
        service.stop_preflight()                          # what the dashboard does on its way out
        self.assertLess(time.time() - began, 5)
        self.assertFalse(os.path.exists(folder), "the copy is cleared away before the dashboard goes")
        gate.join(5)
        self.assertEqual(answers, [(False, service.STOPPED)])
        self.assertGone(int(pid))
        self.assertEqual(service.preflight(commit), (False, service.STOPPED), "and no new run starts on the way out")

    def test_stopping_with_no_test_run_in_flight_returns_at_once(self):
        began = time.time()
        service.stop_preflight()
        self.assertLess(time.time() - began, 1)

    def test_something_that_is_not_a_commit_is_refused(self):
        self.commit("self.assertTrue(True)")
        self.assertEqual(service.preflight("0" * 40), (False, "could not make a copy of it to test"))


if __name__ == "__main__":
    unittest.main()
