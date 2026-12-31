"""Offline tests for the choice between a station's feed and the titles in its stream (#273).
Run from the project folder:  python3 -m unittest tests.test_sources
"""
import json
import os
import ssl
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import history, live, nowplaying as np, schedule       # noqa: E402
from onair.stations import STATIONS                     # noqa: E402
from lineup import named                                # noqa: E402

NOON = 1_798_131_600.0
A, B, C, D = ({"title": title, "artist": artist} for title, artist in
              (("Karma Police", "Radiohead"), ("Talk It Over", "Leon Bridges"), ("Waco", "Marfa"), ("Wanted", "Clear Creek")))
SHOW = {"title": "Morning Mix", "artist": "Joey", "kind": np.PROGRAMME}


def fed(song, **more):
    return {**song, "album": "An Album", "started": NOON - 60, "duration": 200, "show": "Morning Mix", **more}


class Choosing(unittest.TestCase):
    def setUp(self):
        self.entry, self.at, self.st = None, NOON, named("WYEP")

    def look(self, feed, stream=None, after=60, st=None):
        """What the card names after one more look. `stream` None: it was not looked at."""
        self.at += after
        answer = dict(feed) if stream is None else {**feed, "stream": dict(stream)}
        heard, sources = live.choose(st or self.st, self.entry, answer, self.at)
        self.entry = json.loads(json.dumps(live.settle(self.entry, self.at, heard, heard, None, sources)))  # as the table keeps it
        return self.entry["heard"].get("title") if self.entry["heard"].get("kind") != np.PROGRAMME else "show"

    def test_the_stream_goes_first_where_the_feed_is_slow(self):
        self.assertEqual(self.look(fed(A), A), A["title"])
        self.assertEqual(self.look(fed(A), B), B["title"])
        self.assertNotIn("album", self.entry["heard"])              # nothing of the old song on the new one
        self.assertEqual(self.entry["heard"]["show"], "Morning Mix")
        self.assertEqual(self.look(fed(B), B), B["title"])
        self.assertEqual(self.entry["heard"]["album"], "An Album")  # and the feed's details once it names it

    def test_the_feed_goes_first_where_the_stream_is_slow(self):
        self.look(fed(A), A)
        self.assertEqual(self.look(fed(B), A), B["title"])
        self.assertEqual(self.look(fed(B), B), B["title"])

    def test_they_may_change_places(self):
        self.look(fed(A), A)
        self.assertEqual(self.look(fed(A), B), B["title"])
        self.look(fed(B), B)
        self.assertEqual(self.look(fed(C), B), C["title"])

    def test_a_stuck_stream_is_left_behind_and_believed_again_when_it_moves(self):
        self.look(fed(A), A)
        for song in (B, C, B, C):
            self.assertEqual(self.look(fed(song), A), song["title"])
        self.assertEqual(self.look(fed(C), D), D["title"])

    def test_a_stuck_title_does_not_come_back_when_the_feed_names_no_song(self):
        note = {"note": np.NOTHING}
        self.look(fed(A), A)
        self.assertEqual(self.look(fed(B), A), B["title"])
        self.assertEqual(self.look({"feed_error": "no"}, A), B["title"])        # a feed that fails: as it was
        self.assertEqual([self.look(note, A), self.look(note, A)], [None, None])    # one that names nothing: nothing
        self.assertEqual(self.look({"feed_error": "no"}, A), None)
        self.assertEqual(self.look(fed(C), A), C["title"])
        self.assertEqual(self.look(note, D), D["title"])                        # it moves: believed

    def test_a_title_left_standing_does_not_come_back_when_the_feed_fails(self):
        self.assertEqual(self.look(fed(A, started=NOON), B), A["title"])
        self.assertEqual(self.look({"feed_error": "no"}, B, after=30), A["title"])

    def test_a_failing_feed_and_a_stream_without_a_song_keep_the_song_on_the_card(self):
        """WMSE, 29 Dec 2026: Spinitron refused the public site while the stream gave the show's name between songs."""
        gone = {"feed_error": "refused"}
        self.look(fed(A), A)
        self.assertEqual(self.look(gone, {}), A["title"])
        self.assertEqual(self.entry["heard"]["album"], "An Album")
        self.assertNotIn("show", self.entry["heard"])               # it may be over by now: the guide's goes there
        self.assertEqual(self.look(gone, B), B["title"])
        self.assertEqual(self.look(gone, {}), B["title"])

    def test_a_song_the_stream_has_gone_on_from_is_not_kept(self):
        self.look(fed(A), A)
        self.look(fed(A), B)
        self.look(fed(A), C)
        entry = {**self.entry, "heard": {**A}}                      # a card that was left on an older song
        heard, _ = live.choose(self.st, entry, {"feed_error": "no", "stream": {}}, self.at + 60)
        self.assertEqual(heard, {"note": np.NOTHING})

    def test_a_first_look_with_a_failing_feed_and_no_song_names_nothing(self):
        heard, _ = live.choose(self.st, None, {"feed_error": "no", "stream": {}}, NOON)
        self.assertEqual(heard, {"note": np.NOTHING})

    def test_a_late_change_to_a_song_that_is_over_does_not_count(self):
        self.look(fed(A), A)
        self.look(fed(A), B)
        self.assertEqual(self.look(fed(A), C), C["title"])
        self.assertEqual(self.look(fed(B), C), C["title"])

    def test_the_first_look_believes_the_stream(self):
        self.assertEqual(self.look(fed(A, started=NOON - 130), B), B["title"])      # ten seconds from its end
        self.assertEqual(self.look(fed(A, started=NOON - 130), B), B["title"])

    def test_the_first_look_does_not_believe_a_title_left_standing(self):
        """WYEP, 24 Dec 2026: its stream had named one song for two hours when the Mac's dashboard started again."""
        song = fed(A, started=NOON)
        self.assertEqual(self.look(song, B), A["title"])
        for _ in range(3):
            self.assertEqual(self.look(song, B), A["title"])        # nor at its end
        self.assertEqual(self.look(fed(C), B), C["title"])
        self.assertEqual(self.look(fed(C), D), D["title"])          # it moves: believed again

    def test_a_song_the_feed_has_only_just_named_does_not_beat_the_stream_yet(self):
        song = fed(A, started=NOON + 100)       # the stream may be right to name the song before
        self.assertEqual(self.look(song, B), B["title"])
        self.assertEqual(self.look(song, B, after=80), A["title"])      # but not for this long

    def test_a_title_left_standing_that_is_first_seen_a_look_later(self):
        song = fed(A, started=NOON)
        self.look(song)
        self.assertEqual(self.look(song, B), A["title"])

    def test_a_feed_that_names_another_song_in_the_place_of_the_streams(self):
        # WYEP, 25 Dec 2026: "Christmas Wrapping" was in the feed all through "Happy Holidays To You"
        self.look(fed(A), A)
        self.look(fed(A), B)
        wrong = fed(C, started=self.at + 60)                        # by this B would have had about a minute
        self.assertEqual([self.look(wrong, B) for _ in range(5)], [B["title"]] * 5)
        self.assertEqual(self.look(wrong, {}), "show")              # nor when the stream has a line about the station
        self.assertEqual(self.look(wrong, B), B["title"])
        self.assertEqual(self.look({**SHOW}, B), B["title"])        # and a look without a song does not bring it in
        self.assertEqual(self.look({"feed_error": "no"}, B), B["title"])
        self.assertEqual(self.look(wrong, D), D["title"])
        new = {"title": "Pink Moon", "artist": "Nick Drake"}
        self.assertEqual(self.look(fed(new, started=self.at + 200), D), new["title"])   # time enough: believed

    def test_a_wrong_song_first_named_while_the_stream_has_no_song(self):
        self.look(fed(A), A)
        self.look(fed(A), B)
        self.assertEqual(self.look(fed(C, started=self.at + 60), {}), "show")
        self.assertEqual(self.look(fed(B, started=self.at - 60), {}), B["title"])      # the stream's own song is not doubted

    def test_a_doubted_song_that_the_stream_comes_to_is_doubted_no_more(self):
        self.look(fed(A), A)
        self.look(fed(A), B)
        short = fed(C, started=self.at + 60)                        # B was a real song of under two minutes
        self.assertEqual([self.look(short, song) for song in (B, C, {}, C)], [B["title"]] + [C["title"]] * 3)

    def test_the_songs_place_is_taken_only_from_a_title_seen_to_change(self):
        self.look(fed(A), B)                                        # nobody knows how long B has stood there
        self.assertEqual(self.look(fed(C, started=self.at + 60), B), C["title"])

    def test_a_song_the_feed_has_named_and_gone_on_from_keeps_no_place(self):
        self.look(fed(A), A)
        self.look(fed(B), A)
        self.look(fed(B), B)
        self.assertEqual(self.look(fed(C, started=self.at + 60), B), C["title"])

    def test_start_times_nobody_has_measured_prove_nothing(self):
        self.st = named("WMSE")
        self.assertEqual(self.look(fed(A, started=NOON), B), B["title"])

    def test_a_song_the_stream_has_gone_on_from_does_not_come_back(self):
        self.look(fed(A), A)
        self.look(fed(A), B)
        self.assertEqual(self.look(fed(A), {}), "show")

    def test_a_stream_that_names_nothing_leaves_it_to_the_feed(self):
        self.look(fed(A), A)
        self.assertEqual(self.look(fed(A), {}), A["title"])
        self.assertEqual(self.look(fed(B), {}), B["title"])

    def test_the_stream_alone_names_a_song_when_the_feed_has_a_show(self):
        self.assertEqual(self.look(SHOW, A), A["title"])
        self.assertEqual(self.entry["heard"]["show"], "Morning Mix with Joey")
        self.assertEqual(self.look(SHOW, {}), "show")

    def test_a_feed_that_fails_or_flickers_costs_the_card_nothing(self):
        self.look(fed(A), A)
        for answer in ({}, SHOW):
            self.assertEqual(self.look(answer, A), A["title"])
            self.assertEqual(self.entry["heard"]["album"], "An Album")

    def test_a_stream_not_looked_at_is_believed_for_three_minutes(self):
        self.look(fed(A), A)
        self.look(fed(A), B)
        self.assertEqual(self.look(fed(A)), B["title"])
        self.look(fed(A))
        self.look(fed(A))
        self.assertEqual(self.look(fed(A)), A["title"])

    def test_a_failed_look_forgets_nothing(self):
        self.look(fed(A), A)
        self.look(fed(A), B)
        self.entry = live.settle(self.entry, self.at + 20, {}, {}, OSError("no"))
        self.assertEqual(self.look(fed(A), B), B["title"])

    def test_the_other_stations_go_by_their_feed(self):
        self.assertEqual(self.look(fed(A), B, st=named("KEXP")), A["title"])
        self.assertNotIn("sources", self.entry)

    def test_one_play_is_one_line_in_the_log(self):
        with tempfile.TemporaryDirectory() as folder:
            log = history.History(folder, STATIONS)
            feed = lambda song: {**fed(song), "artist": "Frank Chacksfield"}
            stream = {"title": "White Christmas", "artist": "Frank Chacksfield & His Orchestra"}
            for answer in ((SHOW, stream), (feed(stream), stream), (feed(stream), {}), (feed(stream), stream)):
                self.look(*answer)
                log.note(self.st, self.entry["heard"], self.at)
            self.assertEqual(len(log.recent(self.st.name)), 1)


