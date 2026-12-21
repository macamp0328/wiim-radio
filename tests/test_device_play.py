"""Offline tests for L11 direct-play stream metadata in dashboard.NowPlayingCache.snapshot().
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from onair.stations import STATIONS    # noqa: E402


class DevicePlaySnapshotTests(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(
            dashboard.nowplaying,
            "now_playing",
            lambda st: {"artist": f"Artist {st.slot}", "title": f"Track {st.slot}"},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.cache = dashboard.NowPlayingCache(STATIONS)

    def test_snapshot_includes_url_and_logo_for_every_station(self):
        snap = self.cache.snapshot()
        self.assertIn("updated", snap)
        self.assertIn("age", snap)
        self.assertIn("now", snap)
        rows = snap["stations"]
        self.assertEqual(len(rows), len(STATIONS))

        for st, row in zip(STATIONS, rows):
            self.assertEqual(row["slot"], st.slot)
            self.assertEqual(row["preset"], st.is_preset)
            self.assertEqual(row["name"], st.name)
            self.assertEqual(row["city"], st.city)
            self.assertEqual(row["tag"], st.tag)
            self.assertEqual(row["quality"], st.quality)
            self.assertEqual(row["url"], st.url)
            self.assertEqual(row["logo"], st.logo)
            self.assertEqual(row["stale"], False)
            self.assertEqual(row["artist"], f"Artist {st.slot}")
            self.assertEqual(row["title"], f"Track {st.slot}")
            self.assertTrue(row["url"].startswith("https://"), f"{st.name} url is not HTTPS: {row['url']}")
            if row["logo"]:
                self.assertTrue(row["logo"].startswith("https://"), f"{st.name} logo is not HTTPS: {row['logo']}")

    def test_snapshot_keeps_url_and_logo_when_feed_fails(self):
        with mock.patch.object(dashboard.nowplaying, "now_playing", side_effect=OSError("down")):
            cache = dashboard.NowPlayingCache(STATIONS[:2])
            snap = cache.snapshot()
        for st, row in zip(STATIONS[:2], snap["stations"]):
            self.assertEqual(row["url"], st.url)
            self.assertEqual(row["logo"], st.logo)
            self.assertEqual(row["note"], "Feed unavailable")


if __name__ == "__main__":
    unittest.main()
