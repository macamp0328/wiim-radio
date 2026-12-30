"""Offline tests: `dashboard.py --check` and a `--trial` dashboard wait out what the running one does (#525).
Every refusals.json here is made up, in a temporary folder.
Run from the project folder:  python3 -m unittest tests.test_check_waits
"""
import contextlib
import io
import json
import os
import sys
import tempfile
import time
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                         # noqa: E402
from onair import guest, nowplaying                 # noqa: E402
from onair.stations import STATIONS                 # noqa: E402

SPINITRON = "spinitron.com"
# Its own site for the song and Spinitron's calendar for the schedule; and a page of Spinitron's for the song.
KALX = next(st for st in STATIONS if st.name == "KALX 90.7")
SONG = '<div class="title"><span class="artist">A Band</span><p class="song">A Song</p></div>'     # KALX's own
KXLU = next(st for st in STATIONS if st.feed_arg == "KXLU")
WMSE = next(st for st in STATIONS if st.feed_arg == "WMSE")     # its stream's titles are read beside its page
KEPT = ("CONFIG", "HISTORY", "SAVED_PATH", "YOUTUBE_CACHE", "REFUSALS_PATH", "BACKUPS", "SAVED", "YOUTUBE")


def refusal(ago: float = 200, wait: float = 600) -> dict:
    at = time.time() - ago
    return {"at": at, "until": at + wait, "times": 1, "code": 429}


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name).resolve()
        self.file = self.folder / "refusals.json"
        patches = [mock.patch.object(guest, name, value) for name, value in
                   (("_asked", {}), ("_refused", {}), ("_turns", {}), ("_spent", {}), ("_resting", {}), ("_pages", {}),
                    ("_another", {}), ("_file", None), ("GAPS", {}))]
        patches += [mock.patch.object(dashboard, name, getattr(dashboard, name)) for name in KEPT]
        patches += [mock.patch.object(dashboard, "REFUSALS_PATH", self.file),
                    mock.patch.object(dashboard.nowplaying, "check_tls")]
        for patcher in patches:
            patcher.start()
            self.addCleanup(patcher.stop)

    def write(self, refused=None, pages=None) -> bytes:
        self.file.write_text(json.dumps({"refused": refused or {}, "pages": pages or {}}), encoding="utf-8")
        return self.file.read_bytes()


class CheckTests(Base):
    def check(self, *stations, refuse: bool = False, stream: dict | None = None):
        """Run `--check` for `stations` with no network. (exit code, what was printed, what was asked)"""
        asked = []

        def open_url(request, *args, **kwargs):
            url = getattr(request, "full_url", request)
            asked.append(url)
            if nowplaying.KALX_SITE in url:
                return io.BytesIO(SONG.encode())
            if refuse:
                raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
            raise OSError("no network in a test")

        patches = (mock.patch.object(dashboard, "CACHE", dashboard.NowPlayingCache(
                       list(stations), guide=dashboard.schedule.Guide(list(stations)))),
                   mock.patch.object(dashboard.logos, "notes", return_value=[]),
                   mock.patch.object(nowplaying.urllib.request, "urlopen", open_url),
                   mock.patch.object(nowplaying, "stream_song", return_value=stream or {}))
        for patcher in patches:
            patcher.start()
            self.addCleanup(patcher.stop)
        out = io.StringIO()
        with mock.patch.object(dashboard, "GUIDE", dashboard.CACHE.guide), contextlib.redirect_stdout(out):
            code = dashboard.main(["--check"])
        return code, out.getvalue(), asked

    def test_what_a_refusal_keeps_from_being_asked_is_waiting_and_no_failure(self):
        before = self.write({SPINITRON: refusal()})
        code, printed, asked = self.check(KALX, KXLU)
        self.assertEqual([url for url in asked if SPINITRON in url], [])
        self.assertIn("--  10 KXLU 88.9        waiting: spinitron.com refused us (429) 3 min ago, "
                      "so it is left alone for another 7 min", printed)
        self.assertIn("--  16 KALX 90.7        schedule: waiting: spinitron.com refused us", printed)
        self.assertIn("ok  16 KALX 90.7        A Band / A Song", printed)    # its own site's, so no wait
        self.assertEqual(self.file.read_bytes(), before)        # read, never written
        self.assertEqual(os.listdir(self.folder), ["refusals.json"])

    def test_it_exits_as_a_success_when_nothing_else_failed(self):
        self.write({SPINITRON: refusal()})
        code, printed, asked = self.check(KALX)
        self.assertEqual((code, [url for url in asked if SPINITRON in url]), (0, []), printed)

    def test_a_feed_that_its_stream_stands_in_for_is_waiting_too(self):
        self.write({SPINITRON: refusal()})
        code, printed, asked = self.check(WMSE, stream={"title": "A Song", "artist": "A Band"})
        self.assertEqual([url for url in asked if SPINITRON in url], [])
        line = next(line for line in printed.splitlines() if "WMSE" in line)
        self.assertTrue(line.startswith("--  14 WMSE 91.7        waiting: spinitron.com refused us (429)"), line)
        self.assertIn("(its stream: A Band / A Song)", line)

    def test_a_failed_feed_is_an_error_unless_its_stream_names_a_song(self):
        code, printed, _ = self.check(WMSE, refuse=True)        # its stream answers and names none
        self.assertEqual(code, 1)
        self.assertIn("ERR 14 WMSE 91.7        feed failed, and its stream names no song:", printed)
        nowplaying._LOOKED.clear()
        self.file.unlink(missing_ok=True)
        self.write({SPINITRON: refusal()})                      # and a wait is still no failure
        code, printed, _ = self.check(WMSE)
        line = next(line for line in printed.splitlines() if "WMSE" in line)
        self.assertTrue(line.startswith("--  14 WMSE 91.7        waiting:"), line)
        self.assertNotIn("its stream", line)

    def test_the_slower_pace_counts_by_the_page(self):
        over = {SPINITRON: refusal(ago=3600)}                   # the wait is over, the slower pace is not
        before = self.write(over, {"page KXLU at spinitron.com": time.time() - 30})
        code, printed, asked = self.check(KXLU, WMSE)
        self.assertIn("--  10 KXLU 88.9        waiting: spinitron.com refused us (429) and is asked less often "
                      "for now: KXLU is due in 2 min", printed)
        self.assertNotIn(f"https://{SPINITRON}/KXLU/", asked)
        self.assertIn(f"https://{SPINITRON}/WMSE/", asked)      # not asked since, so it is due
        self.assertEqual(self.file.read_bytes(), before)

    def test_a_refusal_that_comes_during_the_check_fails_it_as_before(self):
        code, printed, asked = self.check(KXLU, WMSE, refuse=True)
        self.assertEqual(code, 1)
        self.assertNotIn("waiting", printed)
        self.assertIn("ERR 10 KXLU", printed)
        self.assertIn("ERR 14 WMSE", printed)
        self.assertFalse(self.file.exists())                    # and none is written, as on GitHub

    def test_a_broken_file_is_as_none(self):
        self.file.write_text("not json", encoding="utf-8")
        code, printed, asked = self.check(KALX)
        self.assertNotIn("waiting", printed)
        self.assertTrue(any(SPINITRON in url for url in asked))
        self.assertEqual(self.file.read_text(encoding="utf-8"), "not json")


