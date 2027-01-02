import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from onair import nowplaying
from tests.lineup import named
from tools import hop_watch as h

# By what the tool asks of them. KUTX: a measured delay, lengths, no advert. WFMU: stream only, an hour for long pieces.
KUTX, WFMU, KEXP, CURRENT, KXLU, WKCR = (named(n) for n in ("KUTX", "WFMU", "KEXP", "The Current", "KXLU", "WKCR"))
SHOW = {"title": "A Show", "kind": nowplaying.PROGRAMME}


def song(title, **more):
    return {"title": title, "artist": f"{title} Band", **more}


def card(st, at, what, **more):
    return {"type": "card", "site": "public", "station": st.name, "at": at, **what, **more}


def recording(until, *cards, start=0, without=()):
    """Looks every 10 s, but for the times in `without`, and what was written down."""
    polls = [{"type": "poll", "site": "public", "at": at} for at in range(start, until + 1, 10)
             if not any(a < at < b for a, b in without)]
    return sorted([*cards, *polls], key=lambda e: e["at"])


def titles(st, *said, start=0, end=5000):
    return [{"type": "connect", "station": st.name, "at": start, "text": True},
            *({"type": "title", "station": st.name, "at": at, "text": text} for at, text in said),
            {"type": "end", "station": st.name, "at": end}]


def breaks(st, *cards, until=2000, **more):
    return h.Report([recording(until, *cards, **more)], [st]).breaks


def why(st, *cards):
    return [b.why for _, b in breaks(st, *cards)]


class Leaving(unittest.TestCase):
    def test_a_break_is_a_fresh_card_that_stays_without_a_song(self):
        (_, one), = breaks(KUTX, card(KUTX, 0, song("One")), card(KUTX, 200, SHOW), card(KUTX, 300, song("Two")))
        self.assertEqual((one.start, one.leave, one.back), (200, 220, 300))
        self.assertEqual(breaks(KUTX, card(KUTX, 0, song("One")), card(KUTX, 200, SHOW), card(KUTX, 210, song("Two"))), [])
        self.assertEqual(breaks(KUTX, card(KUTX, 0, song("One")), card(KUTX, 200, song("Two"))), [])

    def test_a_lost_feed_is_no_break(self):
        for lost in ({**song("One"), "stale": True}, {"note": h.UNAVAILABLE}, {**SHOW, "stale": True}):
            self.assertEqual(breaks(KUTX, card(KUTX, 0, song("One")), card(KUTX, 200, lost)), [])
            # nor when it comes back with no song: when that began is not known
            self.assertEqual(breaks(KUTX, card(KUTX, 0, song("One")), card(KUTX, 200, lost), card(KUTX, 300, SHOW)), [])

    def test_a_hole_in_the_recording_carries_nothing_over(self):
        cards = card(KUTX, 0, song("One")), card(KUTX, 300, SHOW), card(KUTX, 700, song("Two"))
        self.assertEqual(len(breaks(KUTX, *cards)), 1)
        self.assertEqual(breaks(KUTX, *cards, without=[(200, 400)]), [])
        (_, one), = breaks(KUTX, *cards, without=[(500, 600)])
        self.assertIsNone(one.back)                                 # its next song came after the hole
        (_, one), = breaks(KUTX, *cards, without=[(500, 550)])
        self.assertEqual(one.back, 700)                             # a minute or less is no hole

    def test_a_talk_programme_is_no_break(self):
        cards = card(WFMU, 0, song("One")), card(WFMU, 200, SHOW, guide="Techtonic")
        report = h.Report([recording(900, *cards)], [WFMU])
        self.assertTrue(report.breaks[0][1].talk)
        self.assertEqual(report.of(WFMU), [])

    def test_no_place_is_looked_for_once_it_is_a_talk_show(self):
        (_, one), = breaks(KUTX, card(KUTX, 0, song("One")), card(KUTX, 200, SHOW), until=3000)
        self.assertEqual(one.until, 200 + h.TALK_SHOW)


