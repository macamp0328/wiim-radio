"""Offline tests for onair/live.py used without the dashboard: each round starts afresh and keeps
its state in a plain store, the way the hosted poller will.
Run from the project folder:  python3 -m unittest tests.test_live
"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import live, nowplaying, schedule       # noqa: E402
from onair.stations import BY_SLOT, STATIONS       # noqa: E402

KEXP = BY_SLOT[2]
NOW = 1797800000.0
DOWN = OSError("timed out")


class Store:
    """A database in miniature: only text goes in and out, so nothing can be shared by accident."""

    def __init__(self):
        self.items = {}

    def get(self, key):
        return json.loads(self.items[key]) if key in self.items else None

    def put(self, key, value):
        self.items[key] = json.dumps(value)


class RoundTests(unittest.TestCase):
    def setUp(self):
        self.store = Store()

    def look(self, at, answer=None, error=None, guide=None):
        """One look at KEXP by a poller that remembers nothing itself."""
        heard = answer or {}
        info = live.with_guide_show(guide, KEXP, heard, at) if error is None else {}
        self.store.put("entry", live.settle(self.store.get("entry"), at, info, heard, error))
        self.store.put("health", live.settle_health(self.store.get("health"), at, heard, error))
        return (live.station_row(KEXP, self.store.get("entry"), live.on_and_next(guide, KEXP, at)),
                live.health_row(KEXP, self.store.get("entry"), self.store.get("health")))

    def test_ok_then_stale_then_failing_then_ok(self):
        row, health = self.look(NOW, {"artist": "SAULT", "title": "Puppet"})
        self.assertEqual((row["title"], row["stale"], health["state"], health["said"]), ("Puppet", False, "ok", "SAULT / Puppet"))

        row, health = self.look(NOW + 60, error=DOWN)
        self.assertEqual((row["title"], row["stale"]), ("Puppet", True))
        self.assertEqual((health["state"], health["good"], health["failing_since"], health["error"]),
                         ("stale", NOW, NOW + 60, "OSError: timed out"))

        row, health = self.look(NOW + live.STALE_AFTER, error=DOWN)
        self.assertEqual((row["note"], row["stale"]), ("Feed unavailable", False))
        self.assertNotIn("title", row)
        self.assertEqual((health["state"], health["said"], health["failing_since"]), ("failing", "", NOW + 60))

        row, health = self.look(NOW + 400, {"note": nowplaying.NOTHING})
        self.assertEqual((health["state"], health["good"], health["heard"], health["error"]), ("ok", NOW + 400, NOW, ""))

    def test_a_station_never_asked_is_waiting(self):
        self.assertEqual(live.health_row(KEXP, None, None),
                         {"slot": KEXP.slot, "name": KEXP.name, "state": "waiting", "said": ""})
        row = live.station_row(KEXP, None, {})
        self.assertEqual((row["slot"], row["stale"], row["url"]), (KEXP.slot, False, KEXP.url))

    def test_settling_changes_nothing_it_was_handed(self):
        entry = live.settle(None, NOW, {"title": "A"}, {"title": "A"})
        health = live.settle_health(None, NOW, {"title": "A"})
        before = json.dumps([entry, health])
        live.settle(entry, NOW + 1, {}, {}, DOWN)
        live.settle_health(health, NOW + 1, error=DOWN)
        self.assertEqual(json.dumps([entry, health]), before)

    def test_the_guide_from_the_store_names_the_show(self):
        kept = {"shows": [{"start": NOW - 60, "end": NOW + 60, "title": "The Roadhouse", "host": "Greg Vandy"},
                          {"start": NOW + 60, "end": NOW + 120, "title": "Swingin' Doors"}],
                "tried": NOW - 100, "good": NOW - 100, "error": ""}
        guide = schedule.Guide(STATIONS, clock=lambda: NOW)
        guide.put_back(KEXP, json.loads(json.dumps(kept)))
        self.assertEqual(guide.held(KEXP), kept)
        row, _ = self.look(NOW, {"artist": "A", "title": "T"}, guide=guide)
        self.assertEqual((row["show"], row["on_now"]["title"], row["up_next"]["title"]),
                         ("The Roadhouse with Greg Vandy", "The Roadhouse", "Swingin' Doors"))


class GuideStoreTests(unittest.TestCase):
    def test_a_guide_put_back_reads_only_what_is_due(self):
        guide = schedule.Guide([KEXP], clock=lambda: NOW)
        self.assertEqual(guide.held(KEXP), {"shows": [], "tried": None, "good": None, "error": ""})
        self.assertFalse(guide.ready)
        self.assertTrue(guide._due(KEXP, NOW))
        guide.put_back(KEXP, {"shows": [], "tried": NOW - 5, "good": NOW - 5, "error": ""})
        self.assertTrue(guide.ready)
        self.assertFalse(guide._due(KEXP, NOW))
        guide.put_back(KEXP, {"shows": [], "tried": NOW - schedule.RETRY_SECONDS, "good": None, "error": "down"})
        self.assertTrue(guide._due(KEXP, NOW))
        self.assertEqual(guide.health()[0]["state"], "failing")

    def test_payload_and_feed_rows_from_any_guide(self):
        guide = schedule.Guide(STATIONS)
        payload = live.guide_payload(guide)
        self.assertEqual(set(payload), {"now", "ready", "stations"})
        self.assertEqual([row["slot"] for row in payload["stations"]], [st.slot for st in STATIONS])
        rows = live.feed_rows(STATIONS, [live.health_row(st, None, None) for st in STATIONS], guide.health())
        self.assertEqual({row["state"] for row in rows}, {"waiting"})
        self.assertTrue(all({"source", "scraped", "notes", "preset", "guide"} <= set(row) for row in rows))


if __name__ == "__main__":
    unittest.main()
