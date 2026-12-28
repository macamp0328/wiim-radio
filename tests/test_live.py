"""Offline tests for onair/live.py used without the dashboard: each round starts afresh and keeps
its state in a plain store, the way the hosted poller will.
Run from the project folder:  python3 -m unittest tests.test_live
"""
import json
import os
import sys
import tempfile
import time
import unittest
from datetime import datetime
from unittest import mock
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import history, live, nowplaying, schedule   # noqa: E402
from onair.stations import STATIONS       # noqa: E402
from lineup import named                        # noqa: E402


KEXP = named("KEXP")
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
        return (live.station_row(KEXP, self.store.get("entry"), live.on_and_next(guide, KEXP, at), at),
                live.health_row(KEXP, self.store.get("entry"), self.store.get("health")))

    def test_a_look_is_tried_twice_before_it_counts_as_failed(self):
        with mock.patch.object(nowplaying, "now_playing", side_effect=[DOWN, {"title": "Puppet"}]):
            self.assertEqual(live.ask(KEXP), {"title": "Puppet"})
        with mock.patch.object(nowplaying, "now_playing", side_effect=[DOWN, DOWN]) as asked:
            with self.assertRaises(OSError):
                live.ask(KEXP)
        self.assertEqual(asked.call_count, 2)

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
        row = live.station_row(KEXP, None, {}, NOW)
        self.assertEqual((row["slot"], row["stale"], row["url"]), (KEXP.slot, False, KEXP.url))
        # one that has only been passed up, as a slowed site's page is just after a restart, is waiting still
        passed = nowplaying.guest.NotYet("spinitron.com", "KXLU")
        entry = live.settle(None, NOW, {}, {}, passed)
        self.assertEqual(live.health_row(KEXP, entry, live.settle_health(None, NOW, error=passed))["state"], "waiting")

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


WWOZ = named("WWOZ")                      # its feed gives a start and a length
WNCU = named("WNCU")                     # its feed gives neither
EASTERN = ZoneInfo("America/New_York")
# #151: a song begun at 2:54 AM Eastern and 6:33 long, still named at 7:06 AM with "Overnight Music" on.
BEGAN = datetime(2026, 12, 22, 2, 54, tzinfo=EASTERN).timestamp()
SEEN_AT = datetime(2026, 12, 22, 7, 6, tzinfo=EASTERN).timestamp()
SONG = {"title": "Blue Monk", "artist": "Thelonious Monk", "album": "Trio", "art": "https://example.com/a.jpg",
        "started": BEGAN, "duration": 393}
OVERNIGHT = {"on_now": {"start": SEEN_AT - 3600, "end": SEEN_AT + 3600, "title": "Overnight Music"}}