class Why(unittest.TestCase):
    LONG = {"started": 10, "duration": 180}

    def test_the_known_length_ran_out(self):
        self.assertEqual(why(KUTX, card(KUTX, 20, song("One", **self.LONG)), card(KUTX, 230, SHOW)), ["length"])

    def test_the_station_said_so_first(self):
        self.assertEqual(why(KUTX, card(KUTX, 20, song("One", **self.LONG)), card(KUTX, 120, SHOW)), ["fact"])
        self.assertEqual(why(KEXP, card(KEXP, 20, song("One", **self.LONG)), card(KEXP, 230, {"note": "Air break"})), ["fact"])

    def test_with_no_length_the_usual_one_was_a_guess(self):
        none = {"started": 10, "duration": None}
        self.assertEqual(why(KUTX, card(KUTX, 20, song("One", **none)), card(KUTX, 340, SHOW)), ["guess"])
        self.assertEqual(why(KUTX, card(KUTX, 20, song("One", **none)), card(KUTX, 200, SHOW)), ["fact"])

    def test_a_length_that_was_found_later_counts(self):
        self.assertEqual(why(KUTX, card(KUTX, 20, song("One", started=10, duration=None)),
                             card(KUTX, 40, song("One", **self.LONG)), card(KUTX, 230, SHOW)), ["length"])

    def test_where_pieces_run_long_only_the_stream_ends_one_with_no_length(self):
        one = song("One", duration=None)
        cards = card(WFMU, 0, song("Zero", duration=None)), card(WFMU, 100, one)
        self.assertEqual(why(WFMU, *cards, card(WFMU, 1000, SHOW)), ["fact"])

    def test_an_old_recording_without_lengths_cannot_say(self):
        self.assertEqual(why(KUTX, card(KUTX, 20, song("One", started=10)), card(KUTX, 340, SHOW)), ["unknown"])
        self.assertEqual(why(KEXP, card(KEXP, 20, song("One", started=10)), card(KEXP, 340, {"note": "Air break"})), ["fact"])

    def test_a_song_up_from_the_start_with_no_start_time_cannot_say(self):
        self.assertEqual(why(WKCR, card(WKCR, 0, song("One", duration=None)), card(WKCR, 200, SHOW)), ["unknown"])

    def test_the_feed_is_judged_by_when_it_spoke_not_by_when_a_listener_came_to_it(self):
        one = song("One", duration=None)
        self.assertEqual(why(CURRENT, card(CURRENT, 0, song("Zero", duration=None)), card(CURRENT, 10, one),
                             card(CURRENT, 310, SHOW, live_at=335, starts_behind=10, before=one)), ["fact"])


