"""Offline tests for the listener's place on the map (onair.place) and how the dashboard uses it.
No request leaves this computer: the lookup is always a pretend one.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import json
import os
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from house import dashboard                 # noqa: E402
from onair import place                     # noqa: E402
from onair.stations import STATIONS         # noqa: E402

AUSTIN = {"lat": 30.3, "lon": -97.7, "city": "Austin"}


def answer(**changes) -> dict:
    """The shape of the service's answer, with a station city and a documentation address."""
    return {"ip": "192.0.2.7", "success": True, "type": "IPv4", "continent": "North America",
            "country": "United States", "region": "Texas", "city": "Austin",
            "latitude": 30.267153, "longitude": -97.7430608, "postal": "00000",
            "connection": {"isp": "Sample Internet"}, "timezone": {"id": "America/Chicago"}, **changes}


class ParseTests(unittest.TestCase):
    def test_a_good_answer_as_text_bytes_or_already_read(self):
        for body in (json.dumps(answer()), json.dumps(answer()).encode(), answer()):
            self.assertEqual(place.parse_place(body), AUSTIN)

    def test_coordinates_are_rounded_and_nothing_else_comes_out(self):
        found = place.parse_place(answer(latitude=-33.8688197, longitude=151.2092955, city="Sydney"))
        self.assertEqual(found, {"lat": -33.9, "lon": 151.2, "city": "Sydney"})
        self.assertNotIn("192.0.2.7", json.dumps(place.parse_place(answer())))
        self.assertEqual(place.parse_place(answer(latitude=30, longitude=-98))["lat"], 30.0)

    def test_a_refusal_a_changed_layout_or_rubbish_gives_nothing_and_never_raises(self):
        refused = [
            {"success": False, "message": "Rate limit exceeded"},
            answer(success=False),
            answer(success="true"),
            {k: v for k, v in answer().items() if k != "success"},
            {"success": True, "location": {"city": "Austin", "lat": 30.3, "lon": -97.7}},
            answer(latitude="30.267153"), answer(longitude=None), answer(latitude=True),
            answer(latitude=91), answer(longitude=-181), answer(latitude=float("nan")),
            answer(longitude=float("inf")), answer(latitude=10 ** 400),
            answer(city=""), answer(city="   "), answer(city=None), answer(city=["Austin"]), answer(city="\ud800"),
            "", "<!DOCTYPE html><title>Sign in to the Wi-Fi</title>", "[1, 2]", "null", "7", b"\xff\xfe\x00",
            "[" * 100000, None, 12, [answer()],
        ]
        for body in refused:
            self.assertEqual(place.parse_place(body), {}, repr(body)[:80])

    def test_a_city_name_is_tidied_and_kept_short(self):
        self.assertEqual(place.parse_place(answer(city="  Fort \n Worth  "))["city"], "Fort Worth")
        self.assertEqual(len(place.parse_place(answer(city="x" * 500))["city"]), place.MAX_CITY)


class FetchTests(unittest.TestCase):
    def test_sends_the_plain_request_over_https_and_checks_the_certificate(self):
        reply = io.BytesIO(json.dumps(answer()).encode())
        with mock.patch.object(place.urllib.request, "urlopen", return_value=reply) as urlopen:
            self.assertEqual(place.fetch_place(), AUSTIN)
        (request,), kwargs = urlopen.call_args
        self.assertEqual(request.full_url, place.LOOKUP_URL)
        self.assertTrue(place.LOOKUP_URL.startswith("https://"))
        self.assertEqual(request.get_method(), "GET")
        self.assertIsNone(request.data)
        self.assertEqual([name for name, _ in request.header_items()], ["User-agent"])
        self.assertEqual(kwargs, {"timeout": place.LOOKUP_TIMEOUT})      # no context: Python's checking default
        self.assertLessEqual(place.LOOKUP_TIMEOUT, 10)


class SettingTests(unittest.TestCase):
    def test_auto_off_and_a_place_by_hand(self):
        self.assertEqual(place.read_setting("auto"), ("auto", {}))
        self.assertEqual(place.read_setting("off"), ("off", {}))
        self.assertEqual(place.read_setting({"lat": 30.2672, "lon": -97.7431, "city": "Austin"}), ("fixed", AUSTIN))

    def test_anything_else_is_unknown(self):
        for value in (None, "", "Auto", "on", True, 0, [], {}, {"lat": 30.3, "lon": -97.7},
                      {"lat": "30.3", "lon": "-97.7", "city": "Austin"}):
            self.assertEqual(place.read_setting(value), ("unknown", {}), repr(value))


