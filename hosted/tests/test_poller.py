"""The poller and the guide refresher, against stand-in stations and schedules: nothing here
touches the network."""
import contextlib
import dataclasses
import io
import threading
import time
import unittest
import urllib.error
from unittest import mock

from hosted import poller, store
from onair import art, guest, live, nowplaying, schedule
from onair.nowplaying import PROGRAMME
from onair.stations import STATIONS, Station
from onair.traits import YES, Seen

NOW = 1_800_000_000


def station(name: str, slot: int = 1, guide: str = "") -> Station:
    return Station(slot, name, "City", "tag", "128k MP3", f"https://example.org/{slot}", "icy",
                   traits={"guide": guide, "feed_zone": "America/New_York"})


def song(title: str, **more) -> dict:
    return {"title": title, "artist": "Someone", **more}


class Rounds(unittest.TestCase):
    def setUp(self):
        self.now = NOW
        self.says = {}                  # station name -> answer, exception, or an Event to wait on
        self.asked = []
        self.one, self.two = station("One FM", 1), station("Two FM", 2)
        self.store = store.Store(store.MemoryTable(), clock=lambda: self.now)
        poller._asking.clear()
        self.out = io.StringIO()
        quiet = contextlib.redirect_stdout(self.out)
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)

    def ask(self, st):
        self.asked.append(st.name)
        said = self.says.get(st.name, {"note": nowplaying.NOTHING})
        if isinstance(said, Exception):
            raise said
        if isinstance(said, threading.Event):
            said.wait(5)
            return song("Too late")
        return dict(said)

    def round(self, minutes: float = 1, **more):
        self.now += minutes * 60
        return poller.poll(self.store, [self.one, self.two], clock=lambda: self.now, ask=self.ask, **more)

    def titles(self, name="One FM", kind="song"):
        return [play["title"] for play in self.store.recent_plays(name, kind)]

    def entry(self, name="One FM"):
        return self.store.station(name)["entry"]

    def again(self, then, **more):
        """A round whose second look finds `then`, by station."""
        answers = dict(self.says)

        def ask(st):
            said = answers
            if self.asked.count(st.name) > before[st.name]:
                said, self.now = then, began + 26
            self.asked.append(st.name)
            answer = said.get(st.name, answers.get(st.name, {"note": nowplaying.NOTHING}))
            if isinstance(answer, Exception):
                raise answer
            return dict(answer)
        before = {st.name: self.asked.count(st.name) for st in (self.one, self.two)}
        self.now += 60
        began = self.now
        return poller.poll(self.store, [self.one, self.two], clock=lambda: self.now, ask=ask, second=0.01, **more)

    def test_a_second_look_shows_and_logs_a_new_song(self):
        self.says = {"One FM": song("Puppet"), "Two FM": song("Same")}
        written, put = [], self.store.put_station
        with mock.patch.object(self.store, "put_station", lambda **k: written.append(k["name"]) or put(**k)):
            done = self.again({"One FM": song("Next")})
        self.assertEqual(self.titles(), ["Puppet", "Next"])
        self.assertEqual(self.entry()["heard"]["title"], "Next")
        self.assertEqual(done["logged"], 3)
        self.assertEqual(sorted(written), ["One FM", "One FM", "Two FM"])       # a card that did not change is left

    def test_a_second_look_that_fails_changes_nothing(self):
        self.says = {"One FM": song("Puppet")}
        done = self.again({"One FM": OSError("no")})
        item = self.store.station("One FM")
        self.assertFalse(item["entry"]["stale"])
        self.assertIsNone(item["health"]["failing_since"])
        self.assertEqual(done["failed"], [])

    def test_a_second_look_mends_a_first_that_failed(self):
        self.says = {"One FM": song("Puppet")}
        self.round()
        self.says = {"One FM": OSError("no")}
        self.again({"One FM": song("Puppet")})
        item = self.store.station("One FM")
        self.assertFalse(item["entry"]["stale"])
        self.assertIsNone(item["health"]["failing_since"])

    def test_only_the_song_that_is_on_gets_its_art_after_a_second_look(self):
        self.says = {"One FM": song("Puppet")}
        self.again({"One FM": song("Next")}, look=lambda found: f"https://example.org/{found.title}.jpg")
        self.assertEqual(poller.cover_of(self.one, self.store.station("One FM")), "https://example.org/Next.jpg")

    def test_a_slow_second_look_leaves_time_for_the_art_of_those_that_take_turns(self):
        turns = station("Turn FM", 3)
        self.says = {"One FM": song("Puppet"), "Turn FM": song("Spun")}
        looked = []

        def ask(st):
            if self.asked.count(st.name):
                late.wait(5)
            self.asked.append(st.name)
            return dict(self.says[st.name])

        def look(found):
            looked.append(found.title)
            if found.title == "Spun":
                late.set()                          # only now may the second look end
            return "https://example.org/a.jpg"
        late = threading.Event()
        with mock.patch.object(nowplaying, "spaced", lambda st: st.name == "Turn FM"):
            poller.poll(self.store, [self.one, turns], clock=lambda: self.now, ask=ask, look=look, second=0.01)
        self.assertEqual(sorted(looked), ["Puppet", "Spun"])
        self.assertTrue(late.is_set())
        for st in (self.one, turns):
            self.assertEqual(poller.cover_of(st, self.store.station(st.name)), "https://example.org/a.jpg")

    def test_a_station_that_takes_turns_has_its_own_stream_looked_at_again(self):
        turns = [Station(3, "Turn FM", "City", "tag", "q", "https://example.org/3", "spinitron"),
                 Station(4, "Both FM", "City", "tag", "q", "https://example.org/4", "spinitron", traits={"titles_from": "stream"})]
        asked, listened = [], []

        def ask(st):
            asked.append(st.name)
            return {**song("Puppet"), "stream": {}}

        def listen(st):
            listened.append(st.name)
            self.now += 26
            return {**song("Puppet"), "stream": {"title": "Next", "artist": "Someone"}}

        with mock.patch.object(guest, "GAPS", {}):
            done = poller.poll(self.store, turns, clock=lambda: self.now, ask=ask, listen=listen, second=0.01)
        self.assertEqual(asked, ["Both FM", "Turn FM"])             # it goes first, so that the two looks are apart
        self.assertEqual(listened, ["Both FM"])                     # and its feed is not asked twice
        self.assertEqual(self.titles("Both FM"), ["Puppet", "Next"])
        self.assertEqual(done["logged"], 3)

    def test_a_second_look_that_came_in_before_a_slow_first_one_does_not_undo_it(self):
        turns = [Station(4, "Both FM", "City", "tag", "q", "https://example.org/4", "spinitron", traits={"titles_from": "stream"})]
        listened = threading.Event()

        def ask(st):
            self.assertTrue(listened.wait(5))
            time.sleep(0.1)                     # the second look has its time noted by now
            self.now += 4
            return {**song("New"), "stream": {}}

        def listen(st):                         # the stream alone, with what the feed said a round ago
            listened.set()
            return {**song("Old"), "stream": {}}

        poller.poll(self.store, turns, clock=lambda: self.now, ask=ask, listen=listen, second=0.01)
        self.assertEqual(self.entry("Both FM")["info"]["title"], "New")

    def test_a_head_start_does_not_put_a_station_ahead_of_one_that_missed_its_turn(self):
        turns = [Station(3, "Turn FM", "City", "tag", "q", "https://example.org/3", "spinitron"),
                 Station(4, "Both FM", "City", "tag", "q", "https://example.org/4", "spinitron", traits={"titles_from": "stream"})]
        asked = []

        def ask(st):
            asked.append(st.name)
            return song("Puppet")

        # seconds since each was last asked: after an ordinary round, then after Turn FM's turn did not come
        for both, turn, first in ((33, 49, "Both FM"), (59, 97, "Turn FM")):
            for name, ago in (("Both FM", both), ("Turn FM", turn)):
                health = live.settle_health(None, NOW - ago, heard={}, error=None)
                self.store.put_station(name, {}, {**health, "asked": NOW - ago})
            del asked[:]
            with mock.patch.object(guest, "GAPS", {}):
                poller.poll(self.store, turns, clock=lambda: self.now, ask=ask)
            poller._asking["in turn"].join(5)           # while it lives, the next round takes no turns
            self.assertEqual(asked[0], first)

    def test_who_is_never_asked_twice_in_a_round(self):
        from onair.stations import STATIONS
        once = {st.name.split()[0] for st in STATIONS if not nowplaying.may_look_twice(st)}
        self.assertEqual(once, {"WXYC", "KXLU", "WMSE", "KALX", "WNXP"})
        self.assertGreater(poller.SECOND_LOOK, nowplaying.STREAM_EVERY)

    def test_cover_art_is_found_after_the_cards_are_written_and_kept_for_everyone(self):
        self.says["One FM"] = self.says["Two FM"] = song("Puppet")
        looked = []

        def look(found):
            self.assertEqual(self.entry()["info"]["title"], "Puppet")       # the card was there first
            looked.append(found)
            return "https://example.org/a.jpg"

        self.round(look=look)
        self.assertEqual(len(looked), 2)        # both asked before either answer was written
        for name, st in (("One FM", self.one), ("Two FM", self.two)):
            self.assertEqual(poller.cover_of(st, self.store.station(name)), "https://example.org/a.jpg")
        self.round(look=look)
        self.assertEqual(len(looked), 2)
        self.says["One FM"], self.says["Two FM"] = song("Other"), song("Puppet")
        self.round(look=lambda found: looked.append(found) or "")
        self.assertEqual(len(looked), 3)
        self.assertEqual(poller.cover_of(self.one, self.store.station("One FM")), "")
        self.says["One FM"] = song("Puppet")         # asked before: the table remembers
        self.round(look=look)
        self.assertEqual(len(looked), 3)
        self.assertEqual(poller.cover_of(self.one, self.store.station("One FM")), "https://example.org/a.jpg")

    def test_a_catalogue_that_fails_is_tried_a_few_times_and_never_blanks_a_card(self):
        self.says["One FM"] = song("Puppet")
        looked = []

        def down(found):
            looked.append(found)
            raise OSError("down")

        for _ in range(6):
            self.round(look=down)
        self.assertEqual(len(looked), art.LOOKUPS)
        self.assertEqual(self.entry()["info"]["title"], "Puppet")

    def test_where_ours_comes_first_the_stations_art_is_looked_up_past_and_is_the_fallback(self):
        first = self.one = Station(1, "One FM", "City", "tag", "q", "https://example.org/1", "icy",
                                   traits={"art_first": "lookup"})
        self.says["One FM"] = song("Puppet", art="https://example.org/theirs.jpg")

        def busy(found):
            raise art.Busy(1)

        self.round(look=busy)
        self.assertIsNone(poller.cover_of(first, self.store.station("One FM")))         # not found out
        self.round(look=lambda found: "")
        self.assertEqual(poller.cover_of(first, self.store.station("One FM")), "")      # none: theirs shows

    def test_a_busy_catalogue_does_not_cost_a_song_its_sleeve(self):
        self.says["One FM"] = song("Puppet")

        def busy(found):
            raise art.Busy(1)

        for _ in range(art.LOOKUPS + 1):
            self.round(look=busy)
        self.round(look=lambda found: "https://example.org/a.jpg")
        self.assertEqual(poller.cover_of(self.one, self.store.station("One FM")), "https://example.org/a.jpg")

    def test_a_slow_catalogue_is_left_behind(self):
        self.says["One FM"] = song("Puppet")
        hang = threading.Event()
        self.addCleanup(hang.set)
        done = self.round(look=lambda found: hang.wait(5) and "late", art_patience=0.05)
        self.assertEqual(done["unwritten"], [])
        self.assertIsNone(self.store.art(art.subject(self.one, self.entry()["info"]).key))
        self.assertEqual(self.store.station("One FM")["art"]["busy"], 1)        # so others go first

    def test_stations_that_take_turns_are_asked_one_by_one_and_hold_nobody_up(self):
        turns = [Station(slot, name, "City", "tag", "q", f"https://example.org/{slot}", "spinitron")
                 for slot, name in ((3, "Three FM"), (4, "Four FM"))]
        gate = threading.Event()
        self.addCleanup(gate.set)
        asking = []

        def ask(st):
            if st in turns:
                asking.append(st.name)
                self.assertTrue(gate.wait(5))
                self.assertEqual(self.entry("One FM")["info"]["title"], "Puppet")   # written before they answered
            return song("Puppet")

        real = poller._settle_one

        def settle(store_, guide, st, *rest):
            out = real(store_, guide, st, *rest)
            if st is self.one:
                self.assertEqual(asking, ["Three FM"])          # and the second waits for the first
                gate.set()
            return out

        with mock.patch.object(poller, "_settle_one", side_effect=settle):
            done = poller.poll(self.store, [turns[0], self.one, turns[1]], clock=lambda: self.now, ask=ask)
        self.assertEqual((done["failed"], done["unwritten"], done["logged"]), ([], [], 3))
        self.assertEqual(asking, ["Three FM", "Four FM"])

    def test_one_whose_turn_does_not_come_is_left_as_it_was(self):
        late = Station(3, "Three FM", "City", "tag", "q", "https://example.org/3", "spinitron")
        hang = threading.Event()
        self.addCleanup(hang.set)
        with mock.patch.object(poller, "TURNS_SECONDS", 0.05), mock.patch.object(poller, "TURN_REQUEST", 0):
            done = poller.poll(self.store, [late], clock=lambda: self.now, ask=lambda st: hang.wait(5) and song("Late"))
        self.assertEqual(done["failed"], [])
        self.assertIsNone(self.store.station("Three FM"))

    def test_no_turn_is_begun_that_cannot_finish_in_time(self):
        turns = [Station(slot, name, "City", "tag", "q", f"https://example.org/{slot}", "spinitron")
                 for slot, name in ((3, "Three FM"), (4, "Four FM"))]
        asked = []
        # the first has nothing to wait for; the second would wait 10 s and then need its 5
        with mock.patch.object(poller, "TURNS_SECONDS", 14):
            poller.poll(self.store, turns, clock=lambda: self.now, ask=lambda st: asked.append(st.name) or song("Puppet"))
            poller._asking["in turn"].join(5)
        self.assertEqual(asked, ["Three FM"])

    def test_cover_art_is_looked_for_while_turns_are_still_out(self):
        late = Station(3, "Three FM", "City", "tag", "q", "https://example.org/3", "spinitron")
        looked = threading.Event()

        def ask(st):
            if st is late:
                self.assertTrue(looked.wait(5))        # a round that looks only afterwards fails here
                return song("Marionette")
            return song("Puppet")

        def look(found):
            looked.set()
            return "https://example.org/a.jpg"

        done = poller.poll(self.store, [self.one, late], clock=lambda: self.now, ask=ask, look=look)
        self.assertEqual((done["failed"], done["unwritten"]), ([], []))
        for st in (self.one, late):                     # and the one that took its turn has its art too
            self.assertEqual(poller.cover_of(st, self.store.station(st.name)), "https://example.org/a.jpg")

    def test_their_art_has_all_the_time_where_no_other_station_wants_any(self):
        late = Station(3, "Three FM", "City", "tag", "q", "https://example.org/3", "spinitron")
        given = []
        with mock.patch.object(poller, "_find_art", side_effect=lambda store, wanting, look, seconds: given.append(seconds)):
            poller.poll(self.store, [late], clock=lambda: self.now, ask=lambda st: song("Marionette"), look=lambda f: "")
            poller._asking["in turn"].join(5)
            poller.poll(self.store, [self.one, late], clock=lambda: self.now, ask=lambda st: song("Puppet"), look=lambda f: "")
        self.assertEqual(given, [poller.ART_SECONDS, poller.ART_SECONDS, poller.ART_NEEDS])

    def test_no_second_lookup_is_begun_while_one_is_out_and_it_is_said(self):
        hang = threading.Event()
        self.addCleanup(hang.set)
        out, asked = io.StringIO(), []
        self.says["One FM"] = song("Puppet")
        poller._asking["art"] = stuck = threading.Thread(target=hang.wait, args=(5,), daemon=True)
        stuck.start()
        with contextlib.redirect_stdout(out):
            self.round(look=lambda found: asked.append(found) or "")
        self.assertEqual(asked, [])
        self.assertIn("still out, so no other is begun", out.getvalue())

    def test_a_thread_that_gives_up_is_not_waited_for(self):
        late = Station(3, "Three FM", "City", "tag", "q", "https://example.org/3", "spinitron")
        began = time.monotonic()
        with mock.patch.object(poller, "TURN_REQUEST", 60):          # no turn fits, so it gives up at once
            self.assertEqual(list(poller.in_turn([late], self.ask, time.monotonic() + 30)), [])
        self.assertLess(time.monotonic() - began, 5)

    def test_one_that_missed_its_turn_is_said_so_and_goes_first_next_time(self):
        turns = [Station(slot, name, "City", "tag", "q", f"https://example.org/{slot}", "spinitron")
                 for slot, name in ((3, "Three FM"), (4, "Four FM"), (5, "Five FM"))]
        asked, gate = [], threading.Event()
        self.addCleanup(gate.set)

        def ask(st):
            asked.append(st.name)
            if st.name == "Five FM" and not gate.is_set():
                gate.wait(5)
            return song("Puppet")

        out = io.StringIO()
        with mock.patch.object(poller, "TURNS_SECONDS", 0.5), mock.patch.object(poller, "TURN_REQUEST", 0), \
                mock.patch.object(guest, "GAPS", {}), contextlib.redirect_stdout(out):
            poller.poll(self.store, turns, clock=lambda: self.now, ask=ask)
        self.assertIn("Five FM: no turn within", out.getvalue())
        self.assertNotIn("Four FM: no turn", out.getvalue())
        gate.set()
        poller._asking["in turn"].join(5)
        del asked[:]
        self.now += 60
        poller.poll(self.store, turns, clock=lambda: self.now, ask=ask)
        self.assertEqual(asked, ["Five FM", "Three FM", "Four FM"])

    def test_a_refusal_outlives_the_run_and_a_welcome_ends_it(self):
        row = {"until": NOW * 2, "times": 1, "code": 403}

        def refused(st):
            guest._store.put_refusal("example.org", row)
            raise OSError("403")

        with mock.patch.object(guest, "_refused", {}):
            poller.poll(self.store, [self.one], clock=lambda: self.now, ask=refused)
            self.assertEqual(self.store.refusals(), {"example.org": row})
            asked = []

            def ask(st):
                with guest.visit("example.org"):
                    asked.append(st)

            poller.poll(self.store, [self.one], clock=lambda: self.now, ask=ask)
            self.assertEqual(asked, [])
            self.assertIn("refused us", self.store.station("One FM")["health"]["error"])
        self.store.put_refusal("example.org", None)
        self.assertEqual(self.store.refusals(), {})

    def test_two_functions_take_turns_at_a_site(self):
        self.assertTrue(self.store.claim("turn at spinitron.com", 10))      # the other one was just there
        waits = []

        def sleep(seconds):
            waits.append(seconds)
            self.now += seconds

        with mock.patch.object(guest.time, "sleep", side_effect=sleep), mock.patch.object(guest, "_asked", {}), \
                guest.kept_in(self.store), guest.visit("spinitron.com"):
            pass
        self.assertGreaterEqual(sum(waits), 10)

    def test_the_turn_is_never_free_between_a_request_and_its_gap(self):
        with mock.patch.object(guest, "_asked", {}), guest.kept_in(self.store), \
                mock.patch.object(self.store.table, "put", wraps=self.store.table.put) as put:
            with guest.visit("spinitron.com"):
                self.now += 5
        ends = [call.args[3] for call in put.call_args_list]
        self.assertEqual(ends, [self.now - 5 + 31, self.now + 11])      # taken, then the gap: no write that frees it

    def test_a_show_that_ends_while_adverts_repeat_leaves_the_card(self):
        guide = {"now": "Morning Show"}
        self.says["One FM"] = {"note": nowplaying.NOTHING}
        with mock.patch.object(schedule.Guide, "on_now", lambda *_: {"title": guide["now"]}):
            self.round()
            self.assertEqual(self.entry()["info"]["title"], "Morning Show")
            self.says["One FM"] = nowplaying.AdvertAgain()
            guide["now"] = "Midday Show"
            self.round()
        self.assertEqual(self.entry()["info"]["title"], "Midday Show")

    def test_the_same_answer_twice_logs_one_song_and_keeps_when_it_was_first_heard(self):
        self.says["One FM"] = song("Puppet")
        self.assertEqual(self.round()["logged"], 1)
        first = self.now
        self.assertEqual(self.round()["logged"], 0)
        self.assertEqual(self.titles(), ["Puppet"])
        held = self.store.station("One FM")
        self.assertEqual((held["entry"]["since"], held["entry"]["at"], held["looked"]), (first, self.now, self.now))
        self.assertEqual(held["health"]["good"], self.now)
        self.says["One FM"] = song("Next")
        self.round()
        self.assertEqual(self.titles(), ["Puppet", "Next"])

    def test_a_failing_feed_is_stale_then_failing_and_its_song_does_not_start_again(self):
        self.says["One FM"] = song("Stuck")
        self.round()
        first = self.now
        self.says["One FM"] = OSError("gone")
        self.assertEqual(self.round()["failed"], ["One FM"])
        held = self.store.station("One FM")
        self.assertEqual((held["entry"]["stale"], held["entry"]["info"]["title"]), (True, "Stuck"))
        self.assertEqual(live.health_row(self.one, held["entry"], held["health"])["state"], "stale")
        self.round(live.STALE_AFTER / 60)
        held = self.store.station("One FM")
        self.assertEqual(held["entry"]["info"], {"note": "Feed unavailable"})
        self.assertEqual(live.health_row(self.one, held["entry"], held["health"])["state"], "failing")
        self.round()                                        # and once more, from what was just stored
        self.says["One FM"] = {"note": nowplaying.NOTHING}
        self.round()
        self.says["One FM"] = song("Stuck")
        self.round()
        self.assertEqual(self.entry()["since"], first)      # #162, through the store
        self.assertEqual(self.entry()["song"], ["Stuck", "Someone"])

    def test_one_station_that_hangs_holds_nothing_up_and_is_not_asked_again_while_it_does(self):
        release = threading.Event()
        self.addCleanup(release.set)
        self.says.update({"One FM": release, "Two FM": song("On time")})
        done = self.round(patience=0.2)
        self.assertEqual((done["failed"], done["logged"]), (["One FM"], 1))
        self.assertIn("TimeoutError", self.store.station("One FM")["health"]["error"])
        self.assertEqual(self.titles("Two FM"), ["On time"])
        self.round(patience=0.2)
        self.assertEqual(self.asked.count("One FM"), 1)
        release.set()
        poller._asking["One FM"].join(5)
        self.says["One FM"] = song("Back")
        self.assertEqual(self.round()["failed"], [])
        self.assertEqual(self.titles(), ["Back"])           # the late answer was never written

    def test_a_slow_station_holds_back_no_other_card(self):
        turn = Station(3, "Turn FM", "City", "tag", "q", "https://example.org/3", "spinitron")
        waited, written, put = [], [], self.store.put_station

        def ask(st):
            if st is self.one:                              # it answers only once the others' cards are in the table
                end = time.monotonic() + 5
                while time.monotonic() < end and not (self.store.station("Two FM") and self.store.station("Turn FM")):
                    time.sleep(0.01)
                waited.append(time.monotonic() < end)
                raise TimeoutError("timed out")
            return song("On time")

        with mock.patch.object(self.store, "put_station", lambda **k: written.append(k["name"]) or put(**k)):
            done = poller.poll(self.store, [self.one, self.two, turn], clock=lambda: self.now, ask=ask)
        self.assertEqual(waited, [True])
        self.assertEqual((done["failed"], done["unwritten"], done["logged"]), (["One FM"], [], 2))
        self.assertEqual(sorted(written), ["One FM", "Turn FM", "Two FM"])      # each card once, as before
        self.assertEqual(written[-1], "One FM")

    def test_answers_come_first_and_those_that_are_not_back_last(self):
        hang = threading.Event()
        self.addCleanup(hang.set)
        jobs = {"hangs": lambda: hang.wait(5), "fails": lambda: 1 / 0, "well": lambda: 7}
        for _ in range(2):                                  # the second time it is still out, and not started again
            came = list(poller.as_they_come(jobs, 0.2))
            self.assertEqual(came[-1][0], "hangs")
            self.assertIsInstance(came[-1][1][1], TimeoutError)
            answers = dict(came)
            self.assertEqual((len(came), answers["well"], type(answers["fails"][1])), (3, (7, None), ZeroDivisionError))

    def test_one_that_has_answered_is_asked_again_at_once(self):
        class Lingers(poller.queue.Queue):          # the thread that answers is not quite done when its answer is taken
            def put(self, *said):
                super().put(*said)
                time.sleep(0.05)
        turn = Station(3, "Turn FM", "City", "tag", "q", "https://example.org/3", "spinitron")
        with mock.patch.object(poller.queue, "Queue", Lingers):
            for _ in range(3):
                self.assertEqual(poller.gather({"One FM": lambda: 7}, 5), {"One FM": (7, None)})
                self.assertEqual(list(poller.in_turn([turn], lambda st: 7, time.monotonic() + 30)), [(turn, (7, None))])

    def test_a_fault_of_our_own_table_is_never_the_station_s(self):
        turn = Station(3, "Turn FM", "City", "tag", "q", "https://example.org/3", "spinitron", "TURN")
        asked = []

        def ask(st):
            with guest.visit("spinitron.com", "TURN"):
                asked.append(st.name)
                return song("Puppet")

        def round_():
            self.now += 60
            return poller.poll(self.store, [turn], clock=lambda: self.now, ask=ask)

        with mock.patch.object(guest, "_asked", {}), mock.patch.object(guest, "GAPS", {"spinitron.com": 0.01}):
            round_()
            before = self.store.station("Turn FM")
            real = self.store.table.put_if_free

            def full(pk, *rest):
                if "turn at" in pk:
                    raise RuntimeError("An error occurred (ProvisionedThroughputExceededException)")
                return real(pk, *rest)
            with mock.patch.object(self.store.table, "put_if_free", full):
                done = round_()
        self.assertEqual((asked, done["failed"], done["unwritten"]), (["Turn FM"], [], []))
        after = self.store.station("Turn FM")
        self.assertEqual({**after["health"], "asked": 0}, {**before["health"], "asked": 0})
        self.assertEqual((after["entry"]["info"], after["entry"]["stale"]), (before["entry"]["info"], False))
        self.assertIn("ProvisionedThroughputExceededException", self.out.getvalue())

    def test_a_round_that_overlaps_another_does_nothing(self):
        self.says["One FM"] = song("Puppet")
        token = self.store.claim(poller.POLLER, poller.LEASE_SECONDS)
        self.assertEqual(self.round(0), {"skipped": True})
        self.assertEqual((self.asked, self.titles()), ([], []))
        self.round()                                        # the other one died: its claim has run out
        self.assertEqual(self.titles(), ["Puppet"])
        self.store.release(poller.POLLER, token)

    def test_the_same_minute_delivered_twice_logs_once(self):
        self.says["One FM"] = song("Puppet", started=NOW)
        self.round()
        self.round(0)
        self.assertEqual(self.titles(), ["Puppet"])

    def test_a_round_that_dies_between_the_log_and_the_snapshot_neither_loses_nor_doubles(self):
        self.says.update({"One FM": song("Puppet"), "Two FM": song("Other")})
        put = self.store.put_station

        def broken(name, *args, **more):
            if name == "One FM":
                raise OSError("the table said no")
            put(name, *args, **more)

        with mock.patch.object(self.store, "put_station", broken):
            done = self.round()
        self.assertEqual((done["unwritten"], done["logged"]), (["One FM"], 1))
        self.assertIsNone(self.store.station("One FM"))
        self.assertIsNotNone(self.store.station("Two FM"))
        self.round()
        self.assertEqual(self.titles(), ["Puppet"])
        self.assertIsNotNone(self.store.station("One FM"))

    def test_a_round_that_cannot_read_the_table_writes_nothing_and_gives_its_claim_back(self):
        with mock.patch.object(self.store, "stations", side_effect=OSError("down")):
            with self.assertRaises(OSError):
                self.round()
        self.assertEqual(self.asked, [])
        self.assertTrue(self.store.claim(poller.POLLER, 1))

    def test_programmes_are_logged_apart_from_songs(self):
        self.says["One FM"] = {"title": "1A", "kind": PROGRAMME}
        self.round()
        self.round()
        self.assertEqual((self.titles(), self.titles(kind=PROGRAMME)), ([], ["1A"]))

    def test_the_stored_guide_names_the_show_on_the_card_and_in_the_log(self):
        self.one = station("One FM", 1, guide="stand-in")
        readers = {"stand-in": schedule.Reader(lambda st, now: [], "A stand-in")}
        show = {"title": "Morning", "start": NOW, "end": NOW + 3600}
        self.store.put_guide("One FM", {"shows": [show], "tried": NOW, "good": NOW, "error": ""})
        self.says["One FM"] = song("Puppet")
        with mock.patch.dict(schedule.GUIDES, readers):
            self.round()
        held = self.store.station("One FM")
        self.assertEqual(held["entry"]["info"]["show"], "Morning")
        self.assertNotIn("show", held["entry"]["heard"])
        self.assertEqual(held["on"], {"on_now": show})
        self.assertEqual(self.store.recent_plays("One FM")[0]["show"], "Morning")

    def test_an_old_line_from_another_show_is_left_out_on_both_looks(self):
        self.one = dataclasses.replace(station("One FM", 1), traits={"guide": "stand-in", "falls_back": "yes"})
        show = {"title": "Bachfest", "start": NOW, "end": NOW + 36000}
        self.store.put_guide("One FM", {"shows": [show], "tried": NOW, "good": NOW, "error": ""})
        bach, old = {**song("Fugue"), "show": "BACHFEST"}, {**song("Again"), "show": "Offbeat"}
        self.says["One FM"] = bach
        with mock.patch.dict(schedule.GUIDES, {"stand-in": schedule.Reader(lambda st, now: [], "A stand-in")}):
            self.round()
            self.says["One FM"] = old
            written, put = [], self.store.put_station
            with mock.patch.object(self.store, "put_station", lambda **k: written.append(k["name"]) or put(**k)):
                self.again({"One FM": old})
            self.assertEqual(written.count("One FM"), 1)        # the second look had no news
            self.assertEqual(self.entry()["info"]["title"], "Fugue")    # most likely it plays on (#567)
            for _ in range(4):
                self.round()
        self.assertEqual(self.titles(), ["Fugue"])
        self.assertEqual(self.entry()["info"]["title"], "Bachfest")

    def test_a_piece_kept_while_the_stream_names_nothing_is_not_heard_again_for_the_status_page(self):
        self.one = dataclasses.replace(station("One FM", 1), traits={"falls_back": "yes"})
        self.says["One FM"] = song("Fugue")
        self.round()
        first = self.store.station("One FM")["health"]
        self.says["One FM"] = {"note": nowplaying.NOTHING}
        self.round()
        held = self.store.station("One FM")
        self.assertEqual(held["entry"]["info"]["title"], "Fugue")
        self.assertEqual(held["health"]["heard"], first["heard"])
        self.assertGreater(held["health"]["good"], first["good"])
        self.assertEqual(self.titles(), ["Fugue"])

    def test_what_is_known_of_old_lines_is_in_the_table_so_it_outlasts_a_deploy(self):
        self.one = dataclasses.replace(station("One FM", 1), traits={"falls_back": "yes", "longest_piece": 15})
        self.says["One FM"] = song("Old")
        self.round()
        since = self.entry()["since"]
        self.round(131)
        self.store = store.Store(self.store.table, clock=lambda: self.now)         # a new instance has only the table
        for said, shown in (("New", "New"), ("Old", "New"), ("Old", "New")):
            self.says["One FM"] = song(said)
            self.round()
            self.assertEqual(self.entry()["info"]["title"], shown)
        self.assertEqual(min(self.entry()["sources"]["first"].values()), since)
        self.assertEqual(self.titles(), ["Old", "New"])

    def test_a_guide_that_cannot_be_read_costs_the_show_and_nothing_else(self):
        self.says["One FM"] = song("Puppet")
        with mock.patch.object(self.store, "guides", side_effect=ValueError("bad item")):
            self.round()
        self.assertEqual((self.titles(), self.store.station("One FM")["on"]), (["Puppet"], {}))
        self.assertIn("bad item", self.out.getvalue())