class Landing(unittest.TestCase):
    def openings(self, st, *cards, until=2000):
        return [(o.start, o.end) for s in h.Report([recording(until, *cards)], [st]).stretches
                for o in s.courses[st.name].openings]

    def test_a_song_is_on_offer_from_when_a_new_listener_hears_it_begin(self):
        self.assertEqual(self.openings(WFMU, card(WFMU, 100, song("One"), live_at=110, starts_behind=2)), [(112, 157)])
        self.assertEqual(self.openings(WFMU, card(WFMU, 130, song("One"), live_at=110, starts_behind=2)), [(130, 157)])
        self.assertEqual(self.openings(WFMU, card(WFMU, 160, song("One"), live_at=110, starts_behind=2)), [])

    def test_a_start_time_counts_only_where_the_delay_was_measured(self):
        self.assertEqual(self.openings(KUTX, card(KUTX, 100, song("One"), started=90)), [(100, 135)])
        self.assertEqual(self.openings(KXLU, card(KXLU, 100, song("One"), started=90)), [])

    def test_a_stream_that_may_open_with_an_advert_is_never_landed_on(self):
        self.assertTrue(h.may_open_with_advert(KEXP))
        self.assertEqual(self.openings(KEXP, card(KEXP, 100, song("One"), started=90)), [])

    def test_a_stale_card_is_never_landed_on(self):
        self.assertEqual(self.openings(KUTX, card(KUTX, 100, song("One"), started=90, stale=True)), [])

    def test_of_two_that_start_at_once_the_newest_is_taken_and_else_the_order_is_fixed(self):
        cards = [card(WFMU, 100, song("One"), live_at=108, starts_behind=2),
                 card(KUTX, 100, song("Two"), started=100), card(CURRENT, 100, song("Three"), started=100)]
        stretch, = h.Report([recording(2000, *cards)], [WFMU, KUTX, CURRENT]).stretches
        self.assertEqual([o.station for o in h.places(stretch, KXLU, 115, 160)], [WFMU.name, KUTX.name, CURRENT.name])
        self.assertEqual([o.station for o in h.places(stretch, KUTX, 100, 145)], [CURRENT.name])
        self.assertEqual([o.station for o in h.places(stretch, KUTX, 115, 160, alike=True)], [CURRENT.name])
        self.assertEqual(h.places(stretch, KXLU, 400, 445), [])


class Listener(unittest.TestCase):
    """WFMU breaks at 200 and has its next song at 300. KUTX has a new song at 210, and breaks at 500."""

    def setUp(self):
        self.stretch, = h.Report([recording(
            1000, card(WFMU, 0, song("One")), card(WFMU, 200, SHOW), card(WFMU, 300, song("Two")),
            card(KUTX, 0, song("Three")), card(KUTX, 210, song("Four"), started=205), card(KUTX, 500, SHOW),
            card(KUTX, 540, song("Five"), started=530))], [WFMU, KUTX]).stretches

    def hops(self, returns, stay):
        return [(x.at, x.source, x.to, x.why == "back") for x in h.follow(self.stretch, WFMU, h.Habit(returns, stay))]

    def test_it_comes_back_when_the_music_is_back(self):
        self.assertEqual(self.hops(True, 0), [(220, WFMU.name, KUTX.name, False), (300, KUTX.name, WFMU.name, True)])

    def test_the_shortest_stay_puts_the_way_back_off(self):
        self.assertEqual(self.hops(True, 180)[1], (400, KUTX.name, WFMU.name, True))
        self.assertEqual(h.follow(self.stretch, WFMU, h.Habit(True, 180))[1].into, 100)

    def test_it_stays_and_leaves_that_station_only_for_another(self):
        self.assertEqual(self.hops(False, 0), [(220, WFMU.name, KUTX.name, False)])     # WFMU's song is too old by 520

    def test_the_time_is_shared_out(self):
        hops = h.follow(self.stretch, WFMU, h.Habit(True, 0))
        self.assertEqual(h.legs(self.stretch, WFMU.name, hops),
                         [(WFMU.name, 0, 220), (KUTX.name, 220, 300), (WFMU.name, 300, 1000)])

    def test_with_the_same_kind_of_music_only_there_is_no_place(self):
        self.assertEqual(h.follow(self.stretch, WFMU, h.Habit(True, 0, alike=True)), [])


