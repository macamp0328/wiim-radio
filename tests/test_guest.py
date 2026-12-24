"""Offline tests for onair/guest.py, on a clock that only moves when somebody sleeps.
Run from the project folder:  python3 -m unittest tests.test_guest
"""
import contextlib
import email.utils
import io
import os
import sys
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import guest, nowplaying as np           # noqa: E402
from onair.stations import Station                  # noqa: E402

SPINITRON = "spinitron.com"


class Clock:
    def __init__(self):
        self.now = 1_800_000_000.0

    def time(self):
        return self.now

    monotonic = time

    def sleep(self, seconds):
        self.now += seconds


class GuestTests(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        for name, value in (("time", self.clock), ("_asked", {}), ("_refused", {}), ("_turns", {}), ("_spent", {}), ("_resting", {})):
            patcher = mock.patch.object(guest, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.out = io.StringIO()
        quiet = contextlib.redirect_stdout(self.out)
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)

    def visit(self, site=SPINITRON, code=None, takes=0.0, **headers):
        """The time the request went out."""
        with guest.visit(site):
            began = self.clock.now
            self.clock.now += takes
            if code:
                raise urllib.error.HTTPError("https://example.org", code, "no", headers, None)
        return began

    def refuse(self, code, **more):
        with self.assertRaises(urllib.error.HTTPError):
            self.visit(code=code, **more)

    def test_ten_seconds_between_the_end_of_one_request_and_the_next(self):
        first = self.visit(takes=2)
        self.assertEqual(self.visit() - first, 12)
        self.clock.now += 60
        before = self.clock.now
        self.assertEqual(self.visit(), before)          # long ago: no wait

    def test_a_failed_request_counts_too(self):
        with self.assertRaises(OSError), guest.visit(SPINITRON):
            raise OSError("down")
        before = self.clock.now
        self.assertEqual(self.visit() - before, 10)

    def test_other_sites_do_not_wait(self):
        self.visit()
        before = self.clock.now
        self.assertEqual(self.visit("api.wxyc.org"), before)
        self.assertEqual(self.visit("api.wxyc.org"), before)

    def test_a_refusal_stops_everything_for_a_while_and_longer_each_time(self):
        for wait in (3600, 7200, 14400, 28800, 57600, 86400, 86400):
            self.refuse(403)
            self.clock.now += wait - 1
            with self.assertRaises(guest.Refused) as told, guest.visit(SPINITRON):
                self.fail("it was asked")
            self.assertIn("spinitron.com refused us (403)", str(told.exception))
            self.clock.now += 1
        self.visit()                                    # welcome again, and the count starts afresh
        self.refuse(429)
        self.clock.now += 600
        self.visit()

    def test_retry_after_is_kept_to_when_it_is_longer(self):
        self.refuse(429, **{"Retry-After": "5000"})
        self.clock.now += 4999
        with self.assertRaises(guest.Refused):
            self.visit()
        self.clock.now += 1
        self.visit()

    def test_retry_after_may_be_a_date(self):
        self.refuse(429, **{"Retry-After": email.utils.formatdate(self.clock.now + 5000, usegmt=True)})
        self.clock.now += 4998
        with self.assertRaises(guest.Refused):
            self.visit()
        self.clock.now += 2
        self.visit()

    def test_a_nonsense_retry_after_is_the_usual_wait(self):
        self.refuse(429, **{"Retry-After": "soon"})
        self.clock.now += 600
        self.visit()

    def test_between_functions_the_gap_runs_from_the_end_of_a_request(self):
        clock = self.clock

        class Table:
            def __init__(self):
                self.held = {}

            def refusals(self):
                return {}

            def claim(self, job, seconds):
                if self.held.get(job, 0) > clock.now:
                    return None
                self.held[job] = clock.now + seconds
                return job

            def hold(self, job, token, seconds):
                self.held[job] = clock.now + seconds

        table = Table()
        with guest.kept_in(table):
            self.visit(takes=8)
            self.assertEqual(table.held[f"turn at {SPINITRON}"] - clock.now, 10)
            guest._asked.clear()                        # another function knows only what the table says
            before = clock.now
            self.assertEqual(self.visit() - before, 10)

    def test_a_table_that_fails_after_the_answer_costs_nothing(self):
        down = mock.Mock(side_effect=RuntimeError("throttled"))
        table = mock.Mock(refusals=mock.Mock(return_value={}), claim=mock.Mock(return_value="token"), hold=down, put_refusal=down)
        with guest.kept_in(table):
            self.visit()
            self.assertIn("throttled", self.out.getvalue())
            self.refuse(403)                            # and the site's own no is what is told
            guest._refused[SPINITRON]["until"] = 0
            self.visit()
        self.assertEqual(down.call_count, 5)            # three turns ended, a refusal and a welcome

    def test_hosted_functions_share_the_one_go(self):
        table = mock.Mock(refusals=mock.Mock(return_value={}), claim=mock.Mock(side_effect=["token", None]))
        with guest.kept_in(table):
            self.assertTrue(guest.once("advert at example.org", 3600))
            guest._spent.clear()                        # another function
            self.assertFalse(guest.once("advert at example.org", 3600))

    def test_a_go_another_function_had_does_not_put_ours_off(self):
        table = mock.Mock(refusals=mock.Mock(return_value={}), claim=mock.Mock(side_effect=[None, "token"]))
        with guest.kept_in(table):
            self.assertFalse(guest.once("advert at example.org", 3600))
            self.clock.now += 60                        # the other's hour is over
            self.assertTrue(guest.once("advert at example.org", 3600))

    def test_a_function_that_has_just_started_goes_by_the_table_and_asks_it_once(self):
        table = mock.Mock(refusals=mock.Mock(return_value={}), claimed_for=mock.Mock(return_value=900.0))
        with guest.kept_in(table):
            self.assertTrue(guest.resting("advert at example.org"))
            self.clock.now += 899
            self.assertTrue(guest.resting("advert at example.org"))
            self.clock.now += 1
            self.assertFalse(guest.resting("advert at example.org"))
        table.claimed_for.assert_called_once()
        self.assertFalse(guest.resting("another job"))      # and on the Mac there is no table to ask

    def test_a_missing_page_is_no_refusal(self):
        self.refuse(404)
        self.visit()

    def test_the_song_readers_go_through_it(self):
        self.refuse(403)
        self.refuse(403, site="example.org")
        self.refuse(403, site="api.wxyc.org")
        sent = AssertionError("a request was sent")
        for feed in np.SELDOM:
            st = Station(1, "X", "City", "tag", "q", "https://example.org/stream", feed)
            with mock.patch.object(np.urllib.request, "urlopen", side_effect=sent), self.assertRaises(guest.Refused):
                np.FEEDS[feed](st)


if __name__ == "__main__":
    unittest.main()
