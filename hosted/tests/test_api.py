"""The API, on a memory store filled by hand and with a stand-in for YouTube: nothing here touches
the network. The password gate is open here; test_auth.py is about that."""
import base64
import contextlib
import io
import json
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
from unittest import mock

from hosted import api, local, poller, store
from onair import history, live, nowplaying, picking, schedule, youtube
from onair.nowplaying import PROGRAMME
from onair.stations import Station

NOW = 1_800_000_000
SECRET = "s" * 40
KEY = "a-search-key"


def station(slot: int, name: str, **traits) -> Station:
    return Station(slot, name, "City", "tag", "128k MP3", f"https://example.org/{slot}", "icy",
                   traits={"guide": "", "feed_zone": "America/New_York", **traits})


def found(title: str, artist: str) -> dict:
    return {"items": [{"id": {"videoId": "abc123"},
                       "snippet": {"title": f"{artist} - {title} (Official Audio)", "channelTitle": f"{artist} - Topic"}}]}


class Youtube:
    """The search and the list of videos by id, as YouTubeClient's `opener`."""

    def __init__(self):
        self.asked = []
        self.says = (200, found("Puppet", "SAULT"))

    def __call__(self, request, timeout):
        self.asked.append(request.full_url)
        status, body = self.says
        return status, json.dumps(body).encode()


class Base(unittest.TestCase):
    def setUp(self):
        self.now = NOW
        self.one, self.two = station(1, "One FM"), station(2, "Two News")
        self.store = store.Store(store.MemoryTable(), clock=lambda: self.now)
        self.youtube = Youtube()
        self.api = self.make()
        self.out = io.StringIO()
        quiet = contextlib.redirect_stdout(self.out)
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)

    def make(self, secret=SECRET, api_key=KEY):
        return api.Api(self.store, local.NoGate(), secret=secret, api_key=api_key, stations=[self.one, self.two],
                       clock=lambda: self.now, opener=self.youtube)

    def on_air(self, info, st=None, at=None, on=None, log=True, **more):
        """Leave in the store what a round at `at` would have left."""
        st, at = st or self.one, self.now if at is None else at
        self.store.put_station(st.name, live.settle(None, at, info, info), live.settle_health(None, at, heard=info),
                               on, looked=at, **more)
        line = history.entry_for(st.name, info, at)
        if log and line:
            self.store.add_play(line)

    def call(self, path, method="GET", body=None, headers=None, secret=SECRET, raw=None, **event):
        sent = {api.PROXY_HEADER: secret} if secret is not None else {}
        if body is not None or raw is not None:
            sent["content-type"] = "application/json"
        sent.update(headers or {})
        out = self.api.handle({"rawPath": path, "headers": sent, "requestContext": {"http": {"method": method}},
                               "body": raw if raw is not None else None if body is None else json.dumps(body),
                               **event})
        self.assertEqual(out["headers"]["cache-control"], "no-store")
        return out["statusCode"], json.loads(out["body"])

    def reads(self):
        """Every read of the table from now on, as the key it was of."""
        asked, table = [], self.store.table

        def noted(real):
            return lambda pk, *args, **more: asked.append(pk) or real(pk, *args, **more)

        for how in ("get", "query"):
            self.enterContext(mock.patch.object(table, how, noted(getattr(table, how))))
        return asked

    def share(self, title="Puppet", artist="SAULT", station="One FM", **more):
        return self.call("/api/share", "POST", {"station": station, "title": title, "artist": artist}, **more)


