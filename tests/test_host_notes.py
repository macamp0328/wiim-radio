"""A host's message in a stream, where a song would be, is no song (#475). Offline: Apple and the station's
page are stood in for.
Run from the project folder:  python3 -m unittest tests.test_host_notes
"""
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import history, live, nowplaying, schedule    # noqa: E402
from onair.stations import Station                        # noqa: E402
from onair.traits import NOT_SEEN, YES, Seen              # noqa: E402
from lineup import named                                  # noqa: E402

NOW = 1797800000.0
NOTES = ("Celia - This is an old show", "Celia - Back to encore broadcast of TS", "Celia - Let's finish the old show strong")
HOSTS = ["Celia Gregory", "Jude Mason", "Aaron Monty", "Erica Schultz"]
# Real songs by artists of one name, as Apple lists them (looked up 28 Dec 2026), and by artists who share a host's first name.
KNOWN = [("AaRON", "U-Turn (Lili)"), ("Jude", "I Know"), ("Aaron Frazer", "Bad News")]


def apple(url, timeout=0):
    return {"results": [{"artistName": artist, "trackName": title} for artist, title in KNOWN]}


def nothing(url, timeout=0):
    return {"results": []}


def station(notes: str = YES) -> Station:
    seen = {"host_notes": Seen(notes, "2026-12-28")}
    return Station(3, "Note FM", "City", "tag", "q", "https://example.org/n", "icy", traits={"guide": "wnxp", **seen})


def heard(line: str) -> dict:
    return nowplaying.parse_icy(line)


class Guide:
    """As much of `schedule.Guide` as the cards ask."""

    def __init__(self, on: str = "Thematic Static"):
        self.on = {"start": NOW - 600, "end": NOW + 3000, "title": on}

    def hosts(self, st):
        return list(HOSTS)

    def on_now(self, st, when=None):
        return dict(self.on)

    def now_and_next(self, st, when=None):
        return dict(self.on), None


class Asked(unittest.TestCase):
    def setUp(self):
        nowplaying._HOST_NOTES.clear()
        patch = mock.patch.object(nowplaying, "http_json", side_effect=apple)
        self.apple = patch.start()
        self.addCleanup(patch.stop)


class IsHostNoteTests(Asked):
    def note(self, line: str) -> bool:
        info = heard(line)
        return nowplaying.is_host_note(info["artist"], info["title"], HOSTS)

    def test_the_lines_that_were_shown_as_songs(self):
        for line in NOTES:
            self.assertTrue(self.note(line), line)

    def test_the_whole_name_counts_too(self):
        self.assertTrue(self.note("Celia Gregory - Back in a moment"))
        self.assertTrue(self.note("CELIA GREGORY - Back in a moment"))

    def test_a_song_by_an_artist_of_the_same_one_name_is_a_song(self):
        self.assertFalse(self.note("AaRON - U-Turn (Lili)"))
        self.assertFalse(self.note("Jude - I Know"))

    def test_apple_is_not_asked_about_anybody_else(self):
        for line in ("HAIM - The Wire", "Aaron Frazer - Bad News", "Celia Cruz - Quimbara", "Gregory - Night Nurse",
                     "Judee Sill - Jesus Was a Cross Maker"):
            self.assertFalse(self.note(line), line)
        self.apple.assert_not_called()

    def test_another_artist_s_song_of_that_title_does_not_count(self):
        self.apple.side_effect = lambda url, timeout=0: {"results": [{"artistName": "Celia Cruz", "trackName": "This Is an Old Show"}]}
        self.assertTrue(self.note(NOTES[0]))

    def test_a_line_is_asked_about_once(self):
        self.note(NOTES[0])
        self.note(NOTES[0])
        self.assertEqual(self.apple.call_count, 1)

    def test_apple_being_down_is_a_note_for_now_and_is_asked_again(self):
        self.apple.side_effect = OSError("down")
        self.assertTrue(self.note("Jude - I Know"))
        self.apple.side_effect = apple
        self.assertFalse(self.note("Jude - I Know"))


class WithoutHostNotesTests(Asked):
    def test_the_note_gives_way_to_what_the_card_says_between_songs(self):
        for line in NOTES:
            self.assertEqual(live.without_host_notes(Guide(), station(), heard(line)), {"note": nowplaying.NOTHING})

    def test_a_show_the_feed_named_stays(self):
        answer = live.without_host_notes(Guide(), station(), {**heard(NOTES[0]), "show": "Static"})
        self.assertEqual((answer["title"], answer["kind"]), ("Static", nowplaying.PROGRAMME))

    def test_a_stream_read_beside_a_feed_loses_it_too(self):
        answer = {"title": "Real", "artist": "Band", "stream": heard(NOTES[0])}
        self.assertEqual(live.without_host_notes(Guide(), station(), answer), {**answer, "stream": {}})

    def test_songs_and_other_stations_are_left_alone(self):
        song = heard("Jude - I Know")
        self.assertEqual(live.without_host_notes(Guide(), station(), song), song)
        note = heard(NOTES[0])
        self.assertEqual(live.without_host_notes(Guide(), station(NOT_SEEN), note), note)
        self.assertEqual(live.without_host_notes(None, station(), note), note)

    def test_the_card_and_the_song_log_on_the_mac(self):
        st = station()
        with tempfile.TemporaryDirectory() as folder:
            log = history.History(folder, [st])
            cache = live.NowPlayingCache([st], history=log, guide=Guide())
            for line in ("HAIM - The Wire", *NOTES):
                with mock.patch.object(live, "ask", return_value=heard(line)):
                    cache._fetch(st)
            card = cache._entries[st.slot]["info"]
            self.assertEqual((card["title"], card["kind"]), ("Thematic Static", nowplaying.PROGRAMME))
            self.assertEqual([entry["title"] for entry in log.recent(st.name)], ["The Wire"])

    def test_wnxp_is_marked_as_a_station_that_does_this(self):
        self.assertEqual(named("WNXP").trait("host_notes"), YES)


class GuideHostsTests(unittest.TestCase):
    def test_the_week_s_hosts_are_kept_and_put_back(self):
        st = station()
        shows = schedule.Week([{"start": NOW - 60, "end": NOW + 60, "title": "Jazz", "host": "Ann, Bo and Cy"}], ["Celia Gregory"])
        with mock.patch.dict(schedule.GUIDES, {"wnxp": schedule.Reader(lambda st, now: shows, "a test")}):
            guide = schedule.Guide([st], clock=lambda: NOW)
            self.assertEqual(guide.hosts(st), [])
            self.assertTrue(guide.read(st))
            self.assertEqual(guide.hosts(st), ["Ann", "Bo", "Celia Gregory", "Cy"])
            later = schedule.Guide([st], clock=lambda: NOW)
            later.put_back(st, guide.held(st))
            self.assertEqual(later.hosts(st), guide.hosts(st))


if __name__ == "__main__":
    unittest.main()
