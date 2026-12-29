"""Offline tests for the dashboard's now-playing cache (dashboard.NowPlayingCache).
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import io
import os
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from onair import history, live         # noqa: E402
from onair.stations import STATIONS, Station    # noqa: E402
from onair.traits import SOMETIMES, Seen     # noqa: E402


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

    def test_second_request_during_first_refresh_does_not_start_a_duplicate(self):
        self.feed_answers.clear()
        first = threading.Thread(target=self.cache.snapshot)
        first.start()
        deadline = time.time() + 2
        while not self.cache._refreshing and time.time() < deadline:
            time.sleep(0.01)
        self.assertTrue(self.cache._refreshing)
        second = self.cache.snapshot()     # must return immediately without starting a second refresh
        self.assertEqual(second["updated"], 0.0)
        self.feed_answers.set()
        first.join(timeout=5)
        self.assertEqual(self.calls, 1)


class GentleSourceTests(unittest.TestCase):
    """Stations whose source is asked once a minute at most, and those that take turns at one site."""

    def setUp(self):
        self.asked, self.go = [], threading.Event()
        self.go.set()

        def fake(st):
            if st.feed == "spinitron":
                self.go.wait(5)
            self.asked.append(st.name)
            if st.name == "Down":
                raise OSError("down")
            return {"artist": "Artist", "title": f"Song on {st.name}"}

        patcher = mock.patch.object(dashboard.nowplaying, "now_playing", fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.addCleanup(self.go.set)

    def cache(self, *stations):
        return dashboard.NowPlayingCache([Station(i, name, "City", "tag", "q", f"https://example.org/{i}", feed)
                                          for i, (name, feed) in enumerate(stations, 1)])

    def test_a_page_that_asks_often_does_not_ask_them_often(self):
        cache = self.cache(("Often", "kexp"), ("Seldom", "icy"))
        cache.refresh()
        cache.refresh()
        self.assertEqual(sorted(self.asked), ["Often", "Often", "Seldom"])
        cache._answered[2] -= live.SELDOM_SECONDS
        cache.refresh()
        self.assertEqual(self.asked.count("Seldom"), 2)
        self.assertEqual(cache.snapshot()["stations"][1]["title"], "Song on Seldom")

    def test_a_failed_look_at_one_is_not_repeated_at_once(self):
        self.cache(("Down", "icy")).refresh()
        self.assertEqual(self.asked, ["Down"])
        self.asked.clear()
        self.cache(("Down", "kexp")).refresh()
        self.assertEqual(self.asked, ["Down", "Down"])

    def test_nobody_waits_for_those_that_take_turns(self):
        self.go.clear()
        cache = self.cache(("One", "spinitron"), ("Two", "spinitron"), ("Other", "kexp"))
        rows = cache.snapshot()["stations"]
        self.assertEqual([row.get("title") for row in rows], [None, None, "Song on Other"])
        cache.refresh()                         # another round while they wait starts no second walk
        self.go.set()
        cache.wait_for_everyone(5)
        self.assertEqual([name for name in self.asked if name != "Other"], ["One", "Two"])
        self.assertEqual([row["title"] for row in cache.snapshot()["stations"]], ["Song on One", "Song on Two", "Song on Other"])


class QuietRoundTests(unittest.TestCase):
    """With no page open, on a clock that only moves when the test moves it."""

    def test_every_station_that_takes_turns_is_asked_each_minute(self):
        clock, asked = [1_800_000_000.0], {}
        fake_time = mock.Mock(time=lambda: clock[0], monotonic=lambda: clock[0], strftime=time.strftime)

        def fake(st):
            clock[0] += 11 if st.feed == "spinitron" else 1          # the wait for a turn, then the look
            asked.setdefault(st.name, []).append(clock[0])
            return {"artist": "A", "title": "T"}

        cache = dashboard.NowPlayingCache([Station(i, f"S{i}", "City", "tag", "q", f"https://example.org/{i}", "spinitron")
                                           for i in (1, 2, 3)])
        with mock.patch.object(live, "time", fake_time), mock.patch.object(dashboard.nowplaying, "now_playing", fake):
            for _ in range(100):                                      # keep_fresh, every 5 seconds
                clock[0] += 5
                cache.refresh_if_older(live.LOG_SECONDS)
                cache.wait_for_everyone(5)
        for name in ("S1", "S2", "S3"):
            gaps = [b - a for a, b in zip(asked[name], asked[name][1:])]
            self.assertGreater(len(gaps), 3, name)
            self.assertTrue(all(live.SELDOM_SECONDS <= gap < 2 * live.SELDOM_SECONDS for gap in gaps), (name, gaps))


class RestartTests(unittest.TestCase):
    """The dashboard starts again (each update is one) while a stream goes on naming an old song (#458). The log is a
    made-up one, in a folder of its own."""
    START = 1_800_000_000.0
    STREAMS = [st for st in STATIONS if st.name.split()[0] in ("WNXP", "WFMU", "WKCR", "WNCU", "WFMT")]
    WORDS = {"title": "Idioteque", "artist": "Radiohead"}

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder, self.now, self.said = folder.name, self.START, dict(self.WORDS)
        clock = mock.Mock(time=lambda: self.now, monotonic=lambda: self.now, strftime=time.strftime)

        def answer(st):
            if isinstance(self.said, Exception):
                raise self.said
            return dict(self.said)
        for patch in (mock.patch.object(live, "time", clock), mock.patch.object(dashboard.nowplaying, "now_playing", answer)):
            patch.start()
            self.addCleanup(patch.stop)

    def start(self, st):
        """A dashboard that has just started, with the log that is there."""
        log = history.History(self.folder, [st], keep_days=100_000)
        log.load()
        self.log = log
        self.dashboard = dashboard.NowPlayingCache([st], history=log)

    def card(self, st, after=0.0, said=None):
        """What the card says once the station has been asked, `after` seconds later."""
        self.now += after
        self.said = self.said if said is None else said
        self.dashboard._fetch(st)
        with self.dashboard._lock:
            return live.station_row(st, self.dashboard._entries[st.slot], {}, self.now).get("title")

    def test_these_are_the_five(self):
        self.assertEqual(len(self.STREAMS), 5)

    def test_a_line_that_stood_for_hours_does_not_win_the_card_back_after_a_start(self):
        """WKCR's stream names a new piece for one look and goes back to the line that has stood since before the start."""
        st = next(st for st in self.STREAMS if st.trait("falls_back") == "yes")
        bach = lambda title: {"title": title, "artist": "Johann Sebastian Bach"}
        old, new = bach("Mein Jesu"), bach("Prelude")
        self.start(st)
        self.assertEqual(self.card(st, 0, old), "Mein Jesu")
        self.now += 131 * 60
        self.start(st)
        self.assertEqual([self.card(st, 60, said) for said in (old, old, new, old, old)], [None, None] + ["Prelude"] * 3)
        # Another start, when the new piece is what the log ends with: the old line is still known for one, and is not
        # a new play in the log either, however long ago the new piece came.
        self.now += 25 * 60
        self.start(st)
        self.assertEqual([self.card(st, 60, said) for said in (old, old)], [None, None])
        self.assertEqual(self.card(st, 60, bach("Toccata")), "Toccata")
        self.assertEqual(self.card(st, 60, old), "Toccata")
        self.assertEqual([line["title"] for line in self.log.recent(st.name)], ["Toccata", "Prelude", "Mein Jesu"])

    def test_a_long_piece_that_an_old_line_broke_into_keeps_its_time_after_a_start(self):
        st = next(st for st in self.STREAMS if st.trait("falls_back") == "yes")
        sonata, old = ({"title": title, "artist": "Johann Sebastian Bach"} for title in ("Sonata", "Erfreut euch"))
        self.start(st)
        self.assertEqual([self.card(st, 60, said)[:6] for said in (sonata, old, sonata)], ["Sonata", "Erfreu", "Sonata"])
        self.start(st)
        self.assertEqual([self.card(st, 60, said) for said in (sonata, sonata)], ["Sonata"] * 2)
        self.assertEqual(self.dashboard._entries[st.slot]["since"], self.START + 60)

    def test_an_old_title_is_no_new_song_after_a_start(self):
        for st in self.STREAMS:
            with self.subTest(st=st.name):
                self.now, self.said = self.START + 86400 * st.slot, dict(self.WORDS)
                self.start(st)
                self.assertEqual(self.card(st), "Idioteque")
                long = (st.trait("longest_piece") or 0) * 60        # WFMT's works stay up while they are named
                self.now += long + 720
                self.start(st)
                self.assertIsNone(self.card(st))
                self.assertIsNone(self.card(st, 60))
                self.assertEqual(self.card(st, 60, {"title": "Fake Empire", "artist": "National"}), "Fake Empire")
                self.assertEqual([line["title"] for line in self.log.recent(st.name)], ["Fake Empire", "Idioteque"])

    def test_a_song_that_is_still_on_stays_for_what_is_left_of_it(self):
        for st in self.STREAMS:
            with self.subTest(st=st.name):
                self.now = self.START + 86400 * st.slot
                self.start(st)
                self.card(st)
                self.now += 180
                self.start(st)
                self.assertEqual(self.card(st), "Idioteque")
                if not st.trait("longest_piece"):
                    self.assertIsNone(self.card(st, 180))           # six minutes in all, and not five more

    def test_a_first_look_that_names_nothing_does_not_make_it_new(self):
        st = self.STREAMS[0]
        self.start(st)
        self.card(st)
        for first in ({"note": "Nothing"}, OSError("down"), dashboard.nowplaying.AdvertAgain()):
            with self.subTest(first=first):
                self.now += 6000
                self.start(st)
                self.assertIsNone(self.card(st, said=first))
                self.assertIsNone(self.card(st, 60, dict(self.WORDS)))

    def test_a_song_the_log_does_not_have_is_new(self):
        st = self.STREAMS[0]
        self.start(st)
        self.card(st)
        self.now += 6000
        self.start(st)
        self.assertEqual(self.card(st, said={"title": "Happy Man", "artist": "Jungle"}), "Happy Man")
        self.assertEqual(self.card(st, 200), "Happy Man")
        self.dashboard.history = None                               # and without a log it goes as it always did
        self.dashboard._entries.clear()
        self.assertEqual(self.card(st, 6000), "Happy Man")


class AdvertWaitTests(unittest.TestCase):
    def test_a_first_page_load_does_not_wait_for_an_advert(self):
        go = threading.Event()

        def fake(st):
            if st.name == "Advert":
                go.wait(5)
            return {"artist": "A", "title": f"Song on {st.name}"}

        cache = dashboard.NowPlayingCache([
            Station(1, "Advert", "City", "tag", "q", "https://example.org/1", "icy",
                    traits={"opens_with_advert": Seen(SOMETIMES, "2026-12-23", 1, 2)}),
            Station(2, "Other", "City", "tag", "q", "https://example.org/2", "kexp")])
        with mock.patch.object(dashboard.nowplaying, "now_playing", fake):
            self.assertEqual([row.get("title") for row in cache.snapshot()["stations"]], [None, "Song on Other"])
            go.set()
            cache.wait_for_everyone(5)
        self.assertEqual(cache.snapshot()["stations"][0]["title"], "Song on Advert")


class AdvertPassedUpTests(unittest.TestCase):
    def test_the_last_song_stays_and_the_feed_is_not_failing(self):
        clock, advert = [1_800_000_000.0], [False]
        fake_time = mock.Mock(time=lambda: clock[0], monotonic=lambda: clock[0], strftime=time.strftime)

        def fake(st):
            if advert[0]:
                raise dashboard.nowplaying.AdvertAgain()
            return {"artist": "A", "title": "T", "duration": 900}    # a long one, not yet over

        cache = dashboard.NowPlayingCache([Station(1, "X", "City", "tag", "q", "https://example.org/1", "icy")])
        with mock.patch.object(live, "time", fake_time), mock.patch.object(dashboard.nowplaying, "now_playing", fake):
            cache.refresh()
            advert[0] = True
            for _ in range(3):                  # past STALE_AFTER, with the song not yet over
                clock[0] += live.STALE_AFTER / 2
                cache.refresh()
                self.assertEqual(cache.snapshot()["stations"][0]["title"], "T")
        health = cache.health()[0]
        self.assertEqual((health["state"], health["failing_since"]), ("ok", None))

    def test_a_show_gives_way_to_the_one_on_now_and_a_song_stays(self):
        st, advert = Station(1, "X", "City", "tag", "q", "https://example.org/1", "icy"), dashboard.nowplaying.AdvertAgain()
        nothing, song = {"note": dashboard.nowplaying.NOTHING}, {"title": "T", "artist": "A"}
        guide = mock.Mock(on_now=lambda st, at: {"title": "Morning" if at < 100 else "Midday"} if at < 200 else None)

        def later(entry, at):
            return live.settle(entry, at, live.during_advert(guide, st, entry, at), {}, advert)["info"]

        show = live.settle(None, 5.0, live.with_guide_show(guide, st, nothing, 5.0), nothing)
        self.assertEqual([later(show, at).get("title") for at in (50, 150)], ["Morning", "Midday"])
        self.assertEqual(later(show, 250), nothing)             # and nothing known is on after it
        held = live.settle(None, 5.0, live.with_guide_show(guide, st, song, 5.0), song)
        self.assertEqual(later(held, 150), {**song, "show": "Morning"})
        self.assertEqual(later(None, 150)["title"], "Midday")

    def test_with_nothing_heard_yet_the_card_says_so(self):
        entry = live.settle(None, 5.0, {}, {}, dashboard.nowplaying.AdvertAgain())
        self.assertEqual(entry["info"], {"note": dashboard.nowplaying.NOTHING})


class SlowedSiteCacheTests(unittest.TestCase):
    def test_the_mac_keeps_the_same_slower_pace_and_the_station_reads_as_well(self):
        clock, sent, refuse = [1_800_000_000.0], [], [False]
        fake_time = mock.Mock(time=lambda: clock[0], monotonic=lambda: clock[0], strftime=time.strftime,
                              sleep=lambda seconds: None)
        page = ('<div class="playlist-block onair"><table><tr data-spin="{&quot;a&quot;:&quot;A&quot;,'
                '&quot;s&quot;:&quot;T&quot;}"><td></td></tr></table></div>')

        def get(url, **_):
            sent.append(clock[0])
            if refuse[0]:
                raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
            return page

        st = Station(1, "X", "City", "tag", "q", "https://example.org/x", "spinitron", "KALX",
                     traits={"feed_zone": "America/Los_Angeles"})
        cache, np, guest = dashboard.NowPlayingCache([st]), dashboard.nowplaying, dashboard.nowplaying.guest
        with mock.patch.object(live, "time", fake_time), mock.patch.object(guest, "time", fake_time), \
                mock.patch.object(np, "http_get", get), mock.patch.object(np, "with_length", lambda info: info), \
                mock.patch.object(guest, "_refused", {}), mock.patch.object(guest, "_spent", {}), \
                mock.patch.object(guest, "_asked", {}), contextlib.redirect_stdout(io.StringIO()):
            def minute():
                before = len(sent)
                cache.refresh()
                cache.wait_for_everyone(5)
                clock[0] += 61
                return len(sent) - before

            refuse[0] = True
            self.assertEqual(minute(), 1)
            refuse[0] = False
            clock[0] += 600
            self.assertEqual([minute() for _ in range(7)], [1, 0, 0, 1, 0, 0, 1])
            self.assertEqual(minute(), 0)
            health = cache.health()[0]
            self.assertEqual((health["state"], health["failing_since"]), ("ok", None))
            self.assertEqual(cache._entries[1]["info"]["title"], "T")


class Notebook:
    """Stands in for the song log: remembers what it was offered."""

    def __init__(self):
        self.offered = []

    def note(self, station, info, at):
        self.offered.append((station.name, info.get("title"), at))


class CacheAndSongLogTests(unittest.TestCase):
    def setUp(self):
        self.answer = {"artist": "Artist", "title": "Song"}
        self.fails = False

        def fake(station):
            if self.fails:
                raise OSError("station site is down")
            return dict(self.answer)

        patcher = mock.patch.object(dashboard.nowplaying, "now_playing", fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.log = Notebook()
        self.cache = dashboard.NowPlayingCache([st for st in STATIONS if not live.nowplaying.seldom(st)][:2], self.log)

    def test_every_good_answer_is_offered_to_the_log(self):
        before = time.time()
        self.cache.refresh()
        self.assertEqual([(name, title) for name, title, at in self.log.offered],
                         [(st.name, "Song") for st in self.cache.stations])
        self.assertTrue(all(before <= at <= time.time() for name, title, at in self.log.offered))

    def test_failed_and_stale_answers_are_not_offered(self):
        self.cache.refresh()
        self.fails = True
        self.cache.refresh()                # the cards fall back to the last good answer, greyed out
        self.assertTrue(self.cache.snapshot()["stations"][0]["stale"])
        self.assertEqual(len(self.log.offered), 2)

    def test_cache_without_a_log_works_as_before(self):
        cache = dashboard.NowPlayingCache(STATIONS[:1])       # what `--check` and the tests above use
        cache.refresh()
        self.assertEqual(cache.snapshot()["stations"][0]["title"], "Song")

    def test_asks_again_only_when_the_answers_are_old_enough(self):
        self.assertTrue(self.cache.refresh_if_older(60))      # nothing fetched yet
        self.assertFalse(self.cache.refresh_if_older(60))     # just done
        self.cache._updated -= 61
        self.assertTrue(self.cache.refresh_if_older(60))
        self.assertEqual(len(self.log.offered), 4)

    def test_does_not_ask_twice_at_once(self):
        self.cache._refreshing = True                         # a page view is already fetching
        self.assertFalse(self.cache.refresh_if_older(60))
        self.assertEqual(self.log.offered, [])

    def test_a_round_that_blows_up_does_not_block_the_next(self):
        with mock.patch.object(self.cache, "_fetch", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.cache.refresh_if_older(60)
        self.assertFalse(self.cache._refreshing)


class Schedule:
    """Stands in for the programme guide: one show on now and one after it, for every station."""

    def __init__(self, on=None, then=None):
        self.on, self.then = on, then

    def on_now(self, station, when=None):
        return self.on

    def up_next(self, station, when=None):
        return self.then

    def now_and_next(self, station, when=None):
        return self.on_now(station, when), self.up_next(station, when)


class CacheAndGuideTests(unittest.TestCase):
    def setUp(self):
        self.answer = {"artist": "Artist", "title": "Song"}
        patcher = mock.patch.object(dashboard.nowplaying, "now_playing", lambda station: dict(self.answer))
        patcher.start()
        self.addCleanup(patcher.stop)
        self.on = {"start": 1000.0, "end": 2000.0, "title": "The Roadhouse", "host": "Greg Vandy"}
        self.then = {"start": 2000.0, "end": 3000.0, "title": "Swingin' Doors"}
        self.log = Notebook()

    def row(self, guide):
        cache = dashboard.NowPlayingCache(STATIONS[:1], self.log, guide=guide)
        cache.refresh()
        return cache.snapshot()["stations"][0]

    def test_the_guide_names_the_show_a_feed_left_out(self):
        self.assertEqual(self.row(Schedule(self.on))["show"], "The Roadhouse with Greg Vandy")

    def test_the_feeds_own_show_wins(self):
        self.answer["show"] = "Tonight's guest host"
        self.assertEqual(self.row(Schedule(self.on))["show"], "Tonight's guest host")

    def test_a_card_carries_what_is_on_and_what_is_next(self):
        row = self.row(Schedule(self.on, self.then))
        self.assertEqual((row["on_now"], row["up_next"]), ({**self.on, "picks": True}, self.then))

    def test_a_station_the_guide_knows_nothing_about_says_nothing(self):
        row = self.row(Schedule())
        self.assertFalse({"show", "on_now", "up_next"} & set(row))

    def test_one_programme_all_day_is_not_a_show(self):
        row = self.row(Schedule({**self.on, "always": True}))
        self.assertFalse({"show", "on_now", "up_next"} & set(row))

    def test_without_a_guide_a_card_is_as_before(self):
        row = self.row(None)
        self.assertFalse({"show", "on_now", "up_next"} & set(row))

    def test_the_song_log_is_offered_the_answer_with_its_show(self):
        seen = []
        self.log.note = lambda station, info, at: seen.append(info)
        self.row(Schedule(self.on))
        self.assertEqual(seen[0]["show"], "The Roadhouse with Greg Vandy")

    def test_the_guide_s_show_does_not_pass_for_the_feed_naming_something(self):
        # The status page calls out a feed that answers but names nothing. A show from the
        # schedule must not hide that.
        self.answer = {"note": dashboard.nowplaying.NOTHING}
        cache = dashboard.NowPlayingCache(STATIONS[:1], guide=Schedule(self.on))
        cache.refresh()
        self.assertEqual(cache.snapshot()["stations"][0]["title"], "The Roadhouse with Greg Vandy")     # the card
        health = cache.health()[0]
        self.assertEqual((health["state"], health["heard"], health["said"]), ("ok", None, dashboard.nowplaying.NOTHING))

    def test_a_guide_that_blows_up_costs_the_show_and_nothing_else(self):
        class Broken(Schedule):
            def on_now(self, station, when=None):
                raise RuntimeError("boom")
        seen, said = [], io.StringIO()
        self.log.note = lambda station, info, at: seen.append(info)
        cache = dashboard.NowPlayingCache(STATIONS[:1], self.log, guide=Broken())
        with contextlib.redirect_stdout(said):
            cache.refresh()                 # must not raise
            row = cache.snapshot()["stations"][0]
            cache.refresh()
            cache.snapshot()
        self.assertEqual((row["title"], row["artist"], row["stale"]), ("Song", "Artist", False))
        self.assertFalse({"show", "on_now", "up_next"} & set(row))
        self.assertEqual(seen[0], self.answer, "the song log still gets the play")
        self.assertEqual(cache.health()[0]["state"], "ok", "the feed answered; the fault is the guide's")
        self.assertEqual(said.getvalue().count("boom"), 1, "said once in the log, not once a look")


class HistoryEndpointTests(unittest.TestCase):
    """GET /api/history/<slot>, asked through the real handler on a spare port."""

    def setUp(self):
        self.server = dashboard.ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

        class Log:
            def recent(self, name):
                return [{"seen": 2, "title": "Newer"}, {"seen": 1, "title": "Older"}] if name == STATIONS[1].name else []

        patcher = mock.patch.object(dashboard.CACHE, "history", Log())
        patcher.start()
        self.addCleanup(patcher.stop)

    def get(self, path):
        import json
        import urllib.error
        import urllib.request
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{self.server.server_address[1]}{path}", timeout=5) as r:
                return r.status, json.load(r)
        except urllib.error.HTTPError as e:
            return e.code, json.load(e)

    def test_station_with_a_past(self):
        slot = STATIONS[1].slot
        self.assertEqual(self.get(f"/api/history/{slot}"),
                         (200, {"slot": slot, "name": STATIONS[1].name,
                                "entries": [{"seen": 2, "title": "Newer"}, {"seen": 1, "title": "Older"}]}))

    def test_station_with_none_yet(self):
        self.assertEqual(self.get(f"/api/history/{STATIONS[0].slot}")[1]["entries"], [])

    def test_no_such_station(self):
        self.assertEqual(self.get("/api/history/99")[0], 404)

    def test_before_the_log_exists(self):
        with mock.patch.object(dashboard.CACHE, "history", None):
            self.assertEqual(self.get(f"/api/history/{STATIONS[0].slot}")[1]["entries"], [])


if __name__ == "__main__":
    unittest.main()
