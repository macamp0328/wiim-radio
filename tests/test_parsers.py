"""Offline tests for the parsing half of each feed and for the preset XML.
Run from the project folder:  python3 -m unittest discover tests
"""
import io
import json
import os
import socket
import sys
import threading
import time
import unittest
import xml.dom.minidom
from datetime import datetime, timezone
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import nowplaying as np          # noqa: E402
from house import wiim                      # noqa: E402
from onair.stations import PRESETS, STATIONS, Station   # noqa: E402
from lineup import named                                # noqa: E402


class WithShowTests(unittest.TestCase):
    """The programme guide's show, added to an answer whose feed named none."""

    def test_fills_in_a_show_the_feed_did_not_name(self):
        self.assertEqual(np.with_show({"artist": "Dr. John", "title": "Such a Night"}, "The Morning Set with Gregg"),
                         {"artist": "Dr. John", "title": "Such a Night", "show": "The Morning Set with Gregg"})

    def test_the_feeds_own_show_wins(self):
        info = {"artist": "A", "title": "T", "show": "Evening Music with a guest host"}
        self.assertEqual(np.with_show(info, "Evening Music"), info)

    def test_no_show_changes_nothing(self):
        info = {"artist": "A", "title": "T"}
        self.assertIs(np.with_show(info, ""), info)

    def test_a_programme_that_is_already_the_title_is_not_said_twice(self):
        info = {"title": "Morning Edition", "artist": None, "kind": np.PROGRAMME}
        self.assertEqual(np.with_show(info, "Morning  edition"), info)

    def test_nothing_reported_becomes_the_show_between_songs(self):
        between = np.with_show({"note": np.NOTHING}, "The Roadhouse with Greg Vandy")
        self.assertEqual(between, np._between_songs("The Roadhouse with Greg Vandy"))
        self.assertEqual(between.get("kind"), np.PROGRAMME)       # so the song log keeps it out of the songs
        self.assertNotIn("note", between)

    def test_any_other_note_keeps_its_words(self):
        self.assertEqual(np.with_show({"note": "Feed unavailable"}, "Some Show"),
                         {"note": "Feed unavailable", "show": "Some Show"})

    def test_it_never_changes_the_answer_it_was_given(self):
        info = {"artist": "A", "title": "T"}
        np.with_show(info, "A Show")
        self.assertEqual(info, {"artist": "A", "title": "T"})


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

    def test_a_version_is_not_the_artist(self):
        # as WNCU sent it on 23 Dec 2026 (#320)
        self.assertEqual(np.parse_icy('Haven\'t You Heard - 12" Version - Patrice Rushen - Pizzazz (Remastered)', "title-artist"),
                         {"title": 'Haven\'t You Heard - 12" Version', "artist": "Patrice Rushen", "album": "Pizzazz (Remastered)"})
        self.assertEqual(np.parse_icy("Song - Remix - Live - Band - Album", "title-artist")["artist"], "Band")
        self.assertEqual(np.parse_icy("Song - Band", "title-artist"), {"title": "Song", "artist": "Band", "album": None})

    def test_the_length_beside_a_title(self):
        self.assertEqual(np.parse_icy_length("isrc=USEE10607346&label=Strut&duration=00:07:18"), {"duration": 438})
        self.assertEqual(np.parse_icy_length("isrc=X&label=A&B&duration=04:05"), {"duration": 245})
        for text in ("", "isrc=&label=&duration=", "duration=00:00:00", "duration=soon", "https://example.org/?noduration=00:01:00"):
            self.assertEqual(np.parse_icy_length(text), {}, text)

    def test_only_a_station_that_says_so_has_its_length_read(self):
        said = ("Boombox - Kris Funn - Cornerstore", "isrc=X&duration=00:05:00")
        for timing, length in (("length_only", 300), ("none", None)):
            st = Station(1, "X", "City", "tag", "q", "https://example.org/x", "icy",
                         traits={"timing": timing, "stream_text_order": "title-artist"})
            with mock.patch.object(np, "read_icy", return_value=said):
                self.assertEqual(np.now_playing(st).get("duration"), length)

    def test_the_stream_s_two_texts_are_read_together(self):
        said = b"StreamTitle='It's On - A - B';StreamUrl='isrc=X&duration=00:05:00';"
        size = -(-len(said) // 16)
        stream = io.BytesIO(b"audio..." + bytes([size]) + said.ljust(size * 16, b"\0"))
        stream.headers = {"icy-metaint": "8"}
        with mock.patch.object(np.urllib.request, "urlopen", return_value=stream):
            self.assertEqual(np.read_icy("https://example.org/stream"), ("It's On - A - B", "isrc=X&duration=00:05:00"))

    def test_a_line_that_names_nothing_is_nothing(self):
        for order in ("artist-title", "title-artist", "title-by-artist", "title-hyphen-artist", "composer-work"):
            for text in (" - ", "-", "- - -", " -  - ", ".", "\u2013", "|"):
                self.assertEqual(np.parse_icy(text, order), {}, (order, text))

    def test_a_line_with_one_of_its_names_missing(self):
        for order in ("artist-title", "title-artist"):
            for text in ("Aretha Franklin - ", "Aretha Franklin -", " - Aretha Franklin", "Aretha Franklin -  - "):
                self.assertEqual(np.parse_icy(text, order), {"title": "Aretha Franklin"}, (order, text))
        self.assertEqual(np.parse_icy("Haven't You Heard - 12\" Version - Patrice Rushen - ", "title-artist"),
                         {"title": "Haven't You Heard - 12\" Version", "artist": "Patrice Rushen", "album": ""})
        self.assertFalse(np.parse_icy("Song -  - Album", "title-artist")["artist"])     # the album is not the artist

    def test_names_that_are_only_signs(self):
        for name in ("!!!", "?", "@", "+", "*"):
            self.assertEqual(np.parse_icy(f"{name} - Heart of Hearts"), {"artist": name, "title": "Heart of Hearts"})
            self.assertEqual(np.parse_icy(f"Heart of Hearts - {name}", "title-artist")["artist"], name)

    def test_the_station_naming_itself_is_no_song(self):
        """Made up, but for the shape: other stations' streams do it."""
        for name, text in (("WNXP", "WNXP - Nashville's Music Discovery Station"), ("WNXP", "WNXP 91.1 - Nashville"),
                           ("WNCU", "Jazz 90.7 - WNCU"), ("WNCU", "WNCU - Jazz and more"), ("WNCU", "WNCU 90.7"),
                           ("The Drop", "Urban Alternative-The Drop"), ("WNXP", "91.1 - Nashville"), ("WNXP", " - ")):
            with mock.patch.object(np, "read_icy", return_value=(text, "picture=https://example.org/a.jpg&duration=00:05:00")):
                self.assertEqual(np.fetch_icy(named(name)), {}, text)
                self.assertEqual(np.ask_feed(named(name)), {"note": np.NOTHING}, text)
        with mock.patch.object(np, "read_icy", return_value=("Station ID by WKCR on Jazz Profiles", "")):
            self.assertEqual(np.ask_feed(named("WKCR"))["title"], "Jazz Profiles")

    def test_an_artist_or_a_song_that_only_looks_like_the_station(self):
        for name, text, title, artist in (
                ("WNXP", "!!! - Heart of Hearts", "Heart of Hearts", "!!!"), ("WNXP", "The The - This Is the Day", "This Is the Day", "The The"),
                ("WNCU", "Drop - The Pharcyde", "Drop", "The Pharcyde"), ("The Drop", "The Drop-Gramatik", "The Drop", "Gramatik"),
                ("The Drop", "Drop-The Pharcyde", "Drop", "The Pharcyde"), ("WNXP", "Prince - 7", "7", "Prince"),
                ("WNXP", "1 - The Christmas Song", "The Christmas Song", "1")):
            with mock.patch.object(np, "read_icy", return_value=(text, "")):
                info = np.fetch_icy(named(name))
            self.assertEqual((info["title"], info["artist"]), (title, artist), text)
        for name, text in (("KUTX", "Heart of Hearts - !!!"), ("WYEP", "!!! - Heart of Hearts"), ("The Current", "Heart of Hearts-!!!")):
            self.assertEqual(np.parse_stream_song(named(name), text), {"title": "Heart of Hearts", "artist": "!!!"})
        self.assertEqual(np.parse_stream_song(named("WMSE"), "Milwaukee Sound by WMSE"), {})

    def read(self, said):
        """What `read_icy` makes of a stream that says these bytes."""
        size = -(-len(said) // 16)
        stream = io.BytesIO(b"audio..." + bytes([size]) + said.ljust(size * 16, b"\0"))
        stream.headers = {"icy-metaint": "8"}
        with mock.patch.object(np.urllib.request, "urlopen", return_value=stream):
            return np.read_icy("https://example.org/stream")

    def test_a_stream_in_utf_8_or_in_the_older_spelling(self):
        name = "Bj\u00f6rk - J\u00f3ga"
        for coded in ("utf-8", "latin-1", "cp1252"):
            self.assertEqual(self.read(b"StreamTitle='" + name.encode(coded) + b"';StreamUrl='x=1';"), (name, "x=1"), coded)
        self.assertEqual(self.read(b"StreamTitle='There\x92s No Place \x81';")[0], "There\u2019s No Place \ufffd")
        # A title cut short in the middle of a letter loses that letter alone; one that ends in an old one keeps it.
        self.assertEqual(self.read(b"StreamTitle='" + name.encode()[:-3] + b"';")[0], "Bj\u00f6rk - J")
        self.assertEqual(self.read(b"StreamTitle='Caf\xe9';")[0], "Caf\u00e9")
        # One field in the older spelling does not spoil the other.
        self.assertEqual(self.read("StreamTitle='J\u00f3ga';".encode() + b"StreamUrl='\xf3';"), ("J\u00f3ga", "\u00f3"))

    def test_an_advert_marker_is_not_a_song(self):
        self.assertEqual(np.parse_icy("Advert - Advert"), {})
        self.assertEqual(np.parse_icy("ADVERT"), {})

    def test_a_song_with_the_word_in_it_is_still_a_song(self):
        self.assertEqual(np.parse_icy("Sam Cooke - Advert")["title"], "Advert")
        self.assertEqual(np.parse_icy("Advert Band - Advert Song")["title"], "Advert Song")

    def test_the_current_s_mount(self):
        self.assertEqual(np.parse_current_stream("Hands Tied-Emma Ogier"), {"title": "Hands Tied", "artist": "Emma Ogier"})
        self.assertEqual(np.parse_current_stream("Anti-Hero-Taylor Swift"), {"title": "Anti-Hero-Taylor Swift"})
        self.assertEqual(np.parse_current_stream("Song - Remastered 2011-Some Artist"),
                         {"title": "Song - Remastered 2011-Some Artist"})
        self.assertEqual(np.parse_current_stream("Song - Some Artist"), {"title": "Song", "artist": "Some Artist"})
        self.assertEqual(np.parse_current_stream("The Current-"), {})
        self.assertEqual(np.parse_current_stream("Advert - Advert"), {})
        self.assertEqual(np.parse_current_stream(""), {})

    def test_social_media_names_are_not_a_song(self):
        """The first is what The Drop's stream said at 10:06 on 25 Dec 2026; the rest are made up."""
        for text, expected in (
                ("@THEDROP303-@SugaBearOnAir", {}),
                ("@THEDROP303 - @SugaBearOnAir ", {}),
                ("@-Autosmile", {"title": "@", "artist": "Autosmile"}),
                ("@Me-Some Artist", {"title": "@Me", "artist": "Some Artist"}),
                ("Some Song-@someband", {"title": "Some Song", "artist": "@someband"}),
                ("@ Home-@ The Drive In", {"title": "@ Home", "artist": "@ The Drive In"})):
            self.assertEqual(np.parse_icy(text, "title-hyphen-artist"), expected, text)

    def test_the_drop_s_stream(self):
        """What it said between 16:52 and 17:52 on 24 Dec 2026, but for the last four, which are made up."""
        for text, expected in (
                ("THE DROP-", {}),
                ("The Afternoon Reverie With Mang-Yee-Mang-Yee Reverie", {"show": "The Afternoon Reverie With Mang-Yee"}),
                ("You're Mine-Cordae/Anderson .Paak", {"title": "You're Mine", "artist": "Cordae/Anderson .Paak"}),
                ("Honeybutter-Isaiah Falls ft. Mahalia", {"title": "Honeybutter", "artist": "Isaiah Falls ft. Mahalia"}),
                ("The Vibe With Indigo Jones-Indigo Jones", {"show": "The Vibe With Indigo Jones"}),
                ("The Saturday Drop With Mang-Yee-Mang-Yee Reverie", {"show": "The Saturday Drop With Mang-Yee"}),
                ("Being With You-You Me At Six", {"title": "Being With You", "artist": "You Me At Six"}),
                ("Dancing With Myself-Billy Idol", {"title": "Dancing With Myself", "artist": "Billy Idol"})):
            self.assertEqual(np.parse_icy(text, "title-hyphen-artist"), expected, text)

    def test_the_drop_s_shows_told_by_their_host(self):
        """The first two are what it said on 25 Dec 2026; the rest are made up."""
        for text, expected in (
                ("Radiant Soul Express-DJ Bella Scratch", {"show": "Radiant Soul Express with DJ Bella Scratch"}),
                ("Off The Rails-DJ Bella Scratch", {"show": "Off The Rails with DJ Bella Scratch"}),
                ("Late Hours-Mang-Yee Reverie", {"show": "Late Hours with Mang-Yee Reverie"}),
                ("Some Song-DJ Bella Scratch ft. Somebody", {"title": "Some Song", "artist": "DJ Bella Scratch ft. Somebody"}),
                ("Some Song-Jones", {"title": "Some Song", "artist": "Jones"})):
            self.assertEqual(np.parse_icy(text, "title-hyphen-artist"), expected, text)

    def test_a_show_told_by_its_episode_s_number(self):
        """The first is what The Drop's stream said at 09:18 Eastern on 26 Dec 2026; the rest are made up."""
        for text, expected in (
                ("Lake Knight Radio EPISODE 10-Denver DJ School", {"show": "Lake Knight Radio EPISODE 10 with Denver DJ School"}),
                ("The Late Show, Episode #3 - Somebody New", {"show": "The Late Show, Episode #3 with Somebody New"}),
                ("Episode 1-Some Artist", {"title": "Episode 1", "artist": "Some Artist"}),
                ("Radio Radio-Elvis Costello", {"title": "Radio Radio", "artist": "Elvis Costello"}),
                ("Video Killed the Radio Star-The Buggles", {"title": "Video Killed the Radio Star", "artist": "The Buggles"}),
                ("Radio Episode 2 (Reprise)-Some Artist", {"title": "Radio Episode 2 (Reprise)", "artist": "Some Artist"})):
            self.assertEqual(np.parse_current_stream(text), expected, text)

    def test_a_line_by_a_show_s_host_is_that_show(self):
        """The first is what The Drop's stream said between songs on 26 Dec 2026 (#481); the rest are made up."""
        drop, show = named("The Drop 104.7"), "Super Sonido with La Molly"
        with mock.patch.object(np, "http_json", side_effect=AssertionError("looked up")):
            for text in ("Super Soni*Dos-La Molly", "Another Name- LA MOLLY ", "Super-Sonidos-La Molly"):
                self.assertEqual(np._stream_line(drop, text), {"show": show}, text)
            for st, text, title, artist in (
                    (drop, "Some Song-La Molly & Friends", "Some Song", "La Molly & Friends"),
                    (drop, "La Molly-Somebody New", "La Molly", "Somebody New"),
                    (named("The Current"), "Super Soni*Dos-La Molly", "Super Soni*Dos", "La Molly")):
                self.assertEqual(np._stream_line(st, text), {"title": title, "artist": artist}, text)
            self.assertEqual(np.parse_stream_song(drop, "Super Soni*Dos-La Molly"), {})
            with mock.patch.object(np, "read_icy", return_value=("Super Soni*Dos-La Molly", "picture=https://example.org/a.jpg")):
                self.assertEqual(np.ask_feed(drop), {"title": show, "album": "Between songs", "kind": np.PROGRAMME})

    def test_a_stream_s_picture_goes_with_a_song_alone(self):
        st = Station(1, "X", "City", "tag", "q", "https://example.org/x", "icy",
                     traits={"stream_text_order": "title-hyphen-artist", "art_first": "lookup"})
        picture = "https://example.org/m/a.jpg"
        for text, beside, art in (
                ("Daylight-John Legend", f"picture={picture}", picture),
                ("Daylight-John Legend", f"isrc=X&picture={picture}&label=Y", picture),
                ("Daylight-John Legend", "", None),
                ("Daylight-John Legend", "picture=", None),
                ("Daylight-John Legend", "picture=http://example.org/m/a.jpg", None),
                ("Radiant Soul Express-DJ Bella Scratch", f"picture={picture}", None),
                ("THE DROP-", f"picture={picture}", None)):
            with mock.patch.object(np, "read_icy", return_value=(text, beside)):
                self.assertEqual(np.fetch_icy(st).get("art"), art, (text, beside))
        unchecked = Station(1, "X", "City", "tag", "q", "https://example.org/x", "icy")
        with mock.patch.object(np, "read_icy", return_value=("John Legend - Daylight", f"picture={picture}")):
            self.assertEqual(np.fetch_icy(unchecked), {"artist": "John Legend", "title": "Daylight"})

    def test_the_drop_s_overnight_show(self):
        """The first is what it said at 07:37 on 25 Dec 2026; the rest are made up."""
        name = "Urban Alternative Overnights"
        blurb = ("Get ready to dive into the urban alternative scene with our music block, Urban Alternative Overnights. "
                 "Stay up all night with us and enjoy those chill midnight vibes until the sun comes up.")
        many = ("Metro Boomin, Future, Don Toliver, Travis Scott, 21 Savage, Young Thug, Gunna, Swae Lee, "
                "Lil Uzi Vert, NAV and The Weeknd")
        for text, expected in (
                (f"{name}-{blurb}", {"show": name}),
                (f"{name}-{blurb.replace('midnight', 'late-night')}", {"show": name}),
                (f"Hip-Hop Nights-{blurb.replace(name, 'Hip-Hop Nights')}", {"show": "Hip-Hop Nights"}),
                (f"Too Many Nights-{many}", {"title": "Too Many Nights", "artist": many}),
                (f"Future-{many}", {"title": "Future", "artist": many}),
                (f"Don To-{many}", {"title": "Don To", "artist": many}),
                ("Bad Company-Bad Company", {"title": "Bad Company", "artist": "Bad Company"})):
            self.assertEqual(np.parse_icy(text, "title-hyphen-artist"), expected, text)

    def test_empty_and_undelimited(self):
        self.assertEqual(np.parse_icy(""), {})
        self.assertEqual(np.parse_icy("Morning Jazz"), {"title": "Morning Jazz"})

    def test_read_icy_title_handles_premature_eof(self):
        class ShortStream:
            headers = {"icy-metaint": "16"}
            def read(self, n):
                return b""
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        with mock.patch.object(np.urllib.request, "urlopen", return_value=ShortStream()):
            self.assertEqual(np.read_icy_title("https://example.org/stream"), "")


class HyphenatedLineTests(unittest.TestCase):
    """A title or artist with a hyphen of its own (#463)."""

    def setUp(self):
        np._CUTS.clear()

    @staticmethod
    def apple(*songs):
        """A search that knows these (title, artist) pairs and answers any question with all of them."""
        return mock.patch.object(np, "http_json", return_value={"results": [{"trackName": t, "artistName": a} for t, a in songs]})

    def test_cut_where_apple_knows_the_song(self):
        """The first is what The Drop's stream said at 09:34 Eastern on 26 Dec 2026, and Apple's answer to it."""
        for text, result, title, artist in (
                ("You-Lucy Pearl/Q-Tip/Snoop Dogg", ("You (feat. Snoop Dogg & Q-TIp)", "Lucy Pearl"),
                 "You", "Lucy Pearl/Q-Tip/Snoop Dogg"),
                ("Anti-Hero-Taylor Swift", ("Anti-Hero", "Taylor Swift"), "Anti-Hero", "Taylor Swift"),
                ("So Sick-Ne-Yo", ("So Sick", "Ne-Yo"), "So Sick", "Ne-Yo"),
                ("Big Pimpin'-Jay-Z", ("Big Pimpin' (feat. UGK)", "JAŸ-Z"), "Big Pimpin'", "Jay-Z"),
                ("Song - Live-Ne-Yo", ("Song", "Ne-Yo"), "Song - Live", "Ne-Yo"),
                ("Take On Me-A-Ha", ("Take On Me", "a-ha"), "Take On Me", "A-Ha"),
                ("Falsetto-The-Dream", ("Falsetto", "The-Dream"), "Falsetto", "The-Dream"),
                ("Rock and Roll-Jay-Z", ("Rock & Roll", "Jay-Z"), "Rock and Roll", "Jay-Z")):
            with self.apple(result):
                self.assertEqual(np.cut_where_known({"title": text}), {"title": title, "artist": artist}, text)

    def test_the_line_stays_whole_where_apple_knows_neither(self):
        with self.apple(("Another Song", "Somebody")):
            self.assertEqual(np.cut_where_known({"title": "One-Two-Three"}), {"title": "One-Two-Three"})

    def test_a_line_is_asked_about_once(self):
        with self.apple(("Anti-Hero", "Taylor Swift")) as asked:
            for _ in range(3):
                np.cut_where_known({"title": "Anti-Hero-Taylor Swift"})
            for _ in range(3):
                np.cut_where_known({"title": "No-Such-Song"})
        self.assertEqual(asked.call_count, 1 + 2)       # one answered at the first cut, one that both cuts miss

    def test_an_unreachable_catalogue_is_asked_again(self):
        with mock.patch.object(np, "http_json", side_effect=OSError("no")):
            self.assertEqual(np.cut_where_known({"title": "So Sick-Ne-Yo"}), {"title": "So Sick-Ne-Yo"})
        with self.apple(("So Sick", "Ne-Yo")):
            self.assertEqual(np.cut_where_known({"title": "So Sick-Ne-Yo"}), {"title": "So Sick", "artist": "Ne-Yo"})

    def test_nothing_else_is_looked_up(self):
        with mock.patch.object(np, "http_json", side_effect=AssertionError("looked up")):
            for info in ({"title": "Morning Jazz"}, {"title": "Hands Tied-"}, {"show": "Urban-Alternative-Overnights"},
                         {"title": "Twenty-One", "artist": "Some-Body-Else"}, {"note": "Station break"}, {},
                         {"title": "a-b-c-d-e-f"}, {"title": "https://a-b-c.example.org"}):
                self.assertEqual(np.cut_where_known(info), info)
            for text in ("Hands Tied-Emma Ogier", "THE DROP-", "Radiant Soul Express-DJ Bella Scratch",
                         "The Afternoon Reverie With Mang-Yee-Mang-Yee Reverie"):
                np._stream_line(named("The Drop 104.7"), text)

    def test_both_streams_read_this_way_get_it(self):
        with self.apple(("Anti-Hero", "Taylor Swift")):
            song = {"title": "Anti-Hero", "artist": "Taylor Swift"}
            self.assertEqual(np.parse_stream_song(named("The Current"), "Anti-Hero-Taylor Swift"), song)
            with mock.patch.object(np, "read_icy", return_value=("Anti-Hero-Taylor Swift", "picture=https://example.org/a.jpg")):
                self.assertEqual(np.fetch_icy(named("The Drop 104.7")), {**song, "art": "https://example.org/a.jpg"})


class SongByArtistTests(unittest.TestCase):
    """What WFMU and WKCR put in their streams, as seen on 23 Dec 2026."""

    def parse(self, text):
        return np.parse_icy(text, "title-by-artist")

    def test_wfmu(self):
        self.assertEqual(self.parse('"Merry Christmas Mr. Lawrence" by Ryuichi Sakamoto on Buried In The Backseat on WFMU'),
                         {"title": "Merry Christmas Mr. Lawrence", "artist": "Ryuichi Sakamoto", "show": "Buried In The Backseat"})

    def test_wkcr(self):
        self.assertEqual(self.parse("Duérmete Niño Bonito by Gabriele Tranchina on Sin Fronteras"),
                         {"title": "Duérmete Niño Bonito", "artist": "Gabriele Tranchina", "show": "Sin Fronteras"})

    def test_the_joining_words_inside_a_song(self):
        self.assertEqual(self.parse("Stand by Me by Ben E. King on Night Train"),
                         {"title": "Stand by Me", "artist": "Ben E. King", "show": "Night Train"})
        self.assertEqual(self.parse('"Stay on It" by Julius Eastman on Put The Needle On The Record on WFMU'),
                         {"title": "Stay on It", "artist": "Julius Eastman", "show": "Put The Needle On The Record"})
        self.assertEqual(self.parse("Blues - Part 2 by Someone on Out to Lunch")["title"], "Blues - Part 2")

    def test_a_dj_talking_over_a_record_is_not_a_song(self):
        self.assertEqual(self.parse('Your DJ speaks over "Mercy, Mercy, Mercy" by Willie Mitchell on Buried In The Backseat on WFMU'),
                         {"show": "Buried In The Backseat"})
        self.assertEqual(self.parse('Quartet "Fate" by Someone on Early Music')["title"], 'Quartet "Fate"')     # WKCR quotes nothing

    def test_a_show_with_no_song_is_never_a_song(self):
        self.assertEqual(self.parse("Someone talking on Sin Fronteras"), {"show": "Sin Fronteras"})
        for text in ("WKCR 89.9 FM", "", '"" by  on Show', "Advert - Advert"):
            self.assertNotIn("title", self.parse(text), text)


class ComposerWorkTests(unittest.TestCase):
    """What WFMT puts in its stream, as seen on 23 Dec 2026."""

    def parse(self, text):
        return np.parse_icy(text, "composer-work")

    def test_a_piece(self):
        self.assertEqual(self.parse("Nigel Hess - A Christmas Overture - Royal Phil Orch/John Rutter - A Christmas Festival - Collegium"),
                         {"artist": "Nigel Hess", "title": "A Christmas Overture", "album": "Royal Phil Orch/John Rutter"})

    def test_a_work_with_a_dash_in_its_name(self):
        self.assertEqual(self.parse("Composer - Sonata No. 1 - Allegro - Player, p - Album - Label")["title"], "Sonata No. 1 - Allegro")

    def test_a_dash_in_the_album_or_the_label(self):
        """The first came to the card with its performers in the title, 24 Dec 2026; what its label was is not known."""
        for text, title, by in (
                ("Dietrich Buxtehude - In dulci jubilo - Netherlands Bach Society Cho & Orch/Jos van Veldhoven - Angels & Shepherds"
                 " - A Christmas - Label", "In dulci jubilo", "Netherlands Bach Society Cho & Orch/Jos van Veldhoven"),
                ("John Williams - Air and Simple Gifts - Anthony McGill, cl; Yo-Yo Ma, vc - The Music - of America - Sony",
                 "Air and Simple Gifts", "Anthony McGill, cl; Yo-Yo Ma, vc"),
                ("Bartok - Concerto for Orchestra - Finale - Chicago Sym Orch/Solti - Album - Label",
                 "Concerto for Orchestra - Finale", "Chicago Sym Orch/Solti")):
            info = self.parse(text)
            self.assertEqual((info["title"], info["album"]), (title, by))

    def test_a_programme_is_not_a_piece(self):
        for text in (" - Live from London -  -  - ", "- Live from London -  -  -"):       # as sent, and with the ends cut
            self.assertEqual(self.parse(text), {"show": "Live from London"})

    def test_anything_shorter_is_not_a_piece(self):
        for text in ("WFMT - Chicago", "WFMT", "Exploring Music - with Bill McGlaughlin - Hour 1", ""):
            self.assertEqual(self.parse(text), {}, text)


class OpeningAdvertTests(unittest.TestCase):
    """A stream that plays each new listener an advert, and names its songs only after it (WNXP)."""
    ADVERT = b"StreamTitle='';StreamUrl='';adw_ad='true';durationMilliseconds='13931';"

    def setUp(self):
        self.now = 1000.0
        clock = mock.Mock(monotonic=lambda: self.now, time=lambda: self.now)
        for name, value in (("time", clock), ("_spent", {}), ("_resting", {}), ("_store", None)):
            patcher = mock.patch.object(np.guest, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_one_advert_in_half_an_hour_is_sat_through_and_no_more(self):
        self.assertEqual(np.ADVERT_EVERY, 1800)
        song = b"StreamTitle='A - B';"
        self.assertEqual(self.read(self.ADVERT, song, sit_through=True), "A - B")
        self.assertEqual(self.read(song, sit_through=True), "A - B")               # no advert: read as ever
        with self.assertRaises(np.AdvertAgain):
            self.read(self.ADVERT, song, sit_through=True)
        self.now += np.ADVERT_EVERY - 1
        with mock.patch.object(np.urllib.request, "urlopen", side_effect=AssertionError("it connected")), \
                self.assertRaises(np.AdvertAgain):
            np.read_icy_title("https://example.org/stream", sit_through=True)
        self.now += 1
        self.assertEqual(self.read(self.ADVERT, song, sit_through=True), "A - B")

    def read(self, *blocks, **more):
        body = b""
        for said in blocks:
            size = -(-len(said) // 16)
            body += b"audio..." + bytes([size]) + said.ljust(size * 16, b"\0")
        stream = io.BytesIO(body)
        stream.headers = {"icy-metaint": "8"}
        with mock.patch.object(np.urllib.request, "urlopen", return_value=stream) as opened:
            found = np.read_icy("https://example.org/stream", **more)[0]
        self.assertEqual(opened.call_args[0][0].get_header("User-agent"), np.USER_AGENT)    # it says who it is
        return found

    def test_the_advert_is_sat_through(self):
        self.assertEqual(self.read(self.ADVERT, b"", b"", b"StreamTitle='A - B';", sit_through=True), "A - B")
        self.assertEqual(self.read(self.ADVERT, b"StreamTitle='A - B';"), "")

    def test_a_look_reads_on_past_a_line_that_names_no_song(self):
        """The Drop, 31 Dec 2026: what it is told first is 14 seconds old, and the next song came half a second later."""
        show, song = b"StreamTitle='Radiant Soul Express-DJ Bella Scratch';", b"StreamTitle='PEYOTE-Ambr\xc3\xa9';"
        no_song = lambda text: "Radiant" in text
        self.assertEqual(self.read(show, b"", b"", song, no_song=no_song), "PEYOTE-Ambr\u00e9")
        self.assertEqual(self.read(show, b"", song), "Radiant Soul Express-DJ Bella Scratch")
        self.assertEqual(self.read(song, b"", show, no_song=no_song), "PEYOTE-Ambr\u00e9")
        self.assertEqual(self.read(show, show, b"", no_song=no_song), "Radiant Soul Express-DJ Bella Scratch")

    def test_it_reads_on_for_so_long_and_a_fault_there_costs_nothing(self):
        show, song = b"StreamTitle='Show';", b"StreamTitle='A - B';"
        with mock.patch.object(np, "READ_ON", -1):
            self.assertEqual(self.read(show, song, no_song=lambda text: text == "Show"), "Show")
        block = lambda said: bytes([2]) + said.ljust(32, b"\0")
        for fault in (TimeoutError(), np.http.client.IncompleteRead(b"")):
            r = mock.Mock(read=mock.Mock(side_effect=[b"audio...", block(show)[:1], block(show)[1:], fault]))
            r.headers = {"icy-metaint": "8"}
            with mock.patch.object(np.urllib.request, "urlopen") as opened:
                opened.return_value.__enter__.return_value = r
                self.assertEqual(np.read_icy("https://example.org/x", no_song=lambda text: text == "Show"), ("Show", ""))

    def test_a_server_that_stalls_is_not_waited_for(self):
        """On a real connection: it says the show, and then nothing more while it stays open."""
        said = b"audio..." + bytes([1]) + b"StreamTitle='A';"
        over = threading.Event()
        with socket.create_server(("127.0.0.1", 0)) as server:
            def serve():
                with server.accept()[0] as line:
                    line.recv(4096)
                    line.sendall(b"HTTP/1.0 200 OK\r\nicy-metaint: 8\r\n\r\n" + said)
                    over.wait(10)
            threading.Thread(target=serve, daemon=True).start()
            began = time.monotonic()
            with mock.patch.object(np, "READ_ON", 0.2):
                found = np.read_icy(f"http://127.0.0.1:{server.getsockname()[1]}/", timeout=5, no_song=lambda text: text == "A")
            took = time.monotonic() - began
            over.set()
        self.assertEqual(found, ("A", ""))
        self.assertLess(took, 3)

    def test_only_where_the_first_title_is_old_and_the_song_says_so(self):
        for name, far in (("The Drop", True), ("WFMT", True), ("WFMU", False), ("WKCR", False), ("WNCU", False), ("WNXP", False)):
            with mock.patch.object(np, "read_icy", return_value=("", "")) as read:
                np.fetch_icy(named(name))
            self.assertEqual(bool(read.call_args.kwargs.get("no_song")), far, name)

        def read_on(url, timeout=6, sit_through=False, no_song=None):
            self.assertTrue(no_song("Radiant Soul Express-DJ Bella Scratch") and not no_song("PEYOTE-Ambre"))
            return "PEYOTE-Ambre", ""
        with mock.patch.object(np, "read_icy", read_on):
            self.assertTrue(np.ask_feed(named("The Drop"))["just_in"])
        with mock.patch.object(np, "read_icy", return_value=("PEYOTE-Ambre", "")):
            self.assertNotIn("just_in", np.ask_feed(named("The Drop")))

    def test_an_advert_without_end_is_a_failed_look(self):
        with mock.patch.object(np, "ADVERT_PATIENCE", -1), self.assertRaises(TimeoutError):
            self.read(self.ADVERT, self.ADVERT, sit_through=True)


class SpinitronAddressTests(unittest.TestCase):
    def test_the_page_is_asked_for_where_it_is(self):
        st = Station(1, "X", "City", "tag", "q", "https://example.org/x", "spinitron", "KALX",
                     traits={"feed_zone": "America/Los_Angeles"})
        with mock.patch.object(np, "http_get", return_value="") as got, \
                mock.patch.object(np.guest, "_asked", {}), mock.patch.object(np.guest, "_refused", {}):
            np.fetch_spinitron(st)
        self.assertEqual(got.call_args[0][0], "https://spinitron.com/KALX/")      # without it, a 301


class KalxTests(unittest.TestCase):
    """What KALX's front page asks for (30 Dec 2026), with made-up names."""

    PIECE = """
        <div class="on-the-air">
        <span class="small-14">On the Air:</span> <span class="small-15 artist bold">DJ Someone\t\t</span>
        </div>
        <div class="title">
            <div class="img-box"><img width="100" src="https://example.org/cover.jpg"\\></div>
            <span class="small-15 artist bold">The B&amp;Bs\t\t</span>
            <p class="song small-14 bold">A  Song\t\t</p>
            <p class="release small-13">from From Here\t\t</p>
        </div>
    """

    def test_the_song_and_its_cover_but_not_the_dj(self):
        self.assertEqual(np.parse_kalx(self.PIECE), {"title": "A Song", "artist": "The B&Bs", "album": "From Here",
                                                     "art": "https://example.org/cover.jpg"})

    def test_a_song_with_no_release_or_cover_is_still_a_song(self):
        bare = self.PIECE.replace("from From Here", "from").replace("https://example.org/cover.jpg", "")
        self.assertEqual(np.parse_kalx(bare), {"title": "A Song", "artist": "The B&Bs", "album": ""})

    def test_no_song_or_a_changed_page_gives_nothing(self):
        for page in ("", "<html>Down for maintenance</html>", self.PIECE.replace("A  Song", ""),
                     self.PIECE.replace("The B&amp;Bs", ""), self.PIECE.replace('class="title"', 'class="now"'),
                     self.PIECE.split('<div class="title">')[0]):
            self.assertEqual(np.parse_kalx(page), {}, page)

    def test_a_page_that_is_not_the_piece_at_all_is_a_failed_feed(self):
        st = Station(1, "X", "City", "tag", "q", "https://example.org/x", "kalx")
        with mock.patch.object(np.guest, "_asked", {}), mock.patch.object(np.guest, "_refused", {}):
            for page in ("", "<html>Checking your browser</html>"):
                with mock.patch.object(np, "http_get", return_value=page), self.assertRaises(ValueError):
                    np.fetch_kalx(st)
            no_song = self.PIECE.split('<div class="title">')[0]     # the piece still, with nothing to name
            with mock.patch.object(np, "http_get", return_value=no_song):
                self.assertEqual(np.fetch_kalx(st), {})

    def test_it_is_asked_at_the_stations_own_site(self):
        st = Station(1, "X", "City", "tag", "q", "https://example.org/x", "kalx")
        with mock.patch.object(np, "http_get", return_value=self.PIECE) as got, \
                mock.patch.object(np.guest, "_asked", {}), mock.patch.object(np.guest, "_refused", {}):
            self.assertEqual(np.fetch_kalx(st)["title"], "A Song")
        self.assertEqual(got.call_args[0][0],
                         "https://www.kalx.berkeley.edu/wp-content/plugins/kalx-spinitron/now-playing.php")


class SpinitronTests(unittest.TestCase):
    """The parts of https://spinitron.com/<CALL> that are read, as they were on 23 Dec 2026."""
    AT = datetime(2026, 12, 23, 18, 50, tzinfo=timezone.utc).timestamp()        # 10:50 AM in Los Angeles
    SPIN = ('<tr id="sp-1" class="spin-item" data-spin="{&quot;i&quot;:&quot;X&quot;,&quot;a&quot;:&quot;Malone &amp;amp; Barnes&quot;,'
            '&quot;s&quot;:&quot;Butterfly&quot;,&quot;r&quot;:&quot;This Is Your Life&quot;}" data-key="1">'
            '<td class="spin-time"><a href="/KXLU/pl/1/x?sp=1">10:42 AM</a></td><td class="spin-art">\n'
            '<div class="spin-art-container"><img src="https://is1-ssl.mzstatic.com/a/225x225bb.jpg" alt=""></div></td></tr>')
    HEAD = ('<div class="playlist-block onair">\n<h4>On air</h4>\n<h3 class="show-title">\n<a href="/KXLU/pl/1/x">DJ Hana</a> </h3>'
            '<p class="timeslot">Dec 23, 2026 10:00 AM&nbsp;–&nbsp;12:00 PM</p>'
            '<p class="dj-name">\n With <a href="/KXLU/dj/1/x">thx 4 everything</a> </p>')

    def parse(self, page, at=AT):
        return np.parse_spinitron(page, "America/Los_Angeles", at)

    def test_the_newest_song(self):
        older = self.SPIN.replace("Butterfly", "Older").replace("10:42", "10:38")
        page = self.HEAD + self.SPIN.replace("&amp;amp;", "&amp;") + older + "</div>"
        self.assertEqual(self.parse(page), {
            "title": "Butterfly", "artist": "Malone & Barnes", "album": "This Is Your Life", "show": "DJ Hana with thx 4 everything",
            "art": "https://is1-ssl.mzstatic.com/a/225x225bb.jpg", "started": utc(2026, 12, 23, 18, 42)})

    def test_a_time_before_midnight_read_after_it_is_yesterdays(self):
        page = self.HEAD + self.SPIN.replace("10:42 AM", "11:58 PM")
        self.assertEqual(self.parse(page, utc(2026, 12, 24, 8, 1))["started"], utc(2026, 12, 24, 7, 58))

    def test_a_show_with_no_songs_yet(self):
        self.assertEqual(self.parse(self.HEAD), {"show": "DJ Hana with thx 4 everything"})

    def test_songs_of_an_earlier_show_are_not_on_air(self):
        earlier = '<div class="playlist-block"><h4>Earlier</h4>' + self.SPIN
        self.assertEqual(self.parse(self.HEAD + earlier), {"show": "DJ Hana with thx 4 everything"})
        self.assertEqual(self.parse(earlier), {})

    def test_no_picture_is_no_art(self):
        page = self.HEAD + self.SPIN.replace("https://is1-ssl.mzstatic.com/a/", "https://spinitron.com/static/pictures/placeholders/")
        self.assertNotIn("art", self.parse(page))

    def test_a_changed_page_gives_nothing_and_never_raises(self):
        for page in ("", "<html>Just a moment...</html>", self.HEAD.replace("onair", "on-air") + self.SPIN):
            self.assertEqual(self.parse(page), {}, page)
        for spin in ("{", "[]", "null", "{&quot;s&quot;:3}", "{&quot;s&quot;:&quot;Only a title&quot;}"):
            page = self.HEAD + f'<tr data-spin="{spin}"><td class="spin-time">nonsense</td></tr>'
            self.assertNotIn("title", self.parse(page), spin)
        self.assertNotIn("started", self.parse(self.HEAD + self.SPIN.replace("10:42 AM", "25:99 XM")))


class WxycTests(unittest.TestCase):
    SONG = {"entry_type": "track", "add_time": "2026-12-23T18:49:53.113Z", "artist_name": "Tony Allen", "track_title": "Cruising",
            "album_title": "The Source", "artwork_url": "https://i.discogs.com/x.jpeg"}
    ON = {"dj_name": "DJ Moo", "show_id": 1, "show_name": None, "specialty": None}

    def test_a_song(self):
        self.assertEqual(np.parse_wxyc({"entries": [self.SONG], "on_air": self.ON}), {
            "title": "Cruising", "artist": "Tony Allen", "album": "The Source", "show": "Freeform with DJ Moo",
            "art": "https://i.discogs.com/x.jpeg", "started": utc(2026, 12, 23, 18, 49, 53)})

    def test_every_other_kind_of_entry_gives_only_the_show(self):
        for kind in ("talkset", "breakpoint", "show_start", "show_end", "something new"):
            entry = {"entry_type": kind, "message": "Talkset", "add_time": "2026-12-23T18:35:57.263Z"}
            self.assertEqual(np.parse_wxyc({"entries": [entry], "on_air": {**self.ON, "show_name": "Backyard BBQ"}}),
                             {"show": "Backyard BBQ with DJ Moo"}, kind)

    def test_odd_answers_give_no_song_and_never_raise(self):
        for odd in (None, [], {}, {"entries": None, "on_air": 3}, {"entries": [4]}, {"entries": [{**self.SONG, "track_title": None}]}):
            self.assertFalse(np.parse_wxyc(odd).get("title"), odd)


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

    def test_a_host_the_show_already_names_is_not_said_twice(self):
        song = {**self.MUSIC, "onNow": {"programName": "The Dave Koz Radio Show", "hosts": ["Dave Koz"]}}
        self.assertEqual(np.parse_cadence_song(song)["show"], "The Dave Koz Radio Show")
        self.assertIsNone(np.parse_cadence_program(song)["artist"])

    def test_odd_hosts_give_no_host(self):
        for odd in ("Pat", [None, 3], 7, {}):
            song = {**self.MUSIC, "onNow": {"programName": "Favorite Things", "hosts": odd}}
            self.assertEqual(np.parse_cadence_song(song)["show"], "Favorite Things", odd)

    def test_program_for_talk_station(self):
        self.assertEqual(np.parse_cadence_program(self.TALK),
                         {"title": "1A", "artist": None, "kind": "programme"})

    def test_nothing_scheduled(self):
        self.assertEqual(np.parse_cadence_program({}), {})

    def test_program_leaves_what_is_next_to_the_guide(self):
        # "Until 12:00 PM, then Due South" used to be written here in the station's own clock.
        # The programme guide says it now, in the phone's time.
        data = {"onNow": {"programName": "1A", "endTime": "12:00 PM"}, "upNext": {"programName": "Due South"}}
        self.assertNotIn("show", np.parse_cadence_program(data))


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

    WWOZ = {"id": 469643857, "start": "2026-12-21T22:05:23-0600", "end": "2026-12-21T22:08:23-0600", "duration": 180,
            "artist": "Otis Redding", "release": "HOLLYWOOD 45", "song": "Merry Christmas baby"}

    def test_wwoz_song_and_timing(self):
        self.assertEqual(np.parse_wwoz(self.WWOZ), {"title": "Merry Christmas baby", "artist": "Otis Redding",
                                                    "album": "HOLLYWOOD 45", "started": 1797912323, "duration": 180})

    def test_wwoz_is_asked_at_a_new_address_each_minute(self):
        # Its site hands out one stored answer per address for 30 minutes (seen 21 Dec 2026).
        st = Station(8, "WWOZ 90.7", "New Orleans", "Jazz", "128k MP3", "https://example.org/wwoz", "wwoz")
        asked = []
        for now in (1797912000, 1797912059, 1797912060):
            with mock.patch.object(np.time, "time", return_value=now), \
                    mock.patch.object(np, "http_json", side_effect=lambda url: asked.append(url) or self.WWOZ):
                self.assertEqual(np.fetch_wwoz(st)["title"], "Merry Christmas baby")
        self.assertEqual(asked[0], asked[1])        # within a minute the site may answer from its own copy
        self.assertNotEqual(asked[1], asked[2])

    def test_wxpn_talk_segment_is_not_a_song(self):
        # As the playlist had it on 18 Dec 2026, during a World Cafe interview.
        rows = [{"artist": "|World Cafe|", "song": "Personal Records with Oobah Butler 12-18-2026 Hour 2, Part 3",
                 "album": "Host: Raina Douris", "timeslice": "2026-12-18 15:06:19"}]
        info = np.parse_wxpn(rows)
        self.assertEqual(info["kind"], "programme")
        self.assertEqual(info["artist"], "World Cafe")
        self.assertNotIn("kind", np.parse_wxpn([{"artist": "Michigander", "song": "Taxi"}]))

    def test_fetch_wxpn_raises_when_playlist_requests_fail(self):
        st = Station(5, "WXPN 88.5", "Philadelphia", "AAA", "128k MP3", "https://example.org/xpn", "wxpn")
        with mock.patch.object(np, "http_json", side_effect=OSError("down")):
            with self.assertRaises(OSError):
                np.fetch_wxpn(st)

    def test_fetch_wxpn_empty_playlist_names_nothing(self):
        # The show on air used to come from TuneIn here. It comes from the programme guide now.
        st = Station(5, "WXPN 88.5", "Philadelphia", "AAA", "128k MP3", "https://example.org/xpn", "wxpn")
        with mock.patch.object(np, "http_json", return_value=[]):
            self.assertEqual(np.fetch_wxpn(st), {})

    def test_securenetsystems_song_and_utc_timestamp(self):
        xml_text = (
            '<?xml version="1.0" encoding="UTF-8"?><playlist>'
            "<stationCallSign>KIMOHD2</stationCallSign><programType>PGM</programType>"
            "<title>With Or Without You</title><artist>U2</artist><album>The Joshua Tree</album>"
            "<cover>https://cdnrf.securenetsystems.net/file_radio/album_art/K/1/5/51KKURPO4dL.jpg</cover>"
            "<duration>0</duration><programStartTS>20 Dec 2026 19:59:12</programStartTS><adBlockPos></adBlockPos>"
            "</playlist>"
        )
        info = np.parse_securenetsystems(xml_text)
        self.assertEqual(info["title"], "With Or Without You")
        self.assertEqual(info["artist"], "U2")
        self.assertEqual(info["album"], "The Joshua Tree")
        self.assertEqual(info["art"], "https://cdnrf.securenetsystems.net/file_radio/album_art/K/1/5/51KKURPO4dL.jpg")
        self.assertEqual(info["started"], utc(2026, 12, 20, 19, 59, 12))
        self.assertNotIn("duration", info)     # 0 is omitted so song_length can fill in a rough length

    def test_securenetsystems_positive_duration_and_default_art_filtered(self):
        xml_text = (
            "<playlist><programType>PGM</programType><title>Time After Time</title><artist>Cyndi Lauper</artist>"
            "<cover>https://cdnrf.securenetsystems.net/file_radio/stations_large/KIMOHD2/v5/album-art-default.png</cover>"
            "<duration>246</duration><programStartTS>20 Dec 2026 19:59:12</programStartTS></playlist>"
        )
        info = np.parse_securenetsystems(xml_text)
        self.assertIsNone(info["art"])
        self.assertEqual(info["duration"], 246)

    def test_securenetsystems_commercial_break_and_bad_xml(self):
        for xml_text in (
            "<playlist><programType>ADV</programType><title>Sponsor</title></playlist>",
            "<playlist><programType>PRL</programType><title>Pre-roll</title></playlist>",
            "<playlist><programType>PGM</programType><adBlockPos>1</adBlockPos><title>Spot</title></playlist>",
        ):
            self.assertEqual(np.parse_securenetsystems(xml_text), {"note": "Commercial break"}, xml_text)
        zero_ad = "<playlist><programType>PGM</programType><adBlockPos>0</adBlockPos><title>Real Song</title><artist>Band</artist></playlist>"
        self.assertEqual(np.parse_securenetsystems(zero_ad)["title"], "Real Song")
        for empty in ("", "not xml", "<playlist><programType>PGM</programType><title></title></playlist>"):
            self.assertEqual(np.parse_securenetsystems(empty), {}, empty)

    def test_fetch_securenetsystems_builds_url_from_host_and_callsign(self):
        st = Station(13, "104.5 Dave FM", "Helena", "Hits / variety", "64k AAC",
                     "https://ice6.securenetsystems.net/KIMOHD2", "securenetsystems", "streamdb4web/KIMOHD2")
        xml_text = "<playlist><programType>PGM</programType><title>Song</title><artist>Band</artist></playlist>"
        with mock.patch.object(np, "http_get", return_value=xml_text) as get:
            info = np.fetch_securenetsystems(st)
        get.assert_called_once_with("https://streamdb4web.securenetsystems.net/player_status_update/KIMOHD2.xml")
        self.assertEqual(info["title"], "Song")


class ScrapedPageTests(unittest.TestCase):
    def test_current_reads_newest_play_from_escaped_json(self):
        page = ('junk 20:[\\"$\\",null,{\\"data\\":{\\"plays\\":[{\\"play_id\\":1,\\"song\\":{\\"song_id\\":7,'
                '\\"title\\":\\"Dog Leash\\",\\"art_url\\":\\"https://albumart.example/a.jpg\\",\\"artist\\":\\"Megasound\\",'
                '\\"album\\":null}},{\\"song\\":{\\"title\\":\\"Older\\",\\"art_url\\":null,\\"artist\\":\\"X\\",\\"album\\":\\"Y\\"}}]}}')
        self.assertEqual(np.parse_current(page),
                         {"title": "Dog Leash", "artist": "Megasound", "art": "https://albumart.example/a.jpg", "album": None})

    @staticmethod
    def current(*plays, key="plays"):
        """The data as The Current's page holds it: JSON inside a script's string, with & as \\u0026 (30 Dec 2026)."""
        inside = json.dumps({"data": {key: plays}}, separators=(",", ":"), ensure_ascii=False).replace("&", "\\u0026")
        return f"<script>self.__next_f.push([1,{json.dumps('20:' + inside, ensure_ascii=False)}])</script>".replace("\\\\u0026", "\\u0026")

    @staticmethod
    def play(title="Title", artist="Artist", album="Album", **more):
        return {"play_id": 1, "played_at": "2026-12-18T11:45:54.000-06:00",
                "song": {"song_id": 7, "title": title, "duration": "4:26", "art_url": None, "artist": artist, "album": album, **more}}

    def test_current_names_are_whole(self):
        for title, artist in (("Mrs. Robinson", "Simon & Garfunkel"), ('"Heroes"', "David Bowie"), ("Pancho & Lefty", "Willie Nelson"),
                              ("Last Christmas", 'Eli "Paperboy" Reed'), ("Back\\slash", "AC\\DC"), ("J\u00f3ga", "Bj\u00f6rk"),
                              ('12" & 7"', 'The "&" Band')):
            info = np.parse_current(self.current(self.play(title, artist, 'An "Album" & more')))
            self.assertEqual((info["title"], info["artist"], info["album"]), (title, artist, 'An "Album" & more'))
            self.assertEqual(info["duration"], 266)

    def test_current_reads_a_page_that_has_lost_a_key_at_once(self):
        for lost in ("album", "art_url", "artist", "title", "song"):
            play = self.play()
            play["song"].pop(lost, None)
            play.pop(lost, None)
            page, began = self.current(*[play] * 40), time.monotonic()
            info = np.parse_current(page)
            self.assertLess(time.monotonic() - began, 0.3, lost)
            self.assertEqual(info.get("title"), "Title" if lost in ("album", "art_url") else None, lost)
        began = time.monotonic()
        np.parse_current(self.current(*[play] * 5000))
        self.assertLess(time.monotonic() - began, 1)

    def test_current_with_anything_odd_in_it(self):
        song = lambda **more: self.play(**more)
        for page in (self.current(), self.current(None), self.current([]), self.current("x"), self.current({}), self.current({"song": None}),
                     self.current({"song": [1]}), self.current({"song": "x"}), self.current(song(title=None)), self.current(song(title=7)),
                     self.current(song(artist=["A"])),
                     # A talk as it stood there on 30 Dec 2026. The song before it is somebody else's.
                     self.current(song(title="Nil and Amber talk about artists to watch in 2027", artist=None, album=None), song()),
                     self.current(song(artist="")), self.current(song(), key="playlist"),
                     self.current(song())[:-60], '{"plays":[{', '{"plays":[{"song":' + "[" * 100_000, ""):
            self.assertEqual(np.parse_current(page), {}, page[:200])
        odd = self.play(album=3, art_url={"a": 1}, duration=[4])
        odd["played_at"] = {"when": 1}
        self.assertEqual(np.parse_current(self.current(odd)), {"title": "Title", "artist": "Artist", "art": None, "album": None})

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
        self.assertEqual(self._with_feed({"show": "Morning Mix", "title": None}), {"title": "Morning Mix", "album": "Between songs", "kind": "programme"})

    def test_song_is_not_marked_as_a_programme(self):
        self.assertEqual(self._with_feed({"title": "A", "artist": "B", "show": "Morning Mix"}),
                         {"title": "A", "artist": "B", "show": "Morning Mix"})

    def test_no_length_is_looked_up_for_a_talk_segment(self):
        with mock.patch.object(np, "song_length", side_effect=AssertionError("looked up")):
            info = self._with_feed({"title": "Interview", "artist": "World Cafe", "started": 1000, "kind": "programme"})
        self.assertNotIn("duration", info)

    def test_nothing_at_all(self):
        self.assertEqual(self._with_feed({}), {"note": "Nothing reported right now"})

    def test_empty_values_dropped(self):
        self.assertEqual(self._with_feed({"title": "A", "artist": "", "art": None}), {"title": "A"})

    def test_stream_delay_moves_the_song_start_later(self):
        np.FEEDS["_test"] = lambda st: {"title": "A", "started": 1000, "duration": 200}
        self.addCleanup(np.FEEDS.pop, "_test")
        late = Station(99, "T", "C", "tag", "q", "http://x", "_test", traits={"delay": 70})
        self.assertEqual(np.now_playing(late), {"title": "A", "started": 1070, "duration": 200})

    def test_delay_needs_a_start_time(self):
        np.FEEDS["_test"] = lambda st: {"title": "A"}
        self.addCleanup(np.FEEDS.pop, "_test")
        self.assertEqual(np.now_playing(Station(99, "T", "C", "tag", "q", "http://x", "_test", traits={"delay": 70})), {"title": "A"})


def utc(*parts):
    return datetime(*parts, tzinfo=timezone.utc).timestamp()


class TimingTests(unittest.TestCase):
    """Song start and length, which drive the progress pie. 17:45:54 UTC is 11:45:54 in Austin."""
    START = utc(2026, 12, 18, 17, 45, 54)

    def test_timestamp_shapes(self):
        for text in ("2026-12-18T17:45:54Z", "2026-12-18T11:45:54-0600", "2026-12-18T11:45:54.000-06:00",
                     "2026-12-18T12:45:54-05:00"):
            self.assertEqual(np.to_epoch(text), self.START, text)

    def test_local_time_needs_the_station_zone(self):
        self.assertEqual(np.to_epoch("12-18-2026 11:45:54", "America/Chicago"), self.START)
        self.assertEqual(np.to_epoch("2026-12-18 12:45:54", "America/New_York"), self.START)
        self.assertIsNone(np.to_epoch("2026-12-18 12:45:54"))

    def test_unreadable_timestamps(self):
        for text in (None, "", "yesterday", 12, "12/18, 11:32am"):
            self.assertIsNone(np.to_epoch(text), text)

    def test_clock_seconds(self):
        self.assertEqual(np.clock_seconds("4:26"), 266)
        self.assertEqual(np.clock_seconds("1:02:03"), 3723)
        for text in (None, "", "4m26s", "266"):
            self.assertIsNone(np.clock_seconds(text), text)

    def test_composer(self):
        data = {"onNow": {"song": {"trackName": "Reva's House", "_start_time": "12-18-2026 11:45:54", "_duration": 184000}}}
        info = np.parse_composer(data, "America/Chicago")
        self.assertEqual((info["started"], info["duration"]), (self.START, 184))
        self.assertNotIn("started", np.parse_composer(data))     # zone unknown: no guessing

    def test_cadence(self):
        song = {"title": "Loser", "start": {"utc": "2026-12-18T17:45:54Z"}, "end": {"utc": "2026-12-18T17:49:33Z"}}
        info = np.parse_cadence_song({"currentlyPlayingSong": {**song, "duration": 219000}})
        self.assertEqual((info["started"], info["duration"]), (self.START, 219))
        self.assertEqual(np.parse_cadence_song({"currentlyPlayingSong": song})["duration"], 219)   # from start and end

    def test_start_only_feeds(self):
        kexp = np.parse_kexp({"results": [{"play_type": "trackplay", "song": "Nosedive", "airdate": "2026-12-18T09:45:54-08:00"}]})
        wxpn = np.parse_wxpn([{"artist": "Blondie", "song": "Call Me", "timeslice": "2026-12-18 12:45:54"}], "America/New_York")
        for info in (kexp, wxpn):
            self.assertEqual(info["started"], self.START)
            self.assertNotIn("duration", info)

    def test_wqxr(self):
        data = {"current_playlist_item": {"iso_start_time": "2026-12-18T17:45:54+00:00",
                                          "catalog_entry": {"title": "Les preludes", "length": 959}}}
        info = np.parse_wqxr(data)
        self.assertEqual((info["started"], info["duration"]), (self.START, 959))

    def test_current(self):
        page = ('{"plays":[{"play_id":1,"played_at":"2026-12-18T11:45:54.000-06:00","song":{"title":"This Modern Love",'
                '"duration":"4:26","art_url":null,"artist":"Bloc Party","album":"Silent Alarm"}},'
                '{"played_at":"2026-12-18T11:39:59.000-06:00","song":{"title":"Older","duration":"4:01"}}]}')
        info = np.parse_current(page)
        self.assertEqual((info["title"], info["started"], info["duration"]), ("This Modern Love", self.START, 266))

    def test_wfuv(self):
        page = ('<div class="view-on-air-playlist"><table><tbody><tr><td><time datetime="2026-12-18T12:45:00-05:00">'
                '12/18, 12:45pm</time></td><td>Rapture</td><td>Blondie</td></tr></tbody></table></div>')
        self.assertEqual(np.parse_wfuv(page), {"title": "Rapture", "artist": "Blondie", "started": utc(2026, 12, 18, 17, 45)})

    def test_bad_values_leave_timing_out(self):
        data = {"onNow": {"song": {"trackName": "X", "_start_time": "soon", "_duration": "long"}}}
        info = np.parse_composer(data, "America/Chicago")
        self.assertNotIn("started", info)
        self.assertNotIn("duration", info)


class SongLengthTests(unittest.TestCase):
    RESULTS = {"results": [
        {"artistName": "Someone Else", "trackName": "Call Me", "trackTimeMillis": 100000},
        {"artistName": "Blondie", "trackName": "Call Me (Theme from \"American Gigolo\")", "trackTimeMillis": 212400},
    ]}

    def setUp(self):
        for cache in (np._LENGTHS, np._GENRES, np._SPELLINGS):
            cache.clear()
            self.addCleanup(cache.clear)

    def _now_playing(self, result):
        np.FEEDS["_test"] = lambda st: dict(result)
        self.addCleanup(np.FEEDS.pop, "_test", None)
        return np.now_playing(Station(99, "T", "C", "tag", "q", "http://x", "_test"))

    def test_picks_the_matching_artist(self):
        self.assertEqual(np.parse_itunes_length(self.RESULTS, "Blondie", "Call Me (Theme from American Gigolo)"), 212)

    def test_loose_on_credits_accents_and_extra_words(self):
        data = {"results": [{"artistName": "HaHa Sounds Collective", "trackName": "Silk Rock (feat. Laetitia Sadier)", "trackTimeMillis": 300939}]}
        self.assertEqual(np.parse_itunes_length(data, "HaHa Collective", "Silk Rock"), 301)
        data = {"results": [{"artistName": "Beyonc\u00e9", "trackName": "Halo", "trackTimeMillis": 261000}]}
        self.assertEqual(np.parse_itunes_length(data, "Beyonce", "Halo feat. Nobody"), 261)

    def test_no_match(self):
        self.assertIsNone(np.parse_itunes_length(self.RESULTS, "Blondie", "Rapture"))
        self.assertIsNone(np.parse_itunes_length(self.RESULTS, "Pat Metheny", "Call Me"))
        self.assertIsNone(np.parse_itunes_length({}, "Blondie", "Call Me"))
        self.assertIsNone(np.parse_itunes_length(self.RESULTS, "", "(untitled)"))

    def test_needs_the_whole_title(self):
        # Real wrong pies, 18 Dec 2026: WXPN played the 6 minute medley and got the length of its first half.
        found = lambda name, secs=230: {"results": [{"artistName": "Pink Floyd", "trackName": name, "trackTimeMillis": secs * 1000}]}
        self.assertIsNone(np.parse_itunes_length(found("Brain Damage"), "Pink Floyd", "Brain Damage/Eclipse"))
        self.assertIsNone(np.parse_itunes_length(found("Brain Damage/Eclipse"), "Pink Floyd", "Brain Damage"))
        self.assertIsNone(np.parse_itunes_length(found("Echoes II"), "Pink Floyd", "Echoes I"))
        self.assertEqual(np.parse_itunes_length(found("Time (2011 Remaster)"), "Pink Floyd", "Time"), 230)
        self.assertEqual(np.parse_itunes_length(found("Time"), "Pink Floyd", "Time - Remastered 2011"), 230)
        self.assertEqual(np.parse_itunes_length(found("Time - Remastered 2011"), "Pink Floyd", "TIME"), 230)

    def test_fills_a_missing_length_and_asks_once_per_song(self):
        song = {"title": "Call Me", "artist": "Blondie", "started": 1000}
        with mock.patch.object(np, "http_json", return_value=self.RESULTS) as get:
            self.assertEqual(self._now_playing(song)["duration"], 212)
            self.assertEqual(self._now_playing(song)["duration"], 212)
        self.assertEqual(get.call_count, 1)

    def test_catalogue_down_or_no_match_still_shows_the_song(self):
        song = {"title": "Rapture", "artist": "Blondie", "started": 1000}
        with mock.patch.object(np, "http_json", side_effect=OSError("offline")):
            self.assertEqual(self._now_playing(song), song)
        with mock.patch.object(np, "http_json", return_value=self.RESULTS):
            self.assertEqual(self._now_playing(song), song)

    def test_no_lookup_when_the_feed_has_a_length_or_no_start(self):
        with mock.patch.object(np, "http_json", side_effect=AssertionError("should not be called")):
            self._now_playing({"title": "A", "artist": "B", "started": 1000, "duration": 200})
            self._now_playing({"title": "A", "artist": "B"})

    def test_the_genre_comes_from_the_same_search(self):
        data = {"results": [{"artistName": "Blondie", "trackName": "Yuletide Throwdown", "trackTimeMillis": 200000,
                             "primaryGenreName": "Holiday"}]}
        song = {"title": "Yuletide Throwdown", "artist": "Blondie", "started": 1000}
        with mock.patch.object(np, "http_json", return_value=data) as get:
            self.assertEqual(self._now_playing(song)["genre"], "Holiday")
            self.assertEqual(self._now_playing(song)["genre"], "Holiday")
        self.assertEqual(get.call_count, 1)

    def test_no_genre_is_asked_for_on_its_own(self):
        with mock.patch.object(np, "http_json", side_effect=AssertionError("should not be called")):
            self.assertNotIn("genre", self._now_playing({"title": "A", "artist": "B", "started": 1, "duration": 9}))

    def test_a_title_all_in_small_letters_takes_the_catalogues_spelling(self):
        found = lambda title, artist: {"results": [{"trackName": title, "artistName": artist, "trackTimeMillis": 200000}]}
        for title, artist, answer, want in (
                ("little sunflower", "freddie Hubbard", ("Little Sunflower", "Freddie Hubbard"), ("Little Sunflower", "Freddie Hubbard")),
                ("bad guy", "Billie Eilish", ("bad guy", "Billie Eilish"), ("bad guy", "Billie Eilish")),
                ("minor swing", "soha", ("Minor Swing (Live)", "Soha"), ("minor swing", "soha")),        # another cut
                ("minor swing", "soha", ("MINOR SWING", "Soha"), ("minor swing", "soha")),
                ("Think Again", "speedometer.", ("Think Again", "Speedometer"), ("Think Again", "speedometer."))):
            for cache in (np._LENGTHS, np._GENRES, np._SPELLINGS):
                cache.clear()
            with mock.patch.object(np, "http_json", return_value=found(*answer)):
                info = np.with_length({"title": title, "artist": artist})
            self.assertEqual((info["title"], info["artist"]), want)

    def test_a_feed_with_its_own_length_is_asked_about_only_for_small_letters(self):
        apple = {"results": [{"trackName": "Little Sunflower", "artistName": "Freddie Hubbard", "trackTimeMillis": 561000,
                              "primaryGenreName": "Jazz"}]}
        wwoz = {"title": "little sunflower", "artist": "freddie Hubbard", "started": 1000, "duration": 480}
        with mock.patch.object(np, "http_json", return_value=apple) as asked:
            self.assertEqual(self._now_playing(wwoz), {**wwoz, "title": "Little Sunflower", "artist": "Freddie Hubbard"})
            self._now_playing(wwoz)
            asked.assert_called_once()      # once a song, not once a look
            typed = {**wwoz, "title": "Sidewinder"}
            self.assertEqual(self._now_playing(typed), typed)
            asked.assert_called_once()
        np._LENGTHS.clear()
        np._SPELLINGS.clear()
        with mock.patch.object(np, "http_json", side_effect=OSError("no")):
            self.assertEqual(self._now_playing(wwoz), wwoz)

    def test_song_length_survives_cache_clear(self):
        for i in range(505):
            np._LENGTHS[(f"a{i}", f"t{i}")] = i
        with mock.patch.object(np, "http_json", return_value=self.RESULTS):
            self.assertEqual(np.song_length("Blondie", "Call Me"), 212)
        self.assertEqual(np._LENGTHS, {("blondie", "call me"): 212})


class LineupTests(unittest.TestCase):
    def test_presets_are_1_to_12_and_all_slots_are_unique(self):
        self.assertEqual([s.slot for s in PRESETS], list(range(1, 13)))
        self.assertEqual(len({s.slot for s in STATIONS}), len(STATIONS))
        for s in STATIONS:
            if not s.is_preset:
                self.assertGreater(s.slot, 12, s.name)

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


class FeedArt(unittest.TestCase):
    def test_wwoz_and_composer_art_is_passed_on_when_it_is_https(self):
        for url, kept in (("https://example.org/a.jpg", True), ("http://example.org/a.jpg", False), (None, False)):
            wwoz = np.parse_wwoz({"song": "s", "image": url})
            composer = np.parse_composer({"onNow": {"song": {"trackName": "s", "AlbumArt": url}}})
            self.assertEqual((wwoz.get("art"), composer.get("art")), (url, url) if kept else (None, None))

    def test_return_to_program_is_no_song(self):
        self.assertEqual(np.parse_icy("RETURN_TO_PROGRAM - RETURN_TO_PROGRAM"), {})


if __name__ == "__main__":
    unittest.main()