class TrialTests(Base):
    """main() with everything that would reach outside replaced: what does a trial know at its start?"""

    def trial(self, *extra: str):
        """(what the trial's own refusals.json held when it was taken up, or None, and its path)"""
        found = []
        own = self.folder / "config.json"
        own.write_text("{}", encoding="utf-8")                  # so no real one is copied
        patches = [mock.patch.object(dashboard, "CONFIG", own), mock.patch.object(dashboard, "REFUSALS_PATH", self.file)]
        patches += [mock.patch.object(dashboard, name) for name in ("DEVICES", "CACHE", "GUIDE", "UPKEEP", "UPDATER",
                                                                    "LISTENER")]
        patches += [mock.patch.object(dashboard.signal, "signal"),
                    mock.patch.object(dashboard.ThreadingHTTPServer, "serve_forever", side_effect=KeyboardInterrupt),
                    mock.patch.object(dashboard.guest, "kept_at", side_effect=lambda path: found.append(
                        (path.read_bytes() if path.exists() else None, path)))]
        for patcher in patches:
            patcher.start()
            self.addCleanup(patcher.stop)
        dashboard.DEVICES.items = {}
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(dashboard.main(["--trial", *extra]), 0)
        self.assertEqual(len(found), 1)
        return found[0]

    def test_a_trial_starts_with_a_copy_in_its_own_folder(self):
        before = self.write({SPINITRON: refusal()})
        held, path = self.trial()
        self.assertEqual(held, before)
        self.assertNotEqual(path, self.file)
        self.assertFalse(path.exists())                         # thrown away with the folder
        self.assertEqual(self.file.read_bytes(), before)

    def test_what_a_trial_learns_stays_in_its_copy(self):
        before = self.write({SPINITRON: refusal(ago=3600)})
        copy = self.folder / "trial" / "refusals.json"
        copy.parent.mkdir()
        dashboard._seed_trial_refusals(self.file, copy)
        with contextlib.redirect_stdout(io.StringIO()):
            guest.kept_at(copy)
            with self.assertRaises(urllib.error.HTTPError), guest.visit(SPINITRON, "KALX"):
                raise urllib.error.HTTPError("https://example.org", 429, "no", {}, None)
            with self.assertRaises(guest.Refused) as told, guest.visit(SPINITRON, "KALX"):
                self.fail("it was asked")
        self.assertNotIsInstance(told.exception, guest.Waiting)     # a trial shows it as the dashboard would
        self.assertEqual(json.loads(copy.read_text(encoding="utf-8"))["refused"][SPINITRON]["times"], 2)
        self.assertEqual(self.file.read_bytes(), before)

    def test_no_file_or_a_broken_one_starts_as_before(self):
        self.assertIsNone(self.trial()[0])
        self.assertFalse(self.file.exists())
        self.file.write_text("not json", encoding="utf-8")
        self.assertEqual(self.trial()[0], b"not json")          # which reads as no refusal (test_guest)

    def test_a_trial_with_its_own_data_dir_is_given_nothing(self):
        self.write({SPINITRON: refusal()})
        mine = self.folder / "mine"
        held, path = self.trial("--data-dir", str(mine))
        self.assertIsNone(held)
        self.assertEqual(path, mine / "refusals.json")


if __name__ == "__main__":
    unittest.main()
