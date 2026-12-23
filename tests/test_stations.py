"""Offline checks on the lineup itself (stations.py).
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import wiim                                   # noqa: E402
from onair import live                                   # noqa: E402
from onair import nowplaying                             # noqa: E402
from onair import schedule                                 # noqa: E402
from onair import traits                                   # noqa: E402
from onair.stations import BY_SLOT, BY_URL, PRESETS, PRESET_SLOTS, STATIONS, Station  # noqa: E402


def named(start: str) -> Station:
    """A station of the lineup by how its name starts: its slot may change."""
    return next(st for st in STATIONS if st.name.startswith(start))


class LineupTests(unittest.TestCase):
    def test_slots_and_streams_are_unique(self):
        self.assertEqual(len(BY_SLOT), len(STATIONS))
        self.assertEqual(len(BY_URL), len(STATIONS))
        self.assertEqual([s.slot for s in PRESETS], list(range(1, PRESET_SLOTS + 1)))
        extras = [s for s in STATIONS if not s.is_preset]
        self.assertGreaterEqual(len(extras), 1)
        for st in extras:
            self.assertGreater(st.slot, PRESET_SLOTS, st.name)

    def test_every_feed_exists(self):
        for st in STATIONS:
            self.assertIn(st.feed, nowplaying.FEEDS, st.name)

    def test_every_programme_guide_exists_and_has_the_zone_it_needs(self):
        # A reader that expands local clock times has nothing to go on without the station's zone.
        for st in STATIONS:
            self.assertIn(st.trait("guide"), schedule.GUIDES, st.name)
            if st.trait("guide") != "one_programme":
                self.assertTrue(st.trait("feed_zone"), st.name)

    def test_no_station_still_carries_a_tunein_id(self):
        # TuneIn gave three stations their show names until the programme guide replaced it.
        for st in STATIONS:
            self.assertNotRegex(st.feed_arg, r"^s\d+$", st.name)

    def test_streams_are_secure_addresses(self):
        for st in STATIONS:
            self.assertTrue(st.url.startswith("https://"), st.name)
            self.assertTrue(st.page_url.startswith("https://"), st.name)

    def test_the_pages_own_address_never_reaches_the_presets(self):
        # WUNC's host sends Safari to plain http, so the page asks another way (#252). The presets keep the
        # address they have always had: changing it would leave every streamer looking out of date.
        wunc = named("WUNC")
        self.assertEqual(wunc.url, "https://wunc-ice.streamguys1.com/wunc-128-aac")
        self.assertEqual(wunc.page_url, "https://wunc-ice.streamguys1.com/wunc-128-aac?_ic2=1")
        self.assertIs(BY_URL[wunc.url], wunc)
        for st in STATIONS:
            self.assertEqual(st.page_url, st.web_url or st.url, st.name)
            held = wiim._key_xml(st)
            if st.web_url:
                self.assertIn(f"<Url>{st.url}</Url>", held, st.name)
                self.assertNotIn(st.web_url, held, st.name)

    def test_the_page_is_given_its_own_address(self):
        for st in STATIONS:
            self.assertEqual(live.station_row(st, None, {}, 0)["url"], st.page_url, st.name)

    def test_quality_reads_as_bitrate_and_codec(self):
        for st in STATIONS:
            self.assertRegex(st.quality, r"^\d+k (MP3|AAC|FLAC)$", st.name)
            self.assertRegex(st.page_quality, r"^\d+k (MP3|AAC)$", st.name)       # what every browser plays

    def test_stream_delays_are_plausible(self):
        # Measured values have all been between 40 and 75 seconds. A slip of the keyboard (700, -70)
        # would park every pie at empty or hide it, and nothing else would notice. A station nobody
        # has measured is "unknown", and one whose feed gives no start times is "n/a"; neither is 0.
        measured = 0
        for st in STATIONS:
            delay = st.trait("delay")
            if delay in (traits.UNKNOWN, traits.NOT_APPLICABLE):
                continue
            measured += 1
            self.assertIsInstance(delay, int, st.name)
            self.assertTrue(0 < delay <= 150, f"{st.name}: {delay}")
        self.assertEqual(measured, 5)

    def test_every_station_has_artwork_the_app_can_draw(self):
        # The WiiM app shows this beside the preset. Vector images and browser tab icons were
        # the ones that looked wrong, so: a PNG or JPEG, from a secure address.
        for st in STATIONS:
            self.assertTrue(st.logo.startswith("https://"), st.name)
            self.assertTrue(re.search(r"\.(png|jpe?g)$", st.logo), f"{st.name}: {st.logo}")


if __name__ == "__main__":
    unittest.main()
