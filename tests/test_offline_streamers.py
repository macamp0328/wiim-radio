"""Offline tests for streamers that are switched off, which is the normal state for some of them.
Run from the project folder:  python3 -m unittest discover tests
"""
import ast
import contextlib
import dataclasses
import io
import json
import os
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from house import wiim                      # noqa: E402
from house import presets as wiim_presets              # noqa: E402
from onair.stations import PRESETS, STATIONS    # noqa: E402


def keylist_for(stations) -> str:
    """A preset table as a streamer returns it after write_presets(stations)."""
    table = wiim._empty_keylist()
    for st in stations:
        table = table.replace(f"<Key{st.slot}>\n<RoutineId>Empty</RoutineId>\n</Key{st.slot}>", wiim._key_xml(st))
    return table


class PresetDifferenceTests(unittest.TestCase):
    def test_freshly_written_table_is_up_to_date(self):
        self.assertEqual(wiim.preset_differences(keylist_for(PRESETS), STATIONS), [])

    def test_empty_table_differs_in_every_preset_slot_only(self):
        differences = wiim.preset_differences(wiim._empty_keylist(), STATIONS)
        self.assertEqual(len(differences), len(PRESETS))
        self.assertIn("slot 1: empty", differences[0])

    def test_write_presets_skips_extra_non_preset_stations(self):
        written = {}
        dev = wiim.WiiM("10.0.0.1", "BeatBaton")
        with mock.patch.object(dev, "get_keylist", return_value=wiim._empty_keylist()), \
                mock.patch.object(dev, "set_keylist", side_effect=lambda kl: written.setdefault("xml", kl)):
            dev.write_presets(STATIONS)
        self.assertEqual(wiim.preset_differences(written["xml"], STATIONS), [])
        self.assertIn("<Key13>\n<RoutineId>Empty</RoutineId>\n</Key13>", written["xml"])

    def test_streamer_that_missed_a_lineup_change(self):
        now = PRESETS[2]
        # It was off when slot 3 changed, so it still has the station that used to be there.
        old = [st for st in PRESETS if st.slot != 3] + [
            wiim.Station(3, "KFJC 89.7", "Los Altos Hills", "Freeform", "128k MP3", "https://example.org/wfmu", "icy")]
        differences = wiim.preset_differences(keylist_for(old), STATIONS)
        self.assertEqual(len(differences), 1)
        self.assertIn(f"slot 3: is KFJC 89.7 Los Altos Hills, should be {now.name} {now.city}", differences[0])

    def test_same_station_moved_to_a_better_stream(self):
        # It was off when that station's address changed: the name matches, the address does not.
        old = [st if st.slot != 12 else dataclasses.replace(st, url="https://example.org/older") for st in PRESETS]
        self.assertEqual(wiim.preset_differences(keylist_for(old), STATIONS),
                         ["slot 12: same station at an older stream address"])

    def test_renamed_preset_with_same_stream(self):
        st = PRESETS[9]
        table = keylist_for(PRESETS).replace(f"{st.name} {st.city}_#~", f"{st.name} Elsewhere_#~")
        self.assertEqual(wiim.preset_differences(table, STATIONS),
                         [f'slot 10: named "{st.name} Elsewhere", should be "{st.name} {st.city}"'])


class FakeStreamer:
    def __init__(self, name, offline=False, fails=False):
        self.name, self.ip, self.model, self.offline, self.fails = name, name, "Fake", offline, fails
        self.done = 0

    def act(self):
        if self.fails:
            raise wiim.WiiMError(f"{self.name} did not answer")
        self.done += 1