class SpinitronSlowed(Rounds):
    """KXLU and WMSE after Spinitron has refused us (#489), read by the real readers: the pages and the stream
    are stand-ins, and the clock is one that only moves when somebody sleeps or a round comes."""

    def setUp(self):
        super().setUp()
        self.shared = [st for st in STATIONS if st.feed == "spinitron"]
        self.songs = {st.feed_arg: "First" for st in self.shared}
        self.stream, self.sent, self.refuse, self.down, self.only_show = "First", [], False, False, ""
        clock = mock.Mock(time=lambda: self.now, monotonic=lambda: self.now, sleep=self.sleep)
        for target, name, value in (
                (guest, "time", clock), (nowplaying, "time", clock), (nowplaying, "http_get", self.page),
                (nowplaying, "stream_song", lambda st: {"title": self.stream, "artist": "Someone"}),
                (nowplaying, "with_length", lambda info: info), (guest, "_asked", {}), (guest, "_refused", {}),
                (guest, "_spent", {}), (nowplaying, "_PAGE_SAID", {})):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def sleep(self, seconds):
        self.now += seconds

    def page(self, url, **_):
        call = url.rstrip("/").rsplit("/", 1)[-1]
        self.sent.append(call)
        if self.refuse:
            raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
        if self.down:
            raise OSError("down")
        if self.only_show:
            return f'<div class="playlist-block onair"><h3 class="show-title">{self.only_show}</h3></div>'
        spin = f'{{&quot;a&quot;:&quot;Someone&quot;,&quot;s&quot;:&quot;{self.songs[call]}&quot;}}'
        return f'<div class="playlist-block onair"><table><tr class="spin-item" data-spin="{spin}"><td></td></tr></table></div>'

    def minute(self):
        """One round, a minute after the last began. The pages it asked for."""
        began, before = self.now, len(self.sent)
        self.done = poller.poll(self.store, self.shared, clock=lambda: self.now)
        poller._asking["in turn"].join(5)
        self.now = began + 60
        return len(self.sent) - before

    def state(self, st):
        item = self.store.station(st.name)
        return live.health_row(st, item["entry"], item["health"])["state"]

    def card(self, st):
        return self.store.station(st.name)["entry"]["info"].get("title")

    def refused_and_waited(self):
        self.assertEqual(self.minute(), 2)
        self.refuse = True
        self.assertEqual(self.minute(), 1)          # the first is refused, and nothing more is sent
        self.refuse = False
        self.now += 600
        self.assertEqual(self.minute(), 2)

    def test_each_station_is_asked_for_every_third_minute_and_reads_as_well(self):
        self.refused_and_waited()
        kxlu, wmse = self.shared
        self.songs = {call: "Second" for call in self.songs}
        self.stream = "Second"
        for _ in range(2):
            self.assertEqual(self.minute(), 0)
            self.assertEqual(self.done["failed"], [])
            self.assertEqual([self.state(st) for st in self.shared], ["ok"] * 2)
            self.assertFalse(any(self.store.station(st.name)["entry"]["stale"] for st in self.shared))
            self.assertEqual(self.card(kxlu), "First")
            self.assertEqual(self.card(wmse), "Second")     # its stream is no page of Spinitron's: still every minute
        self.assertEqual(self.minute(), 2)
        self.assertEqual([self.card(st) for st in self.shared], ["Second"] * 2)
        self.assertEqual([self.minute(), self.minute(), self.minute()], [0, 0, 2])

    def test_a_new_copy_keeps_to_the_pace(self):
        self.refused_and_waited()
        kxlu, wmse = self.shared
        guest._refused.clear()                      # it knows only what the table says
        guest._spent.clear()
        guest._asked.clear()
        nowplaying._PAGE_SAID.clear()
        self.stream = "Second"
        self.assertEqual(self.minute(), 0)
        self.assertEqual(self.done["failed"], [])
        self.assertEqual([self.state(st) for st in self.shared], ["ok"] * 2)
        self.assertEqual(self.card(wmse), "First")  # with nothing of the page's to set the stream against, left as it was
        self.assertEqual([self.minute(), self.minute()], [0, 2])

    def test_a_song_long_over_leaves_the_card_though_no_page_was_asked_for(self):
        self.refused_and_waited()
        kxlu = self.shared[0]
        since = self.store.station(kxlu.name)["entry"]["since"]
        for _ in range(2):
            self.minute()
        entry = self.store.station(kxlu.name)["entry"]
        self.assertEqual(entry["since"], since)
        self.assertEqual(live.station_row(kxlu, entry, {}, since + 60)["title"], "First")
        self.assertNotIn("title", live.station_row(kxlu, entry, {}, since + 3600))

    def test_a_page_that_fails_while_slow_is_not_covered_for_by_what_it_said_before(self):
        self.refused_and_waited()
        wmse = self.shared[1]
        self.minute(), self.minute()
        self.down = True
        self.minute()
        self.assertEqual(self.state(wmse), "failing")
        for title in ("Second", "Third"):               # the stream stands in, as it does when every look reads the page
            self.stream = title
            self.assertEqual(self.minute(), 0)
            self.assertEqual(self.card(wmse), title)
            self.assertEqual(self.state(wmse), "failing")       # the page's old words do not make it well again
            self.assertIn("down", self.store.station(wmse.name)["health"]["error"])

    def test_a_card_that_is_no_song_is_left_as_it_was_while_its_page_is_not_due(self):
        kxlu = self.shared[0]
        with mock.patch.object(schedule.Guide, "on_now", lambda *_: {"title": "The Guide's Show"}):
            self.refused_and_waited()
            self.only_show = "The Page's Show"
            self.assertEqual([self.minute(), self.minute(), self.minute()], [0, 0, 2])
            self.assertEqual(self.card(kxlu), "The Page's Show")
            for _ in range(2):
                self.assertEqual(self.minute(), 0)
                self.assertEqual(self.card(kxlu), "The Page's Show")       # not the guide's words for a while
            self.down = True
            for _ in range(7):                                  # two failed reads, three minutes apart
                self.minute()
            self.assertEqual(self.store.station(kxlu.name)["entry"]["info"], {"note": "Feed unavailable"})
            for _ in range(2):
                self.assertEqual(self.minute(), 0)
                self.assertEqual(self.store.station(kxlu.name)["entry"]["info"], {"note": "Feed unavailable"})


