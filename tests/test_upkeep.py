"""Offline tests for presets and firmware upkeep (roadmap H1 and H2): the compare of a streamer's
preset table with what this code writes, the firmware remembered in config.json, the look the
dashboard takes when a streamer comes on, and the one button that writes.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import dataclasses
import io
import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from house import upkeep                    # noqa: E402
from house import wiim                      # noqa: E402
from house import presets as wiim_presets              # noqa: E402
from onair.stations import STATIONS    # noqa: E402

OLD, NEW = "Linkplay.4.6.833047", "Linkplay.4.6.840112"


def table_for(stations) -> str:
    """A preset table the way a streamer hands it back after write_presets(stations): the 20
    slots the app allocates, and every line ending CRLF (seen on both streamers, 20 Dec 2026)."""
    table = wiim._empty_keylist()
    for st in stations:
        if not st.is_preset:
            continue
        table = table.replace(f"<Key{st.slot}>\n<RoutineId>Empty</RoutineId>\n</Key{st.slot}>", wiim._key_xml(st))
    return table.replace("\n", "\r\n")


def older(slot=12):
    """The lineup as it was before `slot` moved to a better stream."""
    return [st if st.slot != slot else dataclasses.replace(st, url="https://example.org/old") for st in STATIONS]


class Streamer:
    """A streamer in memory: it keeps a preset table and a firmware, and can be switched off."""

    def __init__(self, ip, name, firmware=OLD, table=None):
        self.ip, self.name, self.model, self.offline = ip, name, "Mini", False
        self.firmware, self.reports = "", firmware
        self.table = table_for(STATIONS) if table is None else table
        self.on, self.reads, self.writes, self.accepts_writes = True, 0, 0, True

    def _answer(self):
        if not self.on:
            raise wiim.WiiMError(f"{self.name} did not answer")

    def info(self):
        self._answer()
        return {"DeviceName": self.name, "firmware": self.reports}

    def get_keylist(self):
        self._answer()
        self.reads += 1
        return self.table

    def write_presets(self, stations):
        self._answer()
        self.writes += 1
        if self.accepts_writes:
            self.table = table_for(stations)

    def presets(self):
        self._answer()
        return [{"number": st.slot, "url": st.url} for st in STATIONS
                if st.is_preset and wiim._slot_difference(self.table, st) == ""]


class TableCompareTests(unittest.TestCase):
    def test_a_table_this_code_wrote_compares_with_crlf_and_any_time_stamp(self):
        self.assertEqual(wiim.table_problems(table_for(STATIONS), STATIONS), [])
        aged = table_for(STATIONS).replace("_#~20", "_#~19")
        self.assertEqual(wiim.table_problems(aged, STATIONS), [])

    def test_a_streamer_that_never_had_a_preset_compares(self):
        never = '<?xml version="1.0"?>\r\n<KeyList>\r\n<ListName>KeyMappingQueue</ListName>\r\n<MaxNumber>0</MaxNumber>\r\n</KeyList>\r\n'
        self.assertEqual(wiim.table_problems(never, STATIONS), [])

    def test_a_table_with_no_slots_that_does_not_say_it_is_empty_does_not(self):
        renamed = table_for(STATIONS).replace("<Key", "<Preset").replace("</Key", "</Preset")
        self.assertEqual(wiim.table_problems(renamed, STATIONS),
                         ["the table has no preset slots, and does not say it is empty"])

    def test_a_table_that_is_behind_the_lineup_still_compares(self):
        behind = table_for(older())
        self.assertEqual(len(wiim.preset_differences(behind, STATIONS)), 1)
        self.assertEqual(wiim.table_problems(behind, STATIONS), [])

    def test_a_firmware_that_stores_an_entry_differently_is_caught(self):
        # Everything preset_differences looks at still matches; the entry is just not what is written.
        extra = table_for(STATIONS).replace("<Loop>0</Loop>", "<Loop>0</Loop>\r\n<Quality>hi</Quality>", 1)
        self.assertEqual(wiim.preset_differences(extra, STATIONS), [])
        problems = wiim.table_problems(extra, STATIONS)
        self.assertEqual(len(problems), 1)
        self.assertIn("slot 1: holds", problems[0])
        self.assertIn("not the way this code writes it", problems[0])

    def test_a_radio_preset_outside_the_lineup_with_other_fields_is_caught(self):
        stray = ("<Key13>\r\n<Name>Somewhere_#~2026</Name>\r\n<Link>https://example.org/s</Link>\r\n"
                 "<Source>Linkplay Radio</Source>\r\n</Key13>")
        table = table_for(STATIONS).replace("<Key13>\r\n<RoutineId>Empty</RoutineId>\r\n</Key13>", stray)
        problems = wiim.table_problems(table, STATIONS)
        self.assertEqual(len(problems), 1)
        self.assertIn("slot 13: a direct stream preset with other fields", problems[0])
        self.assertIn("Name, Link, Source", problems[0])

    def test_a_preset_from_another_service_is_none_of_our_business(self):
        other = "<Key13>\r\n<Name>A playlist</Name>\r\n<Source>Spotify</Source>\r\n<Odd>1</Odd>\r\n</Key13>"
        table = table_for(STATIONS).replace("<Key13>\r\n<RoutineId>Empty</RoutineId>\r\n</Key13>", other)
        self.assertEqual(wiim.table_problems(table, STATIONS), [])

    def test_a_missing_slot_and_a_changed_wrapper_are_caught(self):
        table = table_for(STATIONS)
        gone = table[:table.index("<Key12>")] + table[table.index("</Key12>") + len("</Key12>"):]
        self.assertIn("slot 12: not in the table", wiim.table_problems(gone, STATIONS))
        self.assertIn("the table has no <ListName>KeyMappingQueue</ListName>",
                      wiim.table_problems(table.replace("KeyMappingQueue", "Presets"), STATIONS))

    def test_firmware_label(self):
        self.assertEqual(wiim.firmware_label("Linkplay.4.8.833748"), "4.8.833748")
        self.assertEqual(wiim.firmware_label("5.0"), "5.0")
        self.assertEqual(wiim.firmware_label(None), "")


class WithConfig(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.config = self.folder / "config.json"
        self.backups = self.folder / "backups"

    def remembered(self):
        return json.loads(self.config.read_text()).get("firmware") if self.config.exists() else None


class FirmwareMemoryTests(WithConfig):
    def settle(self, firmware, problems=()):
        return wiim.settle_firmware(self.config, "old funk", {"firmware": firmware, "problems": list(problems)}, "2026-12-20")

    def test_the_first_one_seen_is_remembered_without_a_word(self):
        self.assertEqual(self.settle(OLD)["state"], "first")
        self.assertEqual(self.remembered(), {"old funk": {"version": OLD}})
        self.assertEqual(wiim.known_firmware(self.config, "old funk"), {"version": OLD})
        self.assertEqual(wiim.known_firmware(self.config, "newnewnew"), {})

    def test_the_same_one_again_writes_nothing(self):
        self.settle(OLD)
        stamp = self.config.stat().st_mtime_ns
        self.assertEqual(self.settle(OLD)["state"], "same")
        self.assertEqual(self.settle("")["state"], "same")           # it did not say: nothing to hold against
        self.assertEqual(self.config.stat().st_mtime_ns, stamp)

    def test_a_change_that_compares_is_remembered_with_what_it_was_and_when(self):
        self.settle(OLD)
        verdict = self.settle(NEW)
        self.assertEqual(verdict, {"state": "changed", "now": NEW, "was": OLD, "since": "2026-12-20", "problems": []})
        self.assertEqual(self.remembered(), {"old funk": {"version": NEW, "was": OLD, "since": "2026-12-20"}})
        again = self.settle(NEW)                                      # and the next look still knows when
        self.assertEqual((again["state"], again["was"], again["since"]), ("same", OLD, "2026-12-20"))

    def test_a_change_that_does_not_compare_is_held_and_found_again_every_time(self):
        self.settle(OLD)
        for _ in range(2):
            verdict = self.settle(NEW, ["slot 1: holds KEXP, but not the way this code writes it"])
            self.assertEqual((verdict["state"], verdict["was"], verdict["now"]), ("held", OLD, NEW))
            self.assertEqual(len(verdict["problems"]), 1)
        self.assertEqual(self.remembered(), {"old funk": {"version": OLD}})

    def test_accepting_by_hand_lifts_a_hold(self):
        self.settle(OLD)
        self.settle(NEW, ["a problem"])
        self.assertEqual(wiim.accept_firmware(self.config, "old funk", NEW, "2026-12-21")["state"], "changed")
        self.assertEqual(self.settle(NEW, ["a problem"])["state"], "same")

    def test_other_streamers_and_other_settings_are_left_alone(self):
        self.config.write_text(json.dumps({"leader": "BeatBaton", "devices": [{"ip": "10.0.0.1", "name": "BeatBaton", "model": "Pro"}],
                                           "firmware": {"BeatBaton": {"version": "Linkplay.4.8.1"}}}))
        self.settle(OLD)
        config = json.loads(self.config.read_text())
        self.assertEqual(config["leader"], "BeatBaton")
        self.assertEqual(len(config["devices"]), 1)
        self.assertEqual(config["firmware"], {"BeatBaton": {"version": "Linkplay.4.8.1"}, "old funk": {"version": OLD}})

    def test_loading_the_streamers_keeps_the_firmware_map(self):
        book = {"old funk": {"version": OLD}}
        self.config.write_text(json.dumps({"devices": [{"ip": "10.0.0.2", "name": "old funk", "model": "Mini"}], "firmware": book}))
        moved = wiim.WiiM("10.0.0.9", "old funk", "Mini", NEW)        # it came back at a new address: devices is rewritten
        with mock.patch.object(wiim, "probe_known", lambda ips, **kw: []), mock.patch.object(wiim, "sweep", lambda *a, **kw: [moved]):
            devices = wiim.load_devices(self.config, "always")
        self.assertEqual([(d.ip, d.firmware) for d in devices], [("10.0.0.9", NEW)])
        config = json.loads(self.config.read_text())
        self.assertEqual(config["devices"], [{"ip": "10.0.0.9", "name": "old funk", "model": "Mini"}])
        self.assertEqual(config["firmware"], book)


class ApplyTests(WithConfig):
    def setUp(self):
        super().setUp()
        patcher = mock.patch.object(wiim.time, "sleep", lambda seconds: None)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_it_backs_up_first_then_writes_and_reads_back(self):
        mini = Streamer("10.0.0.2", "old funk", table=table_for(older()))
        before = mini.table
        saved = wiim.apply_presets(mini, STATIONS, self.backups, self.config)
        self.assertEqual(saved.parent, self.backups)
        self.assertTrue(saved.name.startswith("old-funk-"))
        self.assertEqual(saved.read_bytes().decode(), before)         # the table as it was, CRLF and all
        self.assertEqual(wiim.preset_differences(mini.table, STATIONS), [])
        self.assertEqual(self.remembered(), {"old funk": {"version": OLD}})

    def test_a_write_that_did_not_take_says_so_and_names_the_backup(self):
        mini = Streamer("10.0.0.2", "old funk", table=table_for(older()))
        mini.accepts_writes = False
        with self.assertRaises(wiim.WiiMError) as ctx:
            wiim.apply_presets(mini, STATIONS, self.backups, self.config)
        self.assertIn("these did not save: " + STATIONS[11].name, str(ctx.exception))
        self.assertIn("Backup is at", str(ctx.exception))

    def test_nothing_is_touched_when_the_firmware_changed_and_the_table_does_not_compare(self):
        wiim.settle_firmware(self.config, "old funk", {"firmware": OLD, "problems": []})
        odd = table_for(older()).replace("<Loop>0</Loop>", "<Repeat>0</Repeat>")
        mini = Streamer("10.0.0.2", "old funk", firmware=NEW, table=odd)
        with self.assertRaises(wiim.FirmwareChanged) as ctx:
            wiim.apply_presets(mini, STATIONS, self.backups, self.config)
        self.assertIn("firmware changed from 4.6.833047 to 4.6.840112", str(ctx.exception))
        self.assertIn("Nothing was written", str(ctx.exception))
        self.assertEqual(mini.writes, 0)
        self.assertFalse(self.backups.exists())

    def test_a_changed_firmware_whose_table_compares_is_written_to(self):
        wiim.settle_firmware(self.config, "old funk", {"firmware": OLD, "problems": []})
        mini = Streamer("10.0.0.2", "old funk", firmware=NEW, table=table_for(older()))
        wiim.apply_presets(mini, STATIONS, self.backups, self.config)
        self.assertEqual(mini.writes, 1)
        self.assertEqual(self.remembered()["old funk"]["version"], NEW)


class PresetToolTests(WithConfig):
    def setUp(self):
        super().setUp()
        for name, value in (("CONFIG", self.config), ("BACKUPS", self.backups)):
            patcher = mock.patch.object(wiim_presets, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        patcher = mock.patch.object(wiim.time, "sleep", lambda seconds: None)
        patcher.start()
        self.addCleanup(patcher.stop)

    def said(self, action, device):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            result = wiim_presets.run(action, [device])
        return result, out.getvalue()

    def test_check_says_nothing_of_a_firmware_it_has_seen_before(self):
        mini = Streamer("10.0.0.2", "old funk")
        self.said(wiim_presets.check, mini)
        _, text = self.said(wiim_presets.check, mini)
        self.assertEqual(text, "old funk: up to date\n")

    def test_check_reports_a_change_that_compares_once(self):
        mini = Streamer("10.0.0.2", "old funk")
        self.said(wiim_presets.check, mini)
        mini.reports = NEW
        _, text = self.said(wiim_presets.check, mini)
        self.assertIn("old funk: firmware changed from 4.6.833047 to 4.6.840112", text)
        self.assertIn("safe to write", text)
        _, text = self.said(wiim_presets.check, mini)
        self.assertEqual(text, "old funk: up to date\n")

    def test_a_change_that_does_not_compare_stops_apply_until_it_is_accepted(self):
        mini = Streamer("10.0.0.2", "old funk")
        self.said(wiim_presets.check, mini)
        mini.reports, mini.table = NEW, table_for(older()).replace("<Loop>0</Loop>", "<Repeat>0</Repeat>")
        _, text = self.said(wiim_presets.check, mini)
        self.assertIn("FIRMWARE CHANGED from 4.6.833047 to 4.6.840112", text)
        self.assertIn("python3 wiim_presets.py accept old funk", text)
        (skipped, failed), text = self.said(wiim_presets.apply, mini)
        self.assertEqual((skipped, failed, mini.writes), ([], ["old funk"], 0))
        self.assertIn("Nothing was written", text)
        self.assertIn("accept old funk", text)
        _, text = self.said(wiim_presets.accept, mini)
        self.assertIn("firmware 4.6.840112 remembered", text)
        (skipped, failed), text = self.said(wiim_presets.apply, mini)
        self.assertEqual((failed, mini.writes), ([], 1))
        self.assertIn("12 presets written", text)

    def test_find_shows_the_firmware_of_those_that_are_on(self):
        on, off = wiim.WiiM("10.0.0.1", "BeatBaton", "WiiM_Pro", "Linkplay.4.8.833748"), wiim.WiiM("10.0.0.2", "old funk", "Mini")
        off.offline = True
        with mock.patch.object(wiim, "load_devices", lambda config, scan: [on, off]), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            wiim_presets.main(["wiim_presets.py", "find"])
        lines = out.getvalue().splitlines()
        self.assertIn("firmware 4.8.833748", lines[0])
        self.assertNotIn("firmware", lines[1])


class LookTests(WithConfig):
    def setUp(self):
        super().setUp()
        self.pro = Streamer("10.0.0.1", "BeatBaton", "Linkplay.4.8.833748")
        self.mini = Streamer("10.0.0.2", "old funk")
        self.mini.on = False                                           # one on and one off: the normal house
        self.switching, self.said = None, []
        self.probes = 0

        def probe(ips, patience=4, attempts=2):
            self.probes += 1
            return [wiim.WiiM(d.ip, d.name, d.model, d.reports) for d in (self.pro, self.mini) if d.on and d.ip in list(ips)]

        for target, name, value in ((wiim, "probe_known", probe), (wiim.time, "sleep", lambda seconds: None)):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.keep = upkeep.Upkeep(lambda: [self.pro, self.mini], STATIONS, lambda: self.config, lambda: self.backups,
                                  lambda: self.switching, self.said.append)

    def test_the_first_look_reads_who_is_on_and_leaves_the_one_that_is_off(self):
        self.assertEqual(self.keep.look(), [])
        self.assertEqual((self.pro.reads, self.mini.reads), (1, 0))
        row = self.keep.row(self.pro.ip)
        self.assertEqual((row["presets"]["behind"], row["presets"]["of"], row["presets"]["lines"]), (0, 12, []))
        self.assertEqual(row["firmware"], {"now": "4.8.833748", "was": "", "since": "", "problems": []})
        self.assertEqual(self.keep.row(self.mini.ip), {})              # nothing is known of one that is off
        self.assertEqual(self.remembered(), {"BeatBaton": {"version": "Linkplay.4.8.833748"}})

    def test_a_look_that_fails_outright_says_so_once_and_the_watch_goes_on(self):
        """From the review of the pull request: a round that raised used to be dropped in
        silence, so a watch that had stopped working looked the same as a quiet house."""
        looks = iter([OSError("no route"), OSError("no route"), ValueError("bad table"), ["old funk came on"], []])

        def look():
            found = next(looks)
            if isinstance(found, Exception):
                raise found
            return found

        with mock.patch.object(self.keep, "look", look):
            for _ in range(5):
                self.keep.one_round()                                      # never raises
        self.assertEqual(self.said, [
            "Could not look at the streamers' presets (OSError: no route). Still trying.",
            "Could not look at the streamers' presets (ValueError: bad table). Still trying.",
            "Looking at the streamers' presets works again",
            "old funk came on"])

    def test_one_in_order_is_read_again_only_every_few_minutes(self):
        self.keep.look()
        self.keep.look()
        self.assertEqual(self.pro.reads, 1)
        with mock.patch.object(upkeep.time, "time", lambda: 10 ** 10):
            self.keep.look()
        self.assertEqual(self.pro.reads, 2)

    def test_a_streamer_that_comes_on_behind_is_noticed_and_kept_current(self):
        self.keep.look()
        self.mini.table, self.mini.on = table_for(older()), True
        self.assertEqual(self.keep.look(), ["old funk came on with 1 preset behind the lineup"])
        row = self.keep.row(self.mini.ip)
        self.assertEqual(row["presets"]["behind"], 1)
        self.assertEqual(row["presets"]["lines"], ["slot 12: same station at an older stream address"])
        self.assertEqual(self.keep.look(), [])                         # read again while behind, but said once
        self.assertEqual(self.mini.reads, 2)
        self.mini.table = table_for(STATIONS)                          # put right from a terminal
        self.assertEqual(self.keep.look(), ["old funk's presets are up to date again"])
        self.assertEqual(self.keep.row(self.mini.ip)["presets"]["behind"], 0)

    def test_one_already_on_at_the_first_look_is_not_said_to_have_come_on(self):
        self.pro.table = table_for(older())
        self.assertEqual(self.keep.look(), ["BeatBaton has 1 preset behind the lineup"])

    def test_a_read_that_fails_is_tried_again_at_the_next_look(self):
        self.mini.on = True
        with mock.patch.object(self.mini, "get_keylist", side_effect=wiim.WiiMError("still starting up")):
            self.assertEqual(self.keep.look(), [])
        self.assertEqual(self.keep.row(self.mini.ip), {})
        self.keep.look()
        self.assertEqual(self.keep.row(self.mini.ip)["presets"]["behind"], 0)

    def test_switching_off_and_on_again_reads_it_again(self):
        self.mini.on = True
        self.keep.look()
        self.mini.on = False
        self.keep.look()
        self.mini.on = True
        self.keep.look()
        self.assertEqual(self.mini.reads, 2)

    def test_a_new_firmware_is_noticed_at_the_next_look_and_noted_when_it_compares(self):
        self.keep.look()
        self.pro.reports = "Linkplay.4.8.840000"
        with mock.patch.object(wiim.time, "strftime", lambda fmt: "2026-12-20"):
            lines = self.keep.look()
        self.assertEqual(lines, ["BeatBaton's firmware changed from 4.8.833748 to 4.8.840000; "
                                 "its preset table still reads the way this code writes it"])
        self.assertEqual(self.keep.row(self.pro.ip)["firmware"],
                         {"now": "4.8.840000", "was": "4.8.833748", "since": "2026-12-20", "problems": []})
        self.assertEqual(self.keep.look(), [])

    def test_a_new_firmware_whose_table_does_not_compare_is_held_and_said_once(self):
        self.keep.look()
        self.pro.reports, self.pro.table = "Linkplay.4.8.840000", table_for(STATIONS).replace("<Loop>0</Loop>", "<Repeat>0</Repeat>")
        lines = self.keep.look()
        self.assertEqual(len(lines), 1)
        self.assertIn("presets will not be written to it", lines[0])
        row = self.keep.row(self.pro.ip)
        self.assertEqual((row["firmware"]["was"], row["firmware"]["now"]), ("4.8.833748", "4.8.840000"))
        self.assertEqual(len(row["firmware"]["problems"]), 12)
        self.assertEqual(self.keep.look(), [])                         # found again, not said again
        self.assertEqual(self.remembered(), {"BeatBaton": {"version": "Linkplay.4.8.833748"}})
        with self.assertRaises(upkeep.Refused) as ctx:
            self.keep.bring_up_to_date(self.pro.ip)
        self.assertIn("Nothing was written", str(ctx.exception))
        self.assertEqual(self.pro.writes, 0)

    def test_one_tap_backs_up_writes_and_clears_the_row(self):
        self.mini.table, self.mini.on = table_for(older()), True
        self.keep.look()
        answer = self.keep.bring_up_to_date(self.mini.ip)
        self.assertEqual((answer["ok"], answer["written"], answer["presets"]["behind"]), (True, 1, 0))
        self.assertEqual([p.name for p in self.backups.iterdir()], [answer["backup"]])
        self.assertEqual(self.mini.writes, 1)
        self.assertEqual(len(self.said), 1)
        self.assertIn("old funk's presets brought up to date (1 differed)", self.said[0])
        self.assertFalse(self.keep.writing)
        self.assertEqual(self.keep.look(), [])                         # and the log does not say it twice

    def test_a_tap_on_one_already_put_right_writes_nothing(self):
        self.mini.table, self.mini.on = table_for(older()), True
        self.keep.look()
        self.mini.table = table_for(STATIONS)                          # fixed from a terminal since the page was drawn
        answer = self.keep.bring_up_to_date(self.mini.ip)
        self.assertEqual((answer["ok"], answer["written"], self.mini.writes), (True, 0, 0))
        self.assertFalse(self.backups.exists())

    def test_it_refuses_in_plain_words_and_writes_nothing(self):
        self.mini.table, self.mini.on = table_for(older()), True
        self.keep.look()
        cases = []
        self.switching = {"slot": 1, "name": "KEXP 90.3"}
        cases.append(("switching station", lambda: self.keep.bring_up_to_date(self.mini.ip)))
        for words, attempt in cases:
            with self.assertRaises(upkeep.Refused) as ctx:
                attempt()
            self.assertIn(words, str(ctx.exception))
        self.switching = None
        with self.assertRaises(upkeep.Refused) as ctx:
            self.keep.bring_up_to_date("10.9.9.9")
        self.assertIn("No streamer is remembered", str(ctx.exception))
        self.mini.on = False
        with self.assertRaises(upkeep.Refused) as ctx:
            self.keep.bring_up_to_date(self.mini.ip)
        self.assertIn("old funk is off", str(ctx.exception))
        self.assertEqual(self.mini.writes, 0)
        self.assertFalse(self.keep.writing)

    def test_a_second_tap_during_a_write_is_refused_and_an_update_would_wait(self):
        self.mini.table, self.mini.on = table_for(older()), True
        self.keep.look()
        started, release, seen = threading.Event(), threading.Event(), {}
        self.addCleanup(release.set)
        write = self.mini.write_presets

        def slow(stations):
            started.set()
            release.wait(5)
            write(stations)

        self.mini.write_presets = slow
        first = threading.Thread(target=lambda: seen.update(answer=self.keep.bring_up_to_date(self.mini.ip)))
        first.start()
        self.assertTrue(started.wait(5))
        self.assertTrue(self.keep.writing)
        with self.assertRaises(upkeep.Refused) as ctx:
            self.keep.bring_up_to_date(self.pro.ip)
        self.assertIn("already being written to old funk", str(ctx.exception))
        release.set()
        first.join(5)
        self.assertEqual(seen["answer"]["written"], 1)
        self.assertFalse(self.keep.writing)

    def test_a_write_that_fails_is_reported_and_the_row_says_what_is_true(self):
        self.mini.table, self.mini.on = table_for(older()), True
        self.keep.look()
        self.mini.accepts_writes = False
        with self.assertRaises(upkeep.Refused) as ctx:
            self.keep.bring_up_to_date(self.mini.ip)
        self.assertIn("these did not save", str(ctx.exception))
        self.assertEqual(self.keep.row(self.mini.ip)["presets"]["behind"], 1)
        self.assertFalse(self.keep.writing)


class DashboardTests(unittest.TestCase):
    def test_rows_for_the_pages_carry_what_upkeep_read(self):
        rows = [{"ip": "10.0.0.1", "name": "BeatBaton", "ok": True}, {"ip": "10.0.0.2", "name": "old funk", "ok": False}]
        found = {"presets": {"behind": 2, "of": 12, "lines": ["a", "b"], "checked": 1.0},
                 "firmware": {"now": "4.8.1", "was": "", "since": "", "problems": []}}
        with mock.patch.object(dashboard.DEVICES, "states", lambda: rows), \
                mock.patch.object(dashboard.UPKEEP, "row", lambda ip: found if ip == "10.0.0.1" else {}):
            got = dashboard.streamer_rows()
        self.assertEqual(got[0], {**rows[0], **found})
        self.assertEqual(got[1], rows[1])

    def post(self, body, **headers):
        """POST to the presets address of a real server on a spare local port."""
        import http.client
        server = dashboard.ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        conn = http.client.HTTPConnection("127.0.0.1", server.server_address[1], timeout=5)
        self.addCleanup(conn.close)
        conn.request("POST", "/api/presets/apply", json.dumps(body), {"Content-Type": "application/json", **headers})
        answer = conn.getresponse()
        return answer.status, json.loads(answer.read())

    def test_the_address_behind_the_button(self):
        with mock.patch.object(dashboard.UPKEEP, "bring_up_to_date", lambda ip: {"ok": True, "written": 3, "ip": ip}):
            self.assertEqual(self.post({"ip": "10.0.0.2"}), (200, {"ok": True, "written": 3, "ip": "10.0.0.2"}))

    def test_a_refusal_is_a_409_with_the_words(self):
        def refuse(ip):
            raise upkeep.Refused("old funk is off, or not answering.")

        with mock.patch.object(dashboard.UPKEEP, "bring_up_to_date", refuse):
            self.assertEqual(self.post({"ip": "10.0.0.2"}), (409, {"ok": False, "error": "old funk is off, or not answering."}))

    def test_another_web_page_cannot_press_the_button(self):
        """The one address that writes to a streamer is behind the same check as Play and Stop:
        a request a browser sends on behalf of some other site is turned away before anything runs."""
        asked = []
        with mock.patch.object(dashboard.UPKEEP, "bring_up_to_date", lambda ip: asked.append(ip) or {"ok": True}):
            code, body = self.post({"ip": "10.0.0.2"}, Host="onair.local", Origin="https://elsewhere.example")
            self.assertEqual((code, body["ok"], asked), (403, False, []))
            code, body = self.post({"ip": "10.0.0.2"}, Host="onair.local", Origin="http://onair.local")
            self.assertEqual((code, asked), (200, ["10.0.0.2"]))

    def test_an_update_waits_for_a_write_as_it_does_for_a_switch(self):
        source = (dashboard.HERE / "house" / "dashboard.py").read_text(encoding="utf-8")
        self.assertIn("while (DEVICES.switching or UPKEEP.writing) and time.time() < deadline:", source)

    def test_the_watch_runs_in_a_trial_too_and_a_trial_keeps_backups_in_the_main_folder(self):
        source = (dashboard.HERE / "house" / "dashboard.py").read_text(encoding="utf-8")
        self.assertRegex(source, r"\n        threading\.Thread\(target=UPKEEP\.watch, daemon=True\)\.start\(\)")
        before = (dashboard.CONFIG, dashboard.HISTORY, dashboard.SAVED_PATH, dashboard.YOUTUBE_CACHE, dashboard.BACKUPS)
        self.addCleanup(lambda: [setattr(dashboard, name, value) for name, value in
                                 zip(("CONFIG", "HISTORY", "SAVED_PATH", "YOUTUBE_CACHE", "BACKUPS"), before)])
        dashboard._configure_paths(Path("/tmp/onair-trial-x"), backups=False)
        self.assertEqual((dashboard.CONFIG, dashboard.BACKUPS), (Path("/tmp/onair-trial-x/config.json"), before[4]))
        dashboard._configure_paths(Path("/tmp/elsewhere"))
        self.assertEqual(dashboard.BACKUPS, Path("/tmp/elsewhere/backups"))


class PageTests(unittest.TestCase):
    def test_the_status_page_has_the_button_big_enough_and_asks_twice(self):
        page = (dashboard.STATIC / "status.html").read_text(encoding="utf-8")
        self.assertIn('"Bring up to date"', page)
        self.assertIn('"Tap again to write "', page)
        self.assertRegex(page, r"\.fix\{[^}]*min-height:44px")
        self.assertIn("behind the lineup.", page)
        self.assertIn("Presets will not be written to it", page)

    def test_the_main_page_marks_a_streamer_that_needs_a_look_with_a_big_enough_link(self):
        page = (dashboard.STATIC / "dashboard.html").read_text(encoding="utf-8")
        self.assertIn('"presets behind"', page)
        self.assertIn('"firmware changed"', page)
        self.assertIn('if (look) pill.href = "/status";', page)
        self.assertRegex(page, r"a\.dev\.attn\{[^}]*min-height:40px")


if __name__ == "__main__":
    unittest.main()