class PresetToolTests(unittest.TestCase):
    def setUp(self):
        self.pro = FakeStreamer("BeatBaton")
        self.on = FakeStreamer("newnewnew")
        self.off = FakeStreamer("old funk", offline=True)
        self.sweeps = []

        def load(config, scan):
            self.sweeps.append(scan)
            return [self.pro, self.on, self.off]

        patcher = mock.patch.object(wiim, "load_devices", load)
        patcher.start()
        self.addCleanup(patcher.stop)

    def run_quietly(self, *args):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            result = wiim_presets.run(*args)
        return result, out.getvalue()

    def test_all_includes_the_one_that_is_off_without_sweeping(self):
        self.assertEqual(wiim_presets.choose("all"), [self.pro, self.on, self.off])
        self.assertEqual(self.sweeps, ["never"])

    def test_naming_a_streamer_that_is_on_does_not_sweep(self):
        self.assertEqual(wiim_presets.choose("newnewnew"), [self.on])
        self.assertEqual(self.sweeps, ["never"])

    def test_naming_a_silent_streamer_sweeps_once_in_case_it_moved(self):
        self.assertEqual(wiim_presets.choose("old funk"), [self.off])
        self.assertEqual(self.sweeps, ["never", "always"])

    def test_unknown_name_is_an_error(self):
        with self.assertRaises(SystemExit):
            wiim_presets.choose("kitchen")

    def test_off_streamer_is_skipped_and_reported_and_the_rest_are_done(self):
        (skipped, failed), text = self.run_quietly(FakeStreamer.act, [self.pro, self.on, self.off])
        self.assertEqual((skipped, failed), (["old funk"], []))
        self.assertEqual((self.pro.done, self.on.done, self.off.done), (1, 1, 0))
        self.assertIn("old funk: off or unreachable, skipped", text)

    def test_one_switched_off_part_way_does_not_stop_the_others(self):
        self.pro.fails = True
        (skipped, failed), text = self.run_quietly(FakeStreamer.act, [self.pro, self.on])
        self.assertEqual((skipped, failed), ([], ["BeatBaton"]))
        self.assertEqual(self.on.done, 1)
        self.assertIn("BeatBaton: FAILED", text)

    def test_restore_missing_backup_file_exits_before_touching_streamers(self):
        with self.assertRaises(SystemExit) as ctx:
            wiim_presets.main(["wiim_presets.py", "restore", "BeatBaton", "/nonexistent/backup.xml"])
        self.assertIn("No such backup file", str(ctx.exception))
        self.assertEqual(self.sweeps, [])


