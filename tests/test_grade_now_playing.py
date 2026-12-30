import http.client
import json
import tempfile
import unittest
from pathlib import Path

from tests.lineup import named
from tools import grade_now_playing as g


def block(text: str) -> bytes:
    """A metadata block as a server lays it into a stream."""
    said = f"StreamTitle='{text}';".encode()
    size = (len(said) + 15) // 16
    return bytes([size]) + said.ljust(size * 16, b"\0")


# An MP3 frame: MPEG 1 layer III, 128 kbps, 44100 Hz. 417 bytes, 1152 samples.
FRAME = bytes([0xFF, 0xFB, 0x90, 0x00]).ljust(417, b"\0")
FRAME_SECONDS = 1152 / 44100


def card(at, title="", artist="", **more):
    return {"type": "card", "site": "public", "station": "KUTX 98.9", "at": at, "title": title or None,
            "artist": artist or None, **more}


def title(at, text, advert=False):
    return {"type": "title", "station": "KUTX 98.9", "at": at, "text": text, "advert": advert}


class Stream(unittest.TestCase):
    def test_text_is_taken_out_of_the_audio_however_it_arrives(self):
        data = b"abcd" + block("One") + b"efgh" + b"\0" + b"ij"
        demux = g.Demux(4)
        out = [item for byte in data for item in demux.feed(bytes([byte]))]
        self.assertEqual(b"".join(v for k, v in out if k == "audio"), b"abcdefghij")
        self.assertEqual([g.title_of(v) for k, v in out if k == "text"], ["One"])

    def test_a_stream_with_no_text_is_all_audio(self):
        self.assertEqual(g.Demux(0).feed(b"abc"), [("audio", b"abc")])

    def test_entities_in_a_title_are_read(self):
        self.assertEqual(g.title_of("StreamTitle='I&apos;m here';"), "I'm here")

    def test_frames_are_counted_from_pieces_after_junk(self):
        clock = g.FrameClock("mp3")
        data = b"junk" + FRAME * 40
        for i in range(0, len(data), 100):
            clock.feed(data[i:i + 100])
        self.assertAlmostEqual(clock.seconds, 40 * FRAME_SECONDS, delta=2 * FRAME_SECONDS)
        self.assertLess(len(clock.held), 2 * len(FRAME))

    def test_a_burst_is_heard_at_the_speed_of_sound_and_a_stall_is_waited_out(self):
        player = g.Player(100.0)
        player.arrived(20.0, 100.5)             # 20 s sent at once
        self.assertEqual(player.heard(15.0), 115.0)
        player.arrived(21.0, 131.0)             # then nothing came for longer than it had
        self.assertEqual(player.heard(21.0), 131.0)

    def test_listen_times_a_title_by_its_place_in_the_audio(self):
        step = len(FRAME) * 100
        audio = FRAME * 100 + block("A - B") + FRAME * 100 + block("C - D")

        class Opened:
            status, headers = 200, {"icy-metaint": str(step), "content-type": "audio/mpeg"}
            left = [audio]
            read = lambda self, most: self.left.pop() if self.left else b""
            close = lambda self: None

        class Web:
            open = lambda self, *_: Opened()

        said, now = [], [1000.0]

        def clock():
            now[0] += 0.001
            return now[0]

        def sleep(_):
            now[0] += 100

        g.listen(named("KUTX"), 1050.0, said.append, Web(), clock, sleep)
        heard = {e["text"]: e["at"] for e in said if e["type"] == "title"}
        self.assertAlmostEqual(heard["C - D"] - heard["A - B"], 100 * FRAME_SECONDS, delta=0.1)
        self.assertEqual([e["type"] for e in said if e["type"] in ("connect", "end")], ["connect", "end"])