class ListenerTests(unittest.TestCase):
    def setUp(self):
        self.now = 1000.0
        self.value = "auto"
        self.answers = []               # what the pretend service says next, in turn
        self.asked = 0
        self.listener = place.Listener(lambda: self.value, self.fetch, clock=lambda: self.now)

    def fetch(self):
        self.asked += 1
        said = self.answers.pop(0) if self.answers else {}
        if isinstance(said, Exception):
            raise said
        return said

    def look_after(self, seconds: float) -> None:
        self.now += seconds
        self.listener.look()

    def test_nothing_is_known_or_asked_before_the_first_look(self):
        self.assertIsNone(self.listener.place())
        self.assertEqual(self.asked, 0)

    def test_asks_at_the_start_and_then_once_a_day(self):
        self.answers = [AUSTIN, {"lat": 44.9, "lon": -93.3, "city": "Minneapolis"}]
        self.listener.look()
        self.assertEqual(self.listener.place(), AUSTIN)
        for _ in range(20):
            self.look_after(place.CHECK_EVERY)
        self.look_after(place.LOOKUP_EVERY - 21 * place.CHECK_EVERY)
        self.assertEqual(self.asked, 1)
        self.look_after(place.CHECK_EVERY)
        self.assertEqual((self.asked, self.listener.place()["city"]), (2, "Minneapolis"))

    def test_a_failed_lookup_leaves_nothing_and_is_tried_again_gently(self):
        self.answers = [OSError("no network"), {}, AUSTIN]
        self.listener.look()
        self.assertIsNone(self.listener.place())
        self.look_after(place.RETRY_FIRST - 1)
        self.assertEqual(self.asked, 1)                      # not a tight loop
        self.look_after(1)
        self.assertEqual((self.asked, self.listener.place()), (2, None))
        self.look_after(place.RETRY_FIRST * 2 - 1)           # twice as long the next time
        self.assertEqual(self.asked, 2)
        self.look_after(1)
        self.assertEqual((self.asked, self.listener.place()), (3, AUSTIN))

    def test_waits_stop_growing_and_start_over_after_a_success(self):
        self.listener.look()
        for _ in range(12):
            self.look_after(place.RETRY_MOST)
        asked = self.asked
        self.look_after(place.RETRY_MOST - 1)
        self.assertEqual(self.asked, asked)
        self.answers = [AUSTIN]
        self.look_after(1)
        self.assertEqual(self.listener.place(), AUSTIN)
        self.look_after(place.LOOKUP_EVERY)                  # fails: the last good answer stands
        self.assertEqual((self.asked, self.listener.place()), (asked + 2, AUSTIN))
        self.look_after(place.RETRY_FIRST)
        self.assertEqual(self.asked, asked + 3)

    def test_off_asks_nobody(self):
        self.value = "off"
        self.listener.look()
        self.look_after(place.LOOKUP_EVERY * 3)
        self.assertEqual((self.asked, self.listener.place()), (0, None))

    def test_a_place_by_hand_asks_nobody(self):
        self.value = {"lat": 30.2672, "lon": -97.7431, "city": "Austin"}
        self.listener.look()
        self.assertEqual((self.asked, self.listener.place()), (0, AUSTIN))

    def test_an_unknown_value_counts_as_off_and_is_reported_once_without_it(self):
        self.value = {"lat": 30.2672, "lon": -97.7431, "town": "Austin"}     # a mistyped key
        with contextlib.redirect_stdout(io.StringIO()) as out:
            for _ in range(5):
                self.look_after(place.CHECK_EVERY)
        self.assertEqual((self.asked, self.listener.place()), (0, None))
        self.assertEqual(out.getvalue().count("listener_place"), 1)
        self.assertNotIn("Austin", out.getvalue())
        self.assertNotIn("30.2", out.getvalue())

    def test_a_change_of_setting_counts_at_the_next_look(self):
        self.answers = [AUSTIN]
        self.listener.look()
        self.value = "off"
        self.look_after(place.CHECK_EVERY)
        self.assertIsNone(self.listener.place())
        self.value = "auto"
        self.look_after(place.CHECK_EVERY)
        self.assertEqual((self.asked, self.listener.place()), (1, AUSTIN))

    def test_without_a_lookup_auto_stays_unknown(self):
        listener = place.Listener(lambda: "auto")            # a trial, or a test
        listener.look()
        self.assertIsNone(listener.place())

    def test_looks_on_its_own_thread_that_nothing_waits_for(self):
        asked, release = threading.Event(), threading.Event()

        def silent():
            asked.set()
            release.wait(5)                                  # a service that does not answer
            return {}

        listener = place.Listener(lambda: "auto")
        self.addCleanup(release.set)
        self.addCleanup(listener.stop)
        before = set(threading.enumerate())
        listener.start(silent, every=0.01)                   # returns while the service says nothing
        self.assertTrue(asked.wait(5))
        self.assertIsNone(listener.place())                  # and so does a request for the place
        self.assertTrue(all(t.daemon for t in set(threading.enumerate()) - before))


