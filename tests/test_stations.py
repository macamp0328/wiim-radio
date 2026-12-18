"""Offline checks on the lineup itself (stations.py).
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import nowplaying                               # noqa: E402
from stations import BY_SLOT, BY_URL, STATIONS  # noqa: E402


class LineupTests(unittest.TestCase):
    def test_slots_and_streams_are_unique(self):
        self.assertEqual(len(BY_SLOT), len(STATIONS))
        self.assertEqual(len(BY_URL), len(STATIONS))

    def test_every_feed_exists(self):
        for st in STATIONS:
            self.assertIn(st.feed, nowplaying.FEEDS, st.name)

    def test_streams_are_secure_addresses(self):
        for st in STATIONS:
            self.assertTrue(st.url.startswith("https://"), st.name)

    def test_quality_reads_as_bitrate_and_codec(self):
        for st in STATIONS:
            self.assertRegex(st.quality, r"^\d+k (MP3|AAC)$", st.name)

    def test_stream_delays_are_plausible(self):
        # Measured values have all been between 40 and 75 seconds. A slip of the keyboard (700, -70)
        # would park every pie at empty or hide it, and nothing else would notice.
        for st in STATIONS:
            self.assertIsInstance(st.delay, int, st.name)
            self.assertTrue(0 <= st.delay <= 150, f"{st.name}: {st.delay}")

    def test_every_station_has_artwork_the_app_can_draw(self):
        # The WiiM app shows this beside the preset. Vector images and browser tab icons were
        # the ones that looked wrong, so: a PNG or JPEG, from a secure address.
        for st in STATIONS:
            self.assertTrue(st.logo.startswith("https://"), st.name)
            self.assertTrue(re.search(r"\.(png|jpe?g)$", st.logo), f"{st.name}: {st.logo}")


if __name__ == "__main__":
    unittest.main()
