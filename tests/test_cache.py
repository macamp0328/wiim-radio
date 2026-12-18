"""Offline tests for the dashboard's now-playing cache (dashboard.NowPlayingCache).
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import threading
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import dashboard                 # noqa: E402
from stations import STATIONS    # noqa: E402


class CacheAgeTests(unittest.TestCase):
    def setUp(self):
        self.calls = 0
        self.feed_answers = threading.Event()   # cleared = the station's site is slow to answer
        self.feed_answers.set()
        self.addCleanup(self.feed_answers.set)

        def fake(station):
            self.feed_answers.wait(5)
            self.calls += 1
            return {"artist": "Artist", "title": f"Song {self.calls}"}

        patcher = mock.patch.object(dashboard.nowplaying, "now_playing", fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.cache = dashboard.NowPlayingCache(STATIONS[:1])

    def wait_until_refreshed(self):
        deadline = time.time() + 5
        while self.cache._refreshing and time.time() < deadline:
            time.sleep(0.01)
        self.assertFalse(self.cache._refreshing, "background refresh did not finish")

    def test_first_answer_is_fresh(self):
        snap = self.cache.snapshot()
        self.assertEqual(snap["stations"][0]["title"], "Song 1")
        self.assertLess(snap["age"], 5)

    def test_recent_answer_is_served_without_refetching(self):
        self.cache.snapshot()
        self.cache.snapshot()
        self.assertEqual(self.calls, 1)

    def test_old_answer_reports_its_age_then_catches_up(self):
        # What the page sees when it comes back after being away: the old answer straight away,
        # marked with its age, and the fresh one on the next request.
        self.cache.snapshot()
        self.cache._updated -= 600
        self.feed_answers.clear()
        old = self.cache.snapshot()            # must not wait for the slow feed
        self.assertEqual(old["stations"][0]["title"], "Song 1")
        self.assertGreaterEqual(old["age"], 600)
        self.feed_answers.set()
        self.wait_until_refreshed()
        fresh = self.cache.snapshot()
        self.assertEqual(fresh["stations"][0]["title"], "Song 2")
        self.assertLess(fresh["age"], 5)


if __name__ == "__main__":
    unittest.main()