class DroppedEarly(unittest.TestCase):
    """KUTX's feed names no song from the moment its programme changes until the next one (#568)."""
    def setUp(self):
        self.entry, self.at, self.st = None, NOON, named("KUTX")

    def look(self, answer, at):
        heard, sources = live.choose(self.st, self.entry, answer, NOON + at)
        self.entry = json.loads(json.dumps(live.settle(self.entry, NOON + at, heard, heard, None, sources)))
        return heard.get("title") or heard["note"]

    def song(self, **more):
        return {**A, "started": NOON, "duration": 300, **more}

    def test_a_song_with_most_of_it_to_come_stays_until_it_is_nearly_out(self):
        self.look(self.song(), 60)
        said = [self.look(SHOW, at) for at in (90, 150, 300 - live.DROPPED - 1, 300 - live.DROPPED, 300)]
        self.assertEqual(said, [A["title"]] * 3 + [SHOW["title"]] * 2)
        self.assertEqual(self.entry["since"], NOON + 60)

    def test_it_does_not_keep_the_show_that_has_just_ended(self):
        self.look(self.song(show="Morning Mix"), 60)
        self.assertEqual(self.look({"note": np.NOTHING}, 90), A["title"])
        self.assertNotIn("show", self.entry["heard"])       # the guide's comes in its place (`with_guide_show`)

    def test_the_next_song_takes_its_place_at_once(self):
        self.look(self.song(), 60)
        self.look(SHOW, 90)
        self.assertEqual(self.look({**B, "started": NOON + 80, "duration": 200}, 120), B["title"])

    def test_where_the_feed_names_no_show_either(self):
        self.look(self.song(), 60)
        self.assertEqual(self.look({"note": np.NOTHING}, 90), A["title"])
        self.assertEqual(self.look({"note": "Station break"}, 120), "Station break")

    def test_a_length_that_was_looked_up_holds_no_song(self):
        with mock.patch.dict(np.FEEDS, {self.st.feed: lambda st: {**A, "started": NOON}}), \
                mock.patch.object(np, "with_length", lambda info: {**info, "duration": 300}):
            answer = np.ask_feed(self.st)
        self.assertTrue(answer["looked_up"])
        self.look(answer, 60)
        self.assertNotIn("looked_up", self.entry["heard"])      # it is no part of the card
        self.assertEqual(self.look(SHOW, 90), SHOW["title"])
        # the next song, with the station's own length, is held again
        self.look(self.song(started=NOON + 100), 120)
        self.assertEqual(self.look(SHOW, 150), A["title"])

    def test_only_with_the_station_s_own_start_and_length_and_measured_times(self):
        for more in ({"started": None}, {"duration": None}):
            self.entry = None
            self.look(self.song(**more), 60)
            self.assertEqual(self.look(SHOW, 90), SHOW["title"], more)
        for name in ("KEXP", "WWOZ", "WXPN", "104.5 Dave FM", "WNCU"):      # a start alone, or times nobody measured
            self.entry, self.st = None, named(name)
            self.look(self.song(), 60)
            self.assertEqual(self.look(SHOW, 90), SHOW["title"], name)


