"""Offline tests for the status page: feed health in the cache, /api/status and /status.
Run from the project folder:  python3 -m unittest discover tests
"""
import json
import os
import sys
import threading
import time
import unittest
import urllib.request
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import dashboard                           # noqa: E402
import traits                              # noqa: E402
from stations import BY_SLOT, STATIONS     # noqa: E402


class FeedHealthTests(unittest.TestCase):
    def setUp(self):
        self.answer = {"artist": "Artist", "title": "Song"}
        self.error = None

        def fake(station):
            if self.error:
                raise self.error
            return dict(self.answer)

        patcher = mock.patch.object(dashboard.nowplaying, "now_playing", fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.cache = dashboard.NowPlayingCache(STATIONS[:1])

    def row(self):
        return self.cache.health()[0]

    def test_before_the_first_answer_a_feed_is_waiting(self):
        row = self.row()
        self.assertEqual((row["state"], row["name"], row["slot"]), ("waiting", STATIONS[0].name, STATIONS[0].slot))
        self.assertEqual(row["said"], "")

    def test_a_good_answer(self):
        before = time.time()
        self.cache.refresh()
        row = self.row()
        self.assertEqual((row["state"], row["said"], row["error"], row["failing_since"]), ("ok", "Artist / Song", "", None))
        self.assertGreaterEqual(row["good"], before)
        self.assertEqual(row["heard"], row["good"])

    def test_a_failure_after_a_good_answer_is_stale_and_keeps_what_it_said(self):
        self.cache.refresh()
        good = self.row()["good"]
        self.error = OSError("timed out")
        self.cache.refresh()
        row = self.row()
        self.assertEqual((row["state"], row["said"], row["good"]), ("stale", "Artist / Song", good))
        self.assertEqual(row["error"], "OSError: timed out")
        self.assertGreaterEqual(row["failing_since"], good)

    def test_failing_since_is_when_it_first_failed(self):
        self.error = OSError("down")
        self.cache.refresh()
        first = self.row()
        # "Feed unavailable" is the card's own stand-in, not something the station said.
        self.assertEqual((first["state"], first["good"], first["said"]), ("failing", None, ""))
        self.assertEqual(self.cache._entries[STATIONS[0].slot]["info"], {"note": "Feed unavailable"})
        self.cache.refresh()
        self.assertEqual(self.row()["failing_since"], first["failing_since"])

    def test_a_feed_that_has_failed_for_too_long_no_longer_says_anything(self):
        self.cache.refresh()
        self.error = OSError("down")
        with mock.patch.object(dashboard, "STALE_AFTER", 0):
            self.cache.refresh()
        row = self.row()
        self.assertEqual((row["state"], row["said"]), ("failing", ""))

    def test_the_card_and_its_health_change_in_one_step(self):
        # A status request between the two would see a failing feed as "failing" before "stale",
        # or a recovered one as ok and still unavailable (review of pull request 5).
        seen = []
        real = self.cache._note_health

        def note(slot, at, info=None, error=None):
            entry = self.cache._entries.get(slot)
            seen.append((self.cache._lock.locked(), bool(entry and entry["stale"]), bool(error)))
            real(slot, at, info=info, error=error)
        self.cache._note_health = note
        self.cache.refresh()
        self.error = OSError("down")
        self.cache.refresh()
        self.assertEqual(seen, [(True, False, False), (True, True, True)])

    def test_recovery_clears_the_failure(self):
        self.error = OSError("down")
        self.cache.refresh()
        self.error = None
        self.cache.refresh()
        row = self.row()
        self.assertEqual((row["state"], row["error"], row["failing_since"]), ("ok", "", None))

    def test_a_feed_that_answers_but_names_nothing_is_not_heard(self):
        # A scraper whose page changed returns {}: no error, and nothing named either.
        self.answer = {"note": "Nothing reported right now"}
        self.cache.refresh()
        row = self.row()
        self.assertEqual((row["state"], row["heard"], row["said"]), ("ok", None, "Nothing reported right now"))

    def test_a_long_error_is_cut_short_and_put_on_one_line(self):
        self.error = ValueError("a\nb " + "x" * 400)
        self.cache.refresh()
        error = self.row()["error"]
        self.assertTrue(error.startswith("ValueError: a b x"))
        self.assertLessEqual(len(error), 160)


class FeedWordsTests(unittest.TestCase):
    """What the status page says about a station comes from its traits, never its name."""

    def test_source(self):
        self.assertEqual(dashboard.feed_source(BY_SLOT[1]), "NPR Composer")
        self.assertEqual(dashboard.feed_source(BY_SLOT[7]), "NPR Cadence")
        self.assertEqual(dashboard.feed_source(BY_SLOT[4]), "A web page")
        self.assertEqual(dashboard.feed_source(BY_SLOT[10]), "Text in the audio stream")
        self.assertEqual(dashboard.feed_source(BY_SLOT[2]), "The station's own feed")

    def test_notes(self):
        wfuv = " ".join(dashboard.feed_notes(BY_SLOT[6]))
        for part in ("Read from a web page", "no song lengths", "60 s behind the feed (measured 18 Dec 2026)",
                     "advert (seen on 1 of 3 looks, 18 Dec 2026)"):
            self.assertIn(part, wfuv)
        self.assertIn("Nobody has measured", " ".join(dashboard.feed_notes(BY_SLOT[3])))     # KCRW: unknown, not 0
        wncu = " ".join(dashboard.feed_notes(BY_SLOT[10]))
        self.assertIn("no pie", wncu)
        self.assertNotIn("measured", wncu)                # a delay does not apply, which is not "unknown"
        self.assertNotIn("advert", " ".join(dashboard.feed_notes(BY_SLOT[1])))               # not seen: nothing to say

    def test_no_em_dashes_and_every_note_is_a_sentence(self):
        for st in STATIONS:
            for note in dashboard.feed_notes(st):
                self.assertNotIn("\u2014", note)
                self.assertTrue(note.endswith("."), note)

    def test_days_read_plainly(self):
        self.assertEqual(dashboard._day("2026-12-18"), "18 Dec 2026")
        self.assertEqual(dashboard._day("2026-12-08"), "8 Dec 2026")
        self.assertEqual(dashboard._day("soon"), "soon")


class VersionTests(unittest.TestCase):
    def test_the_release_is_the_newest_entry_in_the_change_log(self):
        import release
        newest = max(release.parse((dashboard.HERE / "CHANGELOG.md").read_text(encoding="utf-8")), key=lambda e: e.version)
        self.assertEqual(dashboard.release_now(), {"name": newest.tag, "date": newest.date, "title": newest.title})

    def test_no_change_log_is_not_an_error(self):
        with mock.patch.object(dashboard, "HERE", dashboard.HERE / "nowhere"):
            self.assertEqual(dashboard.release_now(), {})


class StatusEndpointTests(unittest.TestCase):
    """GET /api/status and /status, asked through the real handler on a spare port."""

    STREAMERS = [{"ip": "192.0.2.10", "name": "BeatBaton", "ok": True, "leader": True, "state": "stop", "volume": "100", "muted": False},
                 {"ip": "192.0.2.11", "name": "old funk", "ok": False, "leader": False, "error": "timed out"}]

    UPDATES = {"on": True, "why": "", "checked": 1797600100.0, "result": "up to date", "problem": False,
               "held": "", "refused": "", "refused_why": "", "back": "v10 (ed3dc17)"}

    def setUp(self):
        self.server = dashboard.ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

        class Saved:
            def count(self):
                return 3

            def pending(self):
                return [{"id": "a"}]

        class YouTube:
            def status(self):
                return {"connected": True, "auth_expired": False, "has_search": True, "has_client": True,
                        "playlist_id": "PLsecretish", "playlist_name": "On Air", "playlist_url": "https://example.org/p",
                        "client_secret": "must never be shown", "refresh_token": "must never be shown"}

        cache = dashboard.NowPlayingCache(STATIONS)
        for patch in (mock.patch.object(dashboard, "CACHE", cache),
                      mock.patch.object(dashboard, "SAVED", Saved()),
                      mock.patch.object(dashboard, "YOUTUBE", YouTube()),
                      mock.patch.object(dashboard.DEVICES, "states", lambda: [dict(s) for s in self.STREAMERS]),
                      mock.patch.object(dashboard.UPDATER, "status", lambda: dict(self.UPDATES)),
                      mock.patch.dict(dashboard.VERSION, {"commit": "abc1234", "started": 1797600000.0, "folder": "/x", "pid": 1}),
                      mock.patch.dict(dashboard.RELEASE, {"name": "v11", "date": "19 Dec 2026", "title": "A title"}),
                      mock.patch.object(dashboard.nowplaying, "now_playing", lambda st: {"artist": "A", "title": "T"})):
            patch.start()
            self.addCleanup(patch.stop)
        self.cache = cache

    def get(self, path):
        with urllib.request.urlopen(f"http://127.0.0.1:{self.server.server_address[1]}{path}", timeout=5) as r:
            return r.status, r.headers.get("Content-Type"), r.read()

    def status(self):
        code, kind, body = self.get("/api/status")
        self.assertEqual((code, kind), (200, "application/json; charset=utf-8"))
        return json.loads(body)

    def test_the_answer_has_every_part(self):
        d = self.status()
        self.assertEqual(d["version"], {"name": "v11", "date": "19 Dec 2026", "title": "A title", "commit": "abc1234", "started": 1797600000.0})
        self.assertEqual(d["updates"], self.UPDATES)
        self.assertEqual([f["name"] for f in d["feeds"]], [st.name for st in STATIONS])
        self.assertEqual([s["name"] for s in d["streamers"]], ["BeatBaton", "old funk"])
        self.assertIsNone(d["switching"])
        self.assertEqual(d["youtube"], {"connected": True, "auth_expired": False, "playlist_name": "On Air", "saved": 3, "waiting": 1})
        self.assertAlmostEqual(d["now"], time.time(), delta=5)

    def test_asking_for_status_asks_no_station_anything(self):
        with mock.patch.object(dashboard.nowplaying, "now_playing", side_effect=AssertionError("a station was asked")):
            d = self.status()
        self.assertEqual({f["state"] for f in d["feeds"]}, {"waiting"})

    def test_feeds_carry_health_source_and_notes(self):
        self.cache.refresh()
        feeds = {f["slot"]: f for f in self.status()["feeds"]}
        self.assertEqual((feeds[4]["state"], feeds[4]["said"], feeds[4]["source"], feeds[4]["scraped"]), ("ok", "A / T", "A web page", True))
        self.assertFalse(feeds[1]["scraped"])
        self.assertEqual(feeds[6]["notes"], dashboard.feed_notes(BY_SLOT[6]))

    def test_no_keys_or_tokens_leave_the_dashboard(self):
        body = self.get("/api/status")[2].decode()
        for secret in ("must never be shown", "client_secret", "refresh_token", "PLsecretish", "playlist_url"):
            self.assertNotIn(secret, body)

    def test_a_switch_under_way_is_shown(self):
        hold = {"slot": 2, "name": "KEXP 90.3", "started": 1.0}
        with mock.patch.object(type(dashboard.DEVICES), "switching", new_callable=mock.PropertyMock, return_value=hold):
            self.assertEqual(self.status()["switching"], hold)

    def test_without_a_saved_list_or_youtube_it_still_answers(self):
        with mock.patch.object(dashboard, "SAVED", None), mock.patch.object(dashboard, "YOUTUBE", None):
            self.assertEqual(self.status()["youtube"],
                             {"connected": False, "auth_expired": False, "playlist_name": "On Air", "saved": 0, "waiting": 0})

    def test_the_page_is_served(self):
        code, kind, body = self.get("/status")
        self.assertEqual((code, kind), (200, "text/html; charset=utf-8"))
        self.assertIn(b"On Air status", body)


class PageTests(unittest.TestCase):
    def test_status_page_is_one_plain_file_that_changes_one_thing_only(self):
        page = (dashboard.HERE / "status.html").read_text(encoding="utf-8")
        self.assertIn('fetch("/api/status"', page)
        self.assertIn('href="/"', page)                      # the way back to On Air
        # It read and nothing else until 20 Dec 2026. Bring up to date is the one thing it does,
        # and only on a second tap. Anything more wants thinking about, so it is counted here.
        self.assertEqual(page.count("fetch("), 2)
        self.assertEqual(page.count("POST"), 1)
        self.assertIn('fetch("/api/presets/apply", { method: "POST"', page)
        self.assertNotIn("\u2014", page)
        for outside in ("<script src", "<link rel=\"stylesheet\"", "https://", "http://"):
            self.assertNotIn(outside, page)

    def test_a_streamer_that_is_paused_or_loading_is_not_called_stopped(self):
        page = (dashboard.HERE / "status.html").read_text(encoding="utf-8")
        self.assertIn('const DOING = {play: "playing", pause: "paused", load: "loading", loading: "loading"};', page)
        self.assertIn('DOING[s.state] || "stopped"', page)
        for state in dashboard.BUSY:                         # every state the dashboard counts as in use has a word
            self.assertRegex(page, r"DOING = \{[^}]*\b" + state + ":")

    def test_main_page_links_to_it_with_a_big_enough_target(self):
        page = (dashboard.HERE / "dashboard.html").read_text(encoding="utf-8")
        self.assertIn('<a id="status-link" href="/status">Status</a>', page)
        self.assertRegex(page, r"#status-link\{[^}]*min-height:40px")

    def test_every_trait_the_status_page_is_said_to_read_is_read(self):
        source = (dashboard.HERE / "dashboard.py").read_text(encoding="utf-8")
        for name, trait in traits.TRAITS.items():
            if "status page" in trait.read_by:
                self.assertIn(f'"{name}"', source, name)


if __name__ == "__main__":
    unittest.main()
