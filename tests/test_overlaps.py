"""Offline tests for tools/overlaps.py: which files are changed in more than one place.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tools import overlaps  # noqa: E402


class OverlapTests(unittest.TestCase):
    def test_a_pull_request_and_its_worktree_are_one_piece_of_work(self):
        work = overlaps.together({"#7 feat": {"a.py"}}, {"feat": {"a.py", "b.py"}, "other": {"b.py"}})
        self.assertEqual(work, {"#7 feat": {"a.py", "b.py"}, "other": {"b.py"}})
        self.assertEqual(overlaps.by_file(work), {"b.py": ["#7 feat", "other"]})

    def test_named_paths_show_everyone_there_and_fragments_never_count(self):
        work = {"one": {"web/src/a.ts", "website.md", "changelog.d/x.md"}, "two": {"changelog.d/x.md"}}
        self.assertEqual(overlaps.by_file(work, ["./web/"]), {"web/src/a.ts": ["one"]})
        self.assertEqual(overlaps.by_file(work), {})

    def test_reads_both_names_of_a_renamed_file(self):
        self.assertEqual(overlaps.not_committed(" M a.py\0R  new name.py\0old.py\0?? c.py\0"),
                         {"a.py", "new name.py", "old.py", "c.py"})

    def test_a_long_pull_request_is_read_whole_and_a_fork_not_at_all(self):
        listed = json.dumps([
            {"number": 7, "headRefName": "big", "isCrossRepository": False, "changedFiles": 2, "files": [{"path": "a"}]},
            {"number": 8, "headRefName": "fork", "isCrossRepository": True, "changedFiles": 1, "files": [{"path": "z"}]}])
        with mock.patch.object(overlaps, "_run", side_effect=[listed, "a\nb\n"]):
            self.assertEqual(overlaps.from_github(), {"#7 big": {"a", "b"}})
        said = io.StringIO()
        with mock.patch.object(overlaps, "_run", side_effect=[listed, None]), contextlib.redirect_stderr(said):
            self.assertEqual(overlaps.from_github(), {"#7 big": {"a"}})
        self.assertIn("only 1 of its 2 files", said.getvalue())

    def test_says_so_when_git_cannot_answer(self):
        with tempfile.TemporaryDirectory() as tmp:
            trees = f"worktree /main\n\nworktree {tmp}\nbranch refs/heads/feat\n"
            said = io.StringIO()
            with mock.patch.object(overlaps, "_run", side_effect=[trees, None, " M a.py\0"]), contextlib.redirect_stderr(said):
                self.assertEqual(overlaps.from_worktrees(Path(tmp)), {"feat": {"a.py"}})
            self.assertIn("could not say", said.getvalue())

    def test_reads_what_a_worktree_has_that_main_has_not(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo, tree = Path(tmp) / "repo", Path(tmp) / "feat"

            def git(*args, cwd=repo):
                subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args],
                               cwd=cwd, check=True, capture_output=True)

            git("init", "-q", "-b", "main", str(repo), cwd=Path(tmp))
            git("commit", "-q", "--allow-empty", "-m", "one")
            git("worktree", "add", "-q", "-b", "feat", str(tree))
            self.assertEqual(overlaps.from_worktrees(repo, "main"), {})
            (tree / "done.py").write_text("")
            git("add", "done.py", cwd=tree)
            git("commit", "-q", "-m", "two", cwd=tree)
            (tree / "begun.py").write_text("")
            self.assertEqual(overlaps.from_worktrees(repo, "main"), {"feat": {"done.py", "begun.py"}})


if __name__ == "__main__":
    unittest.main()
