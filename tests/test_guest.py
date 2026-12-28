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
            self.refuse(403, site="example.org")
            self.clock.now += wait - 1
            with self.assertRaises(guest.Refused) as told, guest.visit("example.org"):
                self.fail("it was asked")
            self.assertIn("example.org refused us (403)", str(told.exception))
            self.clock.now += 1
        self.visit("example.org")                       # welcome again, and the count starts afresh
        self.refuse(429, site="example.org")
        self.clock.now += 600
        self.visit("example.org")

    def told(self, site="example.org"):
        with self.assertRaises(guest.Refused) as told, guest.visit(site):
            self.fail("it was asked")
        return str(told.exception)

    def test_the_message_says_when_the_refusal_came(self):
        self.refuse(429, site="example.org", **{"Retry-After": str(10 * 3600)})
        self.assertEqual(self.told(), "example.org refused us (429) just now, so it is left alone for another 600 min")
        self.clock.now += 14 * 60
        self.assertEqual(self.told(), "example.org refused us (429) 14 min ago, so it is left alone for another 586 min")
        self.clock.now += 3 * 3600
        self.assertIn("refused us (429) 3 h ago, so it is left alone", self.told())

    def test_a_row_kept_without_the_time_says_only_how_long_is_left(self):
        row = {"until": round(self.clock.now + 600), "times": 1, "code": 429}
        table = mock.Mock(refusals=mock.Mock(return_value={"example.org": row}))
        with guest.kept_in(table):
            self.assertEqual(self.told(), "example.org refused us (429), so it is left alone for another 10 min")

    def test_the_table_keeps_the_time_so_that_a_new_copy_says_it_too(self):
        table = mock.Mock(refusals=mock.Mock(return_value={}), claim=mock.Mock(return_value="token"))
        with guest.kept_in(table):
            self.refuse(429, site="example.org")
        site, row = table.put_refusal.call_args.args
        self.clock.now += 120
        guest._refused.clear()
        table.refusals.return_value = {site: row}
        with guest.kept_in(table):
            self.assertIn("refused us (429) 2 min ago", self.told())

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

    # ---- a site that is asked less often once it has refused us (#489) ----------------
    def page(self, name="KXLU", code=None):
        """Was this page asked for? False when its turn had not come."""
        try:
            with guest.visit(SPINITRON, name):
                if code:
                    raise urllib.error.HTTPError("https://example.org", code, "no", {}, None)
        except guest.NotYet:
            return False
        return True

    def refused_and_waited(self, wait=600, name="KXLU"):
        with self.assertRaises(urllib.error.HTTPError):
            self.page(name, 429)
        self.clock.now += wait

    def minutes(self, count, names=("KXLU", "WMSE", "KALX")):
        """Which pages went out in each of `count` rounds a minute apart."""
        out = []
        for _ in range(count):
            began = self.clock.now
            out.append([name for name in names if self.page(name)])
            self.clock.now = began + 60
        return out

    def test_until_it_refuses_every_look_goes_out(self):
        every = ["KXLU", "WMSE", "KALX"]
        self.assertEqual(self.minutes(4), [every] * 4)

    def test_after_a_refusal_each_page_is_asked_for_every_third_minute(self):
        self.refused_and_waited()
        every = ["KXLU", "WMSE", "KALX"]
        self.assertEqual(self.minutes(7), [every, [], [], every, [], [], every])
        self.assertIn("every 3 min, until 6 h pass with no refusal", self.out.getvalue())

    def test_a_look_that_is_not_due_sends_nothing_and_waits_for_nothing(self):
        self.refused_and_waited()
        self.assertTrue(self.page())
        before = self.clock.now
        self.assertFalse(self.page())
        self.assertEqual(self.clock.now, before)
        self.visit()                                    # a schedule, which has its own slow pace, is not held up

    def test_the_slower_pace_ends_six_hours_after_the_last_wait(self):
        self.refused_and_waited()
        self.assertTrue(self.page())                    # one good answer does not end it
        self.assertFalse(self.page())
        self.clock.now += guest.CALM - 2
        self.assertTrue(self.page())
        self.assertFalse(self.page())
        self.clock.now += 2
        self.assertTrue(self.page())
        self.assertTrue(self.page())
        self.assertEqual(self.out.getvalue().count("at the usual pace again"), 1)
        self.refuse(429)                                # and the next refusal is the first again
        self.clock.now += 600
        self.visit()

    def test_refused_again_while_slow_it_waits_twice_as_long(self):
        self.refused_and_waited()
        self.assertTrue(self.page())
        self.clock.now += 3600
        with self.assertRaises(urllib.error.HTTPError):
            self.page(code=429)
        self.clock.now += 1199
        with self.assertRaises(guest.Refused):
            self.page()
        self.clock.now += 1
        self.assertTrue(self.page())
        self.assertIn("2 in a row. Nothing is asked of it for 20 min.", self.out.getvalue())
        self.clock.now += guest.CALM - 2                # the six hours run from the newest wait
        self.assertTrue(self.page())
        self.assertFalse(self.page())

    def test_retry_after_still_wins_when_it_is_longer_than_the_grown_wait(self):
        self.refused_and_waited()
        self.refuse(429, **{"Retry-After": "7200"})
        self.clock.now += 7199
        with self.assertRaises(guest.Refused):
            self.visit()
        self.clock.now += 1
        self.visit()

    def test_other_sites_are_asked_as_before(self):
        self.refuse(429, site="example.org")
        self.clock.now += 600
        for _ in range(3):
            with guest.visit("example.org", "one page"):
                pass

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