class Reading(unittest.TestCase):
    def test_talk_and_show_names_are_not_songs(self):
        self.assertIsNone(g.stream_song(named("KUTX"), "You are Listening to", []))
        self.assertIsNone(g.stream_song(named("KEXP"), "Mike Ramos - The Afternoon Show",
                                        [g.words("The Afternoon Show with Larry")]))
        self.assertIsNone(g.stream_song(named("The Drop 104.7"), "Super Soni*Dos-La Molly", []))     # #481

    def test_each_way_of_writing_a_song_is_read(self):
        self.assertEqual(g.stream_song(named("The Current"), "Sad World-Mavis Staples", []),
                         {"title": "Sad World", "artist": "Mavis Staples"})
        self.assertEqual(g.stream_song(named("WMSE"), "Santa Wants Some by Albert King", [])["artist"], "Albert King")

    def test_a_version_in_the_title_is_not_taken_for_the_artist(self):
        song = g.stream_song(named("WNCU"), "Heard You - 12\" Version - Patrice Rushen - Pizzazz", [])
        self.assertEqual(song["artist"], "Patrice Rushen")
        self.assertFalse(g.same(card(0, "Heard You", "12\" Version"), song))

    def test_a_card_is_the_same_song_whichever_way_round_and_however_spelt(self):
        song = {"title": "It`s Cold (Live)", "artist": "The Band"}
        self.assertTrue(g.same(card(0, "It's Cold", "Band"), song))
        self.assertTrue(g.same(card(0, "The Band", "It's Cold"), song))
        self.assertFalse(g.same(card(0, "It's Cold", "Someone Else"), song))
        self.assertFalse(g.same(card(0, "It's Cold", "Band", kind="programme"), song))

    def test_an_apostrophe_the_stream_dropped_still_matches(self):
        self.assertTrue(g.same(card(0, "Rudie Can\u2019t Fail", "The Clash"), {"title": "Rudie Cant Fail", "artist": "The Clash"}))

    def test_a_station_naming_itself_is_not_a_song(self):
        for line in ("The Austin Music Experience - KUTX 98.9", "Playlist and more at kutx.org - https://kutx.org/"):
            self.assertIsNone(g.stream_song(named("KUTX"), line, []))
        self.assertEqual(g.stream_song(named("WFMU"), '"Hale-Bopp" by Pozi on Some Show on WFMU', [])["artist"], "Pozi")

    def test_a_line_about_the_station_between_two_halves_does_not_end_a_song(self):
        parts = g.heard_as(named("KUTX"), [title(0, "One - Ann"), title(30, "You are Listening to"),
                                           title(60, "One - Ann"), title(90, "Two - Bob")], 120, [])
        self.assertEqual([(p["from"], p["to"], p["song"] and p["song"]["title"]) for p in parts],
                         [(0, 90, "One"), (90, 120, "Two")])


class Sources(unittest.TestCase):
    def test_a_feed_is_written_down_when_it_changes_and_survives_a_fault(self):
        said, now, answers = [], [0.0], [{"title": "One"}, OSError(), {"title": "One"}, {"title": "Two", "started": 5}]

        def read(_):
            answer = answers.pop(0)
            if isinstance(answer, Exception):
                raise answer
            return answer

        def sleep(seconds):
            now[0] += seconds

        g.ask_source(named("KEXP"), 80, said.append, read, lambda: now[0], sleep)
        self.assertEqual([(e["type"], e["at"]) for e in said], [("source", 0), ("missed_source", 20), ("source", 60)])

    def test_a_gentle_source_is_asked_once_a_minute(self):
        def asked_at(station):
            now, asked = [0.0], []
            g.ask_source(named(station), 180, lambda _: None, lambda _: asked.append(now[0]), lambda: now[0],
                         lambda seconds: now.__setitem__(0, now[0] + seconds))
            return asked

        self.assertEqual(asked_at("WXYC"), [0, 60, 120])
        self.assertEqual(asked_at("WYEP"), [0, 60, 120])        # its reader may open the stream