class Truth(unittest.TestCase):
    ONE, TWO = song("One"), song("Two")
    SAID = ((0, "Zero by Zero Band"), (100, "One by One Band"), (300, ""), (400, "Two by Two Band"))

    def test_what_the_stream_had_on(self):
        heard = h.Heard(WFMU, [titles(WFMU, *self.SAID)])
        self.assertEqual(heard.leaving(self.ONE, 320), "no song")
        self.assertEqual(heard.leaving(self.ONE, 420), "next song")
        self.assertEqual(heard.leaving(self.ONE, 6000), "cannot tell")
        self.assertEqual(heard.landing(self.TWO, 420), ("right", 20))
        self.assertEqual(heard.landing(self.TWO, 395), ("right", -5))
        self.assertEqual(heard.landing(self.TWO, 250), ("too early", -150))
        self.assertEqual(heard.landing(song("Nine"), 420), ("another song", None))
        self.assertEqual(heard.landing(self.TWO, 6000), ("cannot tell", None))

    def test_a_title_says_the_song_is_still_on_only_where_the_stream_names_breaks(self):
        self.assertEqual(h.Heard(WFMU, [titles(WFMU, *self.SAID)]).leaving(self.ONE, 250), "cannot tell")
        more = self.SAID + ((500, ""), (600, "Three by Three Band"), (700, ""), (800, "Four by Four Band"))
        self.assertEqual(h.Heard(WFMU, [titles(WFMU, *more)]).leaving(self.ONE, 250), "same song")

    def test_an_old_line_and_a_title_left_standing_say_nothing(self):
        heard = h.Heard(WKCR, [titles(WKCR, (0, "Zero by Zero Band"), (100, "One by One Band"))])
        self.assertEqual(heard.landing(song("Zero"), 50), ("cannot tell", None))
        self.assertEqual(heard.landing(self.ONE, 150), ("right", 50))
        self.assertEqual(heard.landing(self.ONE, 100 + h.grader.believed_for(WKCR) + 1), ("cannot tell", None))


    def test_how_long_the_stream_went_on_without_a_song(self):
        stream = titles(WFMU, (0, "One by One Band"), (100, "WFMU"), (150, "WFMU: Your Station"), (200, "Two by Two Band"), end=300)
        heard = h.Heard(WFMU, [stream])
        self.assertEqual(heard.next_song(110), 90)
        self.assertIsNone(heard.next_song(250))
        cut = titles(WFMU, (0, "One by One Band"), (100, "WFMU"), end=180) + titles(WFMU, (190, "Two by Two Band"), start=181)
        self.assertIsNone(h.Heard(WFMU, [cut]).next_song(110))

    def test_a_longer_wait_is_scored_by_what_was_on_then(self):
        said = [(0, "Zero by Zero Band")]
        cards = [card(WFMU, 0, song("Zero", duration=None))]
        for i in range(1, 5):                                   # four breaks of 50 s; the card is 30 s late for both ends
            said += [(i * 300, "WFMU"), (i * 300 + 50, f"No{i} by No{i} Band")]
            cards += [card(WFMU, i * 300 + 10, SHOW), card(WFMU, i * 300 + 80, song(f"No{i}", duration=None))]
        report = h.Report([recording(1700, *cards) + titles(WFMU, *said, end=1700)], [WFMU], scores=heard(WFMU, (0, 300), (360, 240)))
        rows = report.waits()
        none = "0 / 0 / 0 / 0"                                  # the first song was up from the start: that one is unknown
        self.assertEqual([row.split(" | ")[1:] for row in rows[2:]], [
            ["3 / 0 / 0 / 0", none, none, "1 / 0 / 0 / 0 |"],
            ["3 / 0 / 0 / 0", none, none, "1 / 0 / 0 / 0 |"],
            ["0 / 0 / 3 / 0", none, none, "0 / 0 / 1 / 0 |"], ["0 / 0 / 3 / 0", none, none, "0 / 0 / 1 / 0 |"],
            [none, none, none, f"{none} |"]])
        after = report.after_a_right_exit()
        self.assertIn("| fact | 20 s (20 to 20), 3 times | -, 0 times |", after)
        self.assertIn("| unknown | 20 s (20 to 20), 1 times | 30 s (30 to 30), 1 times |", after)


def heard(st, *songs):
    return [{"station": st.name, "kind": "song", "at": at, "seconds": seconds} for at, seconds in songs]


