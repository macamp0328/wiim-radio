"""Offline tests for the words for listeners in a changelog.d/ fragment (#573): how they are read and refused, and how the
release carries them into the page's list and has the page built again. Real throwaway git repositories; the build is faked.
Run from the project folder:  python3 -m unittest discover tests
"""
import json
import os
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import webbuild                  # noqa: E402
from release_repos import FakeBuild, git, make_repo, push_fragment    # noqa: E402
from tools import release                   # noqa: E402

SOFTER = """# Loud stations now play softer

- Changed: on the public site "Even out loud stations" is on to begin with (#247).

For listeners: Loud stations play softer
Some stations shout. Now they come in nearer the rest.
Want the shouting back? It is in More.
"""
WORDS = release.ForListeners("Loud stations play softer",
                             ["Some stations shout. Now they come in nearer the rest.", "Want the shouting back? It is in More."])
OLD = {"date": "2026-12-20", "version": "v1", "title": "An older one", "lines": ["It was so."]}


def wrong_with(text):
    return " | ".join(release.fragment_problems(text, "a.md"))


class ReadingTests(unittest.TestCase):
    def test_the_words_are_taken_out_of_what_the_change_log_gets(self):
        found = release.parse_fragment(SOFTER, Path("a.md"))
        self.assertEqual(found.listeners, WORDS)
        self.assertEqual(found.body, '- Changed: on the public site "Even out loud stations" is on to begin with (#247).')
        self.assertEqual(wrong_with(SOFTER), "")

    def test_they_may_stand_first_and_end_at_an_empty_line(self):
        found = release.parse_fragment("# T\n\nFor listeners: Here\nA line.\n\n- New: more.\n", Path("a.md"))
        self.assertEqual((found.listeners, found.body), (release.ForListeners("Here", ["A line."]), "- New: more."))

    def test_a_fragment_can_leave_them_out(self):
        text = "# T\n\n- New: a thing for listeners: it is loud.\n"
        self.assertIsNone(release.parse_fragment(text, Path("a.md")).listeners)
        self.assertEqual(wrong_with(text), "")

    def test_words_that_would_not_do_on_the_page_are_refused(self):
        start = "# T\n\n- New: a thing.\n\n"
        for block, said in {
            "For listeners: Here": "has 0",
            "For listeners: Here\nOne.\nTwo.\nThree.": "has 3",
            "For listeners: Here\n" + "word " * 21: "21 words",
            "For listeners: One two three four five six seven eight nine\nA line.": "more than 8",
            "For listeners: Here\n- A line.": "no bullet",
            "For listeners: Here\nSee [this](https://example.com).": "link",
            "For listeners: Here\nIt is mended (#12).": "issue number",
            "For listeners: Here\nA.\n\nFor listeners: There\nB.": "at most",
            "- For listeners: Here\nA line.": "write it as",
            "for listeners: Here\nA line.": "write it as",
            "For listener: Here\nA line.": "write it as",
            "For listeners:\nA line.": "write it as",
        }.items():
            with self.subTest(block=block):
                self.assertIn(said, wrong_with(start + block + "\n"))

    def test_they_do_not_stand_in_for_the_change_log(self):
        self.assertIn("nothing written under the title", wrong_with("# T\n\nFor listeners: Here\nA line.\n"))


class ListTests(unittest.TestCase):
    def wrong(self, *entries):
        return " | ".join(release.listeners_problems(json.dumps(entries)))

    def test_a_good_list_has_nothing_wrong(self):
        self.assertEqual(self.wrong({**OLD, "date": "2026-12-21"}, OLD), "")
        self.assertEqual(self.wrong(), "")

    def test_what_is_wrong_is_said(self):
        self.assertIn("newest", self.wrong(OLD, {**OLD, "date": "2026-12-21"}))
        self.assertIn("not a date", self.wrong({**OLD, "date": "30 Dec 2026"}))
        self.assertIn("entry 1", self.wrong({**OLD, "colour": "red"}))
        self.assertIn("entry 1", self.wrong({**OLD, "version": "243"}))
        self.assertIn("em dash", " ".join(release.listeners_problems(json.dumps([{**OLD, "title": "A \u2014 b"}], ensure_ascii=False))))
        self.assertIn("cannot be read", " ".join(release.listeners_problems("[")))

    def test_the_real_list_is_fine_and_check_looks_at_it(self):
        text = (release.HERE / release.LISTENERS).read_text(encoding="utf-8")
        self.assertEqual(release.listeners_problems(text), [])
        versions = {e.tag: e.day.date().isoformat() for e in release.parse(release.CHANGELOG.read_text(encoding="utf-8"))}
        for entry in json.loads(text):
            self.assertEqual(entry["date"], versions[entry["version"]], entry["title"])
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "entries.json"
            bad.write_text("[", encoding="utf-8")
            self.assertIn(release.LISTENERS, " ".join(release.all_problems("", Path(tmp) / "none", bad)))


