"""Offline tests for CHANGELOG.md, changelog.d/ fragments, and release.py.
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

from tools import release                   # noqa: E402

GOOD = """# Change log

Words above the first entry are not an entry.

## v2 (19 Dec 2026): Second thing

- New: something.
- Fixed: something else.

## v1 (18 Dec 2026): First version

- It exists.
"""

GOOD_FRAGMENT = """# Third thing

- New: dynamic versions.
- Fixed: no more merge conflicts.
"""


def _git(cwd: Path, *args: str, env_extra: dict | None = None) -> str:
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    if env_extra:
        env.update(env_extra)
    done = subprocess.run(["git", "-C", str(cwd), *args], capture_output=True, text=True, env=env)
    if done.returncode != 0:
        raise AssertionError(f"git {' '.join(args)} failed: {done.stderr or done.stdout}")
    return done.stdout.strip()


def _init_repo_with_origin(tmp: Path) -> tuple[Path, Path]:
    """Create a bare origin repo and a working clone with GOOD in CHANGELOG.md."""
    origin = tmp / "origin.git"
    work = tmp / "work"
    origin.mkdir()
    _git(origin, "init", "--bare", "-b", "main")
    _git(tmp, "clone", str(origin), str(work))
    _git(work, "config", "user.name", "Test Bot")
    _git(work, "config", "user.email", "test@example.com")
    _git(work, "checkout", "-B", "main")
    (work / "CHANGELOG.md").write_text(GOOD, encoding="utf-8")
    (work / "changelog.d").mkdir()
    (work / "changelog.d" / "README.md").write_text("# Fragments\n", encoding="utf-8")
    _git(work, "add", "CHANGELOG.md", "changelog.d/README.md")
    _git(work, "commit", "-m", "Initial changelog")
    _git(work, "push", "-u", "origin", "main")
    return origin, work


class ParseTests(unittest.TestCase):
    def test_entries_in_order_with_their_text(self):
        two, one = release.parse(GOOD)
        self.assertEqual((two.version, two.date, two.title), (2, "19 Dec 2026", "Second thing"))
        self.assertEqual(two.body, "- New: something.\n- Fixed: something else.")
        self.assertEqual((one.tag, one.name, one.body), ("v1", "v1: First version", "- It exists."))

    def test_nothing_before_the_first_entry_leaks_in(self):
        self.assertNotIn("Words above", "".join(e.body for e in release.parse(GOOD)))

    def test_no_entries(self):
        self.assertEqual(release.parse("# Change log\n\nNothing yet.\n"), [])


class ProblemTests(unittest.TestCase):
    def test_a_good_one_has_none(self):
        self.assertEqual(release.problems(GOOD), [])

    def found(self, text, word):
        wrong = release.problems(text)
        self.assertTrue(any(word in line for line in wrong), wrong)

    def test_empty(self):
        self.found("# Change log\n", "no entries")

    def test_a_missing_version(self):
        self.found(GOOD.replace("## v2 ", "## v3 "), "count down")

    def test_oldest_first(self):
        first, second = GOOD.index("## v2"), GOOD.index("## v1")
        self.found(GOOD[:first] + GOOD[second:] + "\n" + GOOD[first:second], "count down")

    def test_a_repeated_version(self):
        self.found(GOOD.replace("## v2 ", "## v1 "), "count down")

    def test_a_heading_in_the_wrong_form(self):
        self.found(GOOD.replace("## v2 (19 Dec 2026): Second thing", "## Version 2, 19 December"), "heading not in the form")
        self.found(GOOD.replace("## v2 (19 Dec 2026): Second thing", "## v2 (19 Dec 2026)"), "heading not in the form")

    def test_a_date_that_is_not_one(self):
        self.found(GOOD.replace("19 Dec 2026", "39 Dec 2026"), "not a date")

    def test_dates_going_the_wrong_way(self):
        self.found(GOOD.replace("19 Dec 2026", "17 Dec 2026"), "dates must not go forwards")

    def test_an_entry_with_nothing_in_it(self):
        self.found(GOOD.replace("- It exists.\n", ""), "nothing written")

    def test_an_em_dash(self):
        self.found(GOOD.replace("- It exists.", "- It exists \u2014 really."), "em dash")


class FragmentTests(unittest.TestCase):
    def test_valid_fragment_parses_cleanly(self):
        frag = release.parse_fragment(GOOD_FRAGMENT, Path("third-thing.md"))
        self.assertIsNotNone(frag)
        self.assertEqual(frag.title, "Third thing")
        self.assertEqual(frag.body, "- New: dynamic versions.\n- Fixed: no more merge conflicts.")
        self.assertEqual(release.fragment_problems(GOOD_FRAGMENT, "third-thing.md"), [])

    def test_rejects_empty_fragment(self):
        wrong = release.fragment_problems("\n  \n", "empty.md")
        self.assertTrue(any("empty" in line for line in wrong), wrong)

    def test_rejects_missing_h1_title(self):
        wrong = release.fragment_problems("## v3 (20 Dec 2026): Nope\n\n- New: x.\n", "bad.md")
        self.assertTrue(any("# Short title" in line for line in wrong), wrong)

    def test_rejects_hardcoded_version_in_title(self):
        for heading in ("# v18: Hardcoded", "# v18 (20 Dec 2026): Hardcoded", "# V19 something"):
            wrong = release.fragment_problems(f"{heading}\n\n- New: x.\n", "ver.md")
            self.assertTrue(any("hardcode a version number" in line for line in wrong), (heading, wrong))

    def test_rejects_empty_body(self):
        wrong = release.fragment_problems("# Just a title\n\n", "nobody.md")
        self.assertTrue(any("nothing written" in line for line in wrong), wrong)

    def test_rejects_h2_subheading_inside_fragment(self):
        wrong = release.fragment_problems("# Title\n\n- New: a.\n\n## Subheading\n\n- More.\n", "sub.md")
        self.assertTrue(any("##" in line for line in wrong), wrong)

    def test_rejects_em_dash_and_bad_filename(self):
        wrong = release.fragment_problems("# Title\n\n- New: a \u2014 b.\n", "Bad Name.md")
        self.assertTrue(any("em dash" in line for line in wrong), wrong)
        self.assertTrue(any("filename" in line for line in wrong), wrong)

    def test_all_problems_ignores_readme_and_catches_non_md_and_subdirs(self):
        with tempfile.TemporaryDirectory() as tmp:
            frag_dir = Path(tmp) / "changelog.d"
            frag_dir.mkdir()
            (frag_dir / "README.md").write_text("# Instructions\n\nNot a fragment.\n", encoding="utf-8")
            (frag_dir / "good-change.md").write_text(GOOD_FRAGMENT, encoding="utf-8")
            self.assertEqual(release.all_problems(GOOD, frag_dir), [])
            self.assertEqual([p.name for p in release.fragment_files(frag_dir)], ["good-change.md"])

            (frag_dir / "notes.txt").write_text("stray", encoding="utf-8")
            (frag_dir / "nested").mkdir()
            wrong = release.all_problems(GOOD, frag_dir)
            self.assertTrue(any("notes.txt" in w and ".md" in w for w in wrong), wrong)
            self.assertTrue(any("nested" in w and "subdirectory" in w for w in wrong), wrong)


class StampTests(unittest.TestCase):
    def test_next_version_counts_up_and_guards_against_ahead_tags(self):
        entries = release.parse(GOOD)
        self.assertEqual(release.next_version(entries, ["v1", "v2"]), 3)
        self.assertEqual(release.next_version(entries, []), 3)
        with self.assertRaisesRegex(ValueError, "git tag v3 already exists ahead"):
            release.next_version(entries, ["v1", "v2", "v3"])

    def test_resolve_stamp_date_never_goes_backwards(self):
        entries = release.parse(GOOD)  # newest is 19 Dec 2026
        self.assertEqual(release.resolve_stamp_date(entries, date(2026, 12, 20)), "20 Dec 2026")
        self.assertEqual(release.resolve_stamp_date(entries, date(2026, 12, 18)), "19 Dec 2026")

    def test_stamp_all_prepends_entries_and_deletes_fragments(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            changelog = root / "CHANGELOG.md"
            frag_dir = root / "changelog.d"
            changelog.write_text(GOOD, encoding="utf-8")
            frag_dir.mkdir()
            (frag_dir / "README.md").write_text("# Help\n", encoding="utf-8")
            (frag_dir / "alpha.md").write_text("# First change\n\n- New: alpha.\n", encoding="utf-8")
            (frag_dir / "beta.md").write_text("# Second change\n\n- Fixed: beta.\n", encoding="utf-8")

            stamped = release.stamp_all(
                changelog_path=changelog,
                fragments_dir=frag_dir,
                existing_tags=["v1", "v2"],
                day=date(2026, 12, 20),
                root=root,
            )
            self.assertEqual([(e.tag, e.date, e.title) for e in stamped], [
                ("v3", "20 Dec 2026", "First change"),
                ("v4", "20 Dec 2026", "Second change"),
            ])
            new_text = changelog.read_text(encoding="utf-8")
            self.assertEqual(release.problems(new_text), [])
            self.assertEqual([e.tag for e in release.parse(new_text)], ["v4", "v3", "v2", "v1"])
            self.assertIn("Words above the first entry", new_text)
            self.assertEqual(release.fragment_files(frag_dir), [])
            self.assertTrue((frag_dir / "README.md").exists())


class AutoReleaseGitTests(unittest.TestCase):
    def test_stamps_multiple_fragments_in_commit_order_and_publishes_each(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = _init_repo_with_origin(Path(tmp))

            # Commit two fragments in distinct order (filename order is opposite commit order).
            (work / "changelog.d" / "zebra.md").write_text("# Arrived first\n\n- New: zebra.\n", encoding="utf-8")
            _git(work, "add", "changelog.d/zebra.md")
            _git(work, "commit", "-m", "Add zebra", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-20T10:00:00Z",
                "GIT_COMMITTER_DATE": "2026-12-20T10:00:00Z",
            })

            (work / "changelog.d" / "apple.md").write_text("# Arrived second\n\n- Fixed: apple.\n", encoding="utf-8")
            _git(work, "add", "changelog.d/apple.md")
            _git(work, "commit", "-m", "Add apple", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-20T10:05:00Z",
                "GIT_COMMITTER_DATE": "2026-12-20T10:05:00Z",
            })
            _git(work, "push", "origin", "main")

            published = []

            def fake_publish(entry, at, cwd=release.HERE):
                published.append((entry.tag, entry.title, at))
                return f"{entry.tag} published"

            with mock.patch.object(release, "publish", side_effect=fake_publish):
                msgs = release.auto_release(root=work, day=date(2026, 12, 20))

            self.assertEqual(msgs, ["v3 published", "v4 published"])
            self.assertEqual([(t, title) for t, title, _ in published], [
                ("v3", "Arrived first"),
                ("v4", "Arrived second"),
            ])
            # Each version has its own commit and was pushed to origin/main.
            self.assertNotEqual(published[0][2], published[1][2])
            self.assertEqual(_git(work, "rev-parse", "origin/main"), published[1][2])
            self.assertEqual(release.fragment_files(work / "changelog.d"), [])
            self.assertEqual([e.tag for e in release.parse((work / "CHANGELOG.md").read_text(encoding="utf-8"))],
                             ["v4", "v3", "v2", "v1"])

    def test_orders_fragments_by_merge_order_not_branch_author_date(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = _init_repo_with_origin(Path(tmp))

            # Old branch authored first, merged second.
            _git(work, "checkout", "-b", "old-branch")
            (work / "changelog.d" / "old-branch.md").write_text("# Old branch\n\n- New: old.\n", encoding="utf-8")
            _git(work, "add", "changelog.d/old-branch.md")
            _git(work, "commit", "-m", "Author old branch", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-19T10:00:00Z",
                "GIT_COMMITTER_DATE": "2026-12-19T10:00:00Z",
            })

            # New branch authored later, merged first.
            _git(work, "checkout", "main")
            _git(work, "checkout", "-b", "new-branch")
            (work / "changelog.d" / "new-branch.md").write_text("# New branch\n\n- New: new.\n", encoding="utf-8")
            _git(work, "add", "changelog.d/new-branch.md")
            _git(work, "commit", "-m", "Author new branch", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-20T09:00:00Z",
                "GIT_COMMITTER_DATE": "2026-12-20T09:00:00Z",
            })

            _git(work, "checkout", "main")
            _git(work, "merge", "--no-ff", "new-branch", "-m", "Merge new-branch first", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-20T12:00:00Z",
                "GIT_COMMITTER_DATE": "2026-12-20T12:00:00Z",
            })
            _git(work, "merge", "--no-ff", "old-branch", "-m", "Merge old-branch second", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-20T12:05:00Z",
                "GIT_COMMITTER_DATE": "2026-12-20T12:05:00Z",
            })
            _git(work, "push", "origin", "main")

            created = release.stamp_and_push(root=work, day=date(2026, 12, 20))
            self.assertEqual([(e.tag, e.title) for e, _ in created], [
                ("v3", "New branch"),
                ("v4", "Old branch"),
            ])

    def test_retries_cleanly_when_another_pr_merges_before_push(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            origin, work = _init_repo_with_origin(tmp_path)

            # PR 1 merges to origin/main.
            (work / "changelog.d" / "pr-one.md").write_text("# PR one\n\n- New: one.\n", encoding="utf-8")
            _git(work, "add", "changelog.d/pr-one.md")
            _git(work, "commit", "-m", "Merge PR 1", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-20T11:00:00Z",
                "GIT_COMMITTER_DATE": "2026-12-20T11:00:00Z",
            })
            _git(work, "push", "origin", "main")

            # Prepare a second clone that pushes PR 2 right as our first push runs.
            other = tmp_path / "other"
            _git(tmp_path, "clone", str(origin), str(other))
            _git(other, "config", "user.name", "Other")
            _git(other, "config", "user.email", "other@example.com")

            real_subproc_run = subprocess.run
            raced = {"done": False}

            def racing_run(cmd, *args, **kwargs):
                if not raced["done"] and isinstance(cmd, list) and cmd[:2] == ["git", "push"]:
                    raced["done"] = True
                    (other / "changelog.d" / "pr-two.md").write_text("# PR two\n\n- Fixed: two.\n", encoding="utf-8")
                    _git(other, "add", "changelog.d/pr-two.md")
                    _git(other, "commit", "-m", "Merge PR 2", env_extra={
                        "GIT_AUTHOR_DATE": "2026-12-20T11:01:00Z",
                        "GIT_COMMITTER_DATE": "2026-12-20T11:01:00Z",
                    })
                    _git(other, "push", "origin", "main")
                return real_subproc_run(cmd, *args, **kwargs)

            with mock.patch.object(release.subprocess, "run", side_effect=racing_run):
                created = release.stamp_and_push(root=work, day=date(2026, 12, 20))

            self.assertTrue(raced["done"])
            self.assertEqual([(e.tag, e.title) for e, _ in created], [("v3", "PR one"), ("v4", "PR two")])
            self.assertEqual(release.fragment_files(work / "changelog.d"), [])

    def test_no_fragments_syncs_newest_changelog_entry_without_new_commit(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = _init_repo_with_origin(Path(tmp))
            before = _git(work, "rev-parse", "HEAD")
            existing = {"v1": "v1: First version", "v2": "v2: Second thing"}
            with mock.patch.object(release, "on_github", return_value=existing), \
                 mock.patch.object(release, "publish", return_value="v2 synced") as pub:
                msgs = release.auto_release(root=work, day=date(2026, 12, 20))
            self.assertEqual(msgs, ["v2 synced"])
            self.assertEqual(_git(work, "rev-parse", "HEAD"), before)
            self.assertEqual(pub.call_args.args[0].tag, "v2")
            self.assertIsNone(pub.call_args.kwargs["at"])

    def test_no_fragments_publishes_all_missing_releases_at_their_release_commits(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = _init_repo_with_origin(Path(tmp))

            # Stamp and push v3 and v4 first, simulating a previous run whose publish step failed.
            (work / "changelog.d" / "one.md").write_text("# First stamped\n\n- New: one.\n", encoding="utf-8")
            _git(work, "add", "changelog.d/one.md")
            _git(work, "commit", "-m", "Add one", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-20T10:00:00Z",
                "GIT_COMMITTER_DATE": "2026-12-20T10:00:00Z",
            })
            (work / "changelog.d" / "two.md").write_text("# Second stamped\n\n- New: two.\n", encoding="utf-8")
            _git(work, "add", "changelog.d/two.md")
            _git(work, "commit", "-m", "Add two", env_extra={
                "GIT_AUTHOR_DATE": "2026-12-20T10:05:00Z",
                "GIT_COMMITTER_DATE": "2026-12-20T10:05:00Z",
            })
            _git(work, "push", "origin", "main")

            created = release.stamp_and_push(root=work, day=date(2026, 12, 20))
            commit_v3, commit_v4 = created[0][1], created[1][1]

            # Now rerun auto_release with v1 and v2 on GitHub, v3 and v4 missing.
            published = []

            def fake_publish(entry, at, cwd=release.HERE):
                published.append((entry.tag, at))
                return f"{entry.tag} recovered"

            existing = {"v1": "v1: First version", "v2": "v2: Second thing"}
            with mock.patch.object(release, "on_github", return_value=existing), \
                 mock.patch.object(release, "publish", side_effect=fake_publish):
                msgs = release.auto_release(root=work, day=date(2026, 12, 20))

            self.assertEqual(msgs, ["v3 recovered", "v4 recovered"])
            self.assertEqual(published, [("v3", commit_v3), ("v4", commit_v4)])

    def test_refuses_dirty_working_tree(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = _init_repo_with_origin(Path(tmp))
            (work / "CHANGELOG.md").write_text(GOOD + "\n", encoding="utf-8")
            with self.assertRaises(SystemExit):
                release.stamp_and_push(root=work, day=date(2026, 12, 20))


class TheRealChangeLogTests(unittest.TestCase):
    def test_it_is_well_formed(self):
        self.assertEqual(
            release.all_problems(release.CHANGELOG.read_text(encoding="utf-8"), release.FRAGMENTS_DIR),
            [],
        )

    def test_it_reaches_back_to_the_first_version(self):
        entries = release.parse(release.CHANGELOG.read_text(encoding="utf-8"))
        self.assertEqual(entries[-1].version, 1)
        self.assertGreaterEqual(len(entries), 7)


if __name__ == "__main__":
    unittest.main()
