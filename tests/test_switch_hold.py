"""Offline tests for L12 switch hold, already-playing no-op, Stop preemption, and dashboard API endpoints.
Run from the project folder:  python3 -m unittest discover tests
"""
import dataclasses
import io
import json
import os
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from onair import saved                     # noqa: E402
from house import wiim                      # noqa: E402
from onair import youtube                   # noqa: E402
from onair.stations import STATIONS    # noqa: E402

PRO, MINI = "10.0.0.1", "10.0.0.2"


class FakeStreamer(wiim.WiiM):
    """In-memory streamer for testing switch_to and stop_everywhere."""

    def __init__(self, ip, name, model):
        super().__init__(ip, name, model)
        self.on = True
        self.state = "stop"
        self.uri = ""
        self.following = None
        self.followers = []
        self.played_slots = []
        self.played_urls = []
        self.stop_calls = 0
        self.joins = []
        self.presets = STATIONS      # what its own preset table holds

    def get_keylist(self):
        self._check()
        if self.presets is None:
            raise wiim.WiiMError(f"{self.name} returned no preset table")
        return "<KeyList>" + "".join(wiim._key_xml(st) for st in self.presets if st.is_preset) + "</KeyList>"

    def _check(self):
        if not self.on:
            raise wiim.WiiMError(f"{self.name} did not answer")

    def status(self):
        self._check()
        return {
            "state": self.state,
            "title": "",
            "artist": "",
            "volume": "50",
            "muted": False,
            "grouped": bool(self.following),
        }

    def current_uri(self):
        self._check()
        return self.uri

    def leader_ip(self):
        self._check()
        return self.following

    def follower_ips(self):
        self._check()
        return list(self.followers)

    def play_preset(self, slot):
        self._check()
        self.played_slots.append(slot)
        self.state = "play"
        st = next((s for s in self.presets if s.slot == slot), None)
        self.uri = st.url if st else ""

    def play_url(self, url, title="", art=""):
        self._check()
        self.played_urls.append((url, title, art))
        self.state = "play"
        self.uri = url

    def stop(self):
        self._check()
        self.stop_calls += 1
        self.state = "stop"

    def follow(self, leader_ip):
        self._check()
        self.joins.append(leader_ip)
        self.following = leader_ip


