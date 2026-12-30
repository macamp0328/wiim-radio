import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from onair import nowplaying
from onair.stations import STATIONS
from tests.lineup import named
from tools import accuracy as a
from tools import grade_now_playing as g

DAY = 86400
NOW = 1_798_000_000.0
WORKFLOW = Path(__file__).resolve().parent.parent / ".github" / "workflows" / "accuracy.yml"


def play(station, days_ago, right, seconds=100, **more):
    return {"station": station, "kind": "song", "at": round(NOW - days_ago * DAY), "seconds": seconds, "right": right, **more}


class Turns(unittest.TestCase):
    def test_each_titled_station_has_one_turn_a_day_and_at_every_hour_in_time(self):
        titled = {st.name for st in STATIONS if a.titled(st)}
        slots = {name: set() for name in titled}
        for day in range(a.SLOTS):
            today = []
            for slot in range(a.SLOTS):
                for st in a.due((20000 + day) * DAY + slot * DAY / a.SLOTS + 420):
                    today.append(st.name)
                    slots[st.name].add(slot)
            self.assertEqual(sorted(today), sorted(titled))
        self.assertTrue(all(len(had) == a.SLOTS for had in slots.values()))

    def test_no_part_of_the_day_has_more_streams_than_the_watch_allows(self):
        self.assertTrue(all(1 <= len(a.due(slot * DAY / a.SLOTS)) <= g.AT_ONCE for slot in range(a.SLOTS)))


class Scores(unittest.TestCase):
    def test_a_song_carries_each_step_and_never_its_title(self):
        name = named("KUTX").name
        card = lambda at, title: {"type": "card", "site": "public", "station": name, "at": at, "title": title, "artist": "Ann", "show": "Mornings"}
        title = lambda at, text: {"type": "title", "station": name, "at": at, "came": at - 30, "text": text, "advert": False}
        source = lambda at, text, began: {"type": "source", "station": name, "at": at, "title": text, "artist": "Ann", "started": began}
        events = [{"type": "poll", "site": "public", "at": 1000}, card(1000, "Zero"), source(1000, "Zero", 900),
                  {"type": "connect", "station": name, "at": 1000, "text": True}, title(1000, "Zero - Ann"),
                  {"type": "ahead", "station": name, "at": 1008, "seconds": 32.0},
                  title(1200, "One - Ann"), source(1210, "One", 1130), card(1240, "One"),
                  {"type": "end", "station": name, "at": 1400, "waited": 0.0}, {"type": "poll", "site": "public", "at": 1400}]
        lines = a.scores([events], [named("KUTX")])
        song = next(line for line in lines if line.get("counted"))
        self.assertEqual({key: song[key] for key in ("stream", "source", "card", "gap")},
                         {"stream": -30, "source": 10, "card": 40, "gap": 40})
        self.assertNotIn("One", json.dumps(lines))
        self.assertEqual([line["seconds"] for line in lines if line["kind"] == "ahead"], [32.0])
        self.assertIn("| KUTX 98.9 | 32 s | -30 s", g.report([events], [named("KUTX")], "public"))

    def test_a_talk_station_is_held_against_its_schedule(self):
        name = named("WUNC").name
        card = lambda at, title, guide: {"type": "card", "site": "public", "station": name, "at": at, "title": title,
                                         "kind": nowplaying.PROGRAMME, "guide": guide}
        events = [{"type": "poll", "site": "public", "at": 0}, card(0, "Morning Edition", "Morning Edition"),
                  card(60, "Morning Edition", "1A"), {"type": "poll", "site": "public", "at": 100}]
        self.assertEqual([(x["seconds"], x["right"]) for x in a.scores([events], [named("WUNC")])], [(100, 60)])