class StartTests(unittest.TestCase):
    """A restart must not leave the page unanswered while a switched-off streamer is waited for."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.config = Path(self.tmp.name) / "config.json"
        self.config.write_text(json.dumps({"devices": [
            {"ip": "10.0.0.1", "name": "BeatBaton", "model": "WiiM_Pro_with_gc4a"},
            {"ip": "10.0.0.2", "name": "old funk", "model": "Muzo_Mini"}]}))

    def test_remembered_streamers_are_read_from_the_config_and_none_is_asked(self):
        with mock.patch.object(wiim, "probe_known", side_effect=AssertionError("asked a streamer")), \
                mock.patch.object(wiim, "sweep", side_effect=AssertionError("swept the network")):
            found = wiim.remembered(self.config)
        self.assertEqual([(d.ip, d.name, d.model, d.offline) for d in found],
                         [("10.0.0.1", "BeatBaton", "WiiM_Pro_with_gc4a", True), ("10.0.0.2", "old funk", "Muzo_Mini", True)])

    def test_nothing_remembered_or_a_broken_list_is_no_streamers(self):
        for text in ("{}", '{"devices": "none"}', '{"devices": [{"name": "no address"}, "junk"]}', "not json"):
            self.config.write_text(text)
            self.assertEqual(wiim.remembered(self.config), [], text)
        self.assertEqual(wiim.remembered(Path(self.tmp.name) / "missing.json"), [])

    def test_the_dashboard_starts_with_them_at_once_and_hears_from_them_behind_that(self):
        asking, answer = threading.Event(), threading.Event()
        self.addCleanup(answer.set)

        def slow_probe(ips, patience=4, attempts=2):
            asking.set()
            answer.wait(10)               # old funk is switched off: the probe sits out its whole wait
            return [wiim.WiiM("10.0.0.1", "BeatBaton", "WiiM_Pro_with_gc4a", "Linkplay.4.8.1")]

        devices = dashboard.Devices()
        with mock.patch.object(dashboard, "CONFIG", self.config), mock.patch.object(wiim, "probe_known", slow_probe):
            began = time.time()
            devices.load(rescan=False)
            self.assertLess(time.time() - began, 1, "load came back without waiting for the streamers")
            self.assertEqual([d.name for d in devices.items.values()], ["BeatBaton", "old funk"])
            self.assertEqual(devices.leader.name, "BeatBaton", "the leader is known from what was remembered")
            self.assertTrue(asking.wait(5), "and they are asked behind that")
            answer.set()
            deadline = time.time() + 5
            while devices.items["10.0.0.1"].offline and time.time() < deadline:
                time.sleep(0.01)
        self.assertEqual([(d.name, d.offline, d.firmware) for d in devices.items.values()],
                         [("BeatBaton", False, "Linkplay.4.8.1"), ("old funk", True, "")])

    def test_asking_them_blowing_up_leaves_the_remembered_ones_in_place(self):
        asked = threading.Event()

        def broken(config_path, scan="if-missing"):
            asked.set()
            raise RuntimeError("boom")

        devices = dashboard.Devices()
        with mock.patch.object(dashboard, "CONFIG", self.config), mock.patch.object(wiim, "load_devices", broken):
            devices.load(rescan=False)
            self.assertTrue(asked.wait(5))
        self.assertEqual([d.name for d in devices.items.values()], ["BeatBaton", "old funk"])


class LeaveTests(unittest.TestCase):
    """The dashboard ends its process without waiting for reads in flight, so a restart is quick."""

    def test_it_leaves_at_once_with_the_song_log_held_and_its_output_flushed(self):
        log = dashboard.history.History(Path("/nowhere"), [])
        with mock.patch.object(dashboard.CACHE, "history", log), mock.patch.object(dashboard.os, "_exit") as gone, \
                mock.patch.object(dashboard.sys, "stdout") as out:
            dashboard._leave(3)
        gone.assert_called_once_with(3)
        out.flush.assert_called_once()
        self.assertTrue(log._lock.locked(), "no line of the song log can be cut short, and none can start")
        self.assertFalse(log.hold(wait=0.01), "a line being written is waited for, but not for ever")

    def test_a_copy_with_no_song_log_leaves_too(self):
        with mock.patch.object(dashboard.CACHE, "history", None), mock.patch.object(dashboard.os, "_exit") as gone:
            dashboard._leave(0)
        gone.assert_called_once_with(0)

    def test_it_waits_for_presets_being_written_and_for_a_station_switch(self):
        # Asked to exit half way through commands to a real streamer, it lets them finish first.
        for busy in ("writing", "switching"):
            calls = []

            def still(calls=calls):
                calls.append(1)
                return len(calls) < 4                 # busy for three looks, then done

            upkeep_now = mock.Mock(writing=False)
            devices_now = mock.Mock(switching=None)
            setattr(type(upkeep_now if busy == "writing" else devices_now), busy, property(lambda self: still()))
            with mock.patch.object(dashboard, "UPKEEP", upkeep_now), mock.patch.object(dashboard, "DEVICES", devices_now), \
                    mock.patch.object(dashboard.CACHE, "history", None), mock.patch.object(dashboard.time, "sleep") as slept, \
                    mock.patch.object(dashboard.os, "_exit") as gone:
                dashboard._leave(0)
            self.assertEqual(slept.call_count, 3, busy)
            gone.assert_called_once_with(0)

    def test_it_does_not_wait_for_ever_on_a_write_that_hangs(self):
        clock = iter(range(0, 10000, 5))
        with mock.patch.object(dashboard, "UPKEEP", mock.Mock(writing=True)), \
                mock.patch.object(dashboard, "DEVICES", mock.Mock(switching=None)), \
                mock.patch.object(dashboard.CACHE, "history", None), mock.patch.object(dashboard.time, "sleep"), \
                mock.patch.object(dashboard.time, "time", lambda: next(clock)), \
                mock.patch.object(dashboard.os, "_exit") as gone:
            dashboard._leave(0)
        gone.assert_called_once_with(0)

    def test_it_is_how_the_dashboard_ends(self):
        # What the menu bar item runs is the script at the top of the folder (`service.run`), not
        # the module it imports. v26 moved the code into `house/` and left that script ending with
        # sys.exit(main()), so the hosted dashboard waited for reads in flight again (2.5 s seen on
        # the Mac, up to 10 on a trial copy) while this test still passed on the module.
        top = Path(dashboard.__file__).resolve().parent.parent / "dashboard.py"
        self.assertIn('ROOT / "dashboard.py"', Path(dashboard.service.__file__).read_text(encoding="utf-8"),
                      "the script the host starts; if that moves, check its ending here")
        for script in (top, Path(dashboard.__file__)):
            tree = ast.parse(script.read_text(encoding="utf-8"))
            guard = [n for n in tree.body if isinstance(n, ast.If) and "__main__" in ast.unparse(n.test)]
            self.assertEqual([ast.unparse(n) for n in guard[-1].body], ["_leave(main())"], script.name)
            self.assertNotIn("sys.exit", ast.unparse(guard[-1]), script.name)


class DashboardStateTests(unittest.TestCase):
    def test_page_refresh_does_not_wait_for_a_silent_streamer(self):
        release = threading.Event()
        self.addCleanup(release.set)

        class Slow(wiim.WiiM):
            def status(self):
                release.wait(5)           # a streamer whose power was just cut: no answer, no error
                raise wiim.WiiMError("no answer")

        class Quick(wiim.WiiM):
            def status(self):
                return {"state": "stop", "title": "", "artist": "", "volume": "50", "muted": False, "grouped": False}

            def current_uri(self):
                return ""

            def leader_ip(self):
                return None

        devices = dashboard.Devices()
        devices.items = {"10.0.0.1": Quick("10.0.0.1", "BeatBaton", "WiiM_Pro"), "10.0.0.2": Slow("10.0.0.2", "old funk", "Mini")}

        def timed():
            started = time.time()
            rows = devices.states()
            return time.time() - started, [(r["name"], r["ok"]) for r in rows]

        with mock.patch.object(dashboard, "STATE_WAIT", 1.0), \
                mock.patch.object(wiim, "read_config", lambda path: {}):
            first, rows = timed()
            self.assertEqual(rows, [("BeatBaton", True), ("old funk", False)])
            self.assertLess(first, 3)                       # held for STATE_WAIT, not for the streamer
            again, rows = timed()
            self.assertEqual(rows, [("BeatBaton", True), ("old funk", False)])
            self.assertLess(again, 0.5)                     # already known to be silent: not waited for at all

    def test_streamer_switched_back_on_is_shown_and_waited_for_again(self):
        class Mini(wiim.WiiM):
            on = False

            def status(self):
                if not self.on:
                    raise wiim.WiiMError("no answer")
                return {"state": "stop", "title": "", "artist": "", "volume": "50", "muted": False, "grouped": True}

            def current_uri(self):
                return ""

            def leader_ip(self):
                return "10.0.0.1"

        pro, mini = Mini("10.0.0.1", "BeatBaton", "WiiM_Pro"), Mini("10.0.0.2", "old funk", "Mini")
        pro.on = True
        devices = dashboard.Devices()
        devices.items = {pro.ip: pro, mini.ip: mini}
        with mock.patch.object(wiim, "read_config", lambda path: {}):
            self.assertEqual([(r["name"], r["ok"]) for r in devices.states()], [("BeatBaton", True), ("old funk", False)])
            self.assertIn(mini.ip, devices._silent)
            mini.on = True
            devices.states()                                # it answers in the background...
            deadline = time.time() + 2
            while mini.ip in devices._silent and time.time() < deadline:
                time.sleep(0.01)
            self.assertNotIn(mini.ip, devices._silent)
            rows = devices.states()                         # ...and is back on the page by the next refresh
            self.assertEqual([(r["name"], r["ok"], r.get("synced")) for r in rows],
                             [("BeatBaton", True, None), ("old funk", True, True)])

    def test_repeated_refreshes_do_not_stack_checks_for_a_hanging_streamer(self):
        release = threading.Event()
        self.addCleanup(release.set)
        slow_calls = 0

        class Slow(wiim.WiiM):
            def status(self):
                nonlocal slow_calls
                slow_calls += 1
                release.wait(5)
                raise wiim.WiiMError("no answer")

        class Quick(wiim.WiiM):
            def status(self):
                return {"state": "stop", "title": "", "artist": "", "volume": "50", "muted": False, "grouped": False}

            def current_uri(self):
                return ""

            def leader_ip(self):
                return None

        devices = dashboard.Devices()
        devices.items = {"10.0.0.1": Quick("10.0.0.1", "BeatBaton", "WiiM_Pro"), "10.0.0.2": Slow("10.0.0.2", "old funk", "Mini")}
        with mock.patch.object(dashboard, "STATE_WAIT", 0.1), \
                mock.patch.object(wiim, "read_config", lambda path: {}):
            for _ in range(5):
                devices.states()
        self.assertEqual(slow_calls, 1)


class ScriptedStreamer(wiim.WiiM):
    """A streamer that does as `does` says at each question: "answers", "slow" (answers after a moment), "fails",
    or "hangs" until `free` is set."""

    def __init__(self, ip, name, model="WiiM_Pro"):
        super().__init__(ip, name, model)
        self.does, self.free, self.asked, self.playing = "answers", threading.Event(), 0, "play"

    def status(self):
        self.asked += 1
        if self.does == "hangs":
            self.free.wait(5)
        if self.does == "slow":
            time.sleep(0.03)
        elif self.does != "answers":
            raise wiim.WiiMError("no answer")
        return {"state": self.playing, "title": "Song", "artist": "Band", "volume": "50", "muted": False, "grouped": False}

    def current_uri(self):
        return ""

    def leader_ip(self):
        return None

    def stop(self):
        self.playing = "stop"


class MissedLookTests(unittest.TestCase):
    """One slow answer is not a streamer switched off (#548)."""

    def setUp(self):
        self.pro = ScriptedStreamer("10.0.0.1", "BeatBaton")
        self.addCleanup(self.pro.free.set)
        self.devices = dashboard.Devices()
        self.devices.items = {self.pro.ip: self.pro}
        for patch in (mock.patch.object(wiim, "read_config", lambda path: {}),
                      mock.patch.object(dashboard, "STATE_WAIT", 0.1)):
            patch.start()
            self.addCleanup(patch.stop)

    def look(self, does=None):
        if does:
            self.pro.does = does
        row, = self.devices.states()
        return row

    def settle(self, does="answers"):
        """Let the question that is still out come to its end, and be heard as its own callback would."""
        self.pro.does = does
        self.pro.free.set()
        for key, (ask, put) in list(self.devices._inflight.items()):
            ask.exception(timeout=5)
            self.devices._note(key, ask, put)
        self.pro.free.clear()

    def test_one_late_answer_changes_nothing_on_the_page(self):
        before = self.look()
        self.assertTrue(before["ok"])
        self.assertEqual(self.look("hangs"), before)
        self.settle()                                # it answers, after the page stopped waiting
        self.assertEqual(self.devices._silent, set())
        self.pro.playing = "stop"                    # and the next real answer is taken as it comes
        self.assertEqual(self.look("answers")["state"], "stop")

    def test_the_third_missed_look_in_a_row_shows_it_as_off(self):
        before = self.look()
        self.assertEqual([self.look("fails"), self.look()], [before, before])
        self.assertFalse(self.look()["ok"])
        self.assertFalse(self.look()["ok"])

    def test_looks_that_share_one_question_count_it_once(self):
        before = self.look()
        self.assertEqual([self.look("hangs") for _ in range(6)], [before] * 6)    # several phones at once
        self.assertEqual(self.pro.asked, 2)

    def test_a_streamer_really_off_is_soon_shown_so_and_then_holds_no_page(self):
        self.look()
        with mock.patch.object(dashboard, "SHOWN_SECONDS", 0.3):
            self.assertTrue(self.look("hangs")["ok"])
            time.sleep(0.35)
            self.assertFalse(self.look()["ok"])                 # time is up, after one missed question only
            started = time.monotonic()
            self.assertFalse(self.look()["ok"])
            self.assertLess(time.monotonic() - started, 0.09)   # shown as off: not waited for

    def test_after_one_failed_look_and_a_long_gap_a_healthy_streamer_is_on(self):
        before = self.look()
        with mock.patch.object(dashboard, "SHOWN_SECONDS", 0.05):
            self.assertEqual(self.look("fails"), before)
            time.sleep(0.1)                  # as a quiet page: longer than SHOWN_SECONDS to its next look
            self.assertEqual(self.look("slow"), before)     # waited for, so this look has its answer
            self.assertEqual(self.devices._silent, set())

    def test_after_two_failed_looks_the_third_waits_for_its_own_answer(self):
        before = self.look()
        self.look("fails")
        self.look()
        self.assertEqual(self.look("slow"), before)
        self.assertEqual(self.devices._last[("10.0.0.1", "10.0.0.1")].misses, 0)

    def test_back_on_it_is_shown_at_once_and_forgiven_again(self):
        self.look()
        for _ in range(3):
            gone = self.look("fails")
        self.assertFalse(gone["ok"])
        self.look("answers")                 # not waited for, but the answer is taken as it comes
        self.settle()
        before = self.look()
        self.assertTrue(before["ok"])
        self.assertEqual(self.look("fails"), before)

    def test_off_since_the_start_is_off_at_once(self):
        first = self.look("fails")                   # waited for, so why it did not answer is said
        self.assertEqual((first["ok"], first["error"]), (False, "no answer"))
        self.pro.does = "hangs"
        self.assertFalse(self.look()["ok"])

    def test_after_a_pause_in_the_looks_one_miss_leaves_it_on_but_not_what_it_played(self):
        self.look()
        time.sleep(0.1)
        with mock.patch.object(dashboard, "SHOWN_OLDEST", 0.05):
            row = self.look("fails")
        self.assertEqual((row["ok"], row["volume"]), (True, "50"))
        self.assertFalse(set(dashboard.PLAYBACK) & set(row))

    def test_after_our_own_stop_what_it_was_playing_is_not_said(self):
        self.assertEqual(self.look()["state"], "play")
        self.devices.stop_everywhere()
        row = self.look("fails")
        self.assertEqual((row["ok"], row["volume"]), (True, "50"))
        self.assertFalse({"state", "slot", "title", "artist"} & set(row))

    def test_only_the_pages_rows_are_made_from_what_is_remembered(self):
        # Nothing that plays, joins, regroups or writes may go by a remembered answer. `states` has them,
        # and only the rows for the pages call it: a new caller has to be looked at, and named here.
        root = Path(dashboard.__file__).resolve().parent
        calls = {(path.name, node.name)
                 for path in root.glob("*.py")
                 for node in ast.walk(ast.parse(path.read_text(encoding="utf-8")))
                 if isinstance(node, ast.FunctionDef) and node.name != "states"
                 and any(isinstance(inner, ast.Attribute) and inner.attr in ("states", "_last_word", "_last")
                         for inner in ast.walk(node))}
        self.assertEqual(calls, {("dashboard.py", "streamer_rows"), ("dashboard.py", "__init__"),
                                 ("dashboard.py", "_note"), ("dashboard.py", "_last_word")})


class WiiMErrorHandlingTests(unittest.TestCase):
    def test_bad_json_and_http_errors_raise_wiim_error(self):
        import http.client
        device = wiim.WiiM("10.0.0.1", "BeatBaton")
        with mock.patch.object(device, "api", return_value="Failed"):
            with self.assertRaises(wiim.WiiMError):
                device.status()
            with self.assertRaises(wiim.WiiMError):
                device.leader_ip()
            with self.assertRaises(wiim.WiiMError):
                device.follower_ips()
            with self.assertRaises(wiim.WiiMError):
                device.presets()
        with mock.patch.object(wiim.urllib.request, "urlopen", side_effect=http.client.BadStatusLine("bad")):
            with self.assertRaises(wiim.WiiMError):
                device.api("getPlayerStatus")

    def test_non_hex_title_falls_back_to_raw_text(self):
        import json
        device = wiim.WiiM("10.0.0.1", "BeatBaton")
        payload = json.dumps({"status": "play", "Title": "unknown", "Artist": "426c6f6e646965", "vol": "50", "mute": "0"})
        with mock.patch.object(device, "api", return_value=payload):
            got = device.status()
        self.assertEqual(got["title"], "unknown")
        self.assertEqual(got["artist"], "Blondie")


if __name__ == "__main__":
    unittest.main()
