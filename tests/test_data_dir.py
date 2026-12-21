"""Offline tests for where config.json and backups/ live (wiim.data_dir).
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import wiim                      # noqa: E402


class DataDirTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.main = self.root / "project"
        (self.main / ".git" / "worktrees" / "wt").mkdir(parents=True)

    def worktree(self, pointer: str, commondir: str = "../..") -> Path:
        """A folder laid out the way `git worktree add` leaves one."""
        folder = self.root / "elsewhere" / "wt"
        folder.mkdir(parents=True)
        (folder / ".git").write_text(pointer + "\n")
        if commondir is not None:
            (self.main / ".git" / "worktrees" / "wt" / "commondir").write_text(commondir + "\n")
        return folder

    def test_main_checkout_is_its_own_data_dir(self):
        self.assertEqual(wiim.data_dir(self.main), self.main)

    def test_folder_without_git_is_its_own_data_dir(self):
        plain = self.root / "plain"
        plain.mkdir()
        self.assertEqual(wiim.data_dir(plain), plain)

    def test_worktree_uses_main_checkout(self):
        folder = self.worktree(f"gitdir: {self.main / '.git' / 'worktrees' / 'wt'}")
        self.assertEqual(wiim.data_dir(folder), self.main)

    def test_worktree_with_relative_pointer(self):
        folder = self.worktree("gitdir: ../../project/.git/worktrees/wt")
        self.assertEqual(wiim.data_dir(folder), self.main)

    def test_worktree_with_absolute_commondir(self):
        folder = self.worktree(f"gitdir: {self.main / '.git' / 'worktrees' / 'wt'}",
                               commondir=str(self.main / ".git"))
        self.assertEqual(wiim.data_dir(folder), self.main)

    def test_submodule_style_pointer_falls_back(self):
        # A submodule also has a ".git" file, but its git folder has no "commondir".
        folder = self.worktree(f"gitdir: {self.main / '.git' / 'worktrees' / 'wt'}", commondir=None)
        self.assertEqual(wiim.data_dir(folder), folder)

    def test_dangling_pointer_falls_back(self):
        folder = self.worktree(f"gitdir: {self.root / 'gone' / '.git' / 'worktrees' / 'wt'}")
        self.assertEqual(wiim.data_dir(folder), folder)

    def test_unrecognised_pointer_falls_back(self):
        folder = self.worktree("something else entirely")
        self.assertEqual(wiim.data_dir(folder), folder)

    def test_bare_repository_falls_back(self):
        # The shared git folder of a bare repository is not called ".git" and has no checkout beside it.
        bare = self.root / "project.git" / "worktrees" / "wt"
        bare.mkdir(parents=True)
        (bare / "commondir").write_text("../..\n")
        folder = self.root / "elsewhere" / "wt"
        folder.mkdir(parents=True)
        (folder / ".git").write_text(f"gitdir: {bare}\n")
        self.assertEqual(wiim.data_dir(folder), folder)


if __name__ == "__main__":
    unittest.main()
