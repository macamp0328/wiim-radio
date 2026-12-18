"""Offline tests for the change log (CHANGELOG.md) and the checks in release.py.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import release                   # noqa: E402

GOOD = """# Change log

Words above the first entry are not an entry.

## v2 (19 Dec 2026): Second thing

- New: something.
- Fixed: something else.

## v1 (18 Dec 2026): First version

- It exists.
"""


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


class TheRealChangeLogTests(unittest.TestCase):
    def test_it_is_well_formed(self):
        self.assertEqual(release.problems(release.CHANGELOG.read_text(encoding="utf-8")), [])

    def test_it_reaches_back_to_the_first_version(self):
        entries = release.parse(release.CHANGELOG.read_text(encoding="utf-8"))
        self.assertEqual(entries[-1].version, 1)
        self.assertGreaterEqual(len(entries), 7)


if __name__ == "__main__":
    unittest.main()
