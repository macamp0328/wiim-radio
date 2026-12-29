"""Offline tests for a long work that stays on the card while its stream names it (WFMT, #273).
Run from the project folder:  python3 -m unittest tests.test_long_works
"""
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import history, live, nowplaying # noqa: E402
from onair.stations import STATIONS         # noqa: E402
from lineup import named                    # noqa: E402

WFMT = named("WFMT")
NOON = 1_798_131_600.0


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

    def test_a_known_length_is_gone_by_and_no_title_outlasts_it(self):
        long, short = {**self.WORK, "duration": 1080}, {**self.WORK, "duration": 170}
        wkcr = named("WKCR")
        self.assertTrue(self.on(18, wkcr, info=long))
        self.assertFalse(self.on(19, wkcr, info=long))
        self.assertTrue(self.on(5, wkcr, info=short))       # it may be the length of another recording
        self.assertFalse(self.on(6, wkcr, info=short))      # "Teapot Dome Blues" stood for 27 minutes

    def test_one_movements_length_does_not_take_off_the_work_it_begins(self):
        """WKCR, 28 Dec 2026: 147 s at Apple, and the Mass went on under that name for 20 minutes."""
        wkcr = named("WKCR")
        for title in ("Mass in B Minor, BWV 232/Credo/Credo in unum Deum (Chorus) - 1999 Remastered",
                      "Piano Sonata No. 11 in A Major, K. 331: I. Andante grazioso",
                      "Cello Sonata No. 3, Op. 69: II. Scherzo"):
            part = {"title": title, "artist": "Robert Shaw Chorale", "duration": 147}
            self.assertTrue(self.on(15, wkcr, info=part), title)
            self.assertFalse(self.on(16, wkcr, info=part), title)                   # as one with no length would
            self.assertFalse(self.on(14, wkcr, named_for=10, info=part), title)
            self.assertTrue(self.on(18, wkcr, info={**part, "duration": 1080}), title)
        for title in ("Trane's Slo Blues: Take 2", "Goldberg Variations, BWV 988", "Nocturne, Op. 9/2",
                      "Overture in D, TWV 55:D1", "Vitamin K 2: Reprise"):
            self.assertFalse(self.on(6, wkcr, info={"title": title, "artist": "Someone", "duration": 147}), title)

    def test_wfmus_long_pieces_stay_while_they_are_named(self):
        """"In C" was 47 minutes on 28 Dec 2026, and Apple knows no length for it."""
        wfmu, piece = named("WFMU"), {"title": "In C", "artist": "The Louth Contemporary Music Society"}
        self.assertTrue(self.on(47, wfmu, info=piece))
        self.assertFalse(self.on(61, wfmu, info=piece))
        self.assertFalse(self.on(24, wfmu, named_for=20, info=piece))
        self.assertFalse(self.on(7, wfmu, info={**piece, "duration": 192}))         # one song, left up while the DJ talks

    def test_the_dj_speaking_takes_a_long_piece_off(self):
        wfmu = named("WFMU")
        entry = live.settle(None, NOON, {"title": "In C", "artist": "Terry Riley"}, {"title": "In C", "artist": "Terry Riley"})
        talk = {k: v for k, v in nowplaying._stream_line(wfmu, "Your DJ speaks on Surface Noise on WFMU").items() if v}
        entry = live.settle(entry, NOON + 600, talk, talk)
        self.assertNotEqual(live.station_row(wfmu, entry, {}, NOON + 600).get("title"), "In C")

    def test_a_length_is_asked_for_only_where_a_piece_may_be_long(self):
        said = {"title": "Elevation", "artist": "Pharoah Sanders"}
        for name, asked in (("WKCR", True), ("WFMU", True), ("WNCU", False), ("WFMT", False)):
            st = named(name)
            with mock.patch.dict(nowplaying.FEEDS, {"icy": lambda st: dict(said)}), \
                    mock.patch.object(nowplaying, "song_length", return_value=1080), \
                    mock.patch.object(nowplaying, "song_genre", return_value=""):
                self.assertEqual("duration" in nowplaying.ask_feed(st), asked, name)

    def test_the_other_stream_stations_keep_their_five_minutes(self):
        for name in ("WNCU", "WNXP"):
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
