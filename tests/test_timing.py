"""Offline tests for when a song reaches the live end of a stream, and what a page is told of it (#273).
Run from the project folder:  python3 -m unittest tests.test_timing
"""
import json
import os
import random
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import live, nowplaying as np, timing        # noqa: E402
from lineup import named                                # noqa: E402

NOON = 1_798_131_600.0


def song(n, **more):
    names = ("Karma Police", "Talk It Over", "Waco", "Wanted", "Silver Bells", "Puppet", "Kerosene", "Jolene", "Heroes", "Vienna", "Dreams", "Rapture")
    return {"title": names[n % len(names)], "artist": f"Band {n % len(names)}", **more}


def observed(gap, looks=27, songs=10, wander=0, seed=1):
    """What is learnt of songs whose real gap is `gap`, by a look every `looks` seconds."""
    dice, kept = random.Random(seed), []
    for n in range(songs):
        before = dice.uniform(0, looks)
        real = gap + dice.uniform(-wander, wander)
        kept = timing.learn(kept, str(n), real - before, real - before + looks)
    return kept


class Learning(unittest.TestCase):
    def test_a_steady_gap_is_found_more_closely_than_any_one_look_could(self):
        for gap in (-20, 5, 31, 160):
            for seed in range(20):
                found = timing.agreed(observed(gap, seed=seed))
                if found is not None:
                    self.assertLess(abs(found - gap), 12, (gap, seed))
        self.assertGreater(sum(timing.agreed(observed(31, seed=s)) is not None for s in range(20)), 15)

    def test_too_few_songs_say_nothing(self):
        self.assertIsNone(timing.agreed(observed(31, songs=timing.ENOUGH - 1)))

    def test_scattered_times_say_nothing(self):
        said = [timing.agreed(observed(60, wander=120, seed=s)) for s in range(20)]
        self.assertGreater(said.count(None), 17)

    def test_looks_too_far_apart_are_too_vague(self):
        self.assertIsNone(timing.agreed([[0, 80, str(n)] for n in range(8)]))

    def test_it_follows_a_station_that_changes(self):
        kept = observed(30)
        for n, (low, high, _) in enumerate(observed(150, seed=4)):
            kept = timing.learn(kept, f"new {n}", low, high)
        self.assertEqual(len(kept), timing.KEPT)
        self.assertLess(abs(timing.agreed(kept) - 150), 12)

    def test_a_song_counts_once_and_a_wrong_start_time_not_at_all(self):
        kept = timing.learn([], "A", 10, 30)
        self.assertEqual(timing.learn(kept, "A", 50, 70), kept)
        self.assertEqual(timing.learn(kept, "B", 4000, 4030), kept)