class WhoIsLetIn(Base):
    def test_nothing_without_the_secret(self):
        for secret in (None, "", "s" * 39, SECRET + "s", "caf\u00e9"):
            status, answer = self.call("/api/now", secret=secret)
            self.assertEqual((status, answer), (403, {"ok": False, "error": "Not allowed"}), secret)
        self.assertEqual(self.call("/api/share", "POST", {}, secret=None)[0], 403)

    def test_a_function_with_no_secret_set_is_shut(self):
        self.api = self.make(secret="")
        for secret in (None, "", SECRET):
            self.assertEqual(self.call("/api/now", secret=secret)[0], 503)

    def test_the_handler_takes_its_settings_from_the_environment_and_is_shut_without_them(self):
        with mock.patch.object(api, "_api", None), mock.patch.object(api.storage, "open_store", lambda: self.store), \
                mock.patch.dict("os.environ", {}, clear=True):
            self.assertEqual(api.handler({"rawPath": "/api/now"}, None)["statusCode"], 503)

    def test_nothing_of_the_request_is_logged(self):
        self.on_air({"title": "Puppet", "artist": "SAULT"})
        self.call("/api/now", headers={api.CITY_HEADER: "Springfield", api.LAT_HEADER: "39.8",
                                       api.LON_HEADER: "-89.6"})
        self.call("/api/now", secret="wrong-secret")
        with mock.patch.object(self.api, "now", side_effect=RuntimeError("boom")):
            status, answer = self.call("/api/now", headers={api.CITY_HEADER: "Springfield"})
        self.assertEqual((status, answer), (500, {"ok": False, "error": "Something went wrong"}))
        said = self.out.getvalue()
        self.assertIn("boom", said)
        for private in (SECRET, "wrong-secret", "Springfield"):
            self.assertNotIn(private, said)


