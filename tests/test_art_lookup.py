"""Cover art: who gets looked up, which sleeves are trusted, and how the answers are kept. No network:
the catalogues are stand-ins (tests/test_art.py scores the matching against recorded answers)."""
import io
import threading
import time
import unittest
import urllib.error
import urllib.parse
from unittest import mock

from onair import art, live, nowplaying
from onair.stations import Station
from lineup import named

PLAIN = Station(1, "Test FM", "City", "tag", "q", "http://x", "icy")


CLASSICAL = named("WFMT")
OURS_FIRST = Station(2, "Other FM", "City", "tag", "q", "http://y", "icy", traits={"art_first": "lookup"})
SONG = art.Song("The Cure", "Close To Me", "")
PLAYING = {"title": "Close To Me", "artist": "The Cure"}


def release(group, title="The Head on the Door", kind="Album", secondary=(), date="1985", status="Official",
            credit=None):
    found = {"title": title, "date": date, "status": status,
             "release-group": {"id": group, "primary-type": kind, "secondary-types": list(secondary)}}
    if credit:
        found["artist-credit"] = [{"name": credit}]
    return found


def search(*releases, title="Close to Me", artist="The Cure", disambiguation=""):
    return {"recordings": [{"title": title, "artist-credit": [{"name": artist}], "disambiguation": disambiguation,
                            "releases": list(releases)}]}


class Subject(unittest.TestCase):
    def test_a_song_without_art_is_looked_up(self):
        self.assertEqual(art.subject(PLAIN, {**PLAYING, "album": "X"}), art.Song("The Cure", "Close To Me", "X"))

    def test_the_stations_own_art_wins_and_nothing_but_a_song_is_looked_up(self):
        for info in ({**PLAYING, "art": "https://example.org/a.jpg"}, {**PLAYING, "kind": nowplaying.PROGRAMME},
                     {**PLAYING, "note": "Station break"}, {"title": "Close To Me"}, {"artist": "The Cure"}, {}):
            self.assertIsNone(art.subject(PLAIN, info), info)

    def test_a_station_whose_art_comes_second_is_looked_up_all_the_same(self):
        info = {**PLAYING, "art": "https://example.org/theirs.jpg"}
        self.assertEqual(art.subject(OURS_FIRST, info), SONG)
        self.assertIsNone(art.subject(OURS_FIRST, {**info, "note": "Commercial break"}))
        self.assertEqual(named("104.5 Dave FM").trait("art_first"), "lookup")

    def test_a_composer_is_never_looked_up(self):
        self.assertIsNone(art.subject(CLASSICAL, {"title": "La valse", "artist": "Maurice Ravel"}))


