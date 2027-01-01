"""Offline checks on the lineup itself (stations.py).
Run from the project folder:  python3 -m unittest discover tests
"""
import dataclasses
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
from onair.stations import BY_SLOT, BY_URL, PRESETS, OFF_AIR, PRESET_SLOTS, SHELF, STATIONS  # noqa: E402
from onair.traits import UNKNOWN, Seen               # noqa: E402
from lineup import named                        # noqa: E402



class LineupTests(unittest.TestCase):
    def test_the_page_says_how_many_stations_there_are(self):
        # What a search engine and a shared link say (#571). It is typed there: the page counts for itself.
        words = {15: "Fifteen", 16: "Sixteen", 17: "Seventeen", 18: "Eighteen", 19: "Nineteen", 20: "Twenty",
                 21: "Twenty-one", 22: "Twenty-two", 23: "Twenty-three", 24: "Twenty-four"}
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(root, "web", "index.html"), encoding="utf-8") as page:
            said = re.findall(r'(?:name|property)="(?:og:)?description" content="(\S+) live stations', page.read())
        count = len(STATIONS)
        self.assertEqual(said, [words.get(count, str(count))] * 2, "web/index.html has the number twice")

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
        for st in STATIONS:
            self.assertIs(BY_URL[st.url], st, st.name)
            self.assertEqual(st.page_url, st.web_url or st.url, st.name)
            held = wiim._key_xml(st)
            if st.web_url:
                self.assertIn(f"<Url>{st.url}</Url>", held, st.name)
                self.assertNotIn(st.web_url, held, st.name)

    def test_the_page_is_given_its_own_address(self):
        for st in STATIONS:
            self.assertEqual(live.station_row(st, None, {}, 0)["url"], st.page_url, st.name)

    def test_the_page_is_told_how_loud_a_station_is_only_where_it_was_measured(self):
        measured = dataclasses.replace(STATIONS[0], traits={"loudness": Seen(-12.5, "2026-12-29")})
        self.assertEqual(live.station_row(measured, None, {}, 0)["loudness"], -12.5)
        for unmeasured in ({}, {"loudness": Seen(UNKNOWN, "2026-12-29")}):
            row = live.station_row(dataclasses.replace(STATIONS[0], traits=unmeasured), None, {}, 0)
            self.assertNotIn("loudness", row)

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
        self.assertTrue(measured)

    def test_every_station_has_artwork_the_app_can_draw(self):
        # The WiiM app shows this beside the preset. Vector images and browser tab icons were
        # the ones that looked wrong, so: a PNG or JPEG, from a secure address.
        for st in STATIONS:
            self.assertTrue(st.logo.startswith("https://"), st.name)
            self.assertTrue(re.search(r"\.(png|jpe?g)$", st.logo), f"{st.name}: {st.logo}")


class ShelfTests(unittest.TestCase):
    """A station that leaves keeps its whole entry, so that it can come back (Miles, 23 Dec 2026)."""

    def test_no_station_is_in_two_places(self):
        both = STATIONS + SHELF
        self.assertEqual(len({st.name for st in both}), len(both))
        self.assertEqual(len({st.url for st in both}), len(both))

    def test_a_station_on_the_shelf_has_no_slot_and_nobody_is_given_it(self):
        for st in SHELF:
            self.assertEqual((st.slot, st.is_preset), (OFF_AIR, False), st.name)
            self.assertNotIn(st.url, BY_URL, st.name)
        self.assertNotIn(OFF_AIR, BY_SLOT)

    def test_it_can_come_back_as_it_was(self):
        for st in SHELF:
            self.assertIn(st.feed, nowplaying.FEEDS, st.name)
            self.assertIn(st.trait("guide"), schedule.GUIDES, st.name)
            back = dataclasses.replace(st, slot=PRESET_SLOTS + 9)
            row = live.station_row(back, None, {}, 0)
            self.assertEqual((row["name"], row["slot"]), (st.name, back.slot))
            self.assertIsNotNone(row["look"], st.name)
            self.assertTrue(st.url.startswith("https://") and st.logo.startswith("https://"), st.name)


if __name__ == "__main__":
    unittest.main()