class Now(Base):
    def test_it_says_when_the_next_cards_are_due(self):
        early, late = poller.CARDS_KEPT
        self.on_air({"title": "A"})
        self.assertNotIn("next_look", self.call("/api/now")[1])             # a card from before this was kept
        began = self.now
        self.api = self.make()
        self.on_air({"title": "A"}, began=began)
        for into, coming in ((0, early), (early, late - early), (20, late - 20), (40, 60 + early - 40), (62, early - 2)):
            self.now = began + into
            self.assertEqual(self.call("/api/now")[1]["next_look"], coming, into)

    def test_an_answer_read_before_the_new_cards_is_not_given_after_them(self):
        began = self.now
        self.on_air({"title": "Old"}, began=began - 60)
        self.now = began + poller.CARDS_KEPT[0] - 1
        self.call("/api/now")
        self.on_air({"title": "New"}, began=began)
        self.now += 1.5                                                      # well within NOW_KEPT
        self.assertEqual(self.call("/api/now")[1]["stations"][0]["title"], "New")

    def test_the_shape_the_page_reads_and_no_house(self):
        self.on_air({"title": "Puppet", "artist": "SAULT"})
        status, answer = self.call("/api/now")
        self.assertEqual(status, 200)
        self.assertEqual(sorted(answer), ["age", "listener", "now", "saved_count", "stations", "updated", "youtube"])
        self.assertEqual((answer["updated"], answer["now"], answer["saved_count"], answer["listener"]),
                         (NOW, NOW, 0, None))
        self.assertEqual(answer["youtube"]["connected"], False)
        self.assertEqual(answer["youtube"]["has_search"], True)
        one, two = answer["stations"]
        self.assertEqual(one, json.loads(json.dumps(live.station_row(
            self.one, self.store.station("One FM")["entry"], {}, NOW))))
        self.assertEqual((two["name"], two["stale"], two.get("title"), two["badges"]), ("Two News", False, None, []))

    def test_an_answer_is_old_only_once_the_next_round_is_late(self):
        self.on_air({"title": "Puppet"})
        for later, age in ((0, 0), (85, 25), (600, 540)):
            self.now = NOW + later
            self.assertEqual(self.call("/api/now")[1]["age"], age)

    def test_before_the_first_round_the_answer_is_very_old(self):
        answer = self.call("/api/now")[1]
        self.assertEqual((answer["updated"], answer["age"]), (0, NOW))

    def test_a_song_that_is_over_leaves_the_card_at_the_time_of_the_request(self):
        self.on_air({"title": "Puppet", "artist": "SAULT", "started": NOW, "duration": 200})
        self.now = NOW + 200 + live.SONG_GRACE
        self.assertEqual(self.call("/api/now")[1]["stations"][0]["title"], "Puppet")
        self.now += 10
        row = self.call("/api/now")[1]["stations"][0]
        self.assertEqual((row.get("title"), row["note"]), (None, nowplaying.NOTHING))
        self.assertEqual(self.call("/api/history/1")[1]["entries"][0]["title"], "Puppet")

    def test_the_show_on_and_next_is_the_one_at_the_time_of_the_request(self):
        self.one = station(1, "One FM", guide="stand-in")
        first, second = ({"title": t, "start": NOW + a, "end": NOW + a + 100} for t, a in (("First", 0), ("Second", 100)))
        with mock.patch.dict(schedule.GUIDES, {"stand-in": schedule.Reader(lambda st, now: [], "A stand-in")}):
            self.api = self.make()
            self.store.put_guide("One FM", {"shows": [first, second], "tried": NOW, "good": NOW, "error": ""})
            self.on_air({"title": "Puppet", "started": NOW, "duration": 60}, on={"on_now": first, "up_next": second})
            row = self.call("/api/now")[1]["stations"][0]
            self.assertEqual((row["on_now"]["title"], row["up_next"]["title"]), ("First", "Second"))
            self.now = NOW + 150
            row = self.call("/api/now")[1]["stations"][0]
            self.assertEqual((row["on_now"]["title"], row.get("up_next"), row["title"]), ("Second", None, "Second"))

    def test_badges_the_poller_kept_are_sent(self):
        tree = {"id": "christmas", "name": "Christmas music", "reason": "5 of the last 5 songs were Christmas music"}
        self.on_air({"title": "Puppet"}, badges=[tree])
        self.assertEqual(self.call("/api/now")[1]["stations"][0]["badges"], [tree])

    def test_the_listener_is_what_the_proxy_says_to_one_decimal_place(self):
        headers = {api.CITY_HEADER: "S%C3%A3o%20Paulo", api.LAT_HEADER: "-23.5505", api.LON_HEADER: "-46.6333"}
        self.assertEqual(self.call("/api/now", headers=headers)[1]["listener"],
                         {"lat": -23.6, "lon": -46.6, "city": "S\u00e3o Paulo"})
        for name, bad in ((api.LAT_HEADER, "north"), (api.LAT_HEADER, "nan"), (api.LON_HEADER, "500"),
                          (api.CITY_HEADER, "")):
            self.assertIsNone(self.call("/api/now", headers={**headers, name: bad})[1]["listener"], (name, bad))

    def test_abroad_is_said_only_of_a_country_known_to_be_outside_the_usa(self):
        def answer(country):
            return self.call("/api/now", headers={api.COUNTRY_HEADER: country})[1]

        for country in ("GB", "JP", "CA"):
            self.assertIs(answer(country).get("abroad"), True, country)
        for country in ("US", "PR", "GU", "XX", "", "T1", "gb", "Britain"):
            self.assertNotIn("abroad", answer(country), country)

    def test_the_state_is_said_only_of_a_visitor_in_the_usa(self):
        def answer(country, state):
            return self.call("/api/now", headers={api.COUNTRY_HEADER: country, api.STATE_HEADER: state})[1]

        self.assertEqual(answer("US", "CO")["state"], "CO")
        for country, state in (("US", ""), ("US", "Colorado"), ("US", "co"), ("CA", "ON"), ("", "CO")):
            self.assertNotIn("state", answer(country, state), (country, state))

    def test_a_warm_instance_reads_the_stations_again_only_after_a_few_seconds(self):
        self.on_air({"title": "Puppet"})
        self.call("/api/now")
        with mock.patch.object(self.store, "stations", wraps=self.store.stations) as read:
            self.now += api.NOW_KEPT - 1
            self.call("/api/now")
            self.assertEqual(read.call_count, 0)
            self.now += 2
            self.call("/api/now")
            self.assertEqual(read.call_count, 1)


