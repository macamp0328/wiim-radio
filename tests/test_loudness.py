"""Offline tests for tools/loudness.py. The samples are made up, and nothing here opens a connection."""
import json
import math
import os
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from lineup import named                       # noqa: E402
from tools import loudness as lo, try_station as ts     # noqa: E402


def power(level: float) -> float:
    """The 100 ms mean square that reads as `level` LUFS."""
    return 10 ** ((level + 0.691) / 10)


def row(station: str, level: float, at: str = "2026-12-28T09:00:00-05:00", tenths=None, **more):
    return {"station": station, "at": at, "lufs": level, "peak": -1.0, "seconds": 30, "channels": 2,
            "powers": tenths if tenths is not None else [power(level)] * 300, **more}


def tone(rate: int, seconds: float, amplitude: float):
    return [amplitude * math.sin(2 * math.pi * 997 * i / rate) for i in range(int(rate * seconds))]


class Measuring(unittest.TestCase):
    def measure(self, channels, rate=48000, skip=1.0, seconds=2.0):
        found = ts.Audio("MP3", rate, len(channels), 128.0, 3.0, 0)
        with mock.patch.object(ts, "measure", return_value=found), \
                mock.patch.object(ts, "decode", return_value=(channels, rate)):
            return lo.measure(b"sound", skip, seconds)

    def test_the_opening_is_left_out_and_only_the_sample_is_measured(self):
        sound = [1.0] * 48000 + tone(48000, 2.0, 0.1) + [1.0] * 48000
        got = self.measure([sound, sound])
        self.assertAlmostEqual(got["lufs"], -20.0, delta=0.3)
        self.assertAlmostEqual(got["peak"], -20.0, delta=0.1)
        self.assertEqual(got["seconds"], 2)
        self.assertEqual(len(got["powers"]), 20)

    def test_mono_counts_as_both_speakers(self):
        sound = tone(48000, 4.0, 0.1)
        self.assertAlmostEqual(self.measure([sound])["lufs"], self.measure([sound, sound])["lufs"], places=2)

    def test_too_little_sound_or_silence_is_no_level(self):
        self.assertIn("error", self.measure([tone(48000, 2.0, 0.1)] * 2, seconds=60))
        self.assertIn("error", self.measure([[0.0] * 192000] * 2))

    def test_audio_that_cannot_be_read_is_no_level(self):
        self.assertIn("error", lo.measure(b"not audio", 0, 10))

    def test_a_stream_that_can_open_with_a_clip_has_more_left_out(self):
        self.assertEqual(lo.skip_for(named("WUNC 91.5")), lo.SKIP_CLIP)
        self.assertEqual(lo.skip_for(named("KALX 90.7")), lo.SKIP)


class Waves(unittest.TestCase):
    def test_a_float_wave_is_read_and_may_go_past_full_scale(self):
        samples = ts.array.array("f", [0.5, -1.25, 0.25, 0.75])
        if sys.byteorder == "big":
            samples.byteswap()
        body = samples.tobytes()
        fmt = (3).to_bytes(2, "little") + (2).to_bytes(2, "little") + (44100).to_bytes(4, "little") + bytes(8)
        data = b"".join([b"RIFF", bytes(4), b"WAVE", b"JUNK", (3).to_bytes(4, "little"), b"abc\0",
                         b"fmt ", (16).to_bytes(4, "little"), fmt, b"data", len(body).to_bytes(4, "little"), body])
        read, channels, rate = ts._float_wave(data)
        self.assertEqual((list(read), channels, rate), ([0.5, -1.25, 0.25, 0.75], 2, 44100))
        self.assertIsNone(ts._float_wave(b"RIFF\0\0\0\0WAVE"))


