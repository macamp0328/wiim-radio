"""Offline tests for a title that waits for its sound (WXPN) and a long work that stays while its stream
names it (WFMT): #273. Both are the same on the Mac and on the hosted site.
Run from the project folder:  python3 -m unittest tests.test_held_titles
"""
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime
from unittest import mock
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import history, live, nowplaying as np       # noqa: E402
from onair.stations import STATIONS                     # noqa: E402
from lineup import named                                # noqa: E402

WXPN, WFMT = named("WXPN"), named("WFMT")
DELAY = WXPN.trait("delay")
NOON = 1_798_131_600.0
LENGTH = 240


def play(title, at):
    """A line of WXPN's playlist, logged at `at`."""
    return {"song": title, "artist": "Someone", "album": f"{title} album", "image": f"https://example.org/{title}.jpg",
            "timeslice": f"{datetime.fromtimestamp(at, ZoneInfo('America/New_York')):%Y-%m-%d %H:%M:%S}"}


class HeldTitles(unittest.TestCase):
    def setUp(self):
        self.rows = [play("One", NOON - 300), play("Zero", NOON - 600)]
        self.now = NOON
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.cache = live.NowPlayingCache([WXPN], history=history.History(folder.name, STATIONS))
        for patch in (mock.patch.object(np, "http_json", lambda *_: self.rows),
                      mock.patch.object(np, "song_length", return_value=LENGTH),
                      mock.patch.object(live.time, "time", lambda: self.now)):
            patch.start()
            self.addCleanup(patch.stop)

    def look(self, at):
        self.now = at
        self.cache.refresh()

    def card(self, at):
        """What a page is given at `at`, with no look at the feed in between."""
        self.now = at
        with mock.patch.object(self.cache, "refresh"):
            return self.cache.snapshot()["stations"][0]

    def plays(self):
        return [entry["title"] for entry in self.cache.last_plays(WXPN)]

    def test_a_title_arrives_with_its_sound_and_everything_with_it(self):
        self.look(NOON)
        self.rows.insert(0, play("Two", NOON + 10))
        self.look(NOON + 70)                                        # the feed names it, nobody hears it yet
        heard = NOON + 10 + DELAY
        before = self.card(heard - 1)
        self.assertNotEqual(before.get("title"), "Two")
        self.assertNotIn("coming", before)
        self.assertEqual(self.plays(), ["One"])
        row = self.card(heard)
        self.assertEqual((row["title"], row["album"], row["art"], row["started"], row["duration"]),
                         ("Two", "Two album", "https://example.org/Two.jpg", heard, LENGTH))
        self.assertEqual(self.plays(), ["Two", "One"])              # the last 10 has it before the log does
        self.assertEqual(self.cache.last_plays(WXPN)[0]["started"], heard)
        self.assertEqual(len(self.cache.history.recent(WXPN.name)), 1)
        self.look(heard + 20)
        self.assertEqual([e["title"] for e in self.cache.history.recent(WXPN.name)], ["Two", "One"])
        self.assertEqual(self.plays(), ["Two", "One"])
        self.assertEqual(self.card(heard + 21)["title"], "Two")

    def test_the_song_before_stays_up_until_it_is_over(self):
        self.rows = [play("Two", NOON - 100), play("One", NOON - 300)]
        self.look(NOON)
        self.assertEqual(self.card(NOON + DELAY - 101)["title"], "One")
        self.assertEqual(self.card(NOON + DELAY - 100)["title"], "Two")

    def test_two_short_ones_come_on_one_after_the_other(self):
        self.rows = [play("Three", NOON - 10), play("Two", NOON - 40), *self.rows]
        self.look(NOON)
        self.assertEqual(self.card(NOON - 40 + DELAY)["title"], "Two")
        self.assertEqual(self.card(NOON - 10 + DELAY)["title"], "Three")

    def test_a_feed_that_fails_meanwhile_does_not_lose_it(self):
        self.rows.insert(0, play("Two", NOON - 10))
        self.look(NOON)
        with mock.patch.object(np, "http_json", side_effect=OSError("down")):
            self.look(NOON + 60)
            self.look(NOON + DELAY)
        row = self.card(NOON + DELAY)
        self.assertEqual((row["title"], row["stale"]), ("Two", True))

    def test_a_correction_before_it_is_heard_is_taken(self):
        self.rows.insert(0, play("Tow", NOON - 10))
        self.look(NOON)
        self.rows[0] = play("Two", NOON - 10)
        self.look(NOON + 60)
        self.look(NOON + DELAY)
        self.assertEqual(self.plays(), ["Two", "One"])

    def test_the_new_day_s_list_does_not_blank_the_card(self):
        self.look(NOON)
        self.rows = [play("Two", NOON + 10)]
        self.look(NOON + 70)
        self.assertEqual(self.cache._entries[WXPN.slot]["info"]["title"], "One")
        self.assertEqual(self.card(NOON + 10 + DELAY)["title"], "Two")

    def test_no_start_time_means_nothing_to_wait_for(self):
        self.rows = [{"song": "Two", "artist": "Someone"}, *self.rows]
        self.look(NOON)
        self.assertEqual(self.card(NOON)["title"], "Two")

    def test_a_station_that_does_not_name_early_is_as_it_was(self):
        kexp = named("KEXP")
        with mock.patch.dict(np.FEEDS, {"kexp": lambda st: {"title": "Now", "started": NOON}}):
            info = np.now_playing(kexp)
        self.assertEqual((info["title"], info["started"]), ("Now", NOON + kexp.trait("delay")))
        self.assertNotIn("coming", info)

    def test_an_entry_survives_a_store(self):
        self.rows.insert(0, play("Two", NOON - 10))
        self.look(NOON)
        entry = json.loads(json.dumps(self.cache._entries[WXPN.slot]))
        self.assertEqual(live.as_of(entry, NOON + DELAY)["info"]["title"], "Two")
        self.assertIs(live.as_of(entry, NOON), entry)
        self.assertIsNone(live.as_of(None, NOON))