class SongOverTests(unittest.TestCase):
    def row(self, at, info=SONG, on=OVERNIGHT, st=WWOZ, entry=None):
        return live.station_row(st, entry or live.settle(None, at, dict(info), dict(info)), dict(on), at)

    def test_a_song_long_over_gives_way_to_the_programme(self):
        row = self.row(SEEN_AT)
        self.assertEqual((row["title"], row["kind"], row["on_now"]["title"]),
                         ("Overnight Music", nowplaying.PROGRAMME, "Overnight Music"))
        self.assertFalse({"artist", "album", "art", "started", "duration", "note", "show"} & set(row))

    def test_it_stays_only_half_a_minute_past_its_end(self):
        end = BEGAN + SONG["duration"]
        self.assertEqual(self.row(end + live.SONG_GRACE)["title"], "Blue Monk")
        self.assertEqual(self.row(end + live.SONG_GRACE + 1)["title"], "Overnight Music")
        # within a minute on screen, with a page's 30 seconds between looks
        self.assertLessEqual(live.SONG_GRACE + 30, 60)

    def test_with_no_show_on_it_says_nothing_is_reported(self):
        row = self.row(SEEN_AT, on={})
        self.assertEqual(row["note"], nowplaying.NOTHING)
        self.assertFalse({"title", "artist", "started", "kind"} & set(row))

    def test_the_length_is_the_songs_own_and_a_typical_one_where_there_is_none(self):
        for info, length in (({"started": NOW, "duration": 180}, 180), ({"started": NOW, "duration": 2400}, 2400),
                             ({"started": NOW}, live.TYPICAL_LENGTH)):
            said = {"title": "T", "artist": "A", **info}
            edge = NOW + length + live.SONG_GRACE
            self.assertEqual(self.row(edge, said, st=KEXP)["title"], "T")
            self.assertEqual(self.row(edge + 1, said, st=KEXP)["title"], "Overnight Music")

    def test_with_no_start_it_is_counted_from_when_it_was_first_heard(self):
        said = {"title": "T", "artist": "A"}
        edge = NOW + live.TYPICAL_LENGTH + live.SONG_GRACE
        entry = live.settle(None, NOW, dict(said), dict(said))
        entry = live.settle(entry, edge + 1, dict(said), dict(said))
        self.assertEqual(entry["since"], NOW)
        self.assertEqual(self.row(edge, st=WNCU, entry=entry)["title"], "T")
        self.assertEqual(self.row(edge + 1, st=WNCU, entry=entry)["title"], "Overnight Music")
        # a feed that fails for a moment does not start the count again
        failed = live.settle(entry, edge + 2, {}, {}, DOWN)
        self.assertEqual((failed["since"], failed["stale"]), (NOW, True))
        # nor does an empty answer, or an outage long enough to lose the card
        gone = live.settle(entry, edge + 3, {"note": nowplaying.NOTHING}, {"note": nowplaying.NOTHING})
        down = live.settle(gone, edge + 3 + live.STALE_AFTER, {}, {}, DOWN)
        self.assertEqual(down["info"], {"note": "Feed unavailable"})
        back = live.settle(json.loads(json.dumps(down)), edge + 500, dict(said), dict(said))
        self.assertEqual(back["since"], NOW)
        self.assertEqual(self.row(edge + 500, st=WNCU, entry=back)["title"], "Overnight Music")
        # the next song is on the card at once
        entry = live.settle(failed, edge + 60, {"title": "Next"}, {"title": "Next"})
        self.assertEqual((entry["since"], self.row(edge + 60, st=WNCU, entry=entry)["title"]), (edge + 60, "Next"))

    def test_programmes_and_notes_are_left_alone(self):
        talk = {"title": "Morning Edition", "kind": nowplaying.PROGRAMME, "started": BEGAN}
        self.assertEqual(self.row(SEEN_AT, talk)["title"], "Morning Edition")
        self.assertEqual(self.row(SEEN_AT, {"note": "Air break"})["note"], "Air break")

    def test_the_song_keeps_its_place_in_the_log_and_is_logged_once(self):
        with tempfile.TemporaryDirectory() as folder:
            log = history.History(folder, STATIONS)
            cache = live.NowPlayingCache([WWOZ], history=log)
            answers = [SONG, SONG, {"note": nowplaying.NOTHING}, SONG]      # gone, and back again
            with mock.patch.object(nowplaying, "now_playing", side_effect=[dict(a) for a in answers]), \
                    mock.patch.object(live.time, "time", return_value=SEEN_AT):
                for _ in answers:
                    cache.refresh()
                row = cache.snapshot()["stations"][0]
        self.assertEqual(row["note"], nowplaying.NOTHING)                   # no guide here
        self.assertEqual([e["title"] for e in log.recent(WWOZ.name)], ["Blue Monk"])