class ReleaseTests(unittest.TestCase):
    def release(self, work, build):
        with mock.patch.object(release, "publish", side_effect=lambda e, at, cwd=None: e.body), \
             mock.patch.object(release, "on_github", return_value={"v1": "v1: First version"}):
            return release.auto_release(root=work, day=date(2026, 12, 21), build=build)

    def add(self, work, text, name="softer.md"):
        (work / "changelog.d" / name).write_text(text, encoding="utf-8")
        git(work, "add", "changelog.d")
        git(work, "commit", "-m", "Merge: a fragment")
        git(work, "push", "origin", "main")

    def test_they_go_to_the_top_of_the_list_and_the_page_is_built_in_the_same_push(self):
        with tempfile.TemporaryDirectory() as tmp:
            origin, work = make_repo(Path(tmp))
            page_list = work / release.LISTENERS
            page_list.parent.mkdir(parents=True)
            page_list.write_text(json.dumps([OLD]), encoding="utf-8")
            git(work, "add", "web")
            git(work, "commit", "-m", "A list")
            git(work, "push", "origin", "main")
            build = FakeBuild()
            self.release(work, build)
            self.assertFalse(release.web_stale(work))

            self.add(work, SOFTER)
            self.assertTrue(release.listeners_pending(work), "Node is set up before the fragment is stamped")
            messages = self.release(work, build)

            self.assertEqual(json.loads(git(origin, "show", f"main:{release.LISTENERS}")),
                             [{"date": "2026-12-21", "version": "v2", "title": WORDS.title, "lines": WORDS.lines}, OLD])
            subjects = git(origin, "log", "-2", "--format=%s", "main").splitlines()
            self.assertTrue(subjects[0].startswith("Build web/"), subjects)
            self.assertEqual(subjects[1], "Release v2: Loud stations now play softer")
            self.assertEqual(sorted(git(origin, "show", "--name-only", "--format=", "main~1").splitlines()),
                             ["CHANGELOG.md", "changelog.d/softer.md", release.LISTENERS])
            self.assertEqual(build.calls, 2)
            self.assertFalse(release.web_stale(work))
            self.assertFalse(release.listeners_pending(work))
            self.assertNotIn("shout", git(origin, "show", "main:CHANGELOG.md") + "".join(messages))

    def test_a_fragment_without_them_builds_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = make_repo(Path(tmp))
            build = FakeBuild()
            self.release(work, build)
            push_fragment(work)
            self.assertFalse(release.listeners_pending(work))
            self.release(work, build)
            self.assertEqual(build.calls, 1)
            self.assertFalse((work / release.LISTENERS).exists())

    def test_a_list_that_is_broken_stops_the_release_before_anything_is_written(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, work = make_repo(Path(tmp))
            page_list = work / release.LISTENERS
            page_list.parent.mkdir(parents=True)
            page_list.write_text("[", encoding="utf-8")
            fragment = work / "changelog.d" / "softer.md"
            fragment.write_text(SOFTER, encoding="utf-8")
            before = (work / "CHANGELOG.md").read_text(encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "cannot be read"):
                release.stamp_fragment(fragment, changelog_path=work / "CHANGELOG.md", day=date(2026, 12, 21))
            self.assertEqual((work / "CHANGELOG.md").read_text(encoding="utf-8"), before)
            self.assertTrue(fragment.exists())


class StampOfABuildTests(unittest.TestCase):
    def test_it_says_the_newest_version_and_its_day(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assertEqual(release.newest_version(root), {})
            (root / "CHANGELOG.md").write_text("# Log\n\n## v2 (3 Dec 2026): B\n\n- b\n\n## v1 (1 Dec 2026): A\n\n- a\n", encoding="utf-8")
            self.assertEqual(release.newest_version(root), {"version": "v2", "date": "2026-12-03"})
            (root / "dist").mkdir()
            (root / "dist" / "index.html").write_text("page", encoding="utf-8")
            webbuild.install(root / "dist", root / "next", "src", "abc", release.newest_version(root))
            stamp = json.loads((root / "next" / webbuild.STAMP).read_text(encoding="utf-8"))
            self.assertEqual((stamp["version"], stamp["date"], stamp["source"]), ("v2", "2026-12-03", "src"))
            self.assertEqual(webbuild.problems(root / "next"), [])


if __name__ == "__main__":
    unittest.main()