class Candidates(unittest.TestCase):
    def test_album_first_then_an_album_before_a_single_then_the_earliest(self):
        data = search(release("single", "Close to Me", "Single", date="1984"), release("late", date="2001"),
                      release("first", date="1985"), release("named", "Staring at the Sea", secondary=["Compilation"], date="1986"))
        self.assertEqual(art.candidates(data, SONG), ["first", "late", "single"])
        self.assertEqual(art.candidates(data, SONG._replace(album="Staring at the Sea"))[0], "named")

    def test_collections_and_live_recordings_need_the_feed_to_name_them(self):
        data = search(release("live", "Bestival Live 2011", secondary=["Live"]),
                      release("best", "Greatest Hits", secondary=["Compilation"]),
                      release("various", "Now 4", credit="Various Artists"), release("boot", status="Bootleg"))
        self.assertEqual(art.candidates(data, SONG), [])
        self.assertEqual(art.candidates(data, SONG._replace(album="Now 4")), ["various"])
        live_take = search(release("x"), disambiguation="live, 1985-07-01")
        self.assertEqual(art.candidates(live_take, SONG), [])
        self.assertEqual(art.candidates(search(release("x", secondary=["Live"])), SONG._replace(album="Live at Leeds")),
                         ["x"])

    def test_the_title_must_be_whole_and_the_artist_more_than_a_shared_word(self):
        self.assertEqual(art.candidates(search(release("x"), title="Close to Me Again"), SONG), [])
        self.assertEqual(art.candidates(search(release("x"), artist="Somebody Else"), SONG), [])
        self.assertEqual(art.candidates(search(release("x"), artist="Cure Kids"),
                                        SONG._replace(artist="Cure Dogs")), [])

    def test_the_artists_very_name_beats_one_that_only_holds_it(self):
        data = {"recordings": search(release("longer", date="1980"), artist="Bush & Friends")["recordings"]
                + search(release("exact", date="1999"), artist="Bush")["recordings"]}
        self.assertEqual(art.candidates(data, SONG._replace(artist="Bush")), ["exact", "longer"])

    def test_part_of_a_longer_name_is_somebody_else_unless_it_is_a_whole_name_in_it(self):
        for artist, credit, same in (("Air", "Air Supply", False), ("Bush", "Kate Bush", False),
                                     ("Orville Peck", "Orville Peck & Beck", True),
                                     ("Walter Wolfman Washington & Roadmasters", "Walter Wolfman Washington", True),
                                     ("The Dirty Dozen Brass Band", "DJ Logic & The Dirty Dozen Brass Band", True),
                                     ("Duke Ellington", "Duke Ellington and His Orchestra", True)):
            data = search(release("x"), artist=credit)
            self.assertEqual(art.candidates(data, SONG._replace(artist=artist)), ["x"] if same else [], credit)

    def test_a_name_typed_last_first_is_still_the_same_artist(self):
        data = search(release("x"), title="Joy to the World", artist="Sufjan Stevens")
        song = art.Song("Stevens, Sufjan", "Joy To The World", "")
        self.assertEqual(art.candidates(data, song), ["x"])
        asked = urllib.parse.parse_qs(urllib.parse.urlsplit(art.search_url(song, False)).query)["query"][0]
        self.assertEqual(asked, 'recording:"Joy To The World" AND artist:(sufjan AND stevens)')

    def test_the_search_drops_extras_and_quotes_that_would_break_it(self):
        song = art.Song("Them", 'Say "Hi" (Live) - Remastered', "The Album (Deluxe)")
        asked = urllib.parse.parse_qs(urllib.parse.urlsplit(art.search_url(song, True)).query)["query"][0]
        self.assertEqual(asked, 'recording:"Say Hi" AND artist:(them) AND release:"The Album"')
        url = art.search_url(art.Song("Them", "Puppet feat. Someone", ""), False)
        asked = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)["query"][0]
        self.assertEqual(asked, 'recording:"Puppet" AND artist:(them)')


class Remixes(unittest.TestCase):
    def test_which_extras_name_a_remix(self):
        for title, name in (("Close to Me (Ester Dean No Lies Remix)", {"ester", "dean", "no", "lies"}),
                            ("Close to Me - Mokita Remix", {"mokita"}), ("Close to Me [Remix]", set()),
                            ("Close to Me (Club Mix)", {"club"}), ("Close to Me (Remix) [feat. X]", set())):
            self.assertEqual(art.remix_of(title), name, title)
        for title in ("Close to Me", "Close to Me (Remastered)", "Close to Me - Remastered 2011",
                      "Close to Me (Remastered Mix)", "Close to Me - 2011 Remastered Mix", "Close to Me (2011 Remaster Mix)",
                      "Close to Me (Live)", "Close to Me (Radio Edit)", "Close to Me (Single Version)",
                      "Close to Me (Radio Mix)", "Close to Me (Original Mix)", "Close to Me (5.1 mix)",
                      "Close to Me (Version Mary)", "Close to Me (feat. Mix Master)", "Remix to Ignition"):
            self.assertIsNone(art.remix_of(title), title)

    def test_only_a_release_of_that_remix_will_do(self):
        song = SONG._replace(title="Close to Me (Closer Mix)")
        plain = search(release("album"))
        other = search(release("other"), title="Close to Me (Acid remix)")
        self.assertEqual(art.candidates(plain, song), [])
        self.assertEqual(art.candidates(other, song), [])
        single = release("single", "Close to Me", "Single", secondary=["Remix"])
        for data in (search(single, title="Close to Me (Closer mix)"), search(single, disambiguation="Closer Mix"),
                     search(release("single", "Close to Me (Closer Mix)", "Single", secondary=["Remix"]))):
            self.assertEqual(art.candidates(data, song), ["single"])

    def test_a_bracket_that_is_no_remix_loses_nothing(self):
        for title in ("Close to Me (Remastered)", "Close to Me (Live)", "Close to Me (Radio Edit)"):
            self.assertEqual(art.candidates(search(release("x")), SONG._replace(title=title)), ["x"], title)

    def test_an_answer_kept_before_remixes_were_told_apart_is_not_used(self):
        self.assertEqual(SONG.key, "the cure\nclose to me\n")
        self.assertTrue(SONG._replace(title="Close to Me (Closer Mix)").key.endswith("\nremix"))


