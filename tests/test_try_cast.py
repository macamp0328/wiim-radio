"""tools/try_cast.py: what it serves, what it refuses, and how it reads a run. No TV and no internet."""
import http.client
import json
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from onair.stations import STATIONS
from tools import try_cast


def beat(at, time, station="KEXP", **more):
    said = {"from": "tv", "event": "beat", "station": station, "player": "own", "time": time, "senders": 0, "fps": 60}
    return {"at": at, "kind": "log", "said": {**said, **more}}


class Serving(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.log = try_cast.Log(Path(folder.name) / "run.jsonl")
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), try_cast.handler(self.log, "ABCD1234"))
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        patch = mock.patch("builtins.print")
        patch.start()
        self.addCleanup(patch.stop)

    def ask(self, method, path, body=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        self.addCleanup(conn.close)
        conn.request(method, path, body)
        answer = conn.getresponse()
        return answer, answer.read()

    def test_every_page_is_there_and_nothing_else(self):
        for path in try_cast.FILES:
            self.assertEqual(self.ask("GET", path)[0].status, 200, path)
        for path in ("/config.json", "/../try_cast.py", "/tools/try_cast.py", "/tv/"):
            self.assertEqual(self.ask("GET", path)[0].status, 404, path)

    def test_the_tv_page_reports_what_the_policy_would_block(self):
        self.assertIn("report-uri /csp", self.ask("GET", "/tv")[0].headers["Content-Security-Policy-Report-Only"])

    def test_a_page_gets_the_streams_made_for_pages(self):
        answer = json.loads(self.ask("GET", "/stations")[1])
        self.assertEqual(answer["app"], "ABCD1234")
        self.assertEqual([s["url"] for s in answer["stations"]], [s.page_url for s in STATIONS])

    def test_reports_are_kept_and_nonsense_is_not(self):
        self.assertEqual(self.ask("POST", "/log", '{"from": "tv", "event": "start"}')[0].status, 204)
        self.assertEqual(self.ask("POST", "/log", "nonsense")[0].status, 400)
        self.assertEqual(self.ask("POST", "/log", "")[0].status, 413)
        self.assertEqual(self.ask("POST", "/elsewhere", "{}")[0].status, 404)
        self.assertEqual([r["said"]["event"] for r in try_cast.read(self.log.path)], ["start"])

    def test_the_file_has_an_end(self):
        with mock.patch.object(try_cast, "MAX_LOG", 100):
            self.assertEqual(self.ask("POST", "/log", '{"a": "b"}')[0].status, 204)
            self.assertEqual(self.ask("POST", "/log", json.dumps({"a": "b" * 90}))[0].status, 507)


class Reading(unittest.TestCase):
    def test_sound_that_moves_on_is_well(self):
        lines = try_cast.report([beat(0, 1.0), beat(30, 31.0), beat(60, 61.0)])
        self.assertIn("ok   KEXP (own): sound moved on in 2 of 2 looks", lines)
        self.assertIn("Frames a second: 60 usually, 60 at worst", lines)

    def test_sound_that_stands_still_and_silence_are_pointed_at(self):
        lines = "\n".join(try_cast.report([beat(0, 1.0), beat(30, 1.0), beat(400, 31.0)]))
        self.assertIn("LOOK KEXP (own): sound moved on in 1 of 2 looks", lines)
        self.assertIn("GAP of 370 seconds", lines)

    def test_stops_are_counted_by_player(self):
        def said(event, player, **more):
            return {"at": 1, "kind": "log",
                    "said": {"from": "tv", "event": event, "station": "KEXP", "player": player, **more}}
        lines = try_cast.report([
            beat(0, 1.0, hand={"ahead": 8.0, "least": 7.5}), beat(30, 31.0, hand={"ahead": 8.0, "least": 5.2}),
            beat(60, 61.0, hand=None), said("waiting", "own", time=0), said("waiting", "own", time=14.2),
            said("started again", "own"), said("quiet", "joiner"), said("joined", "joiner", left=6.0)])
        self.assertIn("KEXP (own): ran dry 1, started again 1", lines)
        self.assertIn("KEXP (joiner): line went quiet 1, joined 1", lines)
        self.assertIn("KEXP: the joiner never had less than 5.2 s in hand", lines)

    def test_two_tvs_are_told_apart(self):
        lines = try_cast.report([beat(0, 1.0, tv="a"), beat(1, 9.0, tv="b"), beat(30, 31.0, tv="a"), beat(31, 9.0, tv="b")])
        self.assertEqual([line for line in lines if line.startswith(("==", "ok", "LOOK"))], [
            "== a", "ok   KEXP (own): sound moved on in 1 of 1 looks",
            "== b", "LOOK KEXP (own): sound moved on in 0 of 1 looks"])

    def test_what_the_policy_would_block_is_named_once(self):
        row = {"at": 1, "kind": "csp",
               "said": {"csp-report": {"effective-directive": "style-src-elem", "blocked-uri": "inline"}}}
        lines = try_cast.report([row, row])
        self.assertEqual(lines.count("The policy would block: style-src-elem inline"), 1)
        self.assertIn("The TV never reported", lines)


if __name__ == "__main__":
    unittest.main()
