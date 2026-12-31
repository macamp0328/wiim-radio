"""Offline tests for when a song reaches the live end of a stream, and what a page is told of it (#273).
Run from the project folder:  python3 -m unittest tests.test_timing
"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import live, nowplaying as np               # noqa: E402
from lineup import named                                # noqa: E402

NOON = 1_798_131_600.0


LAG = {name: named(name).trait("look_lag") for name in ("WYEP", "The Current", "WFMT")}


def song(n, **more):
    names = ("Karma Police", "Talk It Over", "Waco", "Wanted", "Silver Bells", "Puppet", "Kerosene", "Jolene", "Heroes", "Vienna", "Dreams", "Rapture")
    return {"title": names[n % len(names)], "artist": f"Band {n % len(names)}", **more}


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
        st = named("WFMT")
        self.assertNotIn("live_at", self.look(st, song(0)))             # nobody knows when that began
        row = self.look(st, song(1), after=20)
        self.assertEqual((row["title"], row["live_at"], row["starts_behind"]), (song(1)["title"], round(self.at - 10 - LAG["WFMT"]), 10))
        self.assertEqual(row["before"], song(0))
        came = row["live_at"]
        row = self.look(st, song(1))
        self.assertEqual((row["live_at"], row["before"]), (came, song(0)))      # the same at the next look
        self.assertNotIn("before", self.look(st, song(1), after=100))           # everybody has come to it by now

    def test_a_look_that_changed_nothing_still_narrows_it(self):
        st = named("WFMT")
        self.look(st, song(0))
        self.assertEqual(self.look(st, song(1), after=60, looked=self.at + 34)["live_at"], round(self.at - 13 - LAG["WFMT"]))

    def test_a_title_that_came_on_reading_on_is_newer_than_a_look_s_first(self):
        """The Drop (#568): it reached the live end after the title the look was told first, so within the last `look_lag`."""
        st = named("The Drop")
        self.look(st, song(0))
        row = self.look(st, song(1, just_in=True))
        self.assertEqual(row["live_at"], round(self.at - st.trait("look_lag") / 2))
        self.assertNotIn("just_in", row)                            # our own mark, not for a page
        came = row["live_at"]
        self.assertEqual(self.look(st, song(1))["live_at"], came)
        self.assertEqual(self.look(st, song(2))["live_at"], round(self.at - 13.5 - st.trait("look_lag")))

    def test_looks_far_apart_say_nothing(self):
        st = named("WFMT")
        self.look(st, song(0))
        self.assertNotIn("live_at", self.look(st, song(1), after=live.WIDEST + 1))

    def test_a_song_the_feed_names_early_waits_for_the_stream_but_not_for_ever(self):
        st = named("The Current")
        self.look(st, song(0), song(0))
        row = self.look(st, song(1), song(0))
        self.assertEqual((row["live_at"], row["before"]["title"]), (round(self.at - LAG["The Current"] + live.NOT_YET), song(0)["title"]))
        self.assertEqual(self.look(st, song(1), song(1))["live_at"], round(self.at - 13.5 - LAG["The Current"]))
        self.look(st, song(2), song(1))
        for _ in range(3):
            self.look(st, song(2), song(1))
        self.assertNotIn("live_at", self.look(st, song(2), song(1)))    # that stream is stuck

    def test_a_stream_left_standing_leaves_it_to_the_feeds_start_time(self):
        """WYEP, 24 Dec 2026: every card changed as soon as the feed named the next song, up to a minute early."""
        st, stuck, behind = named("WYEP"), song(9), named("WYEP").trait("starts_behind")
        for n in (0, 1):
            self.look(st, song(n, started=self.at + 150, duration=200), stuck, after=200)
        began = round(self.at) + 160 + 50              # when a new listener hears the next one
        row = self.look(st, song(2, started=began, duration=200), stuck, after=160)
        self.assertEqual((row["title"], row["live_at"], row["before"]["title"]), (song(2)["title"], began - behind, song(1)["title"]))
        self.assertEqual(self.look(st, song(2, started=began, duration=200), stuck)["live_at"], began - behind)
        row = self.look(st, song(3, started=began + 2000, duration=200), stuck, after=200)
        self.assertNotIn("live_at", row)                # a time that cannot be right is not used

    def songs_named_early(self, count, late, first=1):
        """WYEP: the feed names each song 90 s before the stream comes to it, which is `late` seconds after the
        feed's start time says. Returns when the last one was due by that time alone."""
        st = named("WYEP")
        for n in range(first, first + count):
            due = self.at + 27 + 90 - late                          # at the live end, by the feed's start time
            feed = song(n, started=due + st.trait("starts_behind"), duration=240)
            for _ in range(4):
                self.look(st, feed, song(n - 1))
            self.look(st, feed, song(n), after=27 + LAG["WYEP"])
            self.look(st, feed, song(n), after=60)
        return due

    def test_how_far_ahead_a_feed_runs_is_learnt_from_its_last_songs(self):
        """WYEP, 28 Dec 2026: songs came up to 155 s after the feed's start time and not 88, so cards were early."""
        st = named("WYEP")
        self.look(st, song(0), song(0))
        self.songs_named_early(3, late=50)
        due = self.at + 100 - 50
        feed = song(4, started=due + st.trait("starts_behind"), duration=240)
        for _ in range(4):                                          # longer than HELD: the stream is not stuck yet
            row = self.look(st, feed, song(3))
            self.assertEqual((row["title"], row["before"]["title"]), (song(4)["title"], song(3)["title"]))
            self.assertAlmostEqual(row["live_at"], due + 50, delta=15)
        row = self.look(st, feed, song(3))                          # and if it is, the card goes over all the same
        self.assertAlmostEqual(row["live_at"], due + 50, delta=15)
        self.assertLess(row["live_at"], self.at)

    def test_a_song_due_beyond_the_longest_wait_is_still_waited_for(self):
        st = named("WYEP")
        self.look(st, song(0), song(0))
        self.songs_named_early(3, late=90)
        due = self.at + 27 + live.AHEAD_MOST + 15                   # the feed names it in good time, and it comes very late
        feed = song(4, started=due - 90 + st.trait("starts_behind"), duration=240)
        for _ in range(4):
            row = self.look(st, feed, song(3))
            self.assertEqual(row["before"]["title"], song(3)["title"])
            self.assertGreater(row["live_at"], due - 30)

    def test_a_title_that_was_stuck_and_gives_way_teaches_nothing(self):
        st = named("WYEP")
        for n in (0, 1):
            self.look(st, song(n, started=self.at + 60, duration=240), song(9), after=200)
        feed = song(2, started=self.at + 60, duration=240)
        for _ in range(5):
            self.look(st, feed, song(9))
        self.look(st, feed, song(2))                                # in the middle of the song
        self.assertNotIn("ahead", self.entry["sources"])

    def test_a_lead_too_long_to_be_one_is_not_learnt(self):
        """The stream stood on a song for four minutes and gave way while the feed was still on the next."""
        st = named("WYEP")
        self.look(st, song(0), song(0))
        self.look(st, song(1), song(1))
        began = self.at + 27
        feed = song(2, started=began + st.trait("starts_behind"), duration=400)
        for _ in range(9):
            self.look(st, feed, song(1))
        self.look(st, feed, song(2))
        due = self.at + 60
        row = self.look(st, song(3, started=due + st.trait("starts_behind"), duration=240), song(2))
        self.assertEqual(row["live_at"], round(due))                # and is not held for four minutes more
        self.assertNotIn("ahead", self.entry["sources"])

    def test_what_was_learnt_of_a_feed_is_for_an_hour_and_not_from_a_late_one(self):
        st = named("WYEP")
        self.look(st, song(0), song(0))
        self.songs_named_early(1, late=50)
        self.assertEqual(len(self.entry["sources"]["ahead"]), 1)
        self.look(st, song(1), song(2), after=200)                  # the stream names this one first
        self.look(st, song(2, started=self.at + 40, duration=240), song(2))
        self.assertEqual(len(self.entry["sources"]["ahead"]), 1)
        self.at += live.AHEAD_KEPT
        due = self.at + 60
        row = self.look(st, song(3, started=due + st.trait("starts_behind"), duration=240), song(2))
        self.assertEqual(row["live_at"], round(due))

    def test_a_line_about_the_station_does_not_say_that_the_next_song_had_not_begun(self):
        st = named("WYEP")
        self.look(st, song(0), song(0))
        self.look(st, song(0), {})
        self.assertEqual(self.look(st, song(1), song(1))["live_at"], round(self.at - 27 - LAG["WYEP"]))

    def test_the_song_before_brings_its_own_art_and_a_finished_one_does_not_come_back(self):
        st = named("WNCU")
        self.look(st, song(0))
        self.assertEqual(self.look(st, song(1), cover="https://example.org/a.jpg")["before"]["art"], "https://example.org/a.jpg")
        self.look(st, song(1, duration=30))
        for _ in range(3):
            self.look(st, song(1, duration=30))
        self.assertNotIn("before", self.look(st, song(2)))              # song 1 was over before that

    def test_a_song_that_the_feed_spells_otherwise_is_no_new_song(self):
        st = named("WYEP")
        self.look(st, song(2), song(2))
        came = self.look(st, song(2), {"title": "KARMA POLICE", "artist": "BAND 0"})["live_at"]
        row = self.look(st, song(0), {"title": "KARMA POLICE", "artist": "BAND 0"})
        self.assertEqual((row["title"], row["before"]["title"], row["live_at"]), (song(0)["title"], song(2)["title"], came))

    def test_the_next_movement_of_a_work_is_a_new_piece(self):
        st = named("WFMT")
        for part in ("Adagio", "Allegro"):
            row = self.look(st, {"title": f"Sonata in C - {part}", "artist": "Mozart"})
        self.assertEqual((row["before"]["title"], row["live_at"]), ("Sonata in C - Adagio", round(self.at - 13.5 - LAG["WFMT"])))

    def test_a_tree_the_new_song_earns_is_not_put_on_the_one_before(self):
        st, carol = named("WNCU"), {"title": "White Christmas", "artist": "Bing Crosby"}
        self.look(st, song(0))
        row = self.look(st, carol)
        self.assertEqual((len(row["badges"]), row["before"]["badges"]), (1, []))
        self.assertNotIn("badges", self.look(st, {**carol, "title": "Blue Christmas"})["before"])   # both have it

    def test_a_station_with_nothing_to_go_by_changes_at_once(self):
        st = named("WWOZ")
        self.look(st, song(0))
        row = self.look(st, song(1))
        self.assertNotIn("live_at", row)
        self.assertEqual(row["starts_behind"], 10)
        self.assertFalse(np.reads_both(st))


if __name__ == "__main__":
    unittest.main()