class FallingBack(unittest.TestCase):
    """A stream that goes back to an old line from another show (WKCR, #415)."""
    BACH = {"title": "Two-Part Invention No. 6", "artist": "Béla Fleck", "show": "BACHFEST"}
    OLD = {"title": "Again", "artist": "Fetty Wap", "show": "Offbeat"}

    def setUp(self):
        self.entry, self.at, self.st = None, NOON, named("WKCR")
        self.guide = mock.Mock(on_now=lambda st, at: self.on)
        self.on = {"title": "Bachfest", "start": NOON - 9000, "end": NOON + 9000}

    def look(self, line):
        self.at += 60
        heard, sources = live.choose(self.st, self.entry, line, self.at, live.guide_show(self.guide, self.st, self.at))
        info = live.with_guide_show(self.guide, self.st, heard, self.at)
        self.entry = json.loads(json.dumps(live.settle(self.entry, self.at, info, heard, None, sources)))
        return info.get("title")

    def test_an_old_line_from_another_show_leaves_the_piece_it_broke_into(self):
        """WKCR on 30 and 31 Dec 2026: 22 of the 24 times the very same piece was back within three minutes (#567)."""
        self.assertEqual([self.look(line) for line in (self.BACH, self.OLD, self.OLD, self.BACH, self.OLD, self.BACH)], [self.BACH["title"]] * 6)
        self.assertEqual(self.entry["since"], NOON + 60)            # the piece did not start again

    def test_for_a_few_minutes_and_then_the_show_comes(self):
        """The piece may have ended behind the old line, and nothing says so."""
        self.assertEqual([self.look(line) for line in (self.BACH, self.OLD, self.OLD, {"note": np.NOTHING}, self.OLD, self.OLD)],
                         [self.BACH["title"]] * 4 + ["Bachfest"] * 2)
        self.assertEqual([self.look(line) for line in (self.OLD, self.BACH, self.OLD)], ["Bachfest"] + [self.BACH["title"]] * 2)
        self.assertEqual(self.entry["since"], NOON + 60)

    def test_an_old_line_keeps_no_piece_of_a_show_that_is_over(self):
        self.look(self.BACH)
        self.assertEqual(self.look(self.OLD), self.BACH["title"])
        self.on = {**self.on, "title": "Jazz Profiles"}
        self.assertEqual(self.look(self.OLD), "Jazz Profiles")

    def test_an_old_line_does_not_make_the_piece_stay_past_its_time(self):
        self.look(self.BACH)
        came, longest = self.at, self.st.trait("longest_piece") * 60
        for i in range(20):                                         # named every other look, for longer than it can last
            self.look(self.OLD if i % 2 else self.BACH)
            self.assertEqual(live.is_over(self.st, self.entry, self.at), self.at > came + longest)

    def test_a_connection_that_is_told_nothing_leaves_the_piece_that_is_on(self):
        nothing = {"note": np.NOTHING}
        self.assertEqual([self.look(line) for line in (nothing, self.BACH, nothing, nothing, self.BACH, nothing)],
                         ["Bachfest"] + [self.BACH["title"]] * 5)
        self.assertEqual(self.entry["since"], NOON + 120)           # the piece did not start again
        self.assertEqual(self.look({**self.BACH, "title": "Air"}), "Air")
        self.on = {**self.on, "title": "Jazz Profiles"}             # the piece's show is over
        self.assertEqual(self.look(nothing), "Jazz Profiles")
        self.assertEqual(self.look(nothing), "Jazz Profiles")

    def test_told_nothing_for_long_the_piece_goes_when_its_time_is_up(self):
        self.look(self.BACH)
        came, longest = self.at, self.st.trait("longest_piece") * 60
        over = []
        for _ in range(20):
            self.look({"note": np.NOTHING})
            over.append(live.is_over(self.st, self.entry, self.at) == (self.at > came + longest))
        self.assertTrue(all(over))

    def test_told_nothing_without_a_guide_or_on_another_station(self):
        self.on = None
        self.look(self.BACH)
        self.assertEqual(self.look({"note": np.NOTHING}), self.BACH["title"])
        self.st = named("WFMU")
        self.assertIsNone(self.look({"note": np.NOTHING}))

    def test_it_is_believed_until_the_stream_and_the_guide_have_agreed(self):
        self.assertEqual(self.look(self.OLD), "Again")
        self.look(self.BACH)
        self.assertEqual(self.look(self.OLD), self.BACH["title"])
        self.on = {**self.on, "title": "Jazz Profiles"}             # the next show, which it has not named
        self.assertEqual(self.look({**self.OLD, "title": "Trap Queen"}), "Trap Queen")

    def test_a_line_left_out_all_through_one_show_is_an_old_one_in_the_next(self):
        bach = lambda title: {"title": title, "artist": "Johann Sebastian Bach", "show": "BACHFEST"}
        shown = lambda *lines: [self.look(line) for line in lines]
        self.assertEqual(shown(bach("Air"), self.OLD, bach("Suite"), self.OLD, bach("Fugue")), ["Air", "Air", "Suite", "Suite", "Fugue"])
        self.on = {**self.on, "end": self.at + 600}                 # its last minutes, when a line may be the next show's
        self.assertEqual(shown(self.OLD), ["Fugue"])
        self.on = {**self.on, "title": "Jazz Profiles", "end": NOON + 20000}
        jazz = {"title": "The Sidewinder", "artist": "Lee Morgan", "show": "Jazz Profiles"}
        self.assertEqual(shown(self.OLD, self.OLD, jazz, self.OLD, jazz), ["Jazz Profiles"] * 2 + ["The Sidewinder"] * 3)
        self.on = None                                              # and where the guide knows nothing
        self.assertEqual(self.look(self.OLD), "The Sidewinder")
        self.at += live.STILL_NAMED
        self.assertIsNone(self.look(self.OLD))
        self.assertEqual(len(self.entry["sources"]["hidden"]), 1)

    def test_a_show_that_came_long_before_its_time_has_its_piece_shown_once_it_is_due(self):
        self.look(self.BACH)
        jazz = {"title": "The Sidewinder", "artist": "Lee Morgan", "show": "Jazz Profiles"}
        self.assertEqual([self.look(jazz) for _ in range(4)], [self.BACH["title"]] * 3 + ["Bachfest"])
        self.on = {**self.on, "title": "Jazz Profiles"}
        self.assertEqual(self.look(jazz), "The Sidewinder")

    def test_the_lines_left_out_are_kept_to_a_number(self):
        self.look(self.BACH)
        for i in range(live.LINES_KEPT + 5):
            self.look({**self.OLD, "title": f"Again {i}"})
        self.assertEqual(len(self.entry["sources"]["hidden"]), live.LINES_KEPT)

    def test_an_old_line_from_this_very_show_leaves_the_piece_that_is_on(self):
        line = lambda title: {"title": title, "artist": "Johann Sebastian Bach", "show": "BACHFEST"}
        old, suite, flute = line("Erfreut euch, ihr Herzen"), line("Cello Suite No.5: 4. Sarabande"), line("Flute Sonata: I. Adagio")
        shown = lambda *lines: [self.look(x)[:7] for x in lines]
        # The first time nobody can tell, and the piece it broke into comes back.
        self.assertEqual(shown(suite, old, suite, flute), ["Cello S", "Erfreut", "Cello S", "Flute S"])
        self.assertEqual(shown(old, old, flute, old), ["Flute S"] * 4)
        self.assertEqual(self.entry["since"], self.at - 240)        # the piece did not start again
        self.assertEqual(self.entry["at"], self.at)
        for i in range(live.LINES_KEPT * 2):                        # nor is it forgotten while it keeps coming
            self.assertEqual(shown(line(f"Invention {i}"), old), ["Inventi"] * 2)

    def test_an_old_line_does_not_take_turns_with_a_long_piece(self):
        line = lambda title: {"title": title, "artist": "Johann Sebastian Bach", "show": "BACHFEST"}
        old, sonata, cantata = line("Erfreut euch, ihr Herzen"), line("Sonata in B minor"), line("Gelobet seist du")
        shown = lambda *lines: [self.look(x)[:7] for x in lines]
        self.assertEqual(shown(sonata, sonata, sonata, old, sonata), ["Sonata "] * 3 + ["Erfreut", "Sonata "])
        came = self.entry["since"]
        self.assertEqual(shown(old, sonata, old, old, sonata, old), ["Sonata "] * 6)
        self.assertEqual(self.entry["since"], came)
        self.assertEqual(shown(cantata, old, cantata), ["Gelobet"] * 3)

    def test_a_piece_first_heard_after_an_old_line_wins_by_staying(self):
        """After a restart the old line may be the first that is heard, and for longer than the piece so far."""
        line = lambda title: {"title": title, "artist": "Johann Sebastian Bach", "show": "BACHFEST"}
        old, sonata = line("Erfreut euch, ihr Herzen"), line("Sonata in B minor")
        shown = [self.look(x)[:7] for x in (old, old, sonata, old, sonata, sonata, sonata, sonata, old, sonata)]
        self.assertEqual(shown[-3:], ["Sonata "] * 3)

    def seen(self, *looks):
        """What the card says after each of these looks, (line, how many), without the repeats: a piece past its time gives
        way to the show, as on the page."""
        said = []
        for title, times in looks:
            for _ in range(times):
                self.look({"title": title, "artist": "Johann Sebastian Bach", "show": "BACHFEST"})
                info = self.entry["info"]
                on = "show" if info.get("kind") == np.PROGRAMME or live.is_over(self.st, self.entry, self.at) else info.get("title")
                said += [on] if said[-1:] != [on] else []
        return said

    def test_a_title_left_standing_does_not_win_back_the_card_by_how_often_it_was_named(self):
        """WKCR on 29 Dec 2026, as the Mac's new connections had it and then as the public site's."""
        old, first, second, third = "Wie will ich lustig lachen", "Ewigkeit, du machst", "Gott ist gerecht", "Wacht auf"
        self.assertEqual(self.seen((old, 94), (first, 3), (old, 12), (second, 2), (old, 60)), [old, "show", first, second, "show"])
        self.entry = None
        self.assertEqual(self.seen((old, 94), (first, 2), (old, 13), (second, 1), (third, 1), (old, 60)),
                         [old, "show", first, second, third, "show"])

    def test_a_piece_named_for_one_look_stays_its_time_and_then_the_show_comes(self):
        """The evening of 28 Dec 2026: "Prelude" for one look, 131 minutes into a line that then came back."""
        self.assertEqual(self.seen(("Mein Jesu", 131), ("Prelude", 1), ("Mein Jesu", 14)), ["Mein Jesu", "show", "Prelude"])
        self.assertEqual(self.seen(("Mein Jesu", 10), ("Toccata", 1), ("Mein Jesu", 3)), ["Prelude", "show", "Toccata"])

    def test_a_long_piece_past_its_time_is_not_beaten_by_an_old_line(self):
        """The sonata of 43 minutes on 28 Dec 2026, from a start at which nobody knew the old line: it has the card for its
        first look or two only, and the piece gets no second quarter of an hour."""
        self.assertEqual(self.seen(("Sonata", 20), ("Erfreut euch", 1), ("Sonata", 5), ("Erfreut euch", 2), ("Sonata", 15)),
                         ["Sonata", "show", "Erfreut euch", "show"])
        self.entry = None
        self.assertEqual(self.seen(("Sonata", 11), ("Erfreut euch", 1), ("Sonata", 3)), ["Sonata", "Erfreut euch", "Sonata"])
        self.assertEqual(self.seen(("Sonata", 9), ("Erfreut euch", 1), ("Sonata", 9)), ["Sonata", "show"])

    def test_a_title_without_an_artist_is_no_line_and_no_fault(self):
        self.look(self.BACH)
        self.assertEqual(self.look({"title": "Station break"}), "Station break")
        self.assertEqual(self.entry["since"], self.at)

    def test_what_was_kept_before_looks_were_counted_is_read(self):
        self.look(self.BACH)
        self.entry["sources"].pop("looks")
        self.entry["sources"].pop("first")
        self.assertEqual([self.look(line) for line in ({**self.BACH, "title": "Air"}, self.BACH)], ["Air", self.BACH["title"]])

    def test_two_movements_told_apart_in_brackets_are_two_lines(self):
        titles = ["Suite No. 2 (Prelude)", "Air", "Toccata", "Suite No. 2 (Gigue)"]
        self.assertEqual([self.look({**self.BACH, "title": title}) for title in titles], titles)

    def test_where_no_stream_falls_back_a_song_may_be_played_again(self):
        self.st, line = named("WFMU"), lambda title: {"title": title, "artist": "Someone", "show": "Wake"}
        self.assertEqual([self.look(line(title)) for title in "ABCA"], list("ABCA"))
        self.assertNotIn("sources", self.entry)

    def test_the_lines_kept_are_few(self):
        for i in range(live.LINES_KEPT + 5):
            self.look({**self.BACH, "title": f"Invention {i}"})
        self.assertEqual(len(self.entry["sources"]["lines"]), live.LINES_KEPT)
        self.assertEqual(self.look({**self.BACH, "title": "Invention 0"}), "Invention 0")

    def test_the_next_show_may_come_early(self):
        self.look(self.BACH)
        self.on["end"] = self.at + 60 + live.SHOW_CHANGES
        self.assertEqual(self.look(self.OLD), "Again")

    def test_without_a_sure_guide_or_on_another_station_the_line_stands(self):
        self.look(self.BACH)
        sure = self.on
        for on in (None, {**sure, "usual": True}, {**sure, "always": True}):
            self.on = on
            self.assertEqual(self.look(self.OLD), "Again")
        self.on, self.st = sure, named("WFMU")
        self.assertEqual(self.look(self.OLD), "Again")

    def test_the_mac_asks_its_guide(self):
        said = {"line": self.BACH}
        cache = live.NowPlayingCache([self.st], guide=mock.Mock(
            on_now=lambda st, at: {**self.on, "end": at + 9000}, now_and_next=lambda st, at: (None, None)))
        with mock.patch.object(live, "ask", lambda st: dict(said["line"])):
            cache._fetch(self.st)
            said["line"] = self.OLD
            cache._fetch(self.st)
            self.assertEqual(cache._entries[self.st.slot]["info"]["title"], self.BACH["title"])
            cache._entries[self.st.slot]["sources"]["told"] -= live.STILL_NAMED + 1
            cache._fetch(self.st)
        self.assertEqual(cache._entries[self.st.slot]["info"]["title"], "Bachfest")

    def test_a_piece_kept_on_the_mac_s_card_is_not_heard_again_for_the_status_page(self):
        said = {"line": self.BACH}
        cache = live.NowPlayingCache([self.st])
        with mock.patch.object(live, "ask", lambda st: dict(said["line"])):
            cache._fetch(self.st)
            first = dict(cache._health[self.st.slot])
            said["line"] = {"note": np.NOTHING}
            cache._fetch(self.st)
        self.assertEqual(cache._entries[self.st.slot]["info"]["title"], self.BACH["title"])
        now = cache._health[self.st.slot]
        self.assertEqual(now["heard"], first["heard"])
        self.assertGreater(now["good"], first["good"])

    def test_what_a_look_is_said_to_have_named(self):
        nothing = {"note": np.NOTHING}
        self.assertEqual(live.named_in(nothing, self.BACH), nothing)
        for answer in (self.OLD, {**nothing, "stream": self.BACH}):
            self.assertEqual(live.named_in(answer, self.BACH), self.BACH)
        stood_in = {"feed_error": "down", "stream": {}}               # the stream stood in and named no song
        self.assertEqual(live.named_in(stood_in, self.BACH), stood_in)