class Find(unittest.TestCase):
    def run_find(self, song, answers, sleeves):
        with mock.patch.dict(art._answered, clear=True), \
             mock.patch.object(art, "search", side_effect=answers) as asked, \
             mock.patch.object(art, "has_sleeve", side_effect=sleeves):
            return art.find(song), asked.call_count

    def test_the_first_candidate_with_a_sleeve(self):
        data = search(release("none", date="1980"), release("has", date="1985"))
        self.assertEqual(self.run_find(SONG, [data], [False, True]), (art.COVER.format("has"), 1))

    def test_an_album_not_found_is_asked_again_without_it(self):
        found = self.run_find(SONG._replace(album="Unheard Of"), [{}, search(release("x"))], [True])
        self.assertEqual(found, (art.COVER.format("x"), 2))

    def test_a_name_with_nothing_to_search_for_asks_nobody(self):
        for artist in ("The The", "!!!"):
            self.assertEqual(self.run_find(SONG._replace(artist=artist), [], []), ("", 0))

    def test_a_lookup_cut_short_does_not_ask_the_same_search_twice(self):
        song = SONG._replace(album="Unheard Of")
        with mock.patch.dict(art._answered, clear=True), mock.patch.object(art, "has_sleeve", return_value=True), \
             mock.patch.object(art, "search", side_effect=[{}, art.Busy(), search(release("x"))]) as asked:
            with self.assertRaises(art.Busy):
                art.find(song)
            self.assertEqual(art.find(song), art.COVER.format("x"))
        self.assertEqual(asked.call_count, 3)

    def test_a_search_cut_short_with_nothing_in_it_is_asked_again_without_the_live_ones(self):
        # Pearl Jam's "Last Kiss" (23 Dec 2026): 165 recordings, mostly concerts, 100 to an answer,
        # and which 100 changed from one asking to the next, so the single was sometimes not in it
        song = art.Song("Pearl Jam", "Last Kiss", "")
        concerts = {**search(release("live", "Lisbon", secondary=["Live"]), title="Last Kiss",
                             artist="Pearl Jam"), "count": 165}
        single = {**search(release("single", "Last Kiss", "Single"), title="Last Kiss", artist="Pearl Jam"),
                  "count": 1}
        with mock.patch.dict(art._answered, clear=True), mock.patch.object(art, "has_sleeve", return_value=True), \
             mock.patch.object(art, "search", side_effect=[concerts, single]) as asked:
            self.assertEqual(art.find(song), art.COVER.format("single"))
        first, second = [urllib.parse.parse_qs(urllib.parse.urlsplit(call.args[0]).query)["query"][0]
                         for call in asked.call_args_list]
        self.assertEqual(second, first + " AND NOT secondarytype:live")

    def test_a_search_cut_short_with_no_sleeve_in_it_is_asked_again_too(self):
        # the other answer "Last Kiss" got: one release group, and the archive has no sleeve for it
        first = {**search(release("bare")), "count": 165}
        whole = {**search(release("bare"), release("single", kind="Single", date="1999")), "count": 2}
        self.assertEqual(self.run_find(SONG, [first, whole], [False, True]), (art.COVER.format("single"), 2))

    def test_a_whole_answer_is_not_asked_again(self):
        self.assertEqual(self.run_find(SONG, [{**search(), "count": 1}], []), ("", 1))

    def test_a_title_with_the_word_live_in_it_is_asked_again_too(self):
        song = art.Song("Oasis", "Live Forever", "")
        first = {"recordings": [], "count": 200}
        whole = search(release("x"), title="Live Forever", artist="Oasis")
        self.assertEqual(self.run_find(song, [first, whole], [True]), (art.COVER.format("x"), 2))

    def test_no_match_is_a_miss_and_a_failure_is_not(self):
        self.assertEqual(self.run_find(SONG, [{}], []), ("", 1))
        with self.assertRaises(OSError):
            self.run_find(SONG, [OSError("down")], [])


