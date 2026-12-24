"""Offline tests for tools/try_keys.py. The dashboard and the streamers are fakes: nothing here opens a
connection or touches a real speaker."""
import io
import os
import signal
import sys
import threading
import unittest
import urllib.error
from unittest import mock
from urllib.parse import urlsplit

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fake_streamers import Streamer            # noqa: E402
from house import wiim                         # noqa: E402
from onair.stations import BY_SLOT             # noqa: E402
from tools import muted, try_keys as tk        # noqa: E402

FIRST, SECOND = sorted(BY_SLOT)[:2]


class Case(unittest.TestCase):
    def setUp(self):
        self.log, self.said, self.asked, self.now = [], [], [], 0.0
        self.leader = Streamer("Leader", "10.0.0.1", "WiiM_Pro", self.log, volume=100, followers=["10.0.0.2"])
        self.mini = Streamer("Mini", "10.0.0.2", "Muzo_Mini", self.log, volume=35, master="10.0.0.1")
        self.during = lambda slot: None
        patcher = mock.patch.object(muted.time, "sleep")
        patcher.start()
        self.addCleanup(patcher.stop)

    def clock(self):
        self.now += 0.1
        return self.now

    def post(self, path, body):
        """The dashboard: it plays the station on the leader."""
        self.asked.append((path, body))
        self.log.append(path)
        if path == "/api/stop":
            return {"ok": True}
        slot = int(path.rsplit("/", 1)[1])
        self.leader.position = 0
        self.leader.play_url(BY_SLOT[slot].url)
        self.during(slot)
        return {"ok": True, "warnings": []}

    def go(self, *slots, **more):
        return tk.try_keys(slots or (FIRST,), self.leader, [self.leader, self.mini], say=self.said.append,
                           post=more.pop("post", self.post), clock=self.clock, **more)

    def assert_as_before(self):
        self.assertEqual((self.leader.state, self.leader.muted, self.leader.volume, self.leader.followers),
                         ("stop", False, "100", ["10.0.0.2"]))
        self.assertEqual((self.mini.muted, self.mini.volume), (False, "35"))


class PressTests(Case):
    def test_muted_first_each_key_pressed_by_name_and_all_put_back(self):
        self.assertTrue(self.go(FIRST, SECOND), self.said)
        self.assertEqual(self.asked, [(f"/api/play/{slot}", {"name": BY_SLOT[slot].name}) for slot in (FIRST, SECOND)]
                         + [("/api/stop", {})])
        for muting in ("Leader mute True", "Mini mute True", "Mini setPlayerCmd:vol:0"):
            self.assertLess(self.log.index(muting), self.log.index(f"/api/play/{FIRST}"))
        self.assertEqual(self.log.count("Mini mute True"), 3)               # once before, and after each key
        self.assertLess(self.log.index("/api/stop"), self.log.index("Leader mute False"))
        self.assertIn("Put back", self.said[-1])
        self.assert_as_before()

    def test_a_key_that_plays_another_station(self):
        self.during = lambda slot: setattr(self.leader, "uri", BY_SLOT[SECOND].url)
        self.assertFalse(self.go(FIRST))
        self.assertIn("ANOTHER ADDRESS: " + BY_SLOT[SECOND].url, self.said[0])
        self.assert_as_before()

    def test_a_station_that_does_not_start(self):
        self.during = lambda slot: setattr(self.leader, "state", "load")
        self.assertFalse(self.go(FIRST))
        self.assertIn("NOT PLAYING", self.said[0])

    def test_a_press_the_dashboard_turns_down_is_told_and_the_next_one_goes_on(self):
        def changed(path, body):
            if path == f"/api/play/{FIRST}":
                raise muted.Refused("The stations have changed. Try again.")
            return self.post(path, body)
        self.assertFalse(self.go(FIRST, SECOND, post=changed))
        self.assertIn("NOT PRESSED: The stations have changed", self.said[0])
        self.assertIn("the right address", self.said[1])
        self.assert_as_before()