class Gentle(unittest.TestCase):
    def test_a_stream_with_a_clip_is_not_connected_to_again_within_half_an_hour(self):
        rows = [row("WNXP 91.1", -14), row("KALX 90.7", -14)]
        soon = lo._when(rows[0]) + 600
        self.assertTrue(lo.too_soon(named("WNXP 91.1"), rows, soon))
        self.assertFalse(lo.too_soon(named("WNXP 91.1"), rows, soon + 1800))
        self.assertFalse(lo.too_soon(named("KALX 90.7"), rows, soon))

    def test_a_station_that_refused_is_left_alone_for_a_while(self):
        dave = named("104.5 Dave FM")
        rows = [{"station": dave.name, "at": "2026-12-28T15:18:00-05:00", "error": "OSError: answered 403"}]
        when = lo._when(rows[0])
        self.assertEqual(lo.refused(dave, rows, when + 600), 403)
        self.assertEqual(lo.refused(dave, rows, when + 3700), 0)
        self.assertEqual(lo.refused(named("KALX 90.7"), rows, when + 600), 0)
        later = rows + [row(dave.name, -11, "2026-12-28T16:30:00-05:00")]
        self.assertEqual(lo.refused(dave, later, when + 600), 0)          # it has answered since
        rows[0]["error"] = "TimeoutError: The read operation timed out"
        self.assertEqual(lo.refused(dave, rows, when + 600), 0)

    def test_it_listens_where_the_page_does_under_our_own_name(self):
        heard = ts.Heard(b"sound", ["A - B"], True)
        with mock.patch.object(ts, "listen", return_value=heard) as listen:
            got, audio = lo.hear(named("KALX 90.7"), 180)
        self.assertEqual(listen.call_args.args[1], named("KALX 90.7").web_url)
        self.assertEqual(listen.call_args.args[2], 180 + lo.SKIP)
        self.assertEqual(listen.call_args.kwargs["agent"], lo.nowplaying.USER_AGENT)
        self.assertEqual((audio, got["titles"]), (b"sound", ["A - B"]))

    def test_a_round_keeps_numbers_only_and_says_what_it_could_not_measure(self):
        stations = [named("KALX 90.7"), named("WXYC 89.3")]

        def hear(st, seconds):
            if st.name == "WXYC 89.3":
                return {"station": st.name, "at": "2026-12-28T09:00:00-05:00", "error": "OSError: no"}, b""
            return {"station": st.name, "at": "2026-12-28T09:00:00-05:00"}, b"sound"

        said = []
        with tempfile.TemporaryDirectory() as folder, \
                mock.patch.object(lo, "measure", return_value={"lufs": -14.0, "peak": -1.0, "seconds": 180}):
            path = Path(folder) / "rounds.jsonl"
            failed = lo.sample(path, stations, 180, say=said.append, hear=hear, meters=ThreadPoolExecutor)
            text = path.read_text()
        kept = {r["station"]: r for r in map(json.loads, text.splitlines())}
        self.assertEqual(failed, 1)
        self.assertEqual(kept["KALX 90.7"]["lufs"], -14.0)
        self.assertNotIn("lufs", kept["WXYC 89.3"])
        self.assertNotIn("sound", text)
        self.assertTrue(any("not measured: OSError: no" in line for line in said))


class Table(unittest.TestCase):
    def rows(self):
        out = []
        for hour, loud, quiet in (("09", -10.0, -20.0), ("13", -11.0, -20.0), ("19", -9.0, -20.0)):
            at = f"2026-12-28T{hour}:00:00-05:00"
            out += [row("WMSE 91.7", loud, at), row("WKCR 89.9", quiet, at)]
        return out

    def test_samples_close_in_time_are_one_round(self):
        rows = self.rows() + [row("KALX 90.7", -14, "2026-12-28T09:20:00-05:00"),
                              {"station": "WXYC 89.3", "at": "2026-12-28T09:00:00-05:00", "error": "no"}]
        found = lo.rounds(rows)
        self.assertEqual([sorted(one) for one in found][0], ["KALX 90.7", "WKCR 89.9", "WMSE 91.7"])
        self.assertEqual(len(found), 3)

    def test_a_step_is_not_judged_on_the_sound_it_came_from(self):
        by_round = lo.rounds(self.rows())
        self.assertEqual(lo.steps_without(by_round, 0), {"WMSE 91.7": -10.0, "WKCR 89.9": -20.0})
        pairs = [("WMSE 91.7", "WKCR 89.9")]
        self.assertAlmostEqual(max(lo.jumps(by_round, pairs, False))[0], 11.0)
        apart, louder, other = max(lo.jumps(by_round, pairs, True))
        self.assertAlmostEqual(apart, 1.5)
        self.assertEqual({louder, other}, {"WMSE 91.7", "WKCR 89.9"})

    def test_changes_compare_short_stretches(self):
        by_round = lo.rounds(self.rows())
        every = lo.changes(by_round, ["WMSE 91.7", "WKCR 89.9"], False)
        self.assertEqual(len(every), 3 * 9)          # three rounds of 3 stretches against 3
        self.assertAlmostEqual(max(every), 11.0, places=3)

    def test_nothing_is_turned_up(self):
        found = lo.levels(self.rows(), ["WKCR 89.9", "WMSE 91.7", "KALX 90.7"])
        self.assertEqual([s.name for s in found], ["WKCR 89.9", "WMSE 91.7"])     # no level for the unmeasured
        down, under, short = lo.matching(found, -18.0)
        self.assertEqual((down, under, short), (8.0, 1, 2.0))
        self.assertEqual(lo.matching(found, -20.0), (10.0, 0, 0.0))

    def test_the_table(self):
        stations = [named("WMSE 91.7"), named("WKCR 89.9"), named("KALX 90.7")]
        text = lo.table(self.rows(), stations)
        self.assertIn("| WMSE 91.7 | -10.0 | -11.0 to -9.0 (2.0) |", text)
        self.assertIn("Not measured: KALX 90.7.", text)
        self.assertIn("10.0 dB (WMSE 91.7, WKCR 89.9)", text)
        self.assertIn("| -20.0 LUFS | 10.0 dB | 0 | none |", text)
        self.assertEqual(lo.table([], stations), "No station has a sample yet.")


if __name__ == "__main__":
    unittest.main()
