"""The listener counts (#98) and their totals (#270), on a memory store and a clock that is turned by hand: no network."""
import json
import unittest
from datetime import datetime, timezone
from unittest import mock

from hosted import api, listeners, poller, store
from hosted.tests.test_api import NOW, Base

A, B, C = "a" * 32, "b" * 32, "c" * 32


class Pages(Base):
    def says(self, who, slot, **more):
        status, answer = self.call("/api/now", headers={listeners.HEADER: f"{slot}.{who}"}, **more)
        return answer if status != 200 else self.counts(answer)

    def counts(self, answer=None):
        answer = answer or self.call("/api/now")[1]
        return {row["slot"]: row["listeners"] for row in answer["stations"] if "listeners" in row}

    def later(self, seconds):
        self.now += seconds


class Counting(Pages):
    def test_nobody_is_nothing_said(self):
        self.assertEqual(self.counts(), {})

    def test_two_pages_on_one_station_and_one_page_counts_once(self):
        self.assertEqual(self.says(A, 1), {1: 1})
        self.assertEqual(self.says(B, 1), {1: 2})
        for _ in range(4):
            self.later(30)
            self.says(A, 1)
        self.says(B, 1)
        self.assertEqual(self.counts(), {1: 2})

    def test_a_page_that_moves_is_counted_where_it_is(self):
        self.says(A, 1)
        self.later(5)
        self.assertEqual(self.says(A, 2), {2: 1})
        self.later(listeners.BUCKET)                  # the older word is under the key before
        self.assertEqual(self.says(A, 1), {1: 1})

    def test_stop_takes_it_off_at_once(self):
        self.says(A, 1)
        self.says(B, 2)
        self.later(10)
        self.assertEqual(self.says(A, 0), {2: 1})

    def test_a_stop_just_after_the_start_is_heard(self):
        self.says(A, 1)
        self.later(2)
        self.assertEqual(self.says(A, 0), {})

    def test_fast_tapping_is_not_a_stream_of_writes(self):
        with mock.patch.object(self.store, "put_listening", wraps=self.store.put_listening) as write:
            for _ in range(30):                       # ten a second, start and stop by turns
                self.says(A, 1)
                self.later(0.1)
                self.says(A, 0)
                self.later(0.1)
            self.assertEqual(write.call_count, 4)     # a start and its stop, each SOONEST seconds
            self.later(listeners.AGAIN)
            self.says(A, 0)                           # a stop said again is never written
            self.assertEqual(write.call_count, 4)
        self.assertEqual(self.counts(), {})

    def test_stop_in_the_next_stretch_of_time_replaces_the_older_word(self):
        self.now = NOW - NOW % listeners.BUCKET + listeners.BUCKET - 5
        self.says(A, 1)
        self.later(10)
        self.assertEqual(self.says(A, 0), {})

    def test_a_page_that_goes_away_stops_counting(self):
        self.says(A, 1)
        self.later(listeners.KEPT - 1)
        self.assertEqual(self.counts(), {1: 1})
        self.later(2)
        self.assertEqual(self.counts(), {})

    def test_another_instance_sees_the_same(self):
        self.says(A, 1)
        self.api = self.make()
        self.assertEqual(self.counts(), {1: 1})

    def test_what_is_not_a_word_of_a_page_counts_for_nothing_and_writes_nothing(self):
        with mock.patch.object(self.store, "put_listening") as write:
            for value in ("", "1", f"3.{A}", f"999.{A}", f"-1.{A}", f"1.{A[:-1]}", f"1.{A}0", f"1.{'A' * 32}",
                          f"1 {A}", f"1.{A}, 2.{B}", "x" * 4000):
                status, answer = self.call("/api/now", headers={listeners.HEADER: value})
                self.assertEqual((status, self.counts(answer)), (200, {}), value[:40])
            write.assert_not_called()

    def test_no_password_no_count(self):
        with mock.patch.object(self.api.gate, "lets_in", return_value=False), \
                mock.patch.object(self.store, "put_listening") as write:
            status, answer = self.call("/api/now", headers={listeners.HEADER: f"1.{A}"})
        self.assertEqual(status, 401)
        self.assertNotIn("listeners", str(answer))
        write.assert_not_called()
        status, _ = self.call("/api/now", headers={listeners.HEADER: f"1.{A}"}, secret=None)
        self.assertEqual(status, 403)

    def test_nothing_is_written_again_soon(self):
        with mock.patch.object(self.store, "put_listening", wraps=self.store.put_listening) as write:
            self.says(A, 1)
            self.later(listeners.AGAIN - 1)
            self.says(A, 1)
            self.assertEqual(write.call_count, 1)
            self.later(30 - listeners.AGAIN + 1)
            self.says(A, 1)
            self.assertEqual(write.call_count, 2)
            self.later(1)
            self.says(A, 2)                           # not twice in a moment, whatever it says
            self.assertEqual(write.call_count, 2)

    def test_no_more_pages_than_the_table_can_carry(self):
        with mock.patch.object(listeners, "MOST", 2):
            for who in (A, B, C):
                self.says(who, 1)
            self.assertEqual(self.counts(), {1: 2})
            self.later(30)
            self.says(A, 2)                           # who is counted stays counted
            self.assertEqual(self.counts(), {1: 1, 2: 1})

    def test_the_cards_come_without_it_and_the_log_names_no_page(self):
        with mock.patch.object(self.store, "listening", side_effect=RuntimeError(f"row {A}")):
            status, answer = self.call("/api/now", headers={listeners.HEADER: f"1.{A}"})
        self.assertEqual((status, self.counts(answer)), (200, {}))
        self.assertEqual(self.out.getvalue(), "The listener count went wrong: RuntimeError\n")

    def test_only_what_the_counting_needs_is_kept(self):
        self.says(A, 1, sourceIp="192.0.2.7")
        [row] = self.store.table.query(f"{store.LISTEN}#{NOW // listeners.BUCKET}")
        kept = json.loads(row["data"])
        self.assertRegex(kept.pop("from"), r"^[A-Za-z0-9_-]{22}$")
        self.assertEqual((row["sk"], kept, row["expires"]),
                         (A, {"slot": 1, "at": NOW, "heard": 0, "marks": 0}, NOW + listeners.GONE))

    def test_a_row_outlives_the_stretch_it_was_written_in(self):
        self.assertGreaterEqual(listeners.BUCKET, listeners.KEPT)
        self.assertEqual(api.listeners.HEADER, "x-onair-listening")


