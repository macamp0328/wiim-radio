"""Offline tests for the song log (history.py).
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import json
import os
import sys
import tempfile
import time
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import history                   # noqa: E402
from onair.stations import Station     # noqa: E402

KEXP = Station(2, "KEXP 90.3", "Seattle", "Indie", "160k AAC", "https://example.org/kexp", "kexp")
WUNC = Station(12, "WUNC 91.5", "Chapel Hill", "NPR news", "128k AAC", "https://example.org/wunc", "cadence")
NOON = time.mktime((2026, 12, 18, 12, 0, 0, 0, 0, -1))     # local noon, so day files are predictable


def song(title, artist="Artist", started=None, **more):
    return {"title": title, "artist": artist, **({"started": started} if started else {}), **more}


class HistoryTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name) / "history"
        self.log = history.History(self.folder, [KEXP, WUNC])

    def titles(self, station=KEXP):
        return [entry["title"] for entry in self.log.recent(station.name)]

    def lines(self):
        return [json.loads(line) for path in sorted(self.folder.glob("*.jsonl")) for line in path.read_text().splitlines()]

    # ---- what gets logged -----------------------------------------------------
    def test_new_song_is_logged_with_what_the_feed_said(self):
        self.log.note(KEXP, song("Puppet", "SAULT", started=NOON - 60, album="Chapter 1", duration=268, art="http://x/a.jpg"), NOON)
        self.assertEqual(self.lines(), [{"seen": round(NOON), "station": "KEXP 90.3", "started": round(NOON - 60),
                                         "title": "Puppet", "artist": "SAULT", "album": "Chapter 1", "duration": 268}])
        self.assertEqual((self.folder / "2026-12-18.jsonl").exists(), True)

    def test_same_song_seen_again_is_not_repeated(self):
        for minute in range(4):
            self.log.note(KEXP, song("Puppet", started=NOON), NOON + 60 * minute)
        self.assertEqual(len(self.lines()), 1)

    def test_songs_come_back_newest_first(self):
        for n, title in enumerate(["One", "Two", "Three"]):
            self.log.note(KEXP, song(title), NOON + 200 * n)
        self.assertEqual(self.titles(), ["Three", "Two", "One"])

    def test_only_the_last_ten_are_kept_in_view(self):
        for n in range(14):
            self.log.note(KEXP, song(f"Song {n}"), NOON + 200 * n)
        self.assertEqual(self.titles(), [f"Song {n}" for n in range(13, 3, -1)])
        self.assertEqual(len(self.lines()), 14)             # the file keeps them all

    def test_breaks_and_empty_answers_are_not_logged(self):
        for info in ({"note": "Air break"}, {"note": "Feed unavailable"}, {}, {"show": "Morning Mix"}):
            self.assertIsNone(self.log.note(KEXP, info, NOON))
        self.assertEqual(self.lines(), [])

    def test_time_is_when_it_was_seen_if_the_feed_gives_no_start(self):
        entry = self.log.note(KEXP, song("Guaguanco Margarito", "Tito Puente"), NOON)
        self.assertEqual(entry["seen"], round(NOON))
        self.assertNotIn("started", entry)

    def test_start_time_far_in_the_future_is_ignored(self):
        self.assertNotIn("started", self.log.note(KEXP, song("A", started=NOON + 3600), NOON))
        # ...but a little ahead is kept: a station's stream delay can put a start just past now
        self.assertIn("started", self.log.note(KEXP, song("B", started=NOON + 300), NOON + 240))

    def test_stale_feed_keeps_its_old_start_time(self):
        # WWOZ's feed sometimes sits on a track for hours. It is logged once, with its real time.
        entry = self.log.note(KEXP, song("The Night Before Christmas", started=NOON - 7400), NOON)
        self.assertEqual(entry["started"], round(NOON - 7400))
        self.assertIsNone(self.log.note(KEXP, song("The Night Before Christmas", started=NOON - 7400), NOON + 3600))

    # ---- telling one play from another ------------------------------------------
    def test_same_song_after_a_break_is_not_repeated(self):
        self.log.note(KEXP, song("Puppet", started=NOON), NOON)
        self.log.note(KEXP, {"note": "Air break"}, NOON + 60)
        self.log.note(KEXP, song("Puppet", started=NOON), NOON + 120)
        self.assertEqual(self.titles(), ["Puppet"])

    def test_same_song_spelled_another_way_is_not_repeated(self):
        self.log.note(KEXP, song("Déjà Vu (Remastered)", "Crosby, Stills & Nash"), NOON)
        self.log.note(KEXP, {"title": "Crosby, Stills & Nash - Deja Vu"}, NOON + 60)     # the stream's one-string form
        self.assertEqual(len(self.lines()), 1)

    def test_song_played_again_later_is_logged_again(self):
        self.log.note(KEXP, song("Puppet", started=NOON), NOON)
        self.log.note(KEXP, song("Puppet", started=NOON + 7200), NOON + 7200)
        self.assertEqual(self.titles(), ["Puppet", "Puppet"])

    def test_feed_flipping_back_to_the_song_before_is_not_a_new_play(self):
        self.log.note(KEXP, song("One"), NOON)
        self.log.note(KEXP, song("Two"), NOON + 200)
        self.log.note(KEXP, song("One"), NOON + 260)          # the feed hiccups
        self.log.note(KEXP, song("Two"), NOON + 320)
        self.assertEqual(self.titles(), ["Two", "One"])

    def test_song_from_two_back_played_again_much_later_is_logged(self):
        self.log.note(KEXP, song("One"), NOON)
        self.log.note(KEXP, song("Two"), NOON + 200)
        self.log.note(KEXP, song("One"), NOON + 3 * 3600)
        self.assertEqual(self.titles(), ["One", "Two", "One"])

    # ---- songs and programmes -----------------------------------------------------
    def test_programme_between_songs_is_logged_once_and_kept_out_of_the_songs(self):
        dj = {"title": "Trina Quinn", "album": "Between songs", "kind": "programme"}
        for n, info in enumerate([song("One"), dj, song("Two"), dj, song("Three"), dj]):
            self.log.note(KEXP, info, NOON + 200 * n)
        self.assertEqual(self.titles(), ["Three", "Two", "One"])
        self.assertEqual([line["title"] for line in self.lines() if line.get("kind") == "programme"], ["Trina Quinn"])

    def test_programmes_cannot_push_songs_out(self):
        self.log.note(KEXP, song("The one song"), NOON)
        for n in range(15):
            self.log.note(KEXP, {"title": f"Show {n}", "kind": "programme"}, NOON + 3600 * (n + 1))
        self.assertEqual(self.titles(), ["The one song"])

    def test_station_with_no_songs_lists_its_programmes(self):
        for n, title in enumerate(["1A", "Here and Now", "The World"]):
            self.log.note(WUNC, {"title": title, "show": "Until later", "kind": "programme"}, NOON + 3600 * n)
        self.assertEqual(self.titles(WUNC), ["The World", "Here and Now", "1A"])

    def test_stations_are_kept_apart(self):
        self.log.note(KEXP, song("Puppet"), NOON)
        self.assertEqual(self.titles(WUNC), [])

    # ---- surviving a restart --------------------------------------------------------
    def restarted(self, **settings):
        again = history.History(self.folder, [KEXP, WUNC], **settings)
        again.load()
        return again

    def test_restart_does_not_log_the_song_on_air_again(self):
        self.log.note(KEXP, song("One", started=NOON - 300), NOON - 290)
        self.log.note(KEXP, song("Two", started=NOON), NOON + 5)
        self.log = self.restarted()
        self.assertEqual(self.titles(), ["Two", "One"])
        self.assertIsNone(self.log.note(KEXP, song("Two", started=NOON), NOON + 65))
        self.assertEqual(len(self.lines()), 2)

    def test_restart_reads_back_across_days(self):
        for n in range(12):
            self.log.note(KEXP, song(f"Song {n}"), NOON + 6 * 3600 * n)      # spread over three days
        self.assertGreater(len(list(self.folder.glob("*.jsonl"))), 2)
        self.log = self.restarted()
        self.assertEqual(self.titles(), [f"Song {n}" for n in range(11, 1, -1)])

    def test_restart_keeps_reading_older_days_when_programmes_fill_before_songs(self):
        yesterday = NOON - 86400
        for n in range(9):
            self.log.note(KEXP, song(f"Yesterday {n}"), yesterday + 200 * n)
        self.log.note(KEXP, song("Today 0"), NOON)
        for n in range(10):
            self.log.note(KEXP, {"title": f"Show {n}", "kind": "programme"}, NOON + 200 * (n + 1))
        self.log = self.restarted()
        self.assertEqual(len(self.titles()), 10)
        self.assertEqual(self.titles()[0], "Today 0")
        self.assertEqual(self.titles()[-1], "Yesterday 0")

    def test_damaged_lines_and_strangers_are_skipped(self):
        self.log.note(KEXP, song("Good"), NOON)
        with open(self.folder / "2026-12-18.jsonl", "a") as f:
            f.write('{"seen": 1, "station": "KEXP 90.3", "titl\n')                            # cut off by a crash
            f.write('{"seen": 2, "station": "WFMU 91.1", "title": "Not in the lineup now"}\n')
            f.write('"just a string"\n')
        (self.folder / "notes.jsonl").write_text("not a day file\n")
        self.log = self.restarted()
        self.assertEqual(self.titles(), ["Good"])

    def test_empty_folder_is_fine(self):
        self.restarted()

    # ---- keeping a month --------------------------------------------------------------
    def test_day_files_older_than_a_month_are_deleted(self):
        self.folder.mkdir()
        for name in ("2026-11-01", "2026-11-17", "2026-11-18", "2026-12-17"):
            (self.folder / f"{name}.jsonl").write_text("")
        (self.folder / "keep-me.txt").write_text("")
        self.log.prune(date(2026, 12, 18))
        self.assertEqual(sorted(p.name for p in self.folder.iterdir()),
                         ["2026-11-17.jsonl", "2026-11-18.jsonl", "2026-12-17.jsonl", "keep-me.txt"])

    def test_a_new_day_tidies_up(self):
        self.folder.mkdir()
        (self.folder / "2026-10-01.jsonl").write_text("")
        self.log.note(KEXP, song("Puppet"), NOON)
        self.assertFalse((self.folder / "2026-10-01.jsonl").exists())

    # ---- never in the way ---------------------------------------------------------------
    def test_unwritable_folder_complains_once_and_carries_on(self):
        blocker = self.folder.parent / "blocked"
        blocker.write_text("a file where the folder should be")
        log = history.History(blocker / "history", [KEXP])
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            log.note(KEXP, song("One"), NOON)
            log.note(KEXP, song("Two"), NOON + 200)
        self.assertEqual(said.getvalue().count("Song log not written"), 1)
        self.assertEqual([e["title"] for e in log.recent(KEXP.name)], ["Two", "One"])   # the page still has them

    def test_odd_answers_do_not_raise(self):
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            self.log.note(KEXP, {"title": 42, "artist": None, "duration": "long"}, NOON)     # a number for a title
            self.log.note(KEXP, {"title": 42}, NOON + 60)
            self.log.note(KEXP, {"title": "!!!"}, NOON + 120)                               # no words in it at all
            self.log.note(KEXP, {"title": "!!!"}, NOON + 180)
            self.assertIsNone(self.log.note(KEXP, {"title": "   "}, NOON + 240))            # whitespace-only title
            entry = self.log.note(KEXP, {"title": "Valid", "artist": "  ", "started": "bad", "duration": True}, NOON + 300)
        self.assertNotIn("artist", entry)
        self.assertNotIn("started", entry)
        self.assertNotIn("duration", entry)
        self.assertEqual(self.titles(), ["Valid", "!!!", "42"])
        self.assertEqual(said.getvalue(), "")


class OtherStoreTests(unittest.TestCase):
    """The same rules for a log that is not a folder of files: `is_new_play` over any list."""

    def setUp(self):
        self.items = []

    def note(self, info, at):
        entry = history.entry_for(KEXP.name, info, at)
        if entry and history.is_new_play(entry, self.items):
            self.items.append(entry)
            return entry
        return None

    def test_the_same_answer_twice_is_one_play(self):
        self.assertTrue(self.note(song("Puppet", started=NOON), NOON))
        self.assertIsNone(self.note(song("Puppet", started=NOON), NOON + 60))
        self.assertIsNone(self.note(song("Puppet", started=NOON + history.REPLAY_GAP), NOON + 660))
        self.assertTrue(self.note(song("Puppet", started=NOON + history.REPLAY_GAP + 1), NOON + 661))

    def test_a_flap_ends_at_the_window(self):
        self.note(song("One"), NOON)
        self.note(song("Two"), NOON + 200)
        self.assertIsNone(self.note(song("One"), NOON + history.FLAP_WINDOW - 1))
        self.assertTrue(self.note(song("One"), NOON + history.FLAP_WINDOW))

    def test_songs_and_programmes_in_one_list_are_told_apart(self):
        dj = {"title": "Trina Quinn", "kind": "programme"}
        for n, info in enumerate([song("One"), dj, song("One"), dj, song("Two"), dj]):
            self.note(info, NOON + 60 * n)
        self.assertEqual([(e["title"], history.kind_of(e)) for e in self.items],
                         [("One", "song"), ("Trina Quinn", "programme"), ("Two", "song")])

    def test_it_agrees_with_the_file_log(self):
        with tempfile.TemporaryDirectory() as folder:
            log = history.History(Path(folder) / "history", [KEXP])
            dj = {"title": "Trina Quinn", "kind": "programme"}
            looks = [song("One"), dj, song("Two"), song("One"), song("Three"), dj, song("Two"), song("One"), {"note": "Air break"}] * 4
            for n, info in enumerate(looks):
                self.assertEqual(self.note(info, NOON + 170 * n), log.note(KEXP, info, NOON + 170 * n), n)
            self.assertGreater(len(self.items), 5)


if __name__ == "__main__":
    unittest.main()