class Catalogues(unittest.TestCase):
    def setUp(self):
        for name in ("_hold", "_asked_at"):
            patch = mock.patch.object(art, name, 0.0)
            patch.start()
            self.addCleanup(patch.stop)

    def error(self, code):
        e = urllib.error.HTTPError("https://example.org", code, "x", {}, io.BytesIO())
        self.addCleanup(e.close)
        return e

    def test_a_redirect_is_a_sleeve_and_404_is_none(self):
        for code, has in ((307, True), (302, True), (404, False), (400, False)):
            with mock.patch.object(art, "_open", side_effect=self.error(code)):
                self.assertIs(art.has_sleeve("https://example.org"), has, code)
        with mock.patch.object(art, "_open", side_effect=self.error(503)), self.assertRaises(urllib.error.HTTPError):
            art.has_sleeve("https://example.org")

    def test_busy_is_asked_again_and_each_request_waits_its_turn(self):
        answer = mock.MagicMock()
        answer.__enter__.return_value.read.return_value = b'{"recordings": []}'
        with mock.patch.object(art, "_open", side_effect=[self.error(503), answer]), \
             mock.patch.object(art.time, "sleep") as slept:
            self.assertEqual(art.search("https://example.org"), {"recordings": []})
        self.assertEqual(slept.call_count, 2)
        with mock.patch.object(art, "_open", side_effect=self.error(503)), \
             mock.patch.object(art.time, "sleep"), self.assertRaises(art.Busy):
            art.search("https://example.org")


def settled(finder, seconds=2.0):
    end = time.monotonic() + seconds
    while finder._working and time.monotonic() < end:
        time.sleep(0.005)


class Background(unittest.TestCase):
    def test_a_song_is_looked_up_once_and_a_miss_is_remembered(self):
        asked = []
        finder = art.Finder(lambda song: asked.append(song) or "")
        for _ in range(2):
            finder.want("Test FM", SONG)
            settled(finder)
        self.assertEqual((len(asked), finder.known(SONG)), (1, ""))

    def test_want_returns_while_the_catalogue_is_still_thinking(self):
        release_it = threading.Event()
        finder = art.Finder(lambda song: release_it.wait(5) and "https://example.org/a.jpg")
        finder.want("Test FM", SONG)
        self.assertIsNone(finder.known(SONG))
        release_it.set()
        settled(finder)
        self.assertEqual(finder.known(SONG), "https://example.org/a.jpg")

    def test_a_failure_is_tried_again_later_and_only_so_often(self):
        asked = []

        def down(song):
            asked.append(song)
            raise OSError("down")

        clock = [0.0]
        finder = art.Finder(down)
        with mock.patch.object(art, "time", mock.Mock(monotonic=lambda: clock[0])):
            for _ in range(10):
                finder.want("Test FM", SONG)
                before = len(asked)
                settled(finder, 0.05)               # asked at once, then not before its time
                self.assertLessEqual(len(asked) - before, 1)
                clock[0] += 1000
                finder.want("Test FM", SONG)
                settled(finder, 0.05)
        self.assertEqual(len(asked), art.LOOKUPS)

    def test_busy_is_not_failing_and_the_song_is_asked_about_until_it_is_had(self):
        asked = []

        def look(song):
            asked.append(song)
            if len(asked) <= art.LOOKUPS + 2:
                raise art.Busy()
            return "https://example.org/a.jpg"

        finder = art.Finder(look)
        with mock.patch.object(art, "BUSY_STEP", 0.001):
            finder.want("Test FM", SONG)
            settled(finder)
        self.assertEqual((len(asked), finder.known(SONG)), (art.LOOKUPS + 3, "https://example.org/a.jpg"))

    def test_a_song_that_has_left_its_card_is_not_asked_about(self):
        asked, holding = [], threading.Event()
        finder = art.Finder(lambda song: asked.append(song.title) or holding.wait(5) and "")
        finder.want("One FM", SONG)
        while not asked:
            holding.wait(0.005)
        finder.want("Two FM", SONG._replace(title="Ended"))
        finder.want("Two FM", SONG._replace(title="On now"))
        holding.set()
        settled(finder)
        self.assertEqual(asked, [SONG.title, "On now"])

    def test_retry_after_is_waited_out_and_nothing_is_asked_meanwhile(self):
        asked = []

        def busy(url, method, timeout):
            asked.append(url)
            raise urllib.error.HTTPError(url, 503, "busy", {"Retry-After": "60"}, io.BytesIO())

        with mock.patch.object(art, "_open", busy), mock.patch.object(art, "_hold", 0.0), \
                mock.patch.object(art, "_asked_at", 0.0), mock.patch.object(art.time, "sleep"):
            for _ in range(2):
                with self.assertRaises(art.Busy) as told:
                    art.search("http://x")
                self.assertGreater(told.exception.wait, art.PATIENT)
        self.assertEqual(len(asked), 1)