class HostNotes(Rounds):
    def test_a_host_s_message_is_no_song_in_the_log_or_on_the_card(self):
        self.one = Station(1, "One FM", "City", "tag", "q", "https://example.org/1", "icy",
                           traits={"guide": "wnxp", "host_notes": Seen(YES, "2026-12-28"), "feed_zone": "America/New_York"})
        self.store.put_guide("One FM", {"shows": [{"start": NOW - 600, "end": NOW + 3000, "title": "Thematic Static"}],
                                        "tried": NOW, "good": NOW, "error": "", "hosts": ["Celia Gregory"]})
        nowplaying._HOST_NOTES.clear()
        with mock.patch.object(nowplaying, "http_json", return_value={"results": []}):
            self.says["One FM"] = song("Puppet")
            self.round()
            self.says["One FM"] = {"artist": "Celia", "title": "Back to encore broadcast of TS"}
            self.again({"One FM": {"artist": "Celia", "title": "This is an old show"}})
        self.assertEqual(self.titles(), ["Puppet"])
        card = self.entry()["info"]
        self.assertEqual((card["title"], card["kind"]), ("Thematic Static", PROGRAMME))


class Badges(Rounds.__bases__[0]):
    """The tree, worked out in the round (#183). The dates are far from the season's edges, so the
    computer's own time zone does not matter."""
    setUp, ask, round, entry = Rounds.setUp, Rounds.ask, Rounds.round, Rounds.entry
    DECEMBER = 1_797_876_000            # 21 Dec 2026

    def play(self, title, **more):
        self.says["One FM"] = song(title, **more)
        self.round(3)

    def worn(self):
        return self.store.station("One FM").get("badges", [])

    def test_the_tree_goes_up_on_christmas_songs_stays_between_the_lines_and_comes_down(self):
        self.now = self.DECEMBER
        for n in range(4):
            self.play(f"Silent Night {n}")
        self.assertEqual(self.worn(), [])                       # too few songs to say
        self.play("Silent Night 4")
        self.assertEqual([b["reason"] for b in self.worn()], ["5 of the last 5 songs were Christmas music"])
        for n in range(5):
            self.play(f"Ordinary {n}")
        self.assertTrue(self.worn())                            # half: it stays as it was
        self.play("Ordinary 5")
        self.play("Ordinary 6")
        self.assertEqual(self.worn(), [])

    def test_a_failing_feed_loses_the_tree_once_its_songs_are_old(self):
        self.now = self.DECEMBER
        for n in range(5):
            self.play(f"Silent Night {n}")
        self.says["One FM"] = OSError("gone")
        self.round()
        self.assertTrue(self.worn())
        self.round(120)
        self.assertEqual(self.worn(), [])

    def test_out_of_season_the_log_is_read_no_further_than_it_was(self):
        limits = []
        read = self.store.recent_plays

        def counted(name, kind="song", limit=10, consistent=False):
            limits.append(limit)
            return read(name, kind, limit=limit, consistent=consistent)

        with mock.patch.object(self.store, "recent_plays", counted):
            self.says["One FM"] = song("Silent Night")
            self.round()                                        # 15 Jan 2027
        self.assertEqual(limits, [3])                           # One FM's; Two FM named nothing

    def test_badges_that_go_wrong_cost_the_badge_and_nothing_else(self):
        self.now = self.DECEMBER
        with mock.patch.object(poller.badges, "station_badges", side_effect=ValueError("bad")):
            self.play("Silent Night")
        self.assertEqual((self.entry()["info"]["title"], self.worn()), ("Silent Night", []))