class DashboardTests(unittest.TestCase):
    """`/api/now` on a server of its own, with the lookup faked."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.config = Path(tmp.name) / "config.json"
        self.asked = 0

        def fetch():
            self.asked += 1
            return dict(AUSTIN)

        self.listener = place.Listener(dashboard.listener_setting, fetch)
        for target, name, new in (
                (dashboard, "CONFIG", self.config),
                (dashboard, "LISTENER", self.listener),
                (dashboard, "CACHE", dashboard.NowPlayingCache(STATIONS[:1])),
                (dashboard, "DEVICES", dashboard.Devices()),
                (dashboard, "SAVED", None),
                (dashboard, "YOUTUBE", None),
                (dashboard.nowplaying, "now_playing", lambda st: {"artist": "Artist", "title": "Song"})):
            patcher = mock.patch.object(target, name, new)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def now(self) -> dict:
        with urllib.request.urlopen(f"http://127.0.0.1:{self.server.server_address[1]}/api/now", timeout=5) as reply:
            return json.load(reply)

    def write(self, text: str) -> None:
        self.config.write_text(text, encoding="utf-8")

    def test_carries_the_place_once_it_is_known_and_a_request_never_looks(self):
        self.assertIsNone(self.now()["listener"])
        self.assertEqual(self.asked, 0)
        self.listener.look()
        self.assertEqual(self.now()["listener"], AUSTIN)
        self.assertEqual(self.asked, 1)

    def test_off_is_null_and_asks_nobody(self):
        self.write('{"listener_place": "off"}')
        self.listener.look()
        body = self.now()
        self.assertIn("listener", body)
        self.assertIsNone(body["listener"])
        self.assertEqual(self.asked, 0)

    def test_the_setting_is_read_from_config_json(self):
        self.assertEqual(dashboard.listener_setting(), "auto")          # no file yet
        self.write('{"leader": "BeatBaton"}')
        self.assertEqual(dashboard.listener_setting(), "auto")
        self.write('{"listener_place": "off"}')
        self.assertEqual(dashboard.listener_setting(), "off")
        self.write('{"listener_place": {"lat": 30.3, "lon": -97.7, "city": "Austin"}}')
        self.assertEqual(dashboard.listener_setting(), AUSTIN)

    def test_a_config_that_cannot_be_read_asks_nobody(self):
        for text in ('{"listener_place": "off",}', "[]", ""):           # a slip while editing by hand
            self.write(text)
            self.assertIsNone(dashboard.listener_setting(), repr(text))
        with contextlib.redirect_stdout(io.StringIO()):
            self.listener.look()
        self.assertEqual(self.asked, 0)

    def test_the_example_config_says_auto(self):
        example = json.loads((ROOT / "config.example.json").read_text(encoding="utf-8"))
        self.assertEqual(example["listener_place"], "auto")


class StartTests(unittest.TestCase):
    """main() with everything that would reach outside replaced: which lookup does it hand over?"""

    def run_main(self, *extra: str, config: dict | None = None) -> mock.Mock:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        Path(tmp.name, "config.json").write_text(json.dumps(config or {}), encoding="utf-8")     # so no real one is copied
        listener = mock.Mock()
        kept = ("CONFIG", "HISTORY", "SAVED_PATH", "YOUTUBE_CACHE", "REFUSALS_PATH", "BACKUPS", "SAVED", "YOUTUBE")
        patches = [mock.patch.object(dashboard, name, getattr(dashboard, name)) for name in kept]
        patches += [mock.patch.object(dashboard, name) for name in ("DEVICES", "CACHE", "GUIDE", "UPKEEP", "UPDATER")]
        patches += [mock.patch.object(dashboard, "LISTENER", listener),
                    mock.patch.object(dashboard.nowplaying, "check_tls"),
                    mock.patch.object(dashboard.guest, "kept_at"),
                    mock.patch.object(dashboard.signal, "signal"),
                    mock.patch.object(dashboard.ThreadingHTTPServer, "serve_forever", side_effect=KeyboardInterrupt),
                    mock.patch.dict(os.environ)]
        for patcher in patches:
            patcher.start()
            self.addCleanup(patcher.stop)
        os.environ.pop(dashboard.service.HOSTED, None)
        dashboard.DEVICES.items = {}
        with contextlib.redirect_stdout(io.StringIO()):
            code = dashboard.main(["--port", "0", "--host", "127.0.0.1", "--no-bonjour",
                                   "--data-dir", tmp.name, *extra])
        self.assertEqual(code, 0)
        dashboard.guest.kept_at.assert_called_once_with(Path(tmp.name).resolve() / "refusals.json")
        return listener

    def test_a_trial_is_given_no_lookup(self):
        self.run_main("--trial").start.assert_called_once_with(None)

    def test_the_real_dashboard_is_given_the_real_one(self):
        self.run_main().start.assert_called_once_with(place.fetch_place)

    def test_settings_of_the_https_that_went_still_start_it(self):
        old = {"https": True, "tls": {"cert": "/gone.crt", "key": "/gone.key"}, "trust_proxy": True}
        self.run_main(config=old).start.assert_called_once_with(place.fetch_place)


if __name__ == "__main__":
    unittest.main()