class LongWorks(unittest.TestCase):
    WORK = {"title": "Symphony No. 9", "artist": "Gustav Mahler", "album": "Some Orchestra"}
    LIMIT = WFMT.trait("longest_piece") * 60

    def on(self, minutes, st=WFMT, named_for=None, info=None):
        """Is it on the card `minutes` after it was first named, the stream looked at every minute?"""
        info, entry = dict(info or self.WORK), None
        for minute in range(minutes + 1):
            at = NOON + minute * 60
            if named_for is None or minute <= named_for:
                entry = live.settle(entry, at, info, info)
            else:
                entry = live.settle(entry, at, {}, {}, OSError("no answer"))
        return live.station_row(st, entry, {}, NOON + minutes * 60).get("title") == info["title"]

    def test_it_stays_while_the_stream_names_it(self):
        self.assertTrue(self.on(16))
        self.assertTrue(self.on(80))

    def test_it_does_not_stay_for_hours(self):
        self.assertTrue(self.on(self.LIMIT // 60))
        self.assertFalse(self.on(self.LIMIT // 60 + 1))

    def test_it_goes_soon_after_the_stream_was_last_heard_to_name_it(self):
        self.assertTrue(self.on(23, named_for=20))
        self.assertFalse(self.on(24, named_for=20))

    def test_the_other_stream_stations_keep_their_five_minutes(self):
        for name in ("WFMU", "WKCR", "WNCU", "WNXP"):
            self.assertTrue(self.on(5, named(name)), name)
            self.assertFalse(self.on(6, named(name)), name)

    def test_a_length_from_the_stream_is_gone_by(self):
        song = {**self.WORK, "duration": 438}
        self.assertTrue(self.on(7, named("WNCU"), info=song))
        self.assertFalse(self.on(8, named("WNCU"), info=song))

    def test_it_is_one_line_in_the_log(self):
        with tempfile.TemporaryDirectory() as folder:
            log = history.History(folder, STATIONS)
            for minute in range(80):
                log.note(WFMT, dict(self.WORK), NOON + minute * 60)
            self.assertEqual(len(log.recent(WFMT.name)), 1)


if __name__ == "__main__":
    unittest.main()