class Unseen(unittest.TestCase):
    def test_characters_nobody_can_see_are_taken_out(self):
        self.assertEqual(np.visible("La\U000e0031ufey"), "Laufey")
        self.assertEqual(np.visible("\ufeffBj\u00f6rk\u200b \u200eX\u00ad"), "Bj\u00f6rk X")
        for kept in ("\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645", "\U0001f469\u200d\U0001f3a4", "Beyonc\u00e9 - \u201cHalo\u201d"):
            self.assertEqual(np.visible(kept), kept)

    def test_in_a_feed_a_stream_and_a_guide(self):
        st = named("KEXP")
        with mock.patch.dict(np.FEEDS, {st.feed: lambda st: {"title": "Christmas\u200b Dreaming", "artist": "La\U000e0031ufey", "album": "\u200b"}}):
            self.assertEqual(np.ask_feed(st), {"title": "Christmas Dreaming", "artist": "Laufey"})
        self.assertEqual(np.parse_stream_song(named("WYEP"), "La\U000e0031ufey - Silver Bells")["artist"], "Laufey")
        self.assertEqual(schedule._show(1, 2, "Early\u200b", "E\u200bva")["host"], "Eva")


class WebSpelling(unittest.TestCase):
    """Names with web codes, or with bytes read as the wrong alphabet, all but the last four as real feeds sent them in Dec 2026."""
    NAMES = (("Martha Reeves &amp; The Vandellas", "Martha Reeves & The Vandellas"), ("Digital Love -&gt; Dripfield", "Digital Love -> Dripfield"),
             ("There\x92s No Place Like Home", "There\u2019s No Place Like Home"), ("\x93T\x94 Plays It Cool", "\u201cT\u201d Plays It Cool"),
             ("Sin\xc4\x93ad O'Connor", "Sin\u0113ad O'Connor"), ("Eric \xe2\x80\x9cthe\xe2\x80\x9d Taylor", "Eric \u201cthe\u201d Taylor"),
             ("Simon &amp;amp; Garfunkel", "Simon & Garfunkel"), ("It&#39;s &#x22;On&#34;", "It's \"On\""),
             ("Beyonc\u00e9\x92s", "Beyonc\u00e9\u2019s"), ("Lau&shy;fey", "Laufey"))
    PLAIN = ("R&B", "AT&T; Live", "Rock &copy That", "A &lt B", "Bj\u00f6rk", "Se\u00f1or & Se\u00f1ora", "Mot\u00f6rhead &", "\u4e2d\u6587", "a;b&c;")

    def test_names(self):
        for sent, name in self.NAMES:
            self.assertEqual(np.in_letters(sent), name)
        for name in self.PLAIN:
            self.assertEqual(np.in_letters(name), name)

    def test_in_a_feed_and_in_a_stream(self):
        st = named("KEXP")
        for sent, name in self.NAMES:
            with mock.patch.dict(np.FEEDS, {st.feed: lambda st, sent=sent: {"title": sent, "artist": sent, "album": sent, "show": sent, "art": "https://x/a?b&amp;c"}}):
                info = np.ask_feed(st)
            self.assertEqual([info[key] for key in ("title", "artist", "album")], [name] * 3)
            self.assertEqual(info["art"], "https://x/a?b&amp;c")
            self.assertEqual(np.parse_stream_song(named("WYEP"), f"{sent} - Silver Bells"), {"title": "Silver Bells", "artist": name})