class OnTheLine(unittest.TestCase):
    def setUp(self):
        self.entry, self.at = None, NOON

    def look(self, st, feed, stream=None, after=27, **more):
        self.at += after
        answer = dict(feed) if stream is None else {**feed, "stream": dict(stream)}
        heard, sources = live.choose(st, self.entry, answer, self.at)
        entry = live.settle(self.entry, self.at, heard, heard, None, sources)
        self.entry = json.loads(json.dumps(live.with_timing(st, self.entry, entry, self.at, **more)))   # as the table keeps it
        return live.station_row(st, self.entry, {}, self.at)

    def test_a_title_in_the_stream_came_between_two_looks(self):
        st = named("WKCR")
        self.assertNotIn("live_at", self.look(st, song(0)))             # nobody knows when that began
        row = self.look(st, song(1), after=20)
        self.assertEqual((row["title"], row["live_at"], row["starts_behind"]), (song(1)["title"], round(self.at - 10), 3))
        self.assertEqual(row["before"], song(0))
        came = row["live_at"]
        row = self.look(st, song(1))
        self.assertEqual((row["live_at"], row["before"]), (came, song(0)))      # the same at the next look
        self.assertNotIn("before", self.look(st, song(1), after=100))           # everybody has come to it by now

    def test_a_look_that_changed_nothing_still_narrows_it(self):
        st = named("WKCR")
        self.look(st, song(0))
        self.assertEqual(self.look(st, song(1), after=60, looked=self.at + 34)["live_at"], round(self.at - 13))

    def test_looks_far_apart_say_nothing(self):
        st = named("WKCR")
        self.look(st, song(0))
        self.assertNotIn("live_at", self.look(st, song(1), after=live.WIDEST + 1))

    def test_the_stream_only_says_when_for_a_feed_that_names_the_song(self):
        st = named("KUTX")
        self.look(st, song(0), song(0))
        row = self.look(st, song(0), song(1))
        self.assertEqual(row["title"], song(0)["title"])                # not the stream's
        row = self.look(st, song(1), song(1))
        self.assertEqual((row["title"], row["live_at"]), (song(1)["title"], round(self.at - 40.5)))

    def test_a_song_the_feed_names_early_waits_for_the_stream_but_not_for_ever(self):
        st = named("KEXP")
        self.look(st, song(0), song(0))
        row = self.look(st, song(1), song(0))
        self.assertEqual((row["live_at"], row["before"]["title"]), (round(self.at + live.NOT_YET), song(0)["title"]))
        self.assertEqual(self.look(st, song(1), song(1))["live_at"], round(self.at - 13.5))
        self.look(st, song(2), song(1))
        for _ in range(3):
            self.look(st, song(2), song(1))
        self.assertNotIn("live_at", self.look(st, song(2), song(1)))    # that stream is stuck

    def test_a_learnt_gap_gives_the_time_of_a_song_not_come_yet(self):
        st, delay, gap = named("KUTX"), named("KUTX").trait("delay"), 25
        began, last = NOON, song(0)
        for n in range(1, 9):                       # songs of 200 s, looked at every 27
            began += 200
            now = song(n, started=began + delay, duration=200)
            while self.at + 27 < began + gap:
                row = self.look(st, now if self.at + 27 >= began else last, last)
            row = self.look(st, now, now)
            last = now
        self.assertGreaterEqual(len(self.entry["gaps"]), timing.ENOUGH)
        self.assertLess(abs(row["live_at"] - (began + gap)), 12)
        began += 200
        self.at = began + 1 - 27
        row = self.look(st, song(9, started=began + delay, duration=200), last)      # 24 s early
        self.assertLess(abs(row["live_at"] - (began + gap)), 12)
        self.assertGreater(row["live_at"], self.at)
        self.assertEqual(row["before"]["title"], last["title"])

    def test_the_song_before_brings_its_own_art_and_a_finished_one_does_not_come_back(self):
        st = named("WKCR")
        self.look(st, song(0))
        self.assertEqual(self.look(st, song(1), cover="https://example.org/a.jpg")["before"]["art"], "https://example.org/a.jpg")
        self.look(st, song(1, duration=30))
        for _ in range(3):
            self.look(st, song(1, duration=30))
        self.assertNotIn("before", self.look(st, song(2)))              # song 1 was over before that

    def test_what_is_learnt_outlasts_a_failing_feed(self):
        st = named("WYEP")
        self.entry = {**live.settle(None, NOON, song(0), song(0)), "gaps": [[1, 2, "x"]]}
        for after in (60, live.STALE_AFTER + 60):
            entry = live.settle(self.entry, NOON + after, {}, {}, OSError("no"))
            self.assertEqual(live.with_timing(st, self.entry, entry, NOON + after)["gaps"], [[1, 2, "x"]])

    def test_a_station_with_nothing_to_go_by_changes_at_once(self):
        st = named("WWOZ")
        self.look(st, song(0))
        row = self.look(st, song(1))
        self.assertNotIn("live_at", row)
        self.assertEqual(row["starts_behind"], 10)
        self.assertFalse(np.reads_both(st))


if __name__ == "__main__":
    unittest.main()