class Refreshes(unittest.TestCase):
    def setUp(self):
        self.now = NOW
        self.answers = {}
        self.asked = []

        def fetch(st, now):
            self.asked.append(st.name)
            answer = self.answers.get(st.name, [])
            if isinstance(answer, Exception):
                raise answer
            if isinstance(answer, threading.Event):
                answer.wait(5)
                return []
            return [dict(show) for show in answer]

        patcher = mock.patch.dict(schedule.GUIDES, {"stand-in": schedule.Reader(fetch, "A stand-in")})
        patcher.start()
        self.addCleanup(patcher.stop)
        self.stations = [station("One FM", 1, "stand-in"), station("Two FM", 2, "stand-in"), station("Three FM", 3)]
        self.store = store.Store(store.MemoryTable(), clock=lambda: self.now)
        poller._asking.clear()
        quiet = contextlib.redirect_stdout(io.StringIO())
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)
        self.show = {"title": "Morning", "start": NOW - 3600, "end": NOW + 86400}
        self.answers = {"One FM": [self.show], "Two FM": [self.show]}

    def refresh(self, seconds: float = 0, **more):
        self.now += seconds
        self.asked.clear()
        return poller.refresh(self.store, self.stations, clock=lambda: self.now, **more)

    def test_each_station_is_kept_by_itself_and_one_failure_keeps_the_old_shows(self):
        self.assertEqual(self.refresh(), {"read": 2, "failed": []})
        self.assertEqual(sorted(self.store.guides()), ["One FM", "Two FM"])
        self.answers["One FM"] = OSError("gone")
        self.assertEqual(self.refresh(schedule.GUIDE_SECONDS), {"read": 2, "failed": ["One FM"]})
        kept = self.store.guide("One FM")
        self.assertEqual((kept["good"], kept["tried"]), (NOW, self.now))
        self.assertEqual(len(kept["shows"]), 1)
        self.assertIn("gone", kept["error"])
        self.assertEqual(self.store.guide("Two FM")["error"], "")

    def test_only_what_is_due_is_read_and_a_failure_is_tried_again_sooner(self):
        self.answers["Two FM"] = []
        self.refresh()
        self.assertEqual(self.refresh(60)["read"], 0)
        self.refresh(schedule.RETRY_SECONDS)
        self.assertEqual(self.asked, ["Two FM"])

    def test_a_run_a_little_early_still_reads_what_is_due_and_the_read_is_stamped_with_the_run(self):
        self.answers["Two FM"] = []
        ticking = iter(range(NOW, NOW + 1000, 40))              # the clock moves on while a run works
        poller.refresh(self.store, self.stations, clock=lambda: next(ticking))
        self.assertEqual(self.store.guide("Two FM")["tried"], NOW)
        self.refresh(schedule.RETRY_SECONDS - 10)
        self.assertEqual(self.asked, ["Two FM"])
        self.assertEqual(self.refresh(schedule.GUIDE_SECONDS - schedule.RETRY_SECONDS)["failed"], ["Two FM"])
        self.assertIn("One FM", self.asked)                     # half an hour, not 35 minutes

    def test_a_schedule_that_hangs_is_given_up_on_and_the_rest_are_kept(self):
        release = threading.Event()
        self.addCleanup(release.set)
        self.answers["One FM"] = release
        self.assertEqual(self.refresh(patience=0.2)["failed"], ["One FM"])
        self.assertIn("TimeoutError", self.store.guide("One FM")["error"])
        self.assertEqual(len(self.store.guide("Two FM")["shows"]), 1)


class Here(unittest.TestCase):
    def test_a_line_per_station_says_what_is_on_and_how_the_feed_is(self):
        held = store.Store(store.MemoryTable())
        one = station("One FM")
        held.put_station("One FM", live.settle(None, NOW, song("Puppet"), song("Puppet")),
                         live.settle_health(None, NOW, heard=song("Puppet")))
        line, = poller.lines(held, [one], NOW)
        self.assertIn("One FM", line)
        self.assertIn("ok      Someone / Puppet", line)


if __name__ == "__main__":
    unittest.main()