class Totals(Pages):
    """What is left of it all, after the pages are gone."""

    def says(self, who, slot, address="192.0.2.7", app=None):
        self.api, before = app or self.api, self.api
        self.addCleanup(setattr, self, "api", before)
        return super().says(who, slot, address=address)

    def call(self, path, headers=None, address=None, **more):
        return super().call(path, headers={**(headers or {}), **({api.ADDRESS_HEADER: address} if address else {})}, **more)

    def totals(self):
        """Every total there is, all quarters together, but for the crowds."""
        found = {}
        for day in {f"{datetime.fromtimestamp(at, timezone.utc):%Y-%m-%d}" for at in (NOW, self.now)}:
            for _, what, value in self.store.totals(day):
                if what != store.CROWD:
                    found[what] = found.get(what, 0) + value
        return found

    def plays(self, who, seconds, slot=1, every=30, **more):
        """Say it again every so many seconds, for that long."""
        end = self.now + seconds
        while self.now < end:
            self.later(min(every, end - self.now))
            self.says(who, slot, **more)

    def test_a_play_is_counted_once_at_its_start_and_at_each_mark(self):
        self.says(A, 1)
        self.assertEqual(self.totals(), {"plays#One FM": 1})
        self.plays(A, 170)
        self.assertEqual(self.totals(), {"plays#One FM": 1})
        self.plays(A, 60)
        self.assertEqual(self.totals(), {"plays#One FM": 1, "long#180": 1})
        self.plays(A, 1800)
        self.assertEqual(self.totals(), {"plays#One FM": 1, "long#180": 1, "long#1800": 1})
        self.plays(A, 4 * 3600)
        self.assertEqual(self.totals(), {"plays#One FM": 1, "long#180": 1, "long#1800": 1, "long#7200": 1})

    def test_the_local_npr_station_counts_under_one_name_that_says_no_place(self):
        self.says(A, listeners.LOCAL)                  # no card is its own, so no row shows a count
        self.assertEqual(self.counts(), {})
        self.assertEqual(self.totals(), {"plays#Local NPR": 1})

    def test_a_change_of_station_is_the_same_play(self):
        self.says(A, 1)
        self.plays(A, 120)
        self.plays(A, 90, slot=2)
        self.assertEqual(self.totals(), {"plays#One FM": 1, "long#180": 1})

    def test_the_next_play_is_another_one(self):
        self.says(A, 1)
        self.plays(A, 120)
        self.says(A, 0)
        self.later(5)
        self.says(B, 1)
        self.plays(B, 120)
        self.assertEqual(self.totals(), {"plays#One FM": 2})

    def test_the_last_word_counts_the_time_up_to_the_stop_and_none_after_it(self):
        self.says(A, 1)
        self.plays(A, 175, every=35)
        self.later(10)
        self.says(A, 0)
        self.assertEqual(self.totals()["long#180"], 1)
        self.says(B, 1)
        self.plays(B, 150)
        self.says(B, 0)
        self.later(60)
        self.says(B, 1)
        self.assertEqual(self.totals()["long#180"], 1)

    def test_a_page_that_vanishes_leaves_its_play_and_nothing_more(self):
        self.says(A, 1)
        self.plays(A, 150)
        self.later(3600)
        self.assertEqual((self.counts(), self.totals()), ({}, {"plays#One FM": 1}))

    def test_a_page_that_comes_back_goes_on_with_its_play_but_its_silence_is_no_listening(self):
        self.says(A, 1)
        self.plays(A, 1200)
        self.later(listeners.GONE - listeners.BUCKET)
        self.says(A, 1)                                # heard for 1200 s, and 75 of the silence
        self.plays(A, 510)
        self.assertEqual(self.totals(), {"plays#One FM": 1, "long#180": 1})
        self.plays(A, 30)
        self.assertEqual(self.totals(), {"plays#One FM": 1, "long#180": 1, "long#1800": 1})

    def test_gone_for_long_it_starts_its_time_again_and_is_counted_nowhere_twice(self):
        self.says(A, 1)
        self.plays(A, 1200)
        self.later(3600)
        self.says(A, 1)
        self.plays(A, 900)
        self.assertEqual(self.totals(), {"plays#One FM": 1, "long#180": 1})

    def test_a_page_cannot_say_how_long_it_has_listened(self):
        self.says(A, 1)
        for _ in range(3):                              # three words in two hours and a half
            self.later(3000)
            self.says(A, 1)
        self.assertEqual(self.totals(), {"plays#One FM": 1})
        for value in (f"1.{A}.7200", f"1.{A};heard=7200", f"7200.{A}"):
            self.call("/api/now", headers={listeners.HEADER: value})
        self.assertEqual(self.totals(), {"plays#One FM": 1})

    def test_two_instances_that_have_not_read_the_same_rows_count_it_once(self):
        one, two = self.make(), self.make()
        for app in (one, two):
            self.api = app
            self.counts()                               # both have read an empty table
        self.says(A, 1, app=one)
        self.later(4)
        self.assertEqual(self.says(A, 2, app=two), {2: 1})
        self.assertEqual(self.totals(), {"plays#One FM": 1})
        self.plays(A, 171, slot=2, every=19 * 3, app=one)
        self.api = two
        self.counts()                                   # two has rows from before the mark
        self.assertNotIn("long#180", self.totals())
        self.later(6)
        self.says(A, 1, app=one)
        self.assertEqual(self.totals()["long#180"], 1)
        self.later(3)
        self.says(A, 1, app=two)                        # passes it too, as far as two knows
        self.assertEqual(self.totals(), {"plays#One FM": 1, "long#180": 1})

    def test_a_stop_reaches_an_instance_that_has_not_seen_the_start(self):
        one, two = self.make(), self.make()
        self.api = two
        self.counts()
        self.says(A, 1, app=one)
        self.later(2)
        self.assertEqual(self.says(A, 0, app=two), {})
        with mock.patch.object(self.store, "put_listening") as write:
            self.says(B, 0, app=two)                    # nobody knows this one
            write.assert_not_called()

    def test_only_so_many_unknown_stops_are_looked_for_at_once(self):
        self.counts()
        with mock.patch.object(self.store, "heard", wraps=self.store.heard) as look:
            for n in range(listeners.STOPS_LOOKED_FOR + 5):
                self.says(f"{n:032x}", 0)
            pages = {call.args[1] for call in look.call_args_list}
            self.assertEqual(len(pages), listeners.STOPS_LOOKED_FOR)
        one, two = self.api, self.make()
        self.later(listeners.REUSE)
        self.counts()
        self.says(A, 1, app=two)
        self.says(A, 0, app=one)                        # a few seconds later there is room again
        self.api = self.make()
        self.assertEqual(self.counts(), {})

    def test_a_row_from_before_the_totals_still_counts(self):
        self.store.put_listening(int(NOW // listeners.BUCKET), A, {"slot": 1, "at": NOW - 5}, NOW + listeners.KEPT)
        self.assertEqual(self.counts(), {1: 1})
        self.later(25)
        self.assertEqual(self.says(A, 1), {1: 1})
        self.assertEqual(self.totals(), {})

    # ---- one address ---------------------------------------------------------------
    def crowd(self, number, address, start=0):
        for n in range(start, start + number):
            self.says(f"{n:032x}", 1, address=address)

    def test_no_more_than_so_many_from_one_address(self):
        self.crowd(listeners.MOST_HERE + 5, "192.0.2.7")
        self.assertEqual(self.counts(), {1: listeners.MOST_HERE})
        self.assertEqual(self.totals(), {"plays#One FM": listeners.MOST_HERE})
        self.assertEqual(self.says(A, 2, address="192.0.2.8"), {1: listeners.MOST_HERE, 2: 1})
        self.later(listeners.AGAIN)
        self.says(f"{0:032x}", 0)                       # one leaves, and its place is free a little later
        self.later(listeners.KEPT + 1)
        self.crowd(1, "192.0.2.7", start=100)
        self.assertEqual(self.counts()[1], 1)

    def test_a_home_with_many_ipv6_addresses_is_one(self):
        for n in range(listeners.MOST_HERE + 5):
            self.says(f"{n:032x}", 1, address=f"2001:db8:0:{n:x}::1")
        self.assertEqual(self.counts(), {1: listeners.MOST_HERE})

    def test_a_new_name_for_the_address_does_not_double_its_places(self):
        self.now = NOW - NOW % listeners.WINDOW + listeners.WINDOW - 10
        self.crowd(listeners.MOST_HERE, "192.0.2.7")
        self.later(21)
        self.crowd(5, "192.0.2.7", start=100)
        self.crowd(listeners.MOST_HERE, "192.0.2.7")    # said again, under the new name
        self.crowd(5, "192.0.2.7", start=100)
        self.assertEqual(self.counts(), {1: listeners.MOST_HERE})

    def test_what_slipped_past_through_another_instance_is_gone_soon(self):
        apps = [self.make() for _ in range(3)]
        for self.api in apps:
            self.counts()
        for number, self.api in enumerate(apps):        # none has read what the others wrote
            self.crowd(listeners.MOST_HERE, "192.0.2.7", start=100 * number)
            self.later(1)
        for _ in range(4):
            self.later(30)
            for number in range(3):
                self.crowd(listeners.MOST_HERE, "192.0.2.7", start=100 * number)
        self.assertEqual(self.counts(), {1: listeners.MOST_HERE})
        [row] = [row for who, row in self.store.listening(int(self.now // listeners.BUCKET)).items() if who == f"{0:032x}"]
        self.assertEqual(row["heard"], self.now - NOW)  # those who came first stayed

    def test_the_address_is_in_nothing_that_is_kept_or_logged(self):
        self.says(A, 1, address="192.0.2.7")
        self.later(listeners.WINDOW)
        self.says(B, 1, address="192.0.2.7")
        rows = [json.loads(row["data"]) for bucket in (NOW, self.now)
                for row in self.store.table.query(f"{store.LISTEN}#{int(bucket // listeners.BUCKET)}")]
        self.assertEqual(len({row["from"] for row in rows}), 2)         # another name in another window
        login = self.api.gate.name("address", "192.0.2.7", int(NOW // listeners.WINDOW))
        self.assertNotIn(login, [row["from"] for row in rows])
        self.assertNotIn("192.0.2.7", repr(self.store.table._items) + self.out.getvalue())

    def test_no_play_and_no_address_is_in_a_total(self):
        self.says(A, 1)
        self.plays(A, 200)
        listeners.look(self.store, {1: "One FM"}, lambda: self.now)
        kept = {pk: rows for pk, rows in self.store.table._items.items() if pk.startswith(store.TOTAL)}
        for row in self.store.listening(int(self.now // listeners.BUCKET)).values():
            self.assertNotIn(row["from"], repr(kept))
        self.assertNotIn(A, repr(kept))
        for rows in kept.values():
            for row in rows.values():
                self.assertAlmostEqual(row["expires"], self.now + 365 * 24 * 3600, delta=300)

    # ---- how many at once ----------------------------------------------------------
    def look(self):
        listeners.look(self.store, {1: "One FM", 2: "Two News"}, lambda: self.now)

    def test_each_look_adds_to_the_average_and_the_highest_of_its_quarter(self):
        self.look()                                     # nobody yet: that is a look too
        self.later(1)
        self.says(A, 1)
        self.says(B, 1)
        self.look()
        self.later(5)
        self.says(B, 2)
        self.look()
        self.assertEqual(self.store.crowd(self.now),
                         {"looks": 3, "all": [4, 2], "stations": {"One FM": [3, 2], "Two News": [1, 1]}})
        self.later(store.QUARTER)
        self.assertIsNone(self.store.crowd(self.now))

    def test_a_round_of_the_poller_looks_once_and_its_cards_do_not_depend_on_it(self):
        def ask(st):
            return {"title": "Puppet", "artist": "SAULT"}
        self.says(A, 1)
        poller.poll(self.store, [self.one, self.two], lambda: self.now, ask)
        self.assertEqual(self.store.crowd(self.now), {"looks": 1, "all": [1, 1], "stations": {"One FM": [1, 1]}})
        self.later(60)
        with mock.patch.object(self.store, "put_crowd", side_effect=RuntimeError(f"row {A}")):
            done = poller.poll(self.store, [self.one, self.two], lambda: self.now, ask)
        self.assertEqual((done["unwritten"], self.store.station("One FM")["looked"]), ([], self.now))
        self.assertIn("The listener totals went wrong: RuntimeError\n", self.out.getvalue())
        self.assertNotIn(A, self.out.getvalue())

    def test_the_cards_come_when_a_total_cannot_be_written(self):
        for broken in ("first", "tally", "put_listening"):
            with mock.patch.object(self.store, broken, side_effect=RuntimeError(f"row {A} 192.0.2.7")):
                status, answer = self.call("/api/now", headers={listeners.HEADER: f"1.{A}"}, address="192.0.2.7")
            self.assertEqual((status, len(answer["stations"])), (200, 2), broken)
            self.later(200)
        self.assertEqual(set(self.out.getvalue().splitlines()), {"The listener count went wrong: RuntimeError"})


if __name__ == "__main__":
    unittest.main()