class Cards(unittest.TestCase):
    def entry(self, info):
        return {"info": info, "stale": False, "since": 0}

    def test_the_found_art_goes_on_the_card_only_while_it_shows_that_song(self):
        url = "https://example.org/a.jpg"
        row = live.station_row(PLAIN, self.entry({**PLAYING, "started": 1000, "duration": 100}), {}, 1050, cover=url)
        self.assertEqual(row["art"], url)
        over = live.station_row(PLAIN, self.entry({**PLAYING, "started": 1000, "duration": 100}), {}, 9000, cover=url)
        self.assertNotIn("art", over)
        own = live.station_row(PLAIN, self.entry({**PLAYING, "art": "https://example.org/own.jpg"}), {}, 1, cover=url)
        self.assertEqual(own["art"], "https://example.org/own.jpg")

    def test_where_ours_comes_first_theirs_waits_and_then_stands_in(self):
        theirs, ours = "https://example.org/theirs.jpg", "https://example.org/ours.jpg"
        entry = self.entry({**PLAYING, "art": theirs, "started": 0, "duration": 600})
        shown = lambda cover, at: live.station_row(OURS_FIRST, entry, {}, at, cover=cover).get("art")
        self.assertEqual(shown(ours, 1), ours)
        self.assertIsNone(shown(None, 1))                   # still looking: nothing flashes up
        self.assertIsNone(shown(None, art.HOLD - 1))
        self.assertEqual(shown(None, art.HOLD), theirs)     # a catalogue that does not answer
        self.assertEqual(shown("", 1), theirs)              # we found none
        self.assertEqual(live.station_row(OURS_FIRST, entry, {}, 1, cover=None)["title"], PLAYING["title"])
        self.assertEqual(live.station_row(PLAIN, entry, {}, 1, cover=None)["art"], theirs)

    def test_the_cache_asks_in_the_background_and_shows_what_came(self):
        finder = art.Finder(lambda song: "https://example.org/a.jpg")
        cache = live.NowPlayingCache([PLAIN], finder=finder)
        with mock.patch.object(nowplaying, "now_playing", return_value=dict(PLAYING)):
            cache.refresh()
            settled(finder)
            self.assertEqual(cache.snapshot()["stations"][0]["art"], "https://example.org/a.jpg")


class LargerTest(unittest.TestCase):
    APPLE = "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/ad/a.jpg/{}bb.jpg"
    ARCHIVE = "https://ia601905.us.archive.org/28/items/mbid-x/mbid-x-398_thumb{}.jpg"

    def test_the_two_hosts(self):
        for small in ("60x60", "150x150", "225x225"):
            self.assertEqual(art.larger(self.APPLE.format(small)), self.APPLE.format("600x600"))
        self.assertEqual(art.larger(self.ARCHIVE.format(250)), self.ARCHIVE.format(500))

    def test_nothing_else_is_touched(self):
        for url in (self.APPLE.format("600x600"), self.APPLE.format("1200x1200"), self.APPLE.format("150x100"),
                    self.APPLE.format("150x150") + "?x=1", self.ARCHIVE.format(500), self.ARCHIVE.format(1200),
                    "https://i.scdn.co/image/ab67616d00001e02/150x150bb.jpg",
                    "https://notmzstatic.com/150x150bb.jpg", "https://mzstatic.com.example.com/150x150bb.jpg",
                    "https://example.com/archive.org/a_thumb250.jpg", "https://mzstatic.com@example.com/150x150bb.jpg",
                    "https://[bad", "", None):
            self.assertEqual(art.larger(url), "", url)

    def test_a_card_carries_both_addresses(self):
        small = self.APPLE.format("150x150")
        row = live.station_row(PLAIN, self.entry(small), {}, 1050)
        self.assertEqual((row["art"], row["art_large"]), (small, self.APPLE.format("600x600")))
        self.assertNotIn("art_large", live.station_row(PLAIN, self.entry("https://example.com/a.jpg"), {}, 1050))

    @staticmethod
    def entry(picture):
        info = {"title": "T", "artist": "A", "art": picture}
        return {"info": info, "stale": False, "since": 1000, "at": 1000}


if __name__ == "__main__":
    unittest.main()