class Grading(unittest.TestCase):
    def grade(self, cards, titles, to=600):
        streams = [{"from": 0, "to": to, "titles": titles}]
        return g.grade_stream(named("KUTX"), streams, g.Cards(cards))

    def test_an_early_card_is_timed_and_counted_against(self):
        cards = [card(-500, "Zero", "Zed"), card(10, "One", "Ann"), card(140, "Two", "Bob")]
        out = self.grade(cards, [title(0, "Zero - Zed"), title(100, "One - Ann"), title(200, "Two - Bob")], to=320)
        self.assertEqual((out["songs"], out["missed"], out["lags"]), (2, 0, [-90, -60]))
        self.assertLess(out["right"], out["seconds"])
        self.assertGreater(out["wrong_song"], 0)

    def test_a_song_the_card_never_shows_is_missed_and_talk_is_looked_at(self):
        cards = [card(-500, "Zero", "Zed"), card(150, note="Nothing reported right now")]
        out = self.grade(cards, [title(0, "Zero - Zed"), title(100, "One - Ann"), title(200, "News at noon")], to=400)
        self.assertEqual((out["songs"], out["missed"], out["lags"]), (1, 1, []))
        self.assertGreater(out["talk"]["nothing"], out["talk"]["song"])

    def test_a_card_already_up_at_the_start_gives_no_timing(self):
        out = self.grade([card(50, "One", "Ann")], [title(0, "Zero - Zed"), title(100, "One - Ann")], to=300)
        self.assertEqual((out["songs"], out["lags"]), (0, []))

    def test_a_title_left_standing_is_believed_for_so_long_and_no_longer(self):
        show = [card(-500, "Folk Alley", kind="programme")]
        out = self.grade(show, [title(0, "Zero - Zed")], to=2400)           # it was up before anyone listened
        self.assertEqual((out["seconds"], out["standing"], out["plays"]), (0, 2400, []))
        out = self.grade(show, [title(0, "Zero - Zed"), title(100, "One - Ann")], to=2400)
        self.assertEqual((out["seconds"], out["standing"], out["missed"]), (1000, 1400, 1))
        self.assertEqual((out["plays"][1]["seconds"], out["plays"][1]["standing"]), (900, 1400))
        out = self.grade(show, [title(0, "News at noon"), title(100, "One - Ann")], to=2400)    # the first song, but seen to begin
        self.assertEqual((out["seconds"], out["standing"], len(out["plays"])), (900, 1400, 1))
        wfmt = g.grade_stream(named("WFMT"), [{"from": 0, "to": 2400, "titles": [title(0, "Mahler - Symphony No. 9 - Orch - A - B")]}],
                              g.Cards([card(-500, "Symphony No. 9", "Mahler")]))
        self.assertEqual((wfmt["right"], wfmt["standing"]), (2400, 0))      # there a piece may be as long as that
        kutx = named("KUTX")
        said = g.report([[{"type": "poll", "site": "public", "at": 0}, {"type": "poll", "site": "public", "at": 2400}, *show,
                          {"type": "connect", "station": kutx.name, "at": 0, "text": True}, title(0, "Zero - Zed"),
                          {"type": "end", "station": kutx.name, "at": 2400}]], [kutx], "public")
        self.assertIn("KUTX 98.9: 40 minutes are left out", said)

    def test_a_title_keeps_its_age_over_a_reconnection(self):
        show = g.Cards([card(-500, "Folk Alley", kind="programme")])
        first = {"from": 0, "to": 700, "titles": [title(0, "Zero - Zed"), title(100, "One - Ann")]}
        again = lambda begun, text="One - Ann", to=2400: {"from": begun, "to": to, "titles": [title(begun, text)]}
        out = g.grade_stream(named("KUTX"), [first, again(710)], show)
        # "One" came at 100, so it is believed until 1000: not 15 minutes more from 710
        self.assertEqual((out["seconds"], out["standing"]), (100 + 600 + 290, 1400))
        out = g.grade_stream(named("KUTX"), [first, again(1100)], show)      # believed no longer when it is told again
        self.assertEqual((out["seconds"], out["standing"]), (700, 1300))
        out = g.grade_stream(named("KUTX"), [first, again(710, "Two - Bob", 1600)], show)      # another: counted afresh
        self.assertEqual((out["seconds"], out["standing"]), (700 + 890, 0))
        out = g.grade_stream(named("KUTX"), [first, again(1700)], show)      # too long between: it may be played again
        self.assertEqual((out["seconds"], out["standing"]), (700 + 700, 0))
        unseen = [{"from": 0, "to": 600, "titles": [title(0, "Zero - Zed")]}, again(610, "Zero - Zed")]
        out = g.grade_stream(named("KUTX"), unseen, show)
        self.assertEqual((out["seconds"], out["standing"], len(out["plays"])), (600, 1790, 1))

    def test_a_title_keeps_its_age_from_one_watch_to_the_next_in_any_order(self):
        kutx = named("KUTX")

        def watch(begun, ended, *titles):
            return [{"type": "poll", "site": "public", "at": begun}, {"type": "poll", "site": "public", "at": ended},
                    card(begun - 500, "Folk Alley", kind="programme"),
                    {"type": "connect", "station": kutx.name, "at": begun, "text": True}, *titles,
                    {"type": "end", "station": kutx.name, "at": ended}]

        rounds = [watch(610, 1600, title(610, "One - Ann")),
                  watch(0, 600, title(0, "Zero - Zed"), title(100, "One - Ann"))]
        out = g.measure(rounds, [kutx], "public")[kutx.name]["stream"]
        self.assertEqual((out["seconds"], out["standing"]), (100 + 500 + 390, 600))

    def old_lines(self, station, streams):
        return g.grade_stream(named(station), streams, g.Cards([card(-500, "BACHFEST", kind="programme")]))

    def test_where_a_stream_goes_back_to_old_lines_a_title_nobody_saw_begin_is_not_counted(self):
        starts_on_it = [{"from": 0, "to": 900, "titles": [title(0, "Zero by Zed"), title(600, "One by Ann")]}]
        out = self.old_lines("WKCR", starts_on_it)
        self.assertEqual((out["seconds"], out["doubted"], out["standing"], len(out["plays"])), (300, 600, 0, 1))
        out = self.old_lines("KEXP", starts_on_it)                                  # no such stream: as before
        self.assertEqual((out["seconds"], out["doubted"]), (900, 0))
        out = self.old_lines("WKCR", [{"from": 0, "to": 7200, "titles": [title(0, "Zero by Zed")]}])
        self.assertEqual((out["seconds"], out["doubted"], out["standing"]), (0, 7200, 0))
        after_nothing = [title(0, ""), title(60, "Zero by Zed")]        # told no title first: still not seen to begin
        self.assertEqual(self.old_lines("WKCR", [{"from": 0, "to": 300, "titles": after_nothing}])["doubted"], 240)

    def test_a_reconnection_is_a_start_too_unless_it_is_told_what_the_last_one_saw_begin(self):
        first = {"from": 0, "to": 500, "titles": [title(0, "Zero by Zed"), title(200, "One by Ann")]}
        again = lambda text: {"from": 510, "to": 800, "titles": [title(510, text)]}
        out = self.old_lines("WKCR", [first, again("One by Ann")])
        self.assertEqual((out["seconds"], out["doubted"]), (300 + 290, 200))
        out = self.old_lines("WKCR", [first, again("Old by Ann")])
        self.assertEqual((out["seconds"], out["doubted"]), (300, 200 + 290))
        out = self.old_lines("WKCR", [{"from": 0, "to": 200, "titles": [title(0, "Zero by Zed")]}, again("Zero by Zed")])
        self.assertEqual((out["seconds"], out["doubted"]), (0, 200 + 290))

    def test_a_title_nobody_saw_begin_stays_out_when_it_comes_back(self):
        for between in ("WKCR", ""):        # a station line or nothing, for longer than a song is talked over
            out = self.old_lines("WKCR", [{"from": 0, "to": 900, "titles": [
                title(0, "Zero by Zed"), title(100, between), title(600, "Zero by Zed")]}])
            self.assertEqual((out["seconds"], out["doubted"]), (0, 100 + 300))
        first = {"from": 0, "to": 900, "titles": [title(0, "Zero by Zed"), title(100, "One by Ann"),
                                                  title(600, "Zero by Zed")]}
        later = {"from": 910, "to": 1200, "titles": [title(910, "Two by Bob"), title(1000, "Zero by Zed")]}
        out = self.old_lines("WKCR", [first, later])
        self.assertEqual((out["seconds"], out["doubted"]), (500, 100 + 300 + 90 + 200))

    def test_the_report_says_a_station_may_have_stood_on_an_old_line(self):
        wkcr = named("WKCR")
        events = [{"type": "poll", "site": "public", "at": 0}, {"type": "poll", "site": "public", "at": 6300},
                  {**card(0, "BACHFEST", kind="programme"), "station": wkcr.name},
                  {"type": "connect", "station": wkcr.name, "at": 0, "text": True},
                  {**title(0, "Zero by Zed"), "station": wkcr.name},
                  {"type": "end", "station": wkcr.name, "at": 6300}]
        said = g.report([events], [wkcr], "public")
        self.assertIn("| WKCR 89.9 | the connection may have stood on an old line |", said)
        self.assertIn("WKCR 89.9: 105 minutes are left out, in which the title up was one nobody saw begin.", said)

    def test_a_card_that_says_when_is_seen_as_a_page_shows_it(self):
        new = {**card(80, "One", "Ann"), "live_at": 95, "starts_behind": 10, "before": {"title": "Zero", "artist": "Zed"}}
        cards = g.Cards([card(-500, "Zero", "Zed"), new])
        self.assertEqual([cards.at(at)["title"] for at in (90, 104, 105)], ["Zero", "Zero", "One"])
        self.assertEqual(cards.at(107, age=30)["title"], "Zero")        # a page that has not asked since
        streams = [{"from": 0, "to": 300, "titles": [title(0, "Zero - Zed"), {**title(105, "One - Ann"), "came": 97}]}]
        out = g.grade_stream(named("KUTX"), streams, cards)
        self.assertEqual((out["lags"], out["plays"][-1]["timed"]), ([0], -2))
        self.assertGreater(out["right"], 0.95 * out["seconds"])

    def test_a_song_put_off_after_it_has_come_does_not_leave_again(self):
        new = {**card(80, "One", "Ann"), "live_at": 85, "starts_behind": 10, "before": {"title": "Zero", "artist": "Zed"}}
        cards = g.Cards([card(-500, "Zero", "Zed"), new, {**new, "at": 107, "live_at": 112}])
        self.assertEqual([cards.at(at)["title"] for at in (94, 95, 110, 125)], ["Zero", "One", "One", "One"])
        self.assertEqual([r["title"] for r in cards.rows], ["Zero", "Zero", "One", "One"])

    def test_a_length_changes_no_score_and_an_old_recording_without_one_is_read(self):
        old = [card(-500, "Zero", "Zed"), {**card(80, "One", "Ann"), "live_at": 95, "starts_behind": 10,
                                           "before": {"title": "Zero", "artist": "Zed"}}]
        # the length often comes a look later than the song: one answer more, about the same song
        new = [{**old[0], "duration": 600}, {**old[1], "duration": None}, {**old[1], "at": 90, "duration": 200}]
        streams = [{"from": 0, "to": 300, "titles": [title(0, "Zero - Zed"), {**title(105, "One - Ann"), "came": 97}]}]
        kutx = named("KUTX")
        self.assertEqual(g.grade_stream(kutx, streams, g.Cards(old)), g.grade_stream(kutx, streams, g.Cards(new)))
        # and the song before is not given the length of the one that follows it
        self.assertIsNone(g.Cards(new).at(100).get("duration"))

    def test_a_stopped_run_keeps_what_it_heard(self):
        kutx = named("KUTX")
        events = [{"type": "poll", "site": "public", "at": 0}, {"type": "poll", "site": "public", "at": 100},
                  card(0, "One", "Ann"), {"type": "connect", "station": kutx.name, "at": 0, "text": True},
                  title(0, "One - Ann")]                    # stopped: no "end"
        self.assertIn("| KUTX 98.9 | too few | 0 | 100% |", g.report([events], [kutx], "public"))

    def test_the_report_says_what_cannot_be_told(self):
        wwoz, kutx = named("WWOZ"), named("KUTX")
        events = [{"type": "poll", "site": "public", "at": 0}, {"type": "poll", "site": "public", "at": 100},
                  {**card(0, "Song", "Who"), "station": wwoz.name},
                  {"type": "connect", "station": wwoz.name, "at": 0, "text": True},
                  {"type": "end", "station": wwoz.name, "at": 100},
                  card(0, "One", "Ann"), {"type": "connect", "station": kutx.name, "at": 0, "text": True},
                  title(0, "One - Ann"), {"type": "end", "station": kutx.name, "at": 100}]
        said = g.report([events], [kutx, wwoz], "public")
        self.assertIn("| KUTX 98.9 | too few | 0 | 100% |", said)
        self.assertIn("| WWOZ 90.7 | no titles | 100% / 0% / 0% |", said)