class DailyListens(unittest.TestCase):
    """The log of tools/accuracy.py has times and no titles."""
    BREAKS = (0, 100), (200, 100), (400, 100), (600, 100), (701, 199), (900, 100)

    def test_what_was_on_when_it_left(self):
        listens = h.Listens(heard(KUTX, *self.BREAKS))
        self.assertTrue(listens.says_breaks)
        self.assertEqual(listens.leaving(210, 330, True), "no song")
        self.assertEqual(listens.leaving(210, 280, True), "same song")
        self.assertEqual(listens.leaving(210, 280, False), "cannot tell")      # its title may only have been left up
        self.assertEqual(listens.leaving(610, 720, True), "next song")
        self.assertEqual(listens.leaving(610, 700.5, True), "same song")        # a rounded second is no break
        self.assertEqual(listens.leaving(910, 1200, True), "cannot tell")       # nobody listened any more

    def test_the_first_song_of_a_listen_was_on_already(self):
        listens = h.Listens(heard(KUTX, (1000, 200), (1210, 200), (90000, 200)))
        self.assertEqual(listens.leaving(900, 1100, True), "cannot tell")       # the next song, or the same one still?
        self.assertEqual(listens.leaving(900, 1300, True), "next song")
        self.assertEqual(listens.leaving(89000, 90100, True), "cannot tell")
        self.assertEqual(listens.landing(1000, 1010), "cannot tell")
        self.assertFalse(listens.in_break(50000))                               # between two days' listens

    def test_where_it_landed(self):
        listens = h.Listens(heard(KUTX, *self.BREAKS))
        self.assertEqual(listens.landing(210, 215), "right")
        self.assertEqual(listens.landing(185, 192), "right")
        self.assertEqual(listens.landing(170, 170), "too early")
        self.assertEqual(listens.landing(320, 330), "no song")
        self.assertEqual(listens.landing(800, 810), "another song")
        self.assertEqual(listens.landing(3000, 3010), "cannot tell")
        self.assertEqual(h.Listens([]).landing(0, 0), "cannot tell")

    def test_the_report_has_them_only_when_asked(self):
        events = recording(900, card(KUTX, 210, song("One")), card(KUTX, 300, SHOW), card(KUTX, 410, song("Two", started=400)))
        self.assertNotIn(", by the daily listens", h.Report([events], [KUTX]).text())
        report = h.Report([events], [KUTX], scores=heard(KUTX, *self.BREAKS) + heard(WFMU, (0, 900)))
        self.assertEqual(report.by_listens([b for _, b in report.breaks], h.STAYS), ["no song"])
        self.assertIn("| KUTX 98.9 | 1 / 0 / 0 / 0 |", report.listens_landing())
        self.assertIn("## Leaving, by the daily listens", report.text())