class Reads(Base):
    def test_history_is_songs_newest_first_and_programmes_for_a_station_with_none(self):
        for n, title in enumerate(("First", "Second")):
            self.on_air({"title": title}, at=NOW + n)
        self.on_air({"title": "A show", "kind": PROGRAMME}, at=NOW + 5)
        self.on_air({"title": "1A", "kind": PROGRAMME}, st=self.two)
        status, answer = self.call("/api/history/1")
        self.assertEqual((status, answer["slot"], answer["name"]), (200, 1, "One FM"))
        self.assertEqual([e["title"] for e in answer["entries"]], ["Second", "First"])
        self.assertEqual([e["title"] for e in self.call("/api/history/2")[1]["entries"]], ["1A"])
        self.assertEqual(self.call("/api/history/9")[0], 404)

    def test_a_log_is_read_once_in_a_few_seconds_whoever_asks(self):
        self.on_air({"title": "Puppet", "artist": "SAULT"})
        self.call("/api/now")
        asked = self.reads()
        for _ in range(20):
            self.assertEqual(self.call("/api/history/1")[1]["entries"][0]["title"], "Puppet")
            self.call("/api/history/2")                                     # no songs, and no programmes either
        self.assertEqual(sorted(asked), ["HISTORY#One FM#song", f"HISTORY#Two News#{PROGRAMME}", "HISTORY#Two News#song"])
        self.now += api.NOW_KEPT
        self.on_air({"title": "Next", "artist": "SAULT"})
        self.assertEqual([line["title"] for line in self.call("/api/history/1")[1]["entries"]], ["Next", "Puppet"])

    def test_a_log_is_never_older_than_the_card_beside_it(self):
        began = self.now
        self.on_air({"title": "Old"}, began=began - 60)
        self.now = began + poller.CARDS_KEPT[0] - 1
        self.call("/api/history/1")
        self.on_air({"title": "New"}, began=began)
        self.now += 1.5                                                      # well within NOW_KEPT
        self.assertEqual(self.call("/api/now")[1]["stations"][0]["title"], "New")
        self.assertEqual(self.call("/api/history/1")[1]["entries"][0]["title"], "New")

    def test_history_is_as_long_as_ever_after_a_share(self):
        for n in range(15):
            self.on_air({"title": f"Song {n}"}, at=NOW - 100 + n)
        self.share("Song 2", "")
        entries = self.call("/api/history/1")[1]["entries"]
        self.assertEqual([line["title"] for line in entries], [f"Song {n}" for n in range(14, 4, -1)])

    def test_the_guide_is_what_the_refresher_kept(self):
        self.one = station(1, "One FM", guide="stand-in")
        show = {"title": "Morning", "start": NOW - 100, "end": NOW + 100}
        self.store.put_guide("One FM", {"shows": [show], "tried": NOW, "good": NOW, "error": ""})
        with mock.patch.dict(schedule.GUIDES, {"stand-in": schedule.Reader(lambda st, now: [], "A stand-in")}):
            self.api = self.make()
            answer = self.call("/api/guide")[1]
        self.assertEqual((answer["now"], answer["ready"]), (NOW, True))
        self.assertEqual(answer["stations"][0], {"slot": 1, "name": "One FM", "state": "ok", "scraped": False,
                                                 "shows": [show]})

    def test_the_guide_names_only_hosts_who_are_people(self):
        self.one = station(1, "KALX 90.7", guide="stand-in")
        show = {"title": "FREEFORM", "start": NOW - 100, "end": NOW + 100, "host": "DJ Trainee"}
        other = {"title": "Sonic Sounds", "start": NOW + 100, "end": NOW + 200, "host": "DJ Giant"}
        self.store.put_guide("KALX 90.7", {"shows": [show, other], "tried": NOW, "good": NOW, "error": ""})
        with mock.patch.dict(schedule.GUIDES, {"stand-in": schedule.Reader(lambda st, now: [], "A stand-in")}):
            self.api = self.make()
            shows = self.call("/api/guide")[1]["stations"][0]["shows"]
            picks = self.call("/api/status")[1]["feeds"][0]["picking"]
        self.assertEqual([s.get("host") for s in shows], [None, "DJ Giant"])
        self.assertEqual(picks, picking.PERSON)      # a trainee still picks: the stored show is as it came
        self.assertEqual(self.store.guide("KALX 90.7")["shows"][0]["host"], "DJ Trainee")

    def test_status_has_every_feed_and_nothing_of_the_house(self):
        self.on_air({"title": "Puppet", "artist": "SAULT"})
        status, answer = self.call("/api/status")
        self.assertEqual(status, 200)
        self.assertEqual((answer["streamers"], answer["switching"]), ([], None))
        self.assertNotIn("updates", answer)
        self.assertNotIn("https", answer)
        self.assertEqual([(f["name"], f["state"], f["said"]) for f in answer["feeds"]],
                         [("One FM", "ok", "SAULT / Puppet"), ("Two News", "waiting", "")])
        self.assertEqual(answer["feeds"][0]["guide"]["state"], "none")

    def test_version_says_what_the_bundle_was_made_from(self):
        with mock.patch.object(api, "_built", lambda: {"commit": "abc1234", "name": "v53"}):
            self.api = self.make()
        self.assertEqual(self.call("/api/version")[1], {"commit": "abc1234", "started": NOW})
        self.assertEqual(self.call("/api/status")[1]["version"], {"commit": "abc1234", "name": "v53", "started": NOW})

    def test_saved_is_empty(self):
        answer = self.call("/api/saved")[1]
        self.assertEqual((answer["items"], answer["pending"], answer["youtube"]["connected"]), ([], 0, False))


