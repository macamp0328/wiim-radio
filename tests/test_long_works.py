"""Offline tests for a long work that stays on the card while its stream names it (WFMT, #273).
Run from the project folder:  python3 -m unittest tests.test_long_works
"""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import history, live             # noqa: E402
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
