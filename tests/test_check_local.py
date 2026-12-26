"""tools/check_local.py, and the list of local NPR stations it reads (#38). Nothing here goes out."""
import http.client
import json
import unittest
from urllib.parse import urlsplit

from hosted import check_site, listeners
from onair.stations import STATIONS
from tools import check_local


def reply(status, headers=(), body=b""):
    named = http.client.HTTPMessage()
    for name, value in headers:
        named[name] = value
    return check_site.Reply(status, named, body, 0.0)


SOUND = reply(200, [("Content-Type", "audio/mpeg")], b"\xff\xfb")


class Wrong(unittest.TestCase):
    def test_sound_over_https_is_fine(self):
        self.assertEqual(check_local.wrong_with("https://a.example/s", lambda url, **_: SOUND), "")

    def test_a_dead_address_is_named_with_its_browser(self):
        wrong = check_local.wrong_with("https://a.example/s", lambda url, **_: reply(404))
        self.assertEqual(wrong, "Chrome on Android: answered 404")

    def test_a_way_through_plain_http_is_wrong(self):
        moved = reply(302, [("Location", "http://b.example/s")])
        self.assertIn("may not play", check_local.wrong_with("https://a.example/s", lambda url, **_: moved))

    def test_one_miss_is_asked_again(self):
        answers = [reply(503), SOUND, SOUND]
        self.assertEqual(check_local.wrong_with("https://a.example/s", lambda url, **_: answers.pop(0)), "")

    def test_report_names_each_that_fails_and_counts_the_rest(self):
        said = []
        stations = [{"call": "KAAA", "city": "One", "url": "u1", "checked": "2026-12-26"},
                    {"call": "KBBB", "city": "Two", "url": "u2", "checked": "2026-12-26"}]
        failed = check_local.report(stations, {"u1": "", "u2": "answered 404"}.__getitem__, said.append)
        self.assertEqual(failed, 1)
        self.assertIn("KBBB   Two: answered 404", said[0])
        self.assertEqual(said[-1], "1 of 2 answer.")


class TheList(unittest.TestCase):
    def setUp(self):
        self.stations = json.loads(check_local.LIST.read_text(encoding="utf-8"))["stations"]

    def test_every_entry_says_what_and_where_and_when(self):
        for st in self.stations:
            with self.subTest(st.get("call")):
                for key in ("call", "name", "city", "url", "quality", "site", "source", "checked"):
                    self.assertTrue(st.get(key), key)
                self.assertEqual(urlsplit(st["url"]).scheme, "https")
                self.assertRegex(st["call"], r"^[KW][A-Z]{2,3}$")
                self.assertRegex(st["checked"], r"^\d{4}-\d\d-\d\d$")
                self.assertTrue(87.5 <= st["mhz"] <= 108)
                # the fifty states: nobody outside the USA is offered a key
                self.assertTrue(17 <= st["lat"] <= 72 and -180 <= st["lon"] <= -65)
                self.assertTrue(30 <= st["reach_km"] <= 200)

    def test_no_station_twice_and_none_from_npr(self):
        calls = [st["call"] for st in self.stations]
        self.assertEqual(sorted(calls), sorted(set(calls)))
        for st in self.stations:
            for url in (st["url"], st["source"]):
                host = urlsplit(url).hostname or ""
                self.assertFalse(host == "npr.org" or host.endswith(".npr.org"), url)

    def test_the_key_number_is_no_station_of_the_lineup(self):
        self.assertGreater(listeners.LOCAL, max(st.slot for st in STATIONS))


if __name__ == "__main__":
    unittest.main()