class Sheet(unittest.TestCase):
    def test_a_station_that_falls_a_grade_is_told_of_once(self):
        lines = [play("KUTX 98.9", 20, 95, song=i) for i in range(20)] + [play("KUTX 98.9", 1, 60, song=i) for i in range(20)]
        sheet = a.sheet(lines, NOW, [named("KUTX")])
        self.assertIn("60% (20)", sheet)
        self.assertIn("KUTX 98.9", a.news("", sheet))
        self.assertEqual(a.news(sheet, sheet), "")
        few = a.sheet(lines[:39], NOW, [named("KUTX")])
        self.assertEqual(a.news("", few), "")

    def test_a_show_name_can_reach_nobody_and_draw_nothing(self):
        lines = [play("KUTX 98.9", 1, 10, show="@macamp0328 | <img src=x> [a](http://b) www.c.com #1") for _ in range(6)]
        row = next(line for line in a.sheet(lines, NOW, [named("KUTX")]).splitlines() if "macamp0328" in line)
        self.assertEqual(row.count("|"), 4)
        self.assertNotIn("www.", row)
        self.assertNotRegex(row.split("|")[2], r"[@<>`\[\]#()/]")

    def test_what_cannot_be_told_is_said_and_not_counted(self):
        lines = [{**play("WWOZ 90.7", 1, 30, 30), "kind": "sound"},
                 {"station": "WWOZ 90.7", "kind": "untold", "at": round(NOW), "songs": 3}]
        self.assertIn("| WWOZ 90.7 | 100% (1) | 3 |", a.sheet(lines, NOW, [named("WWOZ")]))

    def test_a_title_left_standing_is_left_out_and_said(self):
        wyep, wfmt = named("WYEP"), named("WFMT")
        lines = [play(wyep.name, 1, 90), play(wyep.name, 2, 0, 2396),       # as the log had it before 28 Dec 2026
                 play(wyep.name, 1, 60, standing=300), play(wfmt.name, 1, 1626, 1626),
                 {"station": wyep.name, "kind": "standing", "at": round(NOW - DAY), "standing": 1200}]
        said = a.sheet(lines, NOW, [wyep, wfmt])
        self.assertIn("| 75% (2) | 75% (2) |", said)
        self.assertIn("| 100% (1) | 100% (1) |", said)
        self.assertIn("30 days: WYEP 91.3 65 min.", said)

    def test_a_watch_says_how_long_a_title_stood_that_nobody_saw_begin(self):
        name = named("KUTX").name
        events = [{"type": "poll", "site": "public", "at": 0}, {"type": "poll", "site": "public", "at": 2400},
                  {"type": "card", "site": "public", "station": name, "at": 0, "title": "Folk Alley", "kind": "programme"},
                  {"type": "connect", "station": name, "at": 0, "text": True},
                  {"type": "title", "station": name, "at": 0, "came": 0, "text": "Zero - Zed", "advert": False},
                  {"type": "end", "station": name, "at": 2400, "waited": 0.0}]
        self.assertEqual(a.scores([events], [named("KUTX")]), [{"station": name, "kind": "standing", "at": 0, "standing": 2400}])

    def test_a_watch_that_may_have_stood_on_an_old_line_is_said_to_have_no_score(self):
        wkcr = named("WKCR")
        title = lambda at, text: {"type": "title", "station": wkcr.name, "at": at, "came": at, "text": text, "advert": False}

        def watched(*titles):
            begun = NOW - DAY
            return a.scores([[{"type": "poll", "site": "public", "at": begun}, {"type": "poll", "site": "public", "at": begun + 2400},
                              {"type": "card", "site": "public", "station": wkcr.name, "at": begun, "title": "BACHFEST", "kind": "programme"},
                              {"type": "connect", "station": wkcr.name, "at": begun, "text": True},
                              *(title(begun + after, text) for after, text in titles),
                              {"type": "end", "station": wkcr.name, "at": begun + 2400, "waited": 0.0}]], [wkcr])

        lines = watched((0, "Zero by Zed"))
        self.assertEqual(lines, [{"station": wkcr.name, "kind": "doubted", "at": round(NOW - DAY), "doubted": 2400, "scored": False}])
        said = a.sheet(lines, NOW, [wkcr])
        self.assertRegex(said, r"\*\*No score\*\* .* old line .*: WKCR 89\.9 on \d\d [A-Z][a-z]{2}\.")
        self.assertIn("goes back to old lines, 30 days: WKCR 89.9 40 min.", said)
        lines = watched((0, "Zero by Zed"), (600, "One by Ann"))      # a title was seen to begin: there is a score
        self.assertEqual([x["scored"] for x in lines if x["kind"] == "doubted"], [True])
        said = a.sheet(lines, NOW, [wkcr])
        self.assertNotIn("No score", said)
        self.assertIn("30 days: WKCR 89.9 10 min.", said)

    def test_a_broken_line_is_passed_over(self):
        self.assertEqual(a.read_lines('{"station": "A", "kind": "song", "at": 1}\n{"sta\n[]\n{"station": 1}\n'),
                         [{"station": "A", "kind": "song", "at": 1}])


class Log(unittest.TestCase):
    def test_lines_go_in_once_by_month(self):
        with tempfile.TemporaryDirectory() as temp:
            lines = [play("KUTX 98.9", 1, 50), play("KUTX 98.9", 40, 50)]
            self.assertTrue(a.put_in(Path(temp), lines))
            self.assertFalse(a.put_in(Path(temp), lines))
            self.assertEqual(len(list((Path(temp) / "scores").iterdir())), 2)

    def test_the_log_is_a_branch_of_its_own(self):
        """Tried on a throwaway repository, with a folder for its remote: nothing leaves this machine."""
        with tempfile.TemporaryDirectory() as temp:
            remote, here = Path(temp) / "remote.git", Path(temp) / "here"
            run = lambda *args, cwd=None: subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout
            run("init", "--quiet", "--bare", "-b", "main", str(remote))
            run("init", "--quiet", "-b", "main", str(here))
            with (here / ".git" / "config").open("a") as config:     # one write: each git call costs a process
                config.write(f'[user]\n\tname = T\n\temail = t@example.com\n[commit]\n\tgpgsign = false\n'
                             f'[core]\n\thooksPath = {Path(temp) / "none"}\n[remote "origin"]\n\turl = {remote}\n')
            (here / "code").write_text("x")
            run("add", "code", cwd=here)
            run("commit", "--quiet", "-m", "x", cwd=here)
            real = a.git
            with mock.patch.object(a, "git", lambda *args, cwd=here: real(*args, cwd=cwd)):
                a.add([play("KUTX 98.9", 1, 50)])
                a.add([play("KUTX 98.9", 1, 50), play("KUTX 98.9", 2, 70)])
                self.assertEqual(len(a.logged(NOW)), 2)
            self.assertEqual(run(f"--git-dir={remote}", "log", "--format=%s", "accuracy-log").split("\n")[:-1], ["Accuracy scores"] * 2)
            self.assertNotIn("code", run(f"--git-dir={remote}", "ls-tree", "-r", "--name-only", "accuracy-log"))
            self.assertEqual(list((here / ".git").glob("worktrees/*")), [])
            self.assertEqual(run("status", "--porcelain", cwd=here), "")


class Workflow(unittest.TestCase):
    def test_what_reads_the_streams_may_write_nothing(self):
        text = WORKFLOW.read_text(encoding="utf-8")
        listen, record = text.split("\n  record:\n")
        self.assertIn("\npermissions: {}\n", listen)
        self.assertNotIn("write", listen.split("jobs:")[1])
        self.assertIn("persist-credentials: false", listen)
        self.assertNotIn("grade_now_playing", record)
        self.assertNotIn("pull_request", text)


if __name__ == "__main__":
    unittest.main()
