"""Offline tests for the parsing half of each feed and for the preset XML.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import unittest
import xml.dom.minidom

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import nowplaying as np          # noqa: E402
import wiim                      # noqa: E402
from stations import STATIONS, Station   # noqa: E402


class IcyTests(unittest.TestCase):
    def test_artist_title(self):
        self.assertEqual(np.parse_icy("Rosanne Cash - A Feather's Not a Bird"),
                         {"artist": "Rosanne Cash", "title": "A Feather's Not a Bird"})

    def test_title_with_extra_dash_stays_whole(self):
        self.assertEqual(np.parse_icy("Muzio Clementi - Symphony No. 1 - Allegro")["title"], "Symphony No. 1 - Allegro")

    def test_title_artist_album_order(self):
        self.assertEqual(np.parse_icy("Giant Steps - Pat Metheny Trio - Giant Steps", "title-artist"),
                         {"title": "Giant Steps", "artist": "Pat Metheny Trio", "album": "Giant Steps"})

    def test_ad_break_placeholder(self):
        self.assertEqual(np.parse_icy("THIS STATION WILL CONTINUE AFTER THIS BREAK"), {"note": "Station break"})

    def test_empty_and_undelimited(self):
        self.assertEqual(np.parse_icy(""), {})
        self.assertEqual(np.parse_icy("Morning Jazz"), {"title": "Morning Jazz"})


class CadenceTests(unittest.TestCase):
    MUSIC = {"currentlyPlayingSong": {"title": "This Here", "artist": ["Bobby Timmons"], "album": "This Here is Bobby Timmons"},
             "onNow": {"programName": "Favorite Things", "hosts": ["Pat Prescott"], "endTime": "3:00 PM"}}
    TALK = {"onNow": {"programName": "1A", "endTime": "12:00 PM"}, "upNext": {"programName": "Due South"}}

    def test_song(self):
        self.assertEqual(np.parse_cadence_song(self.MUSIC),
                         {"title": "This Here", "artist": "Bobby Timmons", "album": "This Here is Bobby Timmons",
                          "show": "Favorite Things with Pat Prescott"})

    def test_no_song(self):
        self.assertEqual(np.parse_cadence_song(self.TALK), {})

    def test_program_for_talk_station(self):
        self.assertEqual(np.parse_cadence_program(self.TALK),
                         {"title": "1A", "artist": None, "show": "Until 12:00 PM, then Due South"})

    def test_nothing_scheduled(self):
        self.assertEqual(np.parse_cadence_program({}), {})


class StationApiTests(unittest.TestCase):
    def test_composer(self):
        data = {"onNow": {"program": {"name": "KUTX Music Mix"},
                          "song": {"trackName": "Roses", "artistName": "Half Dream", "collectionName": "LP"}}}
        self.assertEqual(np.parse_composer(data),
                         {"title": "Roses", "artist": "Half Dream", "album": "LP", "show": "KUTX Music Mix"})

    def test_composer_between_songs(self):
        self.assertIsNone(np.parse_composer({"onNow": {"program": {"name": "Mix"}}})["title"])

    def test_kexp_track_and_airbreak(self):
        self.assertEqual(np.parse_kexp({"results": [{"play_type": "trackplay", "song": "Shatter", "artist": "Makthaverskan"}]})["title"], "Shatter")
        self.assertEqual(np.parse_kexp({"results": [{"play_type": "airbreak"}]}), {"note": "Air break"})
        self.assertEqual(np.parse_kexp({"results": []}), {})

    def test_wqxr(self):
        data = {"current_show": {"title": "Middays"},
                "current_playlist_item": {"catalog_entry": {"title": "Water Music", "composer": {"name": "Handel"},
                                                            "ensemble": {"name": "English Concert"}}}}
        self.assertEqual(np.parse_wqxr(data), {"show": "Middays", "title": "Water Music", "artist": "Handel", "album": "English Concert"})
        self.assertEqual(np.parse_wqxr({"current_show": {"title": "Middays"}}), {"show": "Middays"})

    def test_wxpn(self):
        rows = [{"artist": "Michigander", "song": "Taxi", "album": "Over", "image": "http://x/a.jpg"}, {"artist": "Old", "song": "Older"}]
        self.assertEqual(np.parse_wxpn(rows), {"title": "Taxi", "artist": "Michigander", "album": "Over", "art": "http://x/a.jpg"})
        self.assertEqual(np.parse_wxpn([]), {})


class ScrapedPageTests(unittest.TestCase):
    def test_current_reads_newest_play_from_escaped_json(self):
        page = ('junk 20:[\\"$\\",null,{\\"data\\":{\\"plays\\":[{\\"play_id\\":1,\\"song\\":{\\"song_id\\":7,'
                '\\"title\\":\\"Dog Leash\\",\\"art_url\\":\\"https://albumart.example/a.jpg\\",\\"artist\\":\\"Megasound\\",'
                '\\"album\\":null}},{\\"song\\":{\\"title\\":\\"Older\\",\\"art_url\\":null,\\"artist\\":\\"X\\",\\"album\\":\\"Y\\"}}]}}')
        self.assertEqual(np.parse_current(page),
                         {"title": "Dog Leash", "artist": "Megasound", "art": "https://albumart.example/a.jpg", "album": None})

    def test_current_layout_changed(self):
        self.assertEqual(np.parse_current("<html>redesigned</html>"), {})

    def test_wfuv_first_row(self):
        page = ('<div class="view view-on-air-playlist"><table><thead><tr><th>Time</th></tr></thead><tbody>'
                '<tr><td> 12/18, 11:32am </td><td> How Can You Really </td><td> Foxygen &amp; Friends </td></tr>'
                '<tr><td>11:27am</td><td>Rapture</td><td>Blondie</td></tr></tbody></table></div>')
        self.assertEqual(np.parse_wfuv(page), {"title": "How Can You Really", "artist": "Foxygen & Friends"})

    def test_wfuv_layout_changed(self):
        self.assertEqual(np.parse_wfuv("<html>nothing here</html>"), {})


class NormaliseTests(unittest.TestCase):
    def _with_feed(self, result):
        np.FEEDS["_test"] = lambda st: result
        self.addCleanup(np.FEEDS.pop, "_test")
        return np.now_playing(Station(99, "T", "C", "tag", "q", "http://x", "_test"))

    def test_show_stands_in_between_songs(self):
        self.assertEqual(self._with_feed({"show": "Morning Mix", "title": None}), {"title": "Morning Mix", "album": "Between songs"})

    def test_nothing_at_all(self):
        self.assertEqual(self._with_feed({}), {"note": "Nothing reported right now"})

    def test_empty_values_dropped(self):
        self.assertEqual(self._with_feed({"title": "A", "artist": "", "art": None}), {"title": "A"})


class LineupTests(unittest.TestCase):
    def test_slots_are_1_to_12_and_unique(self):
        self.assertEqual([s.slot for s in STATIONS], list(range(1, 13)))

    def test_every_station_has_a_known_feed_and_https_stream(self):
        for s in STATIONS:
            self.assertIn(s.feed, np.FEEDS, s.name)
            self.assertTrue(s.url.startswith("https://"), s.name)
        self.assertEqual(len({s.url for s in STATIONS}), len(STATIONS))


class PresetXmlTests(unittest.TestCase):
    def test_key_entry_is_well_formed_and_escaped(self):
        st = Station(3, "Rock & Roll <FM>", "Town", "tag", "q", "https://example.com/s?a=1&b=2", "icy", logo="https://example.com/l.png")
        doc = xml.dom.minidom.parseString(wiim._key_xml(st))
        text = lambda tag: doc.getElementsByTagName(tag)[0].firstChild.data
        self.assertEqual(doc.documentElement.tagName, "Key3")
        self.assertEqual(text("Url"), "https://example.com/s?a=1&b=2")
        self.assertTrue(text("Name").startswith("Rock & Roll <FM> Town_#~"))
        inner = xml.dom.minidom.parseString(text("Metadata"))     # the DIDL payload must itself be valid XML
        self.assertEqual(inner.getElementsByTagName("dc:title")[0].firstChild.data, "Rock & Roll <FM>")

    def test_empty_table_has_all_slots(self):
        doc = xml.dom.minidom.parseString(wiim._empty_keylist())
        self.assertEqual(len(doc.getElementsByTagName("Key12")), 1)
        self.assertEqual(len(doc.getElementsByTagName(f"Key{wiim.KEYLIST_SLOTS}")), 1)


if __name__ == "__main__":
    unittest.main()