class BadgeTests(unittest.TestCase):
    def test_a_stations_row_carries_the_badges_its_log_earns(self):
        carols = [{"title": f"Silent Night {n}", "artist": "Somebody", "started": SEEN_AT - 200 * n, "duration": 200}
                  for n in range(6)]
        with tempfile.TemporaryDirectory() as folder:
            cache = live.NowPlayingCache([WWOZ], history=history.History(folder, STATIONS))
            answers = list(reversed(carols))
            with mock.patch.object(nowplaying, "now_playing", side_effect=[dict(a) for a in answers]), \
                    mock.patch.object(live.time, "time", return_value=SEEN_AT):
                for _ in answers:
                    cache.refresh()
                row = cache.snapshot()["stations"][0]
        self.assertEqual([(b["id"], b["reason"]) for b in row["badges"]],
                         [("christmas", "6 of the last 6 songs were Christmas music")])

    def test_no_log_no_badges_and_a_row_always_has_the_list(self):
        with mock.patch.object(nowplaying, "now_playing", return_value={"title": "Blue Monk"}):
            cache = live.NowPlayingCache([WWOZ])
            cache.refresh()
            self.assertEqual(cache.snapshot()["stations"][0]["badges"], [])
        self.assertEqual(live.station_row(KEXP, None, {}, NOW)["badges"], [])

    def test_the_christmas_song_on_the_card_wears_the_tree_until_it_is_over(self):
        song = {"title": "Silent Night", "started": SEEN_AT, "duration": 200}    # SEEN_AT is in season
        entry = live.settle(None, SEEN_AT, song, song)
        for at, up in ((SEEN_AT, True), (SEEN_AT + 200 + live.SONG_GRACE + 1, False)):
            with mock.patch.object(live.time, "time", return_value=at):
                row = live.station_row(KEXP, entry, {}, at)
            self.assertEqual(bool(row["badges"]), up, at)
        failed = live.settle(entry, SEEN_AT + 30, {}, {}, OSError("no"))       # a stale card
        self.assertEqual(live.station_row(KEXP, failed, {}, SEEN_AT + 30)["badges"], [])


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

    def test_about_is_in_the_guide_and_never_in_api_now(self):
        """Every open page asks for /api/now every 30 seconds, so `about` stays out of it."""
        def fetch(st, at):
            return [{"start": at - 600, "end": at + 600, "title": "On", "about": "Said of this one."},
                    {"start": at + 600, "end": at + 1200, "title": "Next", "about": "Said of the next."}]

        with mock.patch.dict(schedule.GUIDES, {KEXP.trait("guide"): schedule.Reader(fetch, "Words")}):
            guide = schedule.Guide([KEXP])
            guide.refresh()
            with mock.patch.object(nowplaying, "now_playing", return_value={"title": "Puppet"}):
                cache = live.NowPlayingCache([KEXP], guide=guide)
                cache.refresh()
                row = cache.snapshot()["stations"][0]                # what the Mac sends
            stored = live.on_and_next(guide, KEXP, time.time())      # what the hosted poller writes
            grid = live.guide_payload(guide)["stations"][0]["shows"]
        self.assertEqual((row["on_now"]["title"], row["up_next"]["title"]), ("On", "Next"))
        for answer in (row, stored):
            self.assertNotIn("about", answer["on_now"])
            self.assertNotIn("about", answer["up_next"])
            self.assertNotIn("Said of", json.dumps(answer))
        self.assertEqual([show["about"] for show in grid], ["Said of this one.", "Said of the next."])

    def test_payload_and_feed_rows_from_any_guide(self):
        guide = schedule.Guide(STATIONS)
        payload = live.guide_payload(guide)
        self.assertEqual(set(payload), {"now", "ready", "stations"})
        self.assertEqual([row["slot"] for row in payload["stations"]], [st.slot for st in STATIONS])
        rows = live.feed_rows(STATIONS, [live.health_row(st, None, None) for st in STATIONS], guide.health())
        self.assertEqual({row["state"] for row in rows}, {"waiting"})
        self.assertTrue(all({"source", "scraped", "notes", "preset", "guide", "picking"} <= set(row) for row in rows))

    def test_who_picks_goes_by_the_show_on_air_and_survives_a_guide_that_fails(self):
        def fails(st, at):
            raise ValueError("no guide")
        at = 1798113600                                     # 24 Dec 2026
        kexp, susan = named("KEXP"), named("KUTX")
        self.assertEqual(live.picking_now(kexp, fails, at), "person")
        self.assertEqual(live.picking_now(susan, fails, at), "unknown")
        self.assertEqual(live.picking_now(susan, lambda st, t: {"title": "Susan Castle"}, at), "person")

if __name__ == "__main__":
    unittest.main()