class SafetyTests(Case):
    def test_refused_while_in_use(self):
        for change in ({"state": "play"}, {"state": "pause"}, {"master": "10.0.0.9"}):
            self.setUp()
            vars(self.mini).update(change)
            with self.assertRaises(muted.Refused):
                self.go()
            self.assertEqual((self.log, self.asked, self.said), ([], [], []), change)

    def test_nothing_is_pressed_where_the_mute_does_not_hold(self):
        self.mini.deaf = True
        with self.assertRaises(muted.Refused):
            self.go()
        self.assertNotIn(f"/api/play/{FIRST}", self.log)
        self.assertEqual(self.mini.volume, "35")

    def test_a_mute_that_is_lost_after_a_key_ends_it(self):
        def lost(slot):
            self.mini.deaf, self.mini.muted = True, False
        self.during = lost
        with self.assertRaises(muted.Refused):
            self.go(FIRST, SECOND)
        self.assertNotIn(f"/api/play/{SECOND}", self.log)
        self.assertEqual(self.leader.state, "stop")

    def test_a_streamer_pulled_in_is_muted_before_the_press_is_answered(self):
        late = Streamer("Late", "10.0.0.3", "Muzo_Mini", self.log, volume=55)
        hushed = threading.Event()
        real, tries = late.set_mute, []

        def mute(muted_now):
            tries.append(muted_now)
            if len(tries) == 1:
                raise wiim.WiiMError("still joining")           # and is asked again
            real(muted_now)
            hushed.set()
        late.set_mute = mute
        self.leader.joining = late.ip
        in_time = []
        self.during = lambda slot: in_time.append(hushed.wait(5))
        with mock.patch.object(tk, "LOOK", 0.01):
            self.assertTrue(self.go(find=lambda ip: late), self.said)
        self.assertEqual(in_time, [True])
        self.assertEqual((late.muted, late.volume), (False, "55"))
        self.assert_as_before()

    def test_put_back_after_an_error_ctrl_c_a_kill_or_a_closed_terminal(self):
        def gone():
            raise wiim.WiiMError("gone")
        # A job started in the background by a script ignores Ctrl-C, and so would this test in it.
        self.addCleanup(signal.signal, signal.SIGINT, signal.signal(signal.SIGINT, signal.default_int_handler))
        for how, error in ((gone, wiim.WiiMError), *((lambda n=n: signal.raise_signal(n) or {}, KeyboardInterrupt)
                                                     for n in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP))):
            self.setUp()
            before = signal.getsignal(signal.SIGTERM)
            self.leader._api_json = lambda command, do=how: do()
            with self.assertRaises(error):
                self.go()
            self.assertIn("/api/stop", self.log)
            self.assert_as_before()
            self.assertIn("Put back", self.said[-1])                    # compared although it was cut short
            self.assertEqual(signal.getsignal(signal.SIGTERM), before)

    def test_all_stays_muted_while_a_press_could_still_start_something(self):
        def broken(path, body):
            if path == "/api/stop":
                raise TimeoutError()
            return self.post(path, body)
        self.go(post=broken)
        self.assertTrue(self.leader.muted and self.mini.muted)
        self.assertEqual(self.leader.state, "stop")                 # told to all the same
        self.assertIn("left muted", self.said[-1])

        self.setUp()
        with mock.patch.object(tk, "wait", side_effect=lambda jobs, seconds: mock.Mock(done=seconds != tk.ANSWER)):
            self.go()
        self.assertTrue(self.leader.muted and self.mini.muted)
        self.assertEqual(self.leader.state, "stop")

    def test_a_dashboard_that_has_gone_can_start_nothing(self):
        def gone(path, body):
            raise urllib.error.URLError(ConnectionRefusedError())
        with self.assertRaises(OSError):
            self.go(post=gone)
        self.assert_as_before()

    def test_a_group_that_is_not_as_before_is_told(self):
        self.during = lambda slot: setattr(self.mini, "master", None)
        self.assertFalse(self.go())
        self.assertIn("NOT AS BEFORE: Mini", self.said[-1])


    def test_a_run_cut_short_tells_what_differs_and_who_does_not_answer(self):
        def cut(slot):
            self.mini.master = None
            self.leader._api_json = mock.Mock(side_effect=KeyboardInterrupt)
            self.leader.leader_ip = mock.Mock(side_effect=wiim.WiiMError("10.0.0.1 is gone"))
        self.during = cut
        with self.assertRaises(KeyboardInterrupt):          # and not the WiiMError
            self.go()
        self.assertEqual([line.strip().split(".")[0] for line in self.said[-2:]],
                         ["NOT KNOWN: Leader does not answer", "NOT AS BEFORE: Mini"])


    def late(self, waiting):
        """One that joins during the test: on already (`waiting`), or switched on meanwhile."""
        late = Streamer("Late", "10.0.0.3", "Muzo_Mini", self.log, volume=55)
        self.leader.joining = late.ip
        devices = [self.leader, self.mini] + ([late] if waiting else [])
        return late, lambda: tk.try_keys([FIRST], self.leader, devices, say=self.said.append, post=self.post,
                                         clock=self.clock, find=lambda ip: late)

    def assert_not_called_put_back(self, right, words):
        self.assertFalse(right)
        self.assertIn("the right address", self.said[0])
        self.assertIn(words, " ".join(self.said))
        self.assertNotIn("Put back", " ".join(self.said))

    def test_a_joiner_that_cannot_be_released_is_no_success(self):
        for waiting in (True, False):
            self.setUp()
            late, go = self.late(waiting)
            self.leader.release = mock.Mock(side_effect=wiim.WiiMError("busy"))
            self.assert_not_called_put_back(go(), "is not unmuted")
            self.assertTrue(late.muted)

    def test_a_joiner_that_stays_in_the_group_all_the_same_is_no_success(self):
        for waiting in (True, False):
            self.setUp()
            late, go = self.late(waiting)
            self.during = lambda slot, joiner=late: setattr(joiner, "master", "10.0.0.1")
            self.assert_not_called_put_back(go(), "NOT AS BEFORE: Late")

    def test_a_joiner_that_cannot_be_reached_at_the_end_is_no_success(self):
        late, go = self.late(False)
        self.leader.joining = None
        real = self.leader.stop

        def stop():
            real()
            self.leader.followers = self.leader.followers + [late.ip]
            late.status = mock.Mock(side_effect=wiim.WiiMError("gone"))
        self.leader.stop = stop
        self.assert_not_called_put_back(go(), "could not be reached")

    def test_a_volume_that_cannot_be_put_back_is_no_success(self):
        def refuse(command):
            if command.endswith(":35"):
                raise wiim.WiiMError("busy")
            Streamer.api(self.mini, command)
        for api, words in ((refuse, "Mini could not be put back"),
                           (lambda command: setattr(self.mini, "volume", "0"), "NOT AS BEFORE: Mini")):     # says yes, does not
            self.setUp()
            self.mini.api = api
            self.assert_not_called_put_back(self.go(), words)

    def test_a_group_that_takes_a_moment_to_settle_is_looked_at_again(self):
        answers = iter([self.leader.ip] * 2 + [None])       # in use? noted before; the first look after
        self.mini.leader_ip = lambda: next(answers, self.leader.ip)
        self.assertTrue(self.go(), self.said)