class Manners(unittest.TestCase):
    def test_a_stream_with_an_advert_is_connected_to_once_in_half_an_hour(self):
        with tempfile.TemporaryDirectory() as folder:
            stamp = Path(folder) / "stamp"
            self.assertTrue(g.advert_allowed(stamp, 1000))
            self.assertFalse(g.advert_allowed(stamp, 1000 + g.ADVERT_GAP - 1))
            self.assertTrue(g.advert_allowed(stamp, 1000 + g.ADVERT_GAP))

    def test_cards_are_written_only_when_they_change(self):
        said, now = [], [0.0]

        def sleep(seconds):
            now[0] += seconds

        g.poll(30, said.append, {"public": "x"}, lambda _: {"stations": [{"name": "A", "title": "T"}]},
               lambda: now[0], sleep)
        self.assertEqual([e["type"] for e in said], ["card", "poll", "poll", "poll"])
        json.dumps(said)

    def test_a_length_is_written_down_also_when_it_is_found_later(self):
        said, now, lengths = [], [0.0], iter([None, 200, 200])

        def sleep(seconds):
            now[0] += seconds

        g.poll(30, said.append, {"public": "x"},
               lambda _: {"stations": [{"name": "A", "title": "T", "duration": next(lengths)}]}, lambda: now[0], sleep)
        self.assertEqual([e["duration"] for e in said if e["type"] == "card"], [None, 200])

    def test_an_answer_cut_off_does_not_stop_the_asking(self):
        said, now = [], [0.0]

        def cut_off(_):
            raise http.client.IncompleteRead(b"")

        def sleep(seconds):
            now[0] += seconds

        g.poll(20, said.append, {"public": "x"}, cut_off, lambda: now[0], sleep)
        self.assertEqual([e["type"] for e in said], ["missed_poll", "missed_poll"])

    def test_a_round_is_not_written_over_an_earlier_one(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "round.jsonl"
            out.write_text("kept\n")
            self.assertEqual(g.watch([], 0, out, {}), 2)
            self.assertEqual(out.read_text(), "kept\n")

    def test_stations_are_named_by_how_they_start(self):
        self.assertEqual(g.chosen("kutx, wfmu")[1].name, "WFMU 91.1")
        with self.assertRaises(ValueError):
            g.chosen("nobody")


if __name__ == "__main__":
    unittest.main()
