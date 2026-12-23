"""The listener counts (#98), on a memory store and a clock that is turned by hand: no network."""
import unittest
from unittest import mock

from hosted import api, listeners, store
from hosted.tests.test_api import NOW, Base

A, B, C = "a" * 32, "b" * 32, "c" * 32


class Counting(Base):
    def says(self, who, slot, **more):
        status, answer = self.call("/api/now", headers={listeners.HEADER: f"{slot}.{who}"}, **more)
        return answer if status != 200 else self.counts(answer)

    def counts(self, answer=None):
        answer = answer or self.call("/api/now")[1]
        return {row["slot"]: row["listeners"] for row in answer["stations"] if "listeners" in row}

    def later(self, seconds):
        self.now += seconds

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

    def test_only_the_slot_and_the_time_are_kept(self):
        self.says(A, 1, sourceIp="192.0.2.7")
        [row] = self.store.table.query(f"{store.LISTEN}#{NOW // listeners.BUCKET}")
        self.assertEqual((row["sk"], row["data"], row["expires"]),
                         (A, f'{{"slot":1,"at":{NOW}}}', NOW + listeners.KEPT))

    def test_a_row_outlives_the_stretch_it_was_written_in(self):
        self.assertGreaterEqual(listeners.BUCKET, listeners.KEPT)
        self.assertEqual(api.listeners.HEADER, "x-onair-listening")


if __name__ == "__main__":
    unittest.main()
