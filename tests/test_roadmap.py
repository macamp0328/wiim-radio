"""Offline checks that ROADMAP.md stays consistent with itself: every idea in the table has a
section and the other way round, and a finished idea is marked done in both places.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import re
import unittest

ROADMAP = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "ROADMAP.md")
DONE = "\u2705"                  # the tick that marks a finished idea


def table_rows(text):
    """Idea number -> its Status cell, from "All ideas at a glance"."""
    table = text[text.index("## All ideas at a glance"):]
    table = table[:table.index("\n---")]
    rows = {}
    for line in table.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) == 6 and re.fullmatch(r"[A-Z]\d+", cells[0]):
            rows[cells[0]] = cells[5]
    return rows


def sections(text):
    """Idea number -> whether its section heading carries the tick."""
    return {m.group(2): bool(m.group(1)) for m in re.finditer(r"^### (\u2705 )?([A-Z]\d+)\. ", text, re.M)}


class RoadmapTests(unittest.TestCase):
    def setUp(self):
        with open(ROADMAP, encoding="utf-8") as f:
            self.text = f.read()

    def test_every_idea_is_in_the_table_and_has_a_section(self):
        self.assertEqual(sorted(table_rows(self.text)), sorted(sections(self.text)))
        self.assertGreater(len(table_rows(self.text)), 20)

    def test_done_in_the_table_means_done_in_its_section_and_back(self):
        done_in_table = {n for n, status in table_rows(self.text).items() if DONE in status}
        done_in_section = {n for n, ticked in sections(self.text).items() if ticked}
        self.assertEqual(done_in_table, done_in_section)

    def test_a_status_is_empty_or_done_with_a_date(self):
        for number, status in table_rows(self.text).items():
            if status:
                self.assertRegex(status, r"^\u2705 Done \d{1,2} [A-Z][a-z]{2} \d{4}$", number)

    def test_a_finished_section_says_when_and_points_at_the_change_log(self):
        for match in re.finditer(r"^### \u2705 ([A-Z]\d+)\. .*\n\n(.*)$", self.text, re.M):
            self.assertRegex(
                match.group(2),
                r"^\*\*Done on \d{1,2} [A-Z][a-z]{2} \d{4}\*\* \((?:v\d+ in|see) `CHANGELOG\.md`\)\.$",
                match.group(1),
            )

    def test_the_four_built_on_18_dec_are_marked(self):
        done = {n for n, ticked in sections(self.text).items() if ticked}
        self.assertLessEqual({"L2", "L3", "S1", "S2"}, done)

    def test_the_four_built_on_19_dec_are_marked(self):
        done = {n for n, ticked in sections(self.text).items() if ticked}
        self.assertLessEqual({"C1", "R2", "R6", "R7"}, done)

    def test_the_two_hardware_ideas_built_on_20_dec_are_marked(self):
        done = {n for n, ticked in sections(self.text).items() if ticked}
        self.assertLessEqual({"H1", "H2"}, done)

    def test_no_em_dashes(self):
        self.assertNotIn("\u2014", self.text)


if __name__ == "__main__":
    unittest.main()