class Alike(unittest.TestCase):
    def test_spellings_of_one_song(self):
        song = lambda title, artist: {"title": title, "artist": artist}
        for a, b in ((song("Christmas Time (Is Here Again)", "The Beatles"), song("Christmas Time", "Beatles")),
                     (song("It's Cliched", "HMHB"), song("Its Clich\u00e9d", "HMHB")),
                     (song("Wish You Were Here - 2011 Remaster", "Pink Floyd"), song("Wish You Were Here", "Pink Floyd")),
                     (song("!!!", "A"), song("!!!", "A"))):
            self.assertTrue(np.same_song(a, b), (a, b))
        for a, b in ((song("Suite Part 1", "A"), song("Suite Part 2", "A")), (song("Hallelujah", "Cohen"), song("Hallelujah", "Buckley")),
                     (song("Socks", "JD McPherson"), song("Santa", "JD McPherson"))):
            self.assertFalse(np.same_song(a, b), (a, b))


class StreamTitles(unittest.TestCase):
    """Titles as they came on 24 Dec 2026."""
    def test_songs(self):
        for station, text, title, artist in (
                ("KUTX", "Good Morning Blues - Ella Fitzgerald", "Good Morning Blues", "Ella Fitzgerald"),
                ("WYEP", "Valerie June - Winter Wonderland", "Winter Wonderland", "Valerie June"),
                ("The Current", "Winter Wonderland-Dave Brubeck", "Winter Wonderland", "Dave Brubeck"),
                ("WMSE", "I Want to Be Alone on Christmas (Here with You) by Testa Rosa",
                 "I Want to Be Alone on Christmas (Here with You)", "Testa Rosa")):
            self.assertEqual(np.parse_stream_song(named(station), text), {"title": title, "artist": artist})

    def test_what_is_not_a_song(self):
        for station, text in (("KUTX", "THIS STATION WILL CONTINUE AFTER THIS BREAK"), ("KUTX", "You are Listening to"),
                              ("KUTX", "The Austin Music Experience - KUTX 98.9"), ("The Current", "The Current-"),
                              ("KUTX", "Playlist Videos 1A and more at kutx.org - https://kutx.org/"),
                              ("WMSE", "Poundcake Punk with Jack Hervert"), ("WYEP", "")):
            self.assertEqual(np.parse_stream_song(named(station), text), {}, text)


