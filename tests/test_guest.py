"""Offline tests for onair/guest.py, on a clock that only moves when somebody sleeps.
Run from the project folder:  python3 -m unittest tests.test_guest
"""
import contextlib
import email.utils
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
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
        for name, value in (("time", self.clock), ("_asked", {}), ("_refused", {}), ("_turns", {}), ("_spent", {}), ("_resting", {}),
                            ("_pages", {}), ("_another", {}), ("_file", None)):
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

    def test_an_answer_that_comes_after_the_round_is_kept_in_the_table_all_the_same(self):
        table = mock.Mock(refusals=mock.Mock(return_value={}), claim=mock.Mock(return_value="token"))
        for site, code in ((SPINITRON, 429), ("example.org", 403), ("example.org", None)):
            table.reset_mock()
            with guest.kept_in(table):
                if not code:
                    guest._refused[site] = {"at": 0, "until": 0, "times": 1, "code": 403}
                late = guest.visit(site)
                late.__enter__()
            self.assertIsNone(guest._store)             # the round is over, and only now the site answers
            if code:
                e = urllib.error.HTTPError("https://example.org", code, "no", {}, None)
                self.assertFalse(late.__exit__(type(e), e, None))      # and the reader is told so
                self.assertEqual([call.args[0] for call in table.put_refusal.call_args_list], [site])
                self.assertEqual(table.put_refusal.call_args.args[1]["code"], code)
            else:
                late.__exit__(None, None, None)
                table.put_refusal.assert_called_once_with(site, None)
            self.assertEqual(table.hold.called, site == SPINITRON)     # and the turn there becomes the gap

    def test_a_table_that_fails_before_a_request_is_a_look_passed_up(self):
        down = mock.Mock(side_effect=RuntimeError("arn:of:a:role"))
        table = mock.Mock(refusals=mock.Mock(return_value={}), claim=down, claimed_for=down)
        refused = {"at": self.clock.now - 700, "until": self.clock.now - 100, "times": 1, "code": 429}

        def turn():
            with guest.visit(SPINITRON, "KXLU"):
                self.fail("asked without a turn")

        def slowed():
            guest._refused[SPINITRON] = refused
            turn()
        with guest.kept_in(table, "one-name"):
            for ask in (turn, slowed, lambda: guest.once("advert at x", 1800), lambda: guest.resting("advert at x")):
                with self.assertRaises(np.PASSED_UP) as told:
                    ask()
                self.assertNotIn("arn", str(told.exception))
        self.assertEqual(self.out.getvalue().count("RuntimeError: arn:of:a:role"), 4)      # said in our own log
        self.assertEqual((guest._spent, guest._resting, guest._asked), ({}, {}, {}))        # and nothing counts as done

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
        self.refuse(403, site=np.KALX_SITE)
        sent = AssertionError("a request was sent")
        for feed in np.SELDOM:
            st = Station(1, "X", "City", "tag", "q", "https://example.org/stream", feed)
            with mock.patch.object(np.urllib.request, "urlopen", side_effect=sent), self.assertRaises(guest.Refused):
                np.FEEDS[feed](st)

    # ---- the Mac keeps its refusals in a file, so that a restart goes on as before (#524) -----
    def kept_file(self, text=None):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = Path(tmp.name) / "refusals.json"
        if text is not None:
            path.write_text(text, encoding="utf-8")
        return path

    def restart(self, path):
        """What a new process knows: the file and nothing else."""
        for memory in (guest._refused, guest._spent, guest._pages, guest._asked, guest._another):
            memory.clear()
        guest._file = None
        guest.kept_at(path)

    def test_a_restart_inside_a_wait_sends_nothing_and_the_count_goes_on(self):
        path = self.kept_file()
        guest.kept_at(path)
        self.refuse(429)
        self.clock.now += 200
        self.restart(path)
        with self.assertRaises(guest.Refused) as told, guest.visit(SPINITRON, "KXLU"):
            self.fail("it was asked")
        self.assertIn("refused us (429) 3 min ago, so it is left alone for another 7 min", str(told.exception))
        self.assertIn("before this start: that still counts", self.out.getvalue())
        self.clock.now += 400
        self.refused_and_waited(wait=0)                 # again, within the six hours
        self.assertIn("2 in a row. Nothing is asked of it for 20 min", self.out.getvalue())

    def test_a_restart_keeps_the_slower_pace_and_when_each_page_was_asked(self):
        path = self.kept_file()
        guest.kept_at(path)
        self.refused_and_waited()
        self.assertTrue(self.page("KXLU"))
        self.clock.now += 60
        self.restart(path)
        self.assertFalse(self.page("KXLU"))             # asked a minute ago, before the restart
        self.assertTrue(self.page("WMSE"))              # not asked since the refusal
        self.clock.now += 90
        self.assertTrue(self.page("KXLU"))
        self.clock.now += guest.CALM
        self.restart(path)
        self.assertTrue(self.page("KXLU"))
        self.assertTrue(self.page("KXLU"))              # the usual pace again
        self.assertEqual(json.loads(path.read_text(encoding="utf-8")), {"refused": {}, "pages": {}})

    def test_a_file_that_is_missing_or_broken_reads_as_no_refusal(self):
        for text in (None, "", "not json", "[1]", "[" * 100_000, '{"refused": [], "pages": 3}',
                     '{"refused": {"spinitron.com": null}}', '{"refused": {"spinitron.com": {"until": 9}}}',
                     '{"refused": {"spinitron.com": {"at": 1e999, "until": 1e999, "times": 1, "code": 429}}}',
                     '{"refused": {"spinitron.com": {"at": 1, "until": "soon", "times": 1, "code": 429}}}',
                     '{"pages": {"page KXLU at spinitron.com": "lately"}}'):
            with self.subTest((text or "")[:60]):
                path = self.kept_file(text)
                self.restart(path)
                self.assertEqual((guest._refused, guest._pages, guest._spent), ({}, {}, {}))
                self.assertTrue(self.page())
        self.refused_and_waited()                       # and it is written over
        self.assertIn(SPINITRON, json.loads(path.read_text(encoding="utf-8"))["refused"])

    def test_an_old_refusal_is_dropped(self):
        now = self.clock.now
        old = {"at": now - 4 * 86400, "until": now - 4 * 86400 + 600, "times": 3, "code": 429}
        self.restart(self.kept_file(json.dumps({"refused": {SPINITRON: old}})))
        self.assertEqual(guest._refused, {})

    def test_a_clock_that_was_put_back_makes_no_wait_longer(self):
        path = self.kept_file()
        guest.kept_at(path)
        self.refuse(429)
        self.clock.now -= 30 * 86400
        self.restart(path)
        self.assertEqual(guest._refused[SPINITRON]["until"], self.clock.now + 600)
        self.clock.now += 300
        self.restart(path)                              # and it does not begin again at each restart
        self.assertEqual(guest._refused[SPINITRON]["until"], self.clock.now + 300)
        self.clock.now += 300
        self.assertTrue(self.page())
        now = self.clock.now                            # a page asked "later than now" waits one turn and no more
        over = {"at": now - 700, "until": now - 100, "times": 1, "code": 429}
        self.restart(self.kept_file(json.dumps({"refused": {SPINITRON: over},
                                                "pages": {"page KXLU at spinitron.com": now + 5000.0}})))
        self.assertFalse(self.page())
        self.clock.now += guest.SLOWER[SPINITRON]
        self.assertTrue(self.page())

    def test_the_file_is_written_on_a_change_and_not_on_every_look(self):
        path = self.kept_file()
        guest.kept_at(path)
        with mock.patch.object(guest.config, "update_config", wraps=guest.config.update_config) as write:
            self.page(), self.page("WMSE")
            self.visit("example.org")
            self.assertEqual(write.call_count, 0)       # nothing has refused us
            self.refused_and_waited(wait=0)
            self.assertEqual(write.call_count, 1)
            for _ in range(3):
                with self.assertRaises(guest.Refused):
                    self.page()
            self.assertEqual(write.call_count, 1)
            self.clock.now += 600
            self.page()                                 # sent: when it was asked is kept
            self.assertFalse(self.page())
            self.assertEqual(write.call_count, 2)

    def test_a_disk_that_will_not_take_it_costs_the_look_nothing(self):
        guest.kept_at(self.kept_file())
        with mock.patch.object(guest.config, "update_config", side_effect=OSError("disk full")):
            self.refused_and_waited()
            self.assertTrue(self.page())
        self.assertIn("could not be kept in refusals.json: OSError: disk full", self.out.getvalue())


if __name__ == "__main__":
    unittest.main()