class NotHere(Base):
    def test_what_only_the_house_can_do_is_turned_down_in_words(self):
        for path in ("/api/play/3", "/api/stop", "/api/presets/apply"):
            self.assertEqual(self.call(path, "POST", {}), (501, {"ok": False, "error": "That only works in the house"}))
        for path in ("/api/save", "/api/saved/sync", "/api/youtube/config"):
            self.assertEqual(self.call(path, "POST", {})[0], 501)

    def test_anything_else_is_not_found(self):
        for method, path in (("GET", "/"), ("GET", "/api/nothing"), ("GET", "/api/history/x"), ("GET", "/api/share"),
                             ("POST", "/api/now"), ("DELETE", "/api/now"), ("GET", "/youtube/setup")):
            self.assertEqual(self.call(path, method)[0], 404, (method, path))


class Share(Base):
    def setUp(self):
        super().setUp()
        self.on_air({"title": "Puppet", "artist": "SAULT"})

    def test_a_song_is_searched_for_once_and_then_answered_from_the_cache(self):
        status, answer = self.share()
        self.assertEqual((status, answer["ok"]), (200, True))
        self.assertEqual(answer["link"], "https://www.youtube.com/watch?v=abc123")
        self.assertIn('"Puppet" by SAULT on the radio (One FM)', answer["message"])
        self.assertEqual(self.share()[1], answer)
        self.assertEqual(len(self.youtube.asked), 1)
        self.assertIn("key=" + KEY, self.youtube.asked[0])

    def test_a_match_older_than_30_days_is_asked_about_by_id_before_it_is_sent(self):
        key = api.normalize_song_key("Puppet", "SAULT")
        kept = {"video_id": "abc123", "url": "https://www.youtube.com/watch?v=abc123", "confident": True}
        # as the table holds what was found before #529: no end date, and YouTube's words with it
        self.store.videos.put(key, {"found": True, "cached_at": NOW - youtube.KEPT_SECONDS,
                                    "result": {**kept, "title": "Puppet", "channel": "SAULT - Topic"}})
        self.youtube.says = (200, {"items": [{"id": "abc123"}]})
        with mock.patch.object(youtube.time, "time", lambda: self.now):
            self.assertEqual(self.share()[1]["link"], kept["url"])
            self.assertEqual(self.share()[1]["link"], kept["url"])
        self.assertEqual([urllib.parse.urlparse(url).path.rsplit("/", 1)[1] for url in self.youtube.asked], ["videos"])
        self.assertEqual(self.store.videos.get(key), {"found": True, "cached_at": NOW, "result": kept})
        self.assertEqual(self.store.take("search", "today", 1), True)

    def test_a_gone_video_of_a_song_the_station_has_not_played_is_not_searched_for(self):
        key = api.normalize_song_key("Old Song", "Someone")
        self.store.videos.put(key, {"found": True, "cached_at": NOW - youtube.KEPT_SECONDS,
                                    "result": {"video_id": "gone", "url": "u", "confident": True}})
        self.youtube.says = (200, {"items": []})
        with mock.patch.object(youtube.time, "time", lambda: self.now):
            for _ in range(2):
                answer = self.share("Old Song", "Someone")[1]
                self.assertEqual((answer["ok"], answer["uncertain"]), (False, True))
        self.assertEqual([urllib.parse.urlparse(url).path.rsplit("/", 1)[1] for url in self.youtube.asked], ["videos"])

    def test_an_old_match_is_not_sent_without_a_key_to_ask_about_it(self):
        self.store.videos.put(api.normalize_song_key("Puppet", "SAULT"), {
            "found": True, "cached_at": NOW - youtube.KEPT_SECONDS,
            "result": {"video_id": "abc123", "url": "u", "confident": True}})
        self.api = self.make(api_key="")
        with mock.patch.object(youtube.time, "time", lambda: self.now):
            status, answer = self.share()
        self.assertEqual((status, answer["ok"], answer["needs_setup"]), (200, False, True))
        self.assertNotIn("link", answer)

    def test_the_words_sent_on_are_the_logs_own(self):
        self.assertIn('"Puppet" by SAULT', self.share("PUPPET!!", "sault")[1]["message"])

    def test_only_a_song_a_station_has_played_is_searched_for(self):
        status, answer = self.share("Anything at all", "Anyone")
        self.assertEqual((status, answer["ok"], answer["uncertain"]), (200, False, True))
        self.assertFalse(self.share(station="Two News")[1]["ok"])      # not cached yet, and Two never played it
        self.assertEqual(self.youtube.asked, [])
        self.share()
        self.assertTrue(self.share(station="Two News")[1]["ok"])       # cached now: it costs nothing

    def test_a_kept_answer_that_is_not_sure_is_never_searched_again_for_an_unplayed_song(self):
        key = api.normalize_song_key("Old Song", "Someone")
        for entry in ({"found": False, "cached_at": NOW},
                      {"found": True, "cached_at": NOW - 7 * 3600, "result": {"url": "u", "confident": False}}):
            self.store.videos.put(key, entry)
            self.assertFalse(self.share("Old Song", "Someone")[1]["ok"])
        self.assertEqual(self.youtube.asked, [])

    def test_a_song_on_the_card_but_not_in_the_log_counts(self):
        self.on_air({"title": "Puppet", "artist": "SAULT"}, st=self.two, log=False)
        self.assertTrue(self.share(station="Two News")[1]["ok"])

    def test_a_day_has_only_so_many_searches(self):
        for n in range(3):
            self.on_air({"title": f"Song {n}"}, at=NOW + n)
        with mock.patch.object(api, "SEARCHES_A_DAY", 2):
            answers = [self.share(f"Song {n}", "")[1] for n in range(3)]
            self.assertEqual(len(self.youtube.asked), 2)
            self.assertEqual(answers[2], {"ok": False, "error": "No more song links today. Try again tomorrow."})
            self.now += 24 * 3600
            self.share("Song 2", "")
        self.assertEqual(len(self.youtube.asked), 3)

    def test_without_a_key_it_says_so_and_cached_songs_still_work(self):
        self.api = self.make(api_key="")
        status, answer = self.share()
        self.assertEqual((status, answer["needs_setup"], answer["error"]),
                         (200, True, "Song links are not set up on this site yet"))
        self.assertNotIn("YouTube", answer["error"])                    # the page points at set-up on that word
        self.assertEqual(self.call("/api/now")[1]["youtube"]["has_search"], False)
        self.assertEqual(self.youtube.asked, [])

    def test_youtube_saying_no_gives_plain_words_and_never_the_key(self):
        self.youtube.says = (400, {"error": {"message": f"API key not valid: {KEY}"}})
        status, answer = self.share()
        self.assertEqual((status, answer), (502, {"ok": False, "error": "Could not look that song up just now"}))

    def test_the_log_is_read_once_in_a_few_seconds_however_many_share(self):
        self.share()
        asked = self.reads()
        for n in range(5):
            self.share()
            self.share(f"Not played {n}")
        self.assertFalse([pk for pk in asked if pk.startswith("HISTORY#")])

    def test_only_so_many_songs_are_looked_up_at_once(self):
        self.call("/api/now")
        asked = self.reads()
        answers = [self.share(f"Not played {n}")[0] for n in range(api.LINKS_AT_ONCE + 5)]
        self.assertEqual(answers, [200] * api.LINKS_AT_ONCE + [429] * 5)
        self.assertEqual(len([pk for pk in asked if pk.startswith("VIDEO#")]), api.LINKS_AT_ONCE)
        self.assertEqual(self.share()[0], 429)
        self.assertEqual(self.call("/api/now")[0], 200)                 # the cards come all the same
        self.now += api.NOW_KEPT
        self.assertTrue(self.share()[1]["ok"])

    def searches(self):
        return len([url for url in self.youtube.asked if "/search?" in url])

    def used(self):
        """How many of the day's searches are counted."""
        return sum(int(item["data"]) for item in self.store.table.query("COUNT#search"))

    def test_a_song_whose_search_failed_is_left_alone_for_a_few_minutes(self):
        self.on_air({"title": "Another"}, at=NOW + 1)
        works, self.youtube.says = self.youtube.says, (500, {"error": {"message": "Backend Error"}})
        with mock.patch.object(youtube.time, "time", lambda: self.now):
            for _ in range(api.LINKS_AT_ONCE):
                self.assertEqual(self.share(), (502, {"ok": False, "error": "Could not look that song up just now"}))
            self.assertEqual((self.searches(), self.used()), (1, 1))        # it was asked, so it stays counted
            self.assertEqual(self.out.getvalue().count("could not be looked up"), 1)
            self.youtube.says = works
            self.now += api.NOW_KEPT
            self.assertNotIn("today", self.share("Another", "")[1].get("error", ""))
            self.api = self.make()                                          # another instance knows it too
            self.assertEqual(self.share()[0], 502)
            self.now += youtube.FAILED_CACHE_TTL
            self.assertTrue(self.share()[1]["ok"])

    def test_the_words_for_no_more_links_today_stay_the_same_while_it_is_left_alone(self):
        self.enterContext(mock.patch.object(youtube.time, "time", lambda: self.now))
        self.youtube.says = (403, {"error": {"code": 403, "errors": [{"reason": "quotaExceeded"}]}})
        for _ in range(3):
            self.assertEqual(self.share(), (200, {"ok": False, "error": "No more song links today. Try again tomorrow."}))
        self.assertEqual(self.searches(), 1)

    def test_a_search_that_never_reached_youtube_is_not_counted(self):
        self.enterContext(mock.patch.object(youtube.time, "time", lambda: self.now))
        for error, counted in ((urllib.error.URLError(OSError("no route")), 0),
                               (TimeoutError("no answer"), 1)):             # it was sent: YouTube may have counted it
            with self.subTest(error=error):
                self.api.yt._opener = mock.Mock(side_effect=error)
                self.on_air({"title": f"Song {counted}"})
                self.now += api.NOW_KEPT
                for _ in range(3):
                    self.assertEqual(self.share(f"Song {counted}", "")[0], 502)
                self.assertEqual(self.api.yt._opener.call_count, 1)
                self.assertEqual(self.used(), counted)

    def test_text_that_cannot_be_written_down_is_turned_away(self):
        for body in ({"title": "\ud800"}, {"title": "Puppet \ud800"}, {"title": "Puppet", "artist": "\udfff"},
                     {"title": "Puppet", "station": "\ud800"}):
            self.assertEqual(self.call("/api/share", "POST", {"station": "One FM", **body})[0], 400, body)
        self.assertEqual(self.out.getvalue(), "")
        self.assertNotEqual(self.share("\U0001f600")[0], 400)                # a face is text like any other

    def test_what_is_sent_is_checked(self):
        for body in ({}, {"station": "One FM"}, {"station": "Nowhere", "title": "Puppet"},
                     {"station": "One FM", "title": 7}, {"station": "One FM", "title": "x" * 501},
                     {"station": "One FM", "title": "Puppet", "artist": ["SAULT"]}):
            self.assertEqual(self.call("/api/share", "POST", body)[0], 400, body)
        for raw in ("not json", "[1]", "[" * 3000):
            self.assertEqual(self.call("/api/share", "POST", raw=raw)[0], 400, raw[:10])
        self.assertEqual(self.call("/api/share", "POST", raw="x" * 5000)[0], 413)
        self.assertEqual(self.call("/api/share", "POST", raw="{}", headers={"content-type": "text/plain"})[0], 415)
        packed = base64.b64encode(json.dumps({"station": "One FM", "title": "Puppet", "artist": "SAULT"}).encode())
        self.assertTrue(self.call("/api/share", "POST", raw=packed.decode(), isBase64Encoded=True)[1]["ok"])