class CommandTests(unittest.TestCase):
    def main(self, *args, ours=True):
        with mock.patch.object(tk.service, "running", return_value={}), \
                mock.patch.object(tk.service, "ours", return_value=ours), \
                mock.patch.object(muted, "find_streamers", return_value=("leader", [])) as found, \
                mock.patch.object(tk, "try_keys", return_value=True) as tried, mock.patch("builtins.print"):
            return tk.main(list(args)), tried, found

    def test_the_keys_named_or_all_of_them(self):
        self.assertEqual(self.main(str(SECOND))[1].call_args.args[0], [SECOND])
        self.assertEqual(self.main()[1].call_args.args[0], sorted(BY_SLOT))

    def test_no_dashboard_no_touching(self):
        code, tried, found = self.main(ours=False)
        self.assertEqual(code, 1)
        tried.assert_not_called()
        found.assert_not_called()

    def test_a_slot_with_no_station(self):
        with mock.patch("sys.stderr", io.StringIO()), self.assertRaises(SystemExit):
            self.main("999")

    def test_a_key_is_pressed_where_the_dashboard_was_found(self):
        asked = []

        def urlopen(request, timeout=None):
            asked.append(getattr(request, "full_url", request))
            return io.BytesIO(b"{}")
        with mock.patch.object(tk.urllib.request, "urlopen", urlopen):
            tk.service.running()
            tk.post("/api/play/1", {})
        found, pressed = map(urlsplit, asked)
        self.assertEqual((pressed.scheme, pressed.netloc), (found.scheme, found.netloc))
        self.assertEqual(pressed.path, "/api/play/1")

    def test_what_the_dashboard_says_is_passed_on_without_addresses(self):
        said = io.BytesIO(b'{"error": "10.0.0.7 did not answer"}')
        with mock.patch.object(tk.urllib.request, "urlopen", side_effect=urllib.error.HTTPError("u", 502, "", None, said)):
            with self.assertRaises(muted.Refused) as refused:
                tk.post("/api/play/1", {})
        self.assertEqual(str(refused.exception), "(address) did not answer")


if __name__ == "__main__":
    unittest.main()