class SwitchHoldTests(unittest.TestCase):
    def setUp(self):
        self.pro = FakeStreamer(PRO, "BeatBaton", "WiiM_Pro")
        self.mini = FakeStreamer(MINI, "old funk", "Muzo_Mini")
        self.devices = dashboard.Devices()
        self.devices.items = {PRO: self.pro, MINI: self.mini}
        self.gather_calls = []

        def fake_probe(ips, **kw):
            wanted = set(ips)
            return [d for d in (self.pro, self.mini) if d.ip in wanted and d.on]

        def fake_gather(leader, others):
            others_list = list(others)
            self.gather_calls.append((leader.ip, [d.ip for d in others_list]))
            for d in others_list:
                if d.ip != leader.ip and d.following != leader.ip:
                    d.follow(leader.ip)
            return []

        for patcher in (
            mock.patch.object(wiim, "read_config", lambda path: {}),
            mock.patch.object(wiim, "probe_known", side_effect=fake_probe),
            mock.patch.object(wiim, "gather_group", side_effect=fake_gather),
            mock.patch.object(dashboard, "PLAYING_WAIT", 0.4),      # 8 seconds in the house
            mock.patch.object(dashboard, "PLAYING_POLL", 0.01),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_a_streamer_playing_a_preset_is_recognised_where_the_page_has_its_own_address(self):
        for st in (s for s in STATIONS if s.web_url and s.is_preset):
            self.pro.play_preset(st.slot)
            self.assertEqual(self.pro.uri, st.url)
            self.assertEqual(self.devices._state(self.pro, PRO)["slot"], st.slot, st.name)

    def test_a_preset_left_from_an_older_lineup_is_never_pressed(self):
        # The lineup changed and the presets are not written again yet: the streamer's own slot 2 still starts
        # the station that used to be there, so the one that is there now has to go by address (#257).
        first, second, older = STATIONS[:3]
        self.pro.presets = [first, dataclasses.replace(older, slot=2)]
        self.assertTrue(self.devices.switch_to(2)["ok"])
        self.assertEqual((self.pro.played_slots, self.pro.uri), ([], second.url))
        self.assertEqual(self.devices._state(self.pro, PRO)["slot"], 2)
        self.devices.switch_to(1)
        self.assertEqual(self.pro.played_slots, [1])      # that one still holds its station

    def test_a_table_that_cannot_be_read_goes_by_address(self):
        self.pro.presets = None
        self.devices.play_everywhere(2)
        self.assertEqual((self.pro.played_slots, len(self.pro.played_urls)), ([], 1))

    # ---- the hold lasts until the leader says it is playing the station ------------------------

    def _slow_start(self, state="load", uri=None):
        """Make the leader answer Play at once and then sit in `state`, as a real one does while
        it starts a stream. Returns the function that lets the stream start."""
        def play(slot):
            self.pro.played_slots.append(slot)
            self.pro.state = state
            self.pro.uri = uri if uri is not None else next(s.url for s in STATIONS if s.slot == slot)
        patcher = mock.patch.object(self.pro, "play_preset", side_effect=play)
        patcher.start()
        self.addCleanup(patcher.stop)

        def started(slot):
            self.pro.uri = next(s.url for s in STATIONS if s.slot == slot)
            self.pro.state = "play"
        return started

    def _switch_in_thread(self, slot):
        result = {}
        t = threading.Thread(target=lambda: result.update(answer=self.devices.switch_to(slot)))
        t.start()
        self.addCleanup(t.join, 5)
        return t, result

    def _until(self, check, limit=2.0):
        end = time.time() + limit
        while time.time() < end:
            if check():
                return True
            time.sleep(0.005)
        return False

    def test_the_hold_lasts_until_the_leader_says_it_is_playing(self):
        started = self._slow_start()
        with mock.patch.object(dashboard, "PLAYING_WAIT", 5):
            t, result = self._switch_in_thread(1)
            self.assertTrue(self._until(lambda: self.gather_calls))     # regrouping is done...
            time.sleep(0.05)
            self.assertTrue(t.is_alive())                               # ...and Play has not answered
            self.assertEqual(self.devices.switching["slot"], 1)
            with self.assertRaises(dashboard.SwitchBusyError):
                self.devices.switch_to(2)
            started(1)
            t.join(2)
        self.assertFalse(t.is_alive())
        self.assertEqual(result["answer"], {"ok": True, "noop": False, "warnings": []})
        self.assertIsNone(self.devices.switching)
        self.assertEqual(self.pro.played_slots, [1])

    def test_playing_the_station_it_is_leaving_does_not_end_the_hold(self):
        # Right after the Play command a streamer can still say "play" for the old station.
        old = next(s.url for s in STATIONS if s.slot == 3)
        started = self._slow_start(state="play", uri=old)
        with mock.patch.object(dashboard, "PLAYING_WAIT", 5):
            t, result = self._switch_in_thread(1)
            self.assertTrue(self._until(lambda: self.gather_calls))
            time.sleep(0.05)
            self.assertTrue(t.is_alive())
            self.assertEqual(self.devices.switching["slot"], 1)
            started(1)
            t.join(2)
        self.assertEqual(result["answer"], {"ok": True, "noop": False, "warnings": []})

    def test_a_stream_that_never_starts_lets_go_after_the_wait(self):
        self._slow_start()
        began = time.time()
        res = self.devices.switch_to(1)
        took = time.time() - began
        self.assertEqual(res, {"ok": True, "noop": False, "warnings": []})
        self.assertGreaterEqual(took, 0.4)
        self.assertLess(took, 3)
        self.assertIsNone(self.devices.switching)
        self.assertEqual(self.devices.switch_to(2)["ok"], True)         # the next tap is accepted

    def test_stop_while_waiting_for_the_stream_cancels_at_once(self):
        self._slow_start()
        with mock.patch.object(dashboard, "PLAYING_WAIT", 30):
            t, result = self._switch_in_thread(1)
            self.assertTrue(self._until(lambda: self.gather_calls))
            began = time.time()
            self.devices.stop_everywhere()
            self.assertIsNone(self.devices.switching)
            t.join(2)
            took = time.time() - began
        self.assertFalse(t.is_alive())
        self.assertLess(took, 1)
        self.assertEqual(result["answer"], {"ok": True, "cancelled": True, "warnings": []})
        self.assertEqual(self.pro.state, "stop")
        self.assertGreaterEqual(self.pro.stop_calls, 1)

    def test_a_leader_too_busy_to_answer_is_asked_again(self):
        started = self._slow_start()
        real_status, calls = self.pro.status, []

        def flaky():
            calls.append(1)
            if len(calls) in (2, 3, 4):
                raise wiim.WiiMError("BeatBaton did not answer")
            if len(calls) == 5:
                started(1)
            return real_status()

        with mock.patch.object(self.pro, "status", side_effect=flaky), \
             mock.patch.object(dashboard, "PLAYING_WAIT", 5):
            res = self.devices.switch_to(1)
        self.assertEqual(res, {"ok": True, "noop": False, "warnings": []})
        self.assertGreaterEqual(len(calls), 5)

    def test_a_station_already_playing_answers_without_waiting(self):
        self.pro.play_preset(1)
        self.mini.following = PRO
        with mock.patch.object(dashboard, "PLAYING_WAIT", 30):
            began = time.time()
            res = self.devices.switch_to(1)
        self.assertEqual(res["noop"], True)
        self.assertLess(time.time() - began, 1)

    def test_overlapping_switch_is_rejected_immediately(self):
        entered = threading.Event()
        release = threading.Event()
        self.addCleanup(release.set)

        def slow_probe(ips, **kw):
            entered.set()
            release.wait(5)
            return [self.mini]

        result = {}

        def first_switch():
            result["first"] = self.devices.switch_to(1)

        with mock.patch.object(wiim, "probe_known", side_effect=slow_probe):
            t = threading.Thread(target=first_switch)
            t.start()
            self.assertTrue(entered.wait(2), "first switch did not start")

            active = self.devices.switching
            self.assertIsNotNone(active)
            self.assertEqual(active["slot"], 1)
            self.assertEqual(active["name"], STATIONS[0].name)

            started = time.time()
            with self.assertRaises(dashboard.SwitchBusyError) as ctx:
                self.devices.switch_to(2)
            elapsed = time.time() - started
            self.assertLess(elapsed, 0.5)
            self.assertEqual(ctx.exception.switching["slot"], 1)
            self.assertEqual(ctx.exception.switching["name"], STATIONS[0].name)

            release.set()
            t.join(timeout=5)

        self.assertEqual(result["first"], {"ok": True, "noop": False, "warnings": []})
        self.assertEqual(self.pro.played_slots, [1])
        self.assertIsNone(self.devices.switching)

        # Next switch succeeds once the first finishes
        second = self.devices.switch_to(2)
        self.assertEqual(second, {"ok": True, "noop": False, "warnings": []})
        self.assertEqual(self.pro.played_slots, [1, 2])

    def test_already_playing_and_all_synced_is_noop(self):
        self.pro.state = "play"
        self.pro.uri = STATIONS[0].url
        self.mini.following = PRO

        res = self.devices.switch_to(1)
        self.assertEqual(res, {"ok": True, "noop": True, "already_playing": True, "warnings": []})
        self.assertEqual(self.pro.played_slots, [])
        self.assertEqual(self.gather_calls, [])

    def test_already_playing_regroups_unsynced_follower_without_restarting_leader(self):
        self.pro.state = "play"
        self.pro.uri = STATIONS[0].url
        self.mini.following = None

        res = self.devices.switch_to(1)
        self.assertEqual(res, {"ok": True, "noop": False, "already_playing": True, "warnings": []})
        self.assertEqual(self.pro.played_slots, [])
        self.assertEqual(self.gather_calls, [(PRO, [MINI])])
        self.assertEqual(self.mini.following, PRO)

    def test_stop_preempts_inflight_switch_immediately(self):
        entered = threading.Event()
        release = threading.Event()
        self.addCleanup(release.set)

        def slow_probe(ips, **kw):
            entered.set()
            release.wait(5)
            return [self.mini]

        result = {}

        def first_switch():
            result["first"] = self.devices.switch_to(1)

        with mock.patch.object(wiim, "probe_known", side_effect=slow_probe):
            t = threading.Thread(target=first_switch)
            t.start()
            self.assertTrue(entered.wait(2))

            started = time.time()
            self.devices.stop_everywhere()
            elapsed = time.time() - started
            self.assertLess(elapsed, 0.5)
            self.assertGreaterEqual(self.pro.stop_calls, 1)

            release.set()
            t.join(timeout=5)

        self.assertEqual(result["first"], {"ok": True, "cancelled": True, "warnings": []})
        self.assertEqual(self.gather_calls, [])
        self.assertIsNone(self.devices.switching)

    def test_switching_clears_on_device_error(self):
        self.pro.on = False
        with self.assertRaises(wiim.WiiMError):
            self.devices.switch_to(1)
        self.assertIsNone(self.devices.switching)

    def test_stop_immediately_clears_switching_while_inflight(self):
        entered = threading.Event()
        release = threading.Event()
        self.addCleanup(release.set)

        def slow_probe(ips, **kw):
            entered.set()
            release.wait(5)
            return [self.mini]

        result = {}

        def first_switch():
            result["first"] = self.devices.switch_to(1)

        with mock.patch.object(wiim, "probe_known", side_effect=slow_probe):
            t = threading.Thread(target=first_switch)
            t.start()
            self.assertTrue(entered.wait(2))
            self.assertIsNotNone(self.devices.switching)

            self.devices.stop_everywhere()
            # Cleared immediately BEFORE the blocked switch_to unwinds
            self.assertIsNone(self.devices.switching)

            release.set()
            t.join(timeout=5)

        self.assertEqual(result["first"], {"ok": True, "cancelled": True, "warnings": []})
        self.assertIsNone(self.devices.switching)

    def test_stop_during_play_preset_aborts_before_probe_known(self):
        entered = threading.Event()
        release = threading.Event()
        self.addCleanup(release.set)
        probe_calls = []

        orig_play = self.pro.play_preset

        def slow_play(slot):
            entered.set()
            release.wait(5)
            orig_play(slot)

        def spy_probe(ips, **kw):
            probe_calls.append(list(ips))
            return [self.mini]

        result = {}

        def first_switch():
            result["first"] = self.devices.switch_to(1)

        with mock.patch.object(self.pro, "play_preset", side_effect=slow_play), \
             mock.patch.object(wiim, "probe_known", side_effect=spy_probe):
            t = threading.Thread(target=first_switch)
            t.start()
            self.assertTrue(entered.wait(2))

            self.devices.stop_everywhere()
            self.assertIsNone(self.devices.switching)

            release.set()
            t.join(timeout=5)

        self.assertEqual(result["first"], {"ok": True, "cancelled": True, "warnings": []})
        self.assertEqual(probe_calls, [])
        self.assertEqual(self.gather_calls, [])
        self.assertGreaterEqual(self.pro.stop_calls, 2)
        self.assertEqual(self.pro.state, "stop")

    def test_leader_status_value_error_does_not_fail_switch(self):
        with mock.patch.object(self.pro, "status", side_effect=ValueError("bad json")):
            res = self.devices.switch_to(1)
        self.assertEqual(res, {"ok": True, "noop": False, "warnings": []})
        self.assertEqual(self.pro.played_slots, [1])


class FakeYouTube:
    """Offline stand-in for youtube.YouTubeClient."""

    def __init__(self):
        self.connected = False
        self.auth_expired = False
        self.has_search = False
        self.has_client = False
        self.playlist_id = ""
        self.playlist_name = "On Air"
        self.playlist_url = ""
        self.match = None
        self.error = None
        self.playlist_error = None
        self.saved_calls = []
        self.exchanged = []
        self.sync_calls = 0

    def status(self):
        return {
            "connected": self.connected,
            "auth_expired": self.auth_expired,
            "has_search": self.has_search,
            "has_client": self.has_client,
            "playlist_id": self.playlist_id,
            "playlist_name": self.playlist_name,
            "playlist_url": self.playlist_url,
        }

    def save_credentials(self, client_id="", client_secret="", api_key="", playlist_name=""):
        if client_id and client_secret:
            self.has_client = True
        if api_key:
            self.has_search = True
        if playlist_name:
            self.playlist_name = playlist_name
        return self.status()

    def authorize_url(self, redirect_uri, state=""):
        return f"https://accounts.google.com/o/oauth2/v2/auth?redirect_uri={urllib.parse.quote(redirect_uri)}&state={state}"

    def exchange_code(self, code, redirect_uri):
        if self.error:
            raise self.error
        self.exchanged.append((code, redirect_uri))
        self.connected = True
        self.has_search = True
        return {"ok": True}

    def ensure_playlist(self):
        if self.playlist_error:
            raise self.playlist_error
        self.playlist_id = "PL123"
        self.playlist_url = "https://music.youtube.com/playlist?list=PL123"
        return self.playlist_id, self.playlist_url

    def find_video(self, artist, title, search=True):
        if self.error:
            raise self.error
        return self.match

    def saved_entries(self, store):
        return store.entries()

    def save_song(self, station, title, artist="", album="", store=None):
        self.saved_calls.append((station, title, artist, album))
        entry = None
        if store is not None:
            entry, _ = store.record(station, title, artist, album, playlist_status="pending")
        return {
            "ok": True,
            "status": "saved_locally",
            "entry": entry,
            "playlist_url": self.playlist_url,
            "needs_setup": not self.connected,
            "message": "Saved locally.",
        }

    def sync_pending(self, store):
        self.sync_calls += 1
        count = 0
        for item in store.pending():
            store.update(item["id"], playlist_status="added", video_id="vid123")
            count += 1
        return {"synced": count, "failed": 0, "no_match": 0, "remaining": 0, "playlist_url": self.playlist_url}


class HandlerApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store = saved.SavedSongs(Path(self.tmp.name) / "saved.jsonl")
        self.yt = FakeYouTube()

        self.pro = FakeStreamer(PRO, "BeatBaton", "WiiM_Pro")
        self.mini = FakeStreamer(MINI, "old funk", "Muzo_Mini")
        self.devices = dashboard.Devices()
        self.devices.items = {PRO: self.pro, MINI: self.mini}

        self.cache = dashboard.NowPlayingCache(STATIONS[:1])
        self.cache._entries = {STATIONS[0].slot: {"info": {"artist": "Spoon", "title": "The Underdog"}, "at": time.time(), "stale": False}}
        self.cache._updated = time.time()

        for patcher in (
            mock.patch.object(dashboard, "DEVICES", self.devices),
            mock.patch.object(dashboard, "CACHE", self.cache),
            mock.patch.object(dashboard, "SAVED", self.store),
            mock.patch.object(dashboard, "YOUTUBE", self.yt),
            mock.patch.object(wiim, "read_config", lambda path: {}),
            mock.patch.object(wiim, "probe_known", lambda ips, **kw: [self.mini]),
            mock.patch.object(wiim, "gather_group", lambda leader, others: []),
            mock.patch.object(dashboard, "PLAYING_WAIT", 0.2),      # 8 seconds in the house
            mock.patch.object(dashboard, "PLAYING_POLL", 0.01),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)

    def _request(self, method, path, payload=None, host="localhost:8377", origin=None):
        body_bytes = b""
        headers = {"Host": host}
        if origin is not None:
            headers["Origin"] = origin
        if payload is not None:
            body_bytes = payload if isinstance(payload, bytes) else json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
            headers["Content-Length"] = str(len(body_bytes))

        handler = object.__new__(dashboard.Handler)
        handler.path = path
        handler.command = method
        handler.request_version = "HTTP/1.1"
        handler.headers = headers
        handler.rfile = io.BytesIO(body_bytes)
        handler.wfile = io.BytesIO()
        status = {}
        resp_headers = {}

        def send_response(code, message=None):
            status["code"] = code

        def send_header(key, value):
            resp_headers[key] = value

        handler.send_response = send_response
        handler.send_header = send_header
        handler.end_headers = lambda: None

        if method == "GET":
            handler.do_GET()
        elif method == "POST":
            handler.do_POST()
        else:
            raise AssertionError(f"Unsupported method {method}")

        raw = handler.wfile.getvalue().decode("utf-8")
        ctype = resp_headers.get("Content-Type", "")
        return status["code"], (json.loads(raw) if "json" in ctype else raw)

    def test_api_play_returns_409_and_api_now_exposes_switching(self):
        entered = threading.Event()
        release = threading.Event()
        self.addCleanup(release.set)

        def slow_probe(ips, **kw):
            entered.set()
            release.wait(5)
            return [self.mini]

        first = {}

        def run_first():
            first["res"] = self._request("POST", "/api/play/1")

        with mock.patch.object(wiim, "probe_known", side_effect=slow_probe):
            t = threading.Thread(target=run_first)
            t.start()
            self.assertTrue(entered.wait(2))

            now_code, now_body = self._request("GET", "/api/now")
            self.assertEqual(now_code, 200)
            self.assertEqual(now_body["switching"]["slot"], 1)
            self.assertEqual(now_body["switching"]["name"], STATIONS[0].name)
            self.assertEqual(now_body["saved_count"], 0)
            self.assertFalse(now_body["youtube"]["connected"])

            busy_code, busy_body = self._request("POST", "/api/play/2")
            self.assertEqual(busy_code, 409)
            self.assertFalse(busy_body["ok"])
            self.assertTrue(busy_body["busy"])
            self.assertEqual(busy_body["switching"]["slot"], 1)

            release.set()
            t.join(timeout=5)

        self.assertEqual(first["res"][0], 200)
        self.assertTrue(first["res"][1]["ok"])

        after_code, after_body = self._request("GET", "/api/now")
        self.assertEqual(after_code, 200)
        self.assertIsNone(after_body["switching"])

    def test_api_stop_returns_immediately_during_switch(self):
        entered = threading.Event()
        release = threading.Event()
        self.addCleanup(release.set)

        def slow_probe(ips, **kw):
            entered.set()
            release.wait(5)
            return [self.mini]

        first = {}

        def run_first():
            first["res"] = self._request("POST", "/api/play/1")

        with mock.patch.object(wiim, "probe_known", side_effect=slow_probe):
            t = threading.Thread(target=run_first)
            t.start()
            self.assertTrue(entered.wait(2))

            started = time.time()
            stop_code, stop_body = self._request("POST", "/api/stop")
            elapsed = time.time() - started
            self.assertEqual(stop_code, 200)
            self.assertEqual(stop_body, {"ok": True})
            self.assertLess(elapsed, 0.5)

            release.set()
            t.join(timeout=5)

        self.assertEqual(first["res"][0], 200)
        self.assertTrue(first["res"][1].get("cancelled"))

    def test_saved_and_share_and_oauth_endpoints(self):
        # Empty saved list
        code, body = self._request("GET", "/api/saved")
        self.assertEqual(code, 200)
        self.assertEqual(body["items"], [])
        self.assertEqual(body["pending"], 0)

        # Validation error on /api/save
        code, body = self._request("POST", "/api/save", {"station": "", "title": "Song"})
        self.assertEqual(code, 400)

        # Invalid JSON returns 400
        code, body = self._request("POST", "/api/save", b"{not json")
        self.assertEqual(code, 400)

        # Save song locally
        code, body = self._request("POST", "/api/save", {"station": "KUTX 98.9", "title": "The Underdog", "artist": "Spoon"})
        self.assertEqual(code, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(body["saved_count"], 1)

        code, body = self._request("GET", "/api/saved")
        self.assertEqual(code, 200)
        self.assertEqual(len(body["items"]), 1)
        self.assertEqual(body["pending"], 1)

        # Share before setup reports needs_setup
        code, body = self._request("POST", "/api/share", {"station": "KUTX 98.9", "title": "The Underdog", "artist": "Spoon"})
        self.assertEqual(code, 200)
        self.assertFalse(body["ok"])
        self.assertTrue(body["needs_setup"])

        # Setup page renders cleanly with no em dashes
        code, html_page = self._request("GET", "/youtube/setup")
        self.assertEqual(code, 200)
        self.assertIn("YouTube Music Setup", html_page)
        self.assertNotIn("\u2014", html_page)

        # Save OAuth credentials -> get authorize_url with state nonce
        code, body = self._request("POST", "/api/youtube/config", {
            "client_id": "cid-123",
            "client_secret": "sec-456",
            "playlist_name": "On Air",
        })
        self.assertEqual(code, 200)
        self.assertTrue(body["ok"])
        self.assertTrue(body["authorize_url"])
        parsed = urllib.parse.urlparse(body["authorize_url"])
        state = urllib.parse.parse_qs(parsed.query)["state"][0]

        # Bad state rejected
        code, bad_html = self._request("GET", "/oauth/callback?code=abc&state=wrong")
        self.assertEqual(code, 400)
        self.assertNotIn("\u2014", bad_html)

        # Valid callback connects, ensures playlist, and syncs pending song
        code, ok_html = self._request("GET", f"/oauth/callback?code=authcode&state={state}")
        self.assertEqual(code, 200)
        self.assertIn("Connected to YouTube Music", ok_html)
        self.assertNotIn("\u2014", ok_html)
        self.assertEqual(self.yt.sync_calls, 1)
        self.assertEqual(len(self.store.pending()), 0)

        # Reusing the same state fails (single-use)
        code, _ = self._request("GET", f"/oauth/callback?code=authcode&state={state}")
        self.assertEqual(code, 400)

        # Share with uncertain match
        self.yt.match = {"video_id": "v1", "title": "Cover", "channel": "Random", "url": "https://youtu.be/v1", "music_url": "https://music.youtube.com/watch?v=v1", "confident": False, "score": 0.2}
        code, body = self._request("POST", "/api/share", {"station": "KUTX 98.9", "title": "The Underdog", "artist": "Spoon"})
        self.assertEqual(code, 200)
        self.assertFalse(body["ok"])
        self.assertTrue(body["uncertain"])

        # Share with confident match
        self.yt.match = {"video_id": "v2", "title": "The Underdog", "channel": "Spoon - Topic", "url": "https://youtu.be/v2", "music_url": "https://music.youtube.com/watch?v=v2", "confident": True, "score": 0.95}
        code, body = self._request("POST", "/api/share", {"station": "KUTX 98.9", "title": "The Underdog", "artist": "Spoon"})
        self.assertEqual(code, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(body["link"], "https://youtu.be/v2")
        self.assertIn("https://youtu.be/v2", body["message"])
        self.assertNotIn("\u2014", body["message"])

        # Manual sync endpoint
        code, body = self._request("POST", "/api/saved/sync")
        self.assertEqual(code, 200)
        self.assertTrue(body["ok"])
        self.assertIn("remaining", body)

    def test_oauth_redirect_uri_rejects_host_header_injection(self):
        self.yt.has_client = True
        for bad_host in (
            "localhost:8377@evil.com",
            "localhost:8377/evil",
            "onair.local",
            "localhost:9999",
            "127.0.0.1:9999",
            "evil.example.com",
            "",
        ):
            code, body = self._request(
                "POST",
                "/api/youtube/config",
                {"client_id": "cid", "client_secret": "sec", "playlist_name": "On Air"},
                host=bad_host,
            )
            self.assertEqual(code, 200, f"failed for host={bad_host!r}")
            parsed = urllib.parse.urlparse(body["authorize_url"])
            redir = urllib.parse.parse_qs(parsed.query)["redirect_uri"][0]
            self.assertEqual(redir, f"http://localhost:{dashboard.PORT}/oauth/callback", f"host={bad_host!r}")

        for good_host, expected in (
            ("localhost:8377", "http://localhost:8377/oauth/callback"),
            ("127.0.0.1:8377", "http://127.0.0.1:8377/oauth/callback"),
            ("localhost", "http://localhost/oauth/callback"),
            ("localhost:80", "http://localhost:80/oauth/callback"),
            ("LOCALHOST:8377", "http://localhost:8377/oauth/callback"),
        ):
            code, body = self._request(
                "POST",
                "/api/youtube/config",
                {"client_id": "cid", "client_secret": "sec", "playlist_name": "On Air"},
                host=good_host,
            )
            self.assertEqual(code, 200, f"failed for host={good_host!r}")
            parsed = urllib.parse.urlparse(body["authorize_url"])
            redir = urllib.parse.parse_qs(parsed.query)["redirect_uri"][0]
            self.assertEqual(redir, expected, f"host={good_host!r}")

    def test_api_play_handles_leader_status_value_error(self):
        with mock.patch.object(self.pro, "status", side_effect=ValueError("invalid json")):
            code, body = self._request("POST", "/api/play/1")
        self.assertEqual(code, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(self.pro.played_slots, [1])

    def test_api_save_and_sync_when_store_is_none(self):
        with mock.patch.object(dashboard, "SAVED", None):
            # Disconnected + no store -> 503
            code, body = self._request("POST", "/api/save", {"station": "KUTX 98.9", "title": "Song"})
            self.assertEqual(code, 503)
            self.assertFalse(body["ok"])

            # Connected + no store -> sync returns remaining key (not pending)
            self.yt.connected = True
            code, body = self._request("POST", "/api/saved/sync")
            self.assertEqual(code, 200)
            self.assertTrue(body["ok"])
            self.assertEqual(body["remaining"], 0)
            self.assertNotIn("pending", body)

    def test_oauth_callback_consumes_state_on_error_and_handles_partial_success(self):
        # Issue state token
        code, body = self._request("POST", "/api/youtube/config", {
            "client_id": "cid-123",
            "client_secret": "sec-456",
            "playlist_name": "On Air",
        })
        self.assertEqual(code, 200)
        state1 = urllib.parse.parse_qs(urllib.parse.urlparse(body["authorize_url"]).query)["state"][0]

        # Error callback still consumes state1
        code, err_html = self._request("GET", f"/oauth/callback?error=access_denied&state={state1}")
        self.assertEqual(code, 400)
        self.assertIn("access_denied", err_html)
        self.assertNotIn("\u2014", err_html)
        # Reusing state1 with a code now fails because it was consumed
        code, _ = self._request("GET", f"/oauth/callback?code=abc&state={state1}")
        self.assertEqual(code, 400)

        # Issue a fresh state token and simulate ensure_playlist failing after exchange_code succeeds
        code, body = self._request("POST", "/api/youtube/config", {
            "client_id": "cid-123",
            "client_secret": "sec-456",
            "playlist_name": "On Air",
        })
        state2 = urllib.parse.parse_qs(urllib.parse.urlparse(body["authorize_url"]).query)["state"][0]
        self.yt.playlist_error = youtube.YouTubeError("quota exceeded", code="quota_exceeded")

        code, partial_html = self._request("GET", f"/oauth/callback?code=goodcode&state={state2}")
        self.assertEqual(code, 200)
        self.assertIn("Connected to YouTube Music, but playlist setup hit an error", partial_html)
        self.assertIn("quota exceeded", partial_html)
        self.assertIn("Your next Save will retry automatically", partial_html)
        self.assertNotIn("Sign-in failed", partial_html)
        self.assertNotIn("\u2014", partial_html)

    def test_youtube_setup_ux_and_safe_urls(self):
        # Non-local host shows localhost instruction banner
        code, remote_html = self._request("GET", "/youtube/setup", host="onair.local")
        self.assertEqual(code, 200)
        self.assertIn(f"Open http://localhost:{dashboard.PORT}/youtube/setup on the Mac running On Air", remote_html)
        self.assertNotIn("\u2014", remote_html)

        # auth_expired shows warning banner
        self.yt.auth_expired = True
        code, exp_html = self._request("GET", "/youtube/setup", host="localhost:8377")
        self.assertEqual(code, 200)
        self.assertIn("Your YouTube sign-in expired. Click below to reconnect.", exp_html)
        self.assertNotIn("\u2014", exp_html)

        # Connected with unsafe playlist_url strips href, and pending songs renders #sync-msg
        self.yt.auth_expired = False
        self.yt.connected = True
        self.yt.playlist_url = "javascript:alert(1)"
        self.store.record("KUTX 98.9", "The Underdog", "Spoon", playlist_status="pending")
        code, conn_html = self._request("GET", "/youtube/setup", host="localhost:8377")
        self.assertEqual(code, 200)
        self.assertNotIn("javascript:alert(1)", conn_html)
        self.assertIn('id="sync-msg"', conn_html)
        self.assertIn('id="pendingCount"', conn_html)
        self.assertNotIn("\u2014", conn_html)

    def test_cross_origin_post_is_rejected_and_same_origin_allowed(self):
        code, body = self._request("POST", "/api/stop", host="onair.local", origin="https://evil.example")
        self.assertEqual(code, 403)
        self.assertFalse(body["ok"])

        code, body = self._request("POST", "/api/stop", host="onair.local", origin="null")
        self.assertEqual(code, 403)

        code, body = self._request("POST", "/api/stop", host="onair.local", origin="http://onair.local")
        self.assertEqual(code, 200)
        self.assertTrue(body["ok"])

        code, body = self._request("POST", "/api/stop", host="onair.local:80", origin="http://onair.local")
        self.assertEqual(code, 200)

    def test_the_pages_google_sends_you_back_to_lead_to_saved_songs(self):
        code, failed = self._request("GET", "/oauth/callback?error=access_denied")
        self.assertEqual(code, 400)
        self.assertIn('href="/youtube/setup">Try again</a>', failed)
        self.assertIn('href="/#/saved">Back to On Air</a>', failed)
        done = dashboard._render_oauth_result(True, "Connected to YouTube Music", "Connected.")
        self.assertIn('href="/#/saved">Back to On Air</a>', done)
        self.assertNotIn("/youtube/setup", done)

    def test_oauth_callback_rejects_unverified_error_spoofing(self):
        code, err_html = self._request("GET", "/oauth/callback?error=Phishing+message+call+now")
        self.assertEqual(code, 400)
        self.assertNotIn("Phishing message", err_html)
        self.assertIn("state token was missing or expired", err_html)

    def test_a_page_with_the_old_lineup_does_not_start_another_station(self):
        code, body = self._request("POST", "/api/play/2", {"name": "KCRW Eclectic24"})
        self.assertEqual((code, body["ok"]), (409, False))
        self.assertNotIn("busy", body)
        self.assertEqual((self.pro.played_slots, self.pro.played_urls), ([], []))
        code, body = self._request("POST", "/api/play/2", {"name": STATIONS[1].name})
        self.assertEqual((code, body["ok"]), (200, True))

    def test_extra_station_play_and_history_endpoints(self):
        extra = next(s for s in STATIONS if not s.is_preset)
        code, body = self._request("POST", f"/api/play/{extra.slot}")
        self.assertEqual(code, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(self.pro.played_slots, [])
        self.assertEqual(self.pro.played_urls, [(extra.url, extra.name, extra.logo)])

        code, hbody = self._request("GET", f"/api/history/{extra.slot}")
        self.assertEqual(code, 200)
        self.assertEqual(hbody["slot"], extra.slot)
        self.assertEqual(hbody["name"], extra.name)


class DirectPlayTests(unittest.TestCase):
    """Offline tests for S4 direct URL playback on non-preset stations."""

    def test_play_url_sends_set_av_transport_uri_and_play_soap(self):
        dev = wiim.WiiM("10.0.0.1", "BeatBaton")
        calls = []

        def fake_soap(path, service, action, args="", timeout=10):
            calls.append((path, service, action, args))
            return ""

        with mock.patch.object(dev, "_soap", side_effect=fake_soap):
            dev.play_url("https://example.org/stream?a=1&b=2", title="Dave & Co <FM>", art="https://example.org/logo.png")

        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[0][:3], ("/upnp/control/rendertransport1", wiim.AVTRANSPORT, "SetAVTransportURI"))
        self.assertIn("<CurrentURI>https://example.org/stream?a=1&amp;b=2</CurrentURI>", calls[0][3])
        self.assertIn("Dave &amp;amp; Co &amp;lt;FM&amp;gt;", calls[0][3])
        self.assertIn("https://example.org/logo.png", calls[0][3])
        self.assertEqual(calls[1], ("/upnp/control/rendertransport1", wiim.AVTRANSPORT, "Play",
                                    "<InstanceID>0</InstanceID><Speed>1</Speed>"))

    def test_soap_fault_or_offline_leader_fails_loudly_on_play_url(self):
        dev = wiim.WiiM("10.0.0.1", "BeatBaton")
        fault = "<s:Envelope><s:Body><s:Fault><faultstring>UPnPError</faultstring></s:Fault></s:Body></s:Envelope>"

        class FakeResp:
            def read(self):
                return fault.encode()
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        with mock.patch.object(wiim.urllib.request, "urlopen", return_value=FakeResp()):
            with self.assertRaises(wiim.WiiMError):
                dev.play_url("https://example.org/stream", title="Dave FM")

        # Ordinary text like ":Faulty" inside a normal SOAP response must not be mistaken for a SOAP Fault.
        normal = "<s:Envelope><s:Body><u:GetPositionInfoResponse><TrackMetaData>Track:Faulty</TrackMetaData></u:GetPositionInfoResponse></s:Body></s:Envelope>"

        class NormalResp(FakeResp):
            def read(self):
                return normal.encode()

        with mock.patch.object(wiim.urllib.request, "urlopen", return_value=NormalResp()):
            self.assertEqual(dev._soap("/upnp/control/rendertransport1", wiim.AVTRANSPORT, "GetPositionInfo"), normal)

        extra = next(s for s in STATIONS if not s.is_preset)
        pro = FakeStreamer(PRO, "BeatBaton", "WiiM_Pro")
        pro.on = False
        devices = dashboard.Devices()
        devices.items = {PRO: pro}
        with mock.patch.object(wiim, "read_config", lambda path: {}):
            with self.assertRaises(wiim.WiiMError):
                devices.switch_to(extra.slot)
        self.assertIsNone(devices.switching)

    def test_switch_to_extra_station_uses_play_url_and_supports_noop_and_stop(self):
        extra = next(s for s in STATIONS if not s.is_preset)
        pro = FakeStreamer(PRO, "BeatBaton", "WiiM_Pro")
        mini = FakeStreamer(MINI, "old funk", "Muzo_Mini")
        devices = dashboard.Devices()
        devices.items = {PRO: pro, MINI: mini}

        def fake_probe(ips, **kw):
            wanted = set(ips)
            return [d for d in (pro, mini) if d.ip in wanted and d.on]

        def fake_gather(leader, others):
            for d in others:
                if d.ip != leader.ip and d.following != leader.ip:
                    d.follow(leader.ip)
            return []

        with mock.patch.object(wiim, "read_config", lambda path: {}), \
                mock.patch.object(wiim, "probe_known", side_effect=fake_probe), \
                mock.patch.object(wiim, "gather_group", side_effect=fake_gather), \
                mock.patch.object(dashboard, "PLAYING_WAIT", 0.4), \
                mock.patch.object(dashboard, "PLAYING_POLL", 0.01):
            res = devices.switch_to(extra.slot)
            self.assertEqual(res, {"ok": True, "noop": False, "warnings": []})
            self.assertEqual(pro.played_slots, [])
            self.assertEqual(pro.played_urls, [(extra.url, extra.name, extra.logo)])
            self.assertEqual(mini.following, PRO)

            # Tapping Play again skips restarting the direct stream when everyone is synced.
            noop = devices.switch_to(extra.slot)
            self.assertTrue(noop["noop"])
            self.assertEqual(len(pro.played_urls), 1)

            # Leader state reports the extra station's slot by matching current_uri().
            rows = devices.states()
            leader_row = next(r for r in rows if r["leader"])
            self.assertEqual(leader_row["slot"], extra.slot)

            # play_everywhere also uses play_url for extra stations.
            problems = devices.play_everywhere(extra.slot)
            self.assertEqual(problems, [])
            self.assertEqual(len(pro.played_urls), 2)


if __name__ == "__main__":
    unittest.main()