class Recordings(unittest.TestCase):
    def test_a_part_of_the_time_can_be_looked_at_alone(self):
        events = recording(1000, *(card(KUTX, at, what) for at, what in
                                   ((0, song("One")), (200, SHOW), (300, song("Two")), (500, SHOW), (600, song("Three")))))
        whole, late = h.Report([events], [KUTX]), h.Report([events], [KUTX], since=400, until=800)
        self.assertEqual([b.start for _, b in whole.breaks], [200, 500])
        self.assertEqual([b.start for _, b in late.breaks], [500])
        self.assertAlmostEqual(late.hours, 400 / 3600)
        self.assertEqual(h.eastern("2026-12-30 18:05"), 1798671900)

    def test_a_time_recorded_twice_counts_once_by_the_one_with_lengths(self):
        old = recording(1000, card(KUTX, 0, song("One", started=10)), card(KUTX, 300, SHOW))
        new = recording(700, card(KUTX, 100, song("One", started=10, duration=260)), card(KUTX, 300, SHOW), start=100)
        report = h.Report([old, new], [KUTX])
        self.assertEqual([(s.start, s.end) for s in report.stretches], [(0, 100), (100, 700), (700, 1000)])
        self.assertEqual([b.why for _, b in report.breaks], ["length"])

    def test_a_stream_heard_by_two_recordings_counts_once(self):
        said = [(0, "Zero by Zero Band"), (100, "WFMU"), (200, "One by One Band"), (300, "WFMU"), (400, "Two by Two Band")]
        whole = titles(WFMU, *said, end=500)
        once = h.Heard(WFMU, [whole])
        self.assertEqual((len(once.breaks()), once.says_breaks), (2, False))
        self.assertEqual(h.Heard(WFMU, [whole, titles(WFMU, *said, end=500)]).parts, once.parts)
        # the one breaks off, and the other begins, in the middle of the second break
        first, second = titles(WFMU, *said[:4], end=350), titles(WFMU, *said[2:], start=200, end=500)
        self.assertEqual([(p.start, p.end, bool(p.song)) for p in h.Heard(WFMU, [second, first]).parts],
                         [(p.start, p.end, bool(p.song)) for p in once.parts])
        self.assertEqual(h.Heard(WFMU, [first, second]).next_song(310), 90)
        # and one that filled a hole in the other
        holed = titles(WFMU, *said[:1], end=50) + titles(WFMU, *said[3:], start=290, end=500)
        both = h.Heard(WFMU, [holed, whole])
        self.assertEqual([p.start for p in both.parts], sorted(p.start for p in both.parts))
        self.assertEqual(len(both.breaks()), 1)                 # the second was on when the first connection heard anything

    def test_a_break_heard_on_by_another_recording_while_one_reconnected_is_one_break(self):
        said = [(0, "Zero by Zero Band"), (100, "WFMU"), (400, "One by One Band"), (500, "WFMU"), (600, "Two by Two Band")]
        whole = titles(WFMU, *said, end=700)
        again = titles(WFMU, *said[:2], end=200) + titles(WFMU, (250, "WFMU"), *said[2:], start=250, end=700)
        both = h.Heard(WFMU, [again, whole])
        self.assertEqual(both.parts, h.Heard(WFMU, [whole]).parts)
        self.assertEqual((len(both.breaks()), both.next_song(110)), (2, 290))

    def test_a_station_with_programmes_only_is_left_out(self):
        wunc = named("WUNC")
        report = h.Report([recording(500, card(wunc, 0, SHOW), card(KUTX, 0, song("One")))], [wunc, KUTX])
        self.assertEqual((report.left_out, [st.name for st in report.stations]), ([wunc.name], [KUTX.name]))

    def test_the_commands_read_an_old_recording_cut_off_and_name_no_song(self):
        events = recording(900, card(WFMU, 0, song("Secret")), card(WFMU, 200, SHOW), card(WFMU, 400, song("Hidden")),
                           card(KUTX, 0, song("Three")), card(KUTX, 210, song("Quiet"), started=205))
        events += titles(WFMU, (0, "Secret by Secret Band"), (190, ""), (400, "Hidden by Hidden Band"), end=900)
        with tempfile.TemporaryDirectory() as folder:
            path, out = Path(folder) / "old.jsonl", Path(folder) / "hops.jsonl"
            path.write_text("".join(json.dumps(e) + "\n" for e in events) + '{"type": "ca')
            screen = io.StringIO()
            with contextlib.redirect_stdout(screen), contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(h.main(["report", str(path)]), 0)
                self.assertEqual(h.main(["replay", str(path), "--out", str(out)]), 0)
                self.assertEqual(h.main(["replay", str(path), "--out", str(path)]), 2)      # never over a recording
            said = screen.getvalue() + out.read_text()
            first = json.loads(out.read_text().splitlines()[0])
        for word in ("Secret", "Hidden", "Quiet", "Band"):
            self.assertNotIn(word, said)
        self.assertEqual((first["at"], first["from"], first["to"], first["why"], first["left_on"], first["next_song_there"]),
                         (220, WFMU.name, KUTX.name, "unknown", "no song", 400))


if __name__ == "__main__":
    unittest.main()