class OnThisComputer(Base):
    def test_the_local_server_is_the_proxy_and_drops_a_callers_own_headers(self):
        server = local.make_server(self.api, SECRET, added=local.place_headers("39.8,-89.6,Springfield"))
        threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        base = f"http://127.0.0.1:{server.server_address[1]}"
        self.on_air({"title": "Puppet", "artist": "SAULT"})
        asked = urllib.request.Request(f"{base}/api/now?x=1", headers={api.PROXY_HEADER: "wrong",
                                                                       api.CITY_HEADER: "Elsewhere"})
        with urllib.request.urlopen(asked, timeout=5) as answer:
            self.assertEqual(json.loads(answer.read())["listener"]["city"], "Springfield")
        asked = urllib.request.Request(f"{base}/api/share", data=b'{"station":"One FM","title":"Puppet","artist":"SAULT"}',
                                       headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(asked, timeout=5) as answer:
            self.assertTrue(json.loads(answer.read())["ok"])
        with self.assertRaises(urllib.error.HTTPError) as refused:
            urllib.request.urlopen(f"{base}/nothing", timeout=5)
        self.assertEqual(refused.exception.code, 404)
        refused.exception.close()

    def test_without_the_proxys_part_a_caller_has_to_know_the_secret_itself(self):
        server = local.make_server(self.api, SECRET, proxied=False)
        threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        address = f"http://127.0.0.1:{server.server_address[1]}/api/version"
        with self.assertRaises(urllib.error.HTTPError) as refused:
            urllib.request.urlopen(address, timeout=5)
        self.assertEqual(refused.exception.code, 403)
        refused.exception.close()
        with urllib.request.urlopen(urllib.request.Request(address, headers={api.PROXY_HEADER: SECRET}), timeout=5) as answer:
            self.assertEqual(answer.status, 200)


if __name__ == "__main__":
    unittest.main()