class Secure(unittest.TestCase):
    def test_a_stream_may_use_an_older_key_exchange_and_never_a_bad_certificate(self):
        plain, stream = np._TLS, np._STREAM_TLS
        names = lambda context: {c["name"] for c in context.get_ciphers()}
        self.assertEqual(names(stream) - names(plain), {"AES256-GCM-SHA384", "AES128-GCM-SHA256"})
        self.assertEqual(names(plain) - names(stream), set())
        self.assertTrue(stream.check_hostname)
        self.assertEqual(stream.verify_mode, ssl.CERT_REQUIRED)


class Asking(unittest.TestCase):
    def setUp(self):
        np._LOOKED.clear()
        self.addCleanup(np._LOOKED.clear)

    def ask(self, feed, stream):
        with mock.patch.object(np, "ask_feed", **feed), mock.patch.object(np, "read_icy_title", **stream), \
                mock.patch.object(np, "song_length", return_value=200):
            return live.ask(named("WYEP"))

    def test_both_are_asked_and_a_song_in_the_stream_gets_its_length(self):
        self.assertEqual(self.ask({"return_value": SHOW}, {"return_value": "Marfa - Waco"}),
                         {**SHOW, "stream": {**C, "duration": 200}})

    def test_either_may_fail(self):
        down = {"side_effect": OSError("no")}
        self.assertEqual(self.ask({"return_value": SHOW}, down), SHOW)
        np._LOOKED.clear()
        self.assertEqual(self.ask(down, {"return_value": "Marfa - Waco"})["stream"]["title"], "Waco")
        np._LOOKED.clear()
        self.assertIn("no", self.ask(down, {"return_value": "Marfa - Waco"})["feed_error"])
        np._LOOKED.clear()
        self.assertEqual(self.ask(down, {"return_value": ""}),        # a stream that answers and names no song
                         {"feed_error": "OSError: no", "stream": {}})
        np._LOOKED.clear()
        with self.assertRaises(OSError):
            self.ask(down, down)

    def test_a_look_at_the_stream_alone_goes_with_what_the_feed_said_last(self):
        np._PAGE_SAID.clear()
        self.addCleanup(np._PAGE_SAID.clear)
        st = named("WMSE")
        unasked = mock.patch.object(np, "ask_feed", side_effect=AssertionError("the feed was asked"))
        with mock.patch.object(np, "read_icy_title", return_value="Waco by Marfa"), mock.patch.object(np, "song_length", return_value=200):
            with unasked, self.assertRaises(np.guest.NotYet):      # nothing to set the stream against
                live.listen_again(st)
            np._LOOKED.clear()
            with mock.patch.object(np, "ask_feed", return_value=fed(A)):
                live.ask(st)
            np._LOOKED.clear()
            with unasked:
                self.assertEqual(live.listen_again(st), {**fed(A), "stream": {**C, "duration": 200}})
                with self.assertRaises(np.guest.NotYet):            # too soon for the stream: nothing was learnt
                    live.listen_again(st)
            np._LOOKED.clear()
            with mock.patch.object(np, "ask_feed", side_effect=OSError("no")):
                live.ask(st)
            np._LOOKED.clear()
            with unasked:
                self.assertEqual(live.listen_again(st)["feed_error"], "OSError: no")

    def test_a_feed_that_the_stream_stands_in_for_still_shows_as_failing(self):
        well = live.settle_health(None, NOON, heard=fed(A))
        ill = live.settle_health(well, NOON + 60, heard=A, broken="OSError: no")
        ill = live.settle_health(ill, NOON + 120, heard=A, broken="OSError: no")
        self.assertEqual((ill["good"], ill["failing_since"], ill["error"]), (NOON, NOON + 60, "OSError: no"))
        entry = live.settle(None, NOON + 120, A, A)
        self.assertEqual(live.health_row(named("WYEP"), entry, ill)["state"], "failing")
        self.assertIsNone(live.settle_health(ill, NOON + 180, heard=fed(A))["failing_since"])
        self.assertNotIn("feed_error", live.choose(named("WYEP"), None, {"feed_error": "x", "stream": A}, NOON)[0])

    def test_a_failing_feed_does_not_make_every_other_look_fail(self):
        clock, looks, st = [1000.0], [], named("The Current")
        entry = None
        with mock.patch.object(np, "ask_feed", side_effect=OSError("no")), mock.patch.object(np, "song_length", return_value=200), \
                mock.patch.object(np, "read_icy_title", side_effect=lambda url: looks.append(clock[0]) or "Waco-Marfa"), \
                mock.patch.object(np.time, "monotonic", lambda: clock[0]):
            for _ in range(6):
                heard, sources = live.choose(st, entry, live.ask(st), NOON + clock[0])
                entry = live.settle(entry, NOON + clock[0], heard, heard, None, sources)
                self.assertEqual((heard["title"], entry["stale"]), ("Waco", False))
                clock[0] += 20
        self.assertEqual(looks, [1000, 1040, 1080])         # and the stream is asked no more often for it

    def test_the_stream_is_left_alone_between_looks(self):
        self.ask({"return_value": SHOW}, {"return_value": "Marfa - Waco"})
        self.assertNotIn("stream", self.ask({"return_value": SHOW}, {"side_effect": AssertionError("asked too soon")}))


if __name__ == "__main__":
    unittest.main()
