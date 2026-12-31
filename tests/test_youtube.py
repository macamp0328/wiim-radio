"""Offline tests for the YouTube Data API v3 client (youtube.py).
Run from the project folder:  python3 -m unittest tests.test_youtube
"""
import json
import os
import stat
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import saved    # noqa: E402
from house import wiim     # noqa: E402
from onair import youtube  # noqa: E402


def yt_item(video_id, title, channel):
    return {
        "id": {"kind": "youtube#video", "videoId": video_id},
        "snippet": {"title": title, "channelTitle": channel},
    }


def json_resp(payload, status=200):
    return status, json.dumps(payload).encode("utf-8")


class PureHelperTests(unittest.TestCase):
    def test_urls(self):
        self.assertEqual(youtube.playlist_url("PL123"), "https://music.youtube.com/playlist?list=PL123")
        self.assertEqual(youtube.playlist_url(""), "")
        self.assertEqual(youtube.video_url("abc"), "https://www.youtube.com/watch?v=abc")
        self.assertEqual(youtube.music_video_url("abc"), "https://music.youtube.com/watch?v=abc")
        self.assertEqual(youtube.playlist_url("PL&foo=bar"), "https://music.youtube.com/playlist?list=PL%26foo%3Dbar")
        self.assertEqual(youtube.video_url("a/b?c=1"), "https://www.youtube.com/watch?v=a%2Fb%3Fc%3D1")
        self.assertEqual(youtube.music_video_url("a b#c"), "https://music.youtube.com/watch?v=a%20b%23c")

    def test_format_share_message_with_and_without_artist(self):
        with_artist = youtube.format_share_message(
            "KEXP 90.3", "Puppet", "SAULT", "https://music.youtube.com/watch?v=xyz"
        )
        self.assertEqual(
            with_artist,
            'I just heard "Puppet" by SAULT on the radio (KEXP 90.3), and you should give it a listen:  https://music.youtube.com/watch?v=xyz',
        )
        without_artist = youtube.format_share_message(
            "WWOZ", "Second Line", "", "https://music.youtube.com/watch?v=abc"
        )
        self.assertEqual(
            without_artist,
            'I just heard "Second Line" on the radio (WWOZ), and you should give it a listen:  https://music.youtube.com/watch?v=abc',
        )
        self.assertNotIn("\u2014", with_artist)
        self.assertNotIn("\u2014", without_artist)


class ScoreCandidateTests(unittest.TestCase):
    def test_topic_channel_beats_cover_karaoke_and_lyrics(self):
        topic = yt_item("v1", "Puppet", "SAULT - Topic")
        lyrics = yt_item("v2", "SAULT - Puppet (Lyrics)", "Lyrics Hub")
        cover = yt_item("v3", "SAULT - Puppet (Piano Cover)", "Piano Guy")
        karaoke = yt_item("v4", "Puppet Karaoke Version", "KaraFun")

        s_topic, c_topic = youtube.score_candidate("SAULT", "Puppet", topic)
        s_lyrics, c_lyrics = youtube.score_candidate("SAULT", "Puppet", lyrics)
        s_cover, c_cover = youtube.score_candidate("SAULT", "Puppet", cover)
        s_karaoke, c_karaoke = youtube.score_candidate("SAULT", "Puppet", karaoke)

        self.assertTrue(c_topic)
        self.assertTrue(c_lyrics)
        self.assertFalse(c_cover)
        self.assertFalse(c_karaoke)
        self.assertGreater(s_topic, s_lyrics)
        self.assertGreater(s_lyrics, s_cover)
        self.assertGreater(s_cover, s_karaoke)

    def test_html_entities_and_vevo_channel(self):
        item = yt_item(
            "v1",
            "Simon &amp; Garfunkel - The Sound of Silence (Official Audio)",
            "SimonGarfunkelVEVO",
        )
        score, confident = youtube.score_candidate("Simon & Garfunkel", "The Sound of Silence", item)
        self.assertTrue(confident)
        self.assertGreater(score, 12.0)

    def test_penalizes_slowed_reverb_medley_reaction_and_tutorial(self):
        for bad_title in (
            "Radiohead - Creep (Slowed + Reverb)",
            "Radiohead - Creep (Nightcore)",
            "Radiohead - Creep Guitar Lesson",
            "Radiohead - Creep Reaction",
            "Radiohead - Creep 1 Hour",
            "Radiohead Greatest Hits Medley",
        ):
            _score, confident = youtube.score_candidate(
                "Radiohead", "Creep", yt_item("bad", bad_title, "Random")
            )
            self.assertFalse(confident, f"Expected not confident for {bad_title!r}")

    def test_penalty_word_inside_real_word_or_requested_title_not_penalized(self):
        item = yt_item("v1", "Undercover Martyn", "Two Door Cinema Club - Topic")
        _score, confident = youtube.score_candidate("Two Door Cinema Club", "Undercover Martyn", item)
        self.assertTrue(confident)

        cover_req = yt_item("v2", "Hurt (Cover)", "Johnny Cash - Topic")
        _score2, confident2 = youtube.score_candidate("Johnny Cash", "Hurt (Cover)", cover_req)
        self.assertTrue(confident2)

    def test_missing_artist_distinctive_vs_short_title(self):
        good = yt_item("v1", "Crosby, Stills & Nash - Deja Vu", "Rhino")
        _s1, c1 = youtube.score_candidate("", "Crosby, Stills & Nash - Deja Vu", good)
        self.assertTrue(c1)

        ambiguous = yt_item("v2", "Hi", "Random")
        _s2, c2 = youtube.score_candidate("", "Hi", ambiguous)
        self.assertFalse(c2)


class FakeOpener:
    """Scripted HTTP responder recording every outgoing request."""
    def __init__(self, handler):
        self.handler = handler
        self.calls = []

    def __call__(self, req, timeout):
        body = req.data.decode("utf-8", "replace") if req.data else ""
        headers = {k.lower(): v for k, v in req.header_items()}
        entry = {"method": req.get_method(), "url": req.full_url, "headers": headers, "body": body}
        self.calls.append(entry)
        return self.handler(entry)


class YouTubeClientTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.config_path = self.folder / "config.json"
        self.cache_path = self.folder / "youtube_cache.json"
        self.saved_path = self.folder / "saved.jsonl"
        self.store = saved.SavedSongs(self.saved_path)

    def _write_config(self, data):
        self.config_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

    def _connected_config(self, **overrides):
        yt = {
            "client_id": "cid-123",
            "client_secret": "csec-456",
            "access_token": "tok-live",
            "refresh_token": "ref-789",
            "expires_at": time.time() + 3600,
            "playlist_name": "On Air",
            "playlist_id": "PL-existing",
        }
        yt.update(overrides)
        self._write_config({"leader": "BeatBaton", "devices": [{"ip": "192.168.1.5"}], "auto_join": True, "youtube": yt})

    # ---- config & status ----------------------------------------------------
    def test_status_missing_config_and_never_leaks_secrets(self):
        client = youtube.YouTubeClient(self.config_path, self.cache_path)
        st = client.status()
        self.assertEqual(st, {
            "connected": False,
            "auth_expired": False,
            "has_search": False,
            "has_client": False,
            "playlist_id": "",
            "playlist_name": "On Air",
            "playlist_url": "",
        })

        self._connected_config(api_key="AIzaSecretKey")
        st2 = client.status()
        self.assertTrue(st2["connected"])
        self.assertTrue(st2["has_search"])
        self.assertTrue(st2["has_client"])
        self.assertEqual(st2["playlist_id"], "PL-existing")
        self.assertEqual(st2["playlist_url"], "https://music.youtube.com/playlist?list=PL-existing")
        serialized = json.dumps(st2)
        for secret in ("csec-456", "AIzaSecretKey", "tok-live", "ref-789", "cid-123"):
            self.assertNotIn(secret, serialized)

    def test_save_credentials_preserves_other_config_keys(self):
        self._write_config({"leader": "BeatBaton", "devices": [{"ip": "10.0.0.1"}], "auto_join": False})
        client = youtube.YouTubeClient(self.config_path, self.cache_path)
        client.save_credentials(client_id="cid", client_secret="csec", api_key="akey", playlist_name="Radio Picks")
        cfg = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.assertEqual(cfg["leader"], "BeatBaton")
        self.assertEqual(cfg["devices"], [{"ip": "10.0.0.1"}])
        self.assertEqual(cfg["auto_join"], False)
        self.assertEqual(cfg["youtube"]["client_id"], "cid")
        self.assertEqual(cfg["youtube"]["client_secret"], "csec")
        self.assertEqual(cfg["youtube"]["api_key"], "akey")
        self.assertEqual(cfg["youtube"]["playlist_name"], "Radio Picks")

        # Empty values do not overwrite saved credentials
        client.save_credentials(client_id="", playlist_name="")
        cfg2 = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.assertEqual(cfg2["youtube"]["client_id"], "cid")
        self.assertEqual(cfg2["youtube"]["playlist_name"], "Radio Picks")

    # ---- OAuth --------------------------------------------------------------
    def test_authorize_url_requires_client_id_and_builds_params(self):
        client = youtube.YouTubeClient(self.config_path, self.cache_path)
        with self.assertRaises(youtube.YouTubeError) as ctx:
            client.authorize_url("http://127.0.0.1:9999/callback")
        self.assertEqual(ctx.exception.code, "not_configured")

        client.save_credentials(client_id="my-client-id")
        url = client.authorize_url("http://127.0.0.1:9999/callback", state="xyz")
        parsed = urllib.parse.urlparse(url)
        qs = urllib.parse.parse_qs(parsed.query)
        self.assertTrue(url.startswith(youtube.AUTH_URL))
        self.assertEqual(qs["client_id"], ["my-client-id"])
        self.assertEqual(qs["response_type"], ["code"])
        self.assertEqual(qs["access_type"], ["offline"])
        self.assertEqual(qs["prompt"], ["consent"])
        self.assertEqual(qs["scope"], [youtube.SCOPES])
        self.assertEqual(qs["state"], ["xyz"])

    def test_exchange_code_preserves_existing_refresh_token(self):
        self._write_config({"youtube": {"client_id": "cid", "client_secret": "csec", "refresh_token": "old-ref"}})
        opener = FakeOpener(lambda req: json_resp({"access_token": "new-acc", "expires_in": 3600}))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        st = client.exchange_code("auth-code-1", "http://127.0.0.1/cb")
        self.assertTrue(st["connected"])
        cfg = json.loads(self.config_path.read_text(encoding="utf-8"))["youtube"]
        self.assertEqual(cfg["access_token"], "new-acc")
        self.assertEqual(cfg["refresh_token"], "old-ref")
        self.assertGreater(cfg["expires_at"], time.time() + 3000)

    def test_access_token_auto_refreshes_and_persists(self):
        self._connected_config(access_token="expired-tok", expires_at=time.time() - 10)
        opener = FakeOpener(lambda req: json_resp({"access_token": "fresh-tok", "expires_in": 3600}))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)

        token = client._access_token()
        self.assertEqual(token, "fresh-tok")
        self.assertEqual(len(opener.calls), 1)
        self.assertEqual(opener.calls[0]["url"], youtube.TOKEN_URL)

        # Second call uses cached fresh token without hitting network
        self.assertEqual(client._access_token(), "fresh-tok")
        self.assertEqual(len(opener.calls), 1)

    def test_access_token_refresh_failure_raises_auth_expired(self):
        self._connected_config(access_token="expired-tok", expires_at=time.time() - 10)
        opener = FakeOpener(lambda req: json_resp({"error": "invalid_grant", "error_description": "Revoked"}, status=400))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        with self.assertRaises(youtube.YouTubeError) as ctx:
            client._access_token()
        self.assertEqual(ctx.exception.code, "auth_expired")

    # ---- search & cache -----------------------------------------------------
    def test_find_video_picks_best_candidate_and_caches_indefinitely(self):
        self._connected_config()
        opener = FakeOpener(lambda req: json_resp({
            "items": [
                yt_item("cov1", "SAULT - Puppet (Piano Cover)", "Piano Covers"),
                yt_item("top1", "Puppet", "SAULT - Topic"),
                yt_item("lyr1", "SAULT - Puppet (Lyrics)", "Lyrics Channel"),
            ]
        }))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        match = client.find_video("SAULT", "Puppet")
        self.assertEqual(match["video_id"], "top1")
        self.assertTrue(match["confident"])
        self.assertEqual(match["url"], "https://www.youtube.com/watch?v=top1")
        self.assertEqual(match["music_url"], "https://music.youtube.com/watch?v=top1")
        self.assertEqual(len(opener.calls), 1)
        self.assertEqual(opener.calls[0]["headers"]["authorization"], "Bearer tok-live")

        # Reloaded client hits disk cache without calling API
        client2 = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        match2 = client2.find_video("SAULT", "Puppet (Remastered)")
        self.assertEqual(match2["video_id"], "top1")
        self.assertEqual(len(opener.calls), 1)

    # ---- a match is kept 30 days (#529) ------------------------------------
    def _videos(self, *there, search=()):
        """An opener for a YouTube that has the videos `there` and finds `search`."""
        def handle(req):
            url = urllib.parse.urlparse(req["url"])
            if url.path.endswith("/videos"):
                asked = urllib.parse.parse_qs(url.query)["id"][0].split(",")
                return json_resp({"items": [{"id": video} for video in asked if video in there]})
            if url.path.endswith("/search"):
                return json_resp({"items": list(search)})
            raise AssertionError(f"Unexpected request: {req}")
        return FakeOpener(handle)

    @staticmethod
    def _asked(opener):
        return [urllib.parse.urlparse(call["url"]).path.rsplit("/", 1)[1] for call in opener.calls]

    def _kept_on_file(self, video_id="kept", age=youtube.KEPT_SECONDS, **result):
        """youtube_cache.json as a lookup `age` seconds ago left it, before #529 kept only the id."""
        entry = {"found": True, "cached_at": int(time.time()) - age, "result": {
            "video_id": video_id, "title": "Puppet", "channel": "SAULT - Topic", "url": youtube.video_url(video_id),
            "music_url": youtube.music_video_url(video_id), "confident": True, "score": 12.0, **result}}
        key = youtube.normalize_song_key("Puppet", "SAULT")
        self.cache_path.write_text(json.dumps({key: entry}), encoding="utf-8")

    def _on_file(self):
        return json.loads(self.cache_path.read_text(encoding="utf-8"))[youtube.normalize_song_key("Puppet", "SAULT")]

    def test_a_match_older_than_30_days_is_asked_about_by_id_before_it_is_used(self):
        self._write_config({"youtube": {"api_key": "key-only"}})
        self._kept_on_file()
        opener = self._videos("kept")
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        match = client.find_video("SAULT", "Puppet")
        self.assertEqual(match["video_id"], "kept")
        self.assertAlmostEqual(match["checked_at"], time.time(), delta=5)
        self.assertEqual(self._asked(opener), ["videos"])           # and no search
        self.assertIn("key=key-only", opener.calls[0]["url"])
        kept = self._on_file()
        self.assertAlmostEqual(kept["cached_at"], time.time(), delta=5)
        self.assertNotIn("title", kept["result"])                   # what YouTube said is gone
        self.assertNotIn("channel", kept["result"])
        client.find_video("SAULT", "Puppet")
        self.assertEqual(len(opener.calls), 1)                      # fresh again

    def test_a_video_that_is_gone_is_searched_for_again(self):
        self._connected_config()
        self._kept_on_file("gone")
        opener = self._videos(search=[yt_item("new1", "Puppet", "SAULT - Topic")])
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        self.assertEqual(client.find_video("SAULT", "Puppet")["video_id"], "new1")
        self.assertEqual(self._asked(opener), ["videos", "search"])
        self.assertEqual(self._on_file()["result"]["video_id"], "new1")

    def test_a_gone_video_is_not_given_out_when_no_search_is_left(self):
        self._connected_config()
        self._kept_on_file("gone")
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=self._videos(),
                                       may_search=lambda: False)
        with self.assertRaises(youtube.YouTubeError) as ctx:
            client.find_video("SAULT", "Puppet")
        self.assertEqual(ctx.exception.code, "quota_exceeded")
        self.assertNotIn("result", self._on_file())

    def test_an_old_match_is_not_used_when_youtube_cannot_be_asked(self):
        self._kept_on_file()

        def unreachable(req, timeout):
            raise OSError("offline")

        for settings, code in (({}, "not_configured"), ({"youtube": {"api_key": "k"}}, "network_error"),):
            self._write_config(settings)
            client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=unreachable)
            with self.assertRaises(youtube.YouTubeError) as ctx:
                client.find_video("SAULT", "Puppet")
            self.assertEqual(ctx.exception.code, code)
        self.assertEqual(self._on_file()["result"]["video_id"], "kept")      # to be asked another time

    def test_an_answer_that_lists_nothing_is_not_taken_for_gone(self):
        self._write_config({"youtube": {"api_key": "k"}})
        self._kept_on_file()
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=FakeOpener(lambda req: json_resp({})))
        with self.assertRaises(youtube.YouTubeError):
            client.find_video("SAULT", "Puppet")
        self.assertEqual(self._on_file()["result"]["video_id"], "kept")

    def test_a_failed_search_is_left_alone_only_where_searches_are_rationed(self):
        self._write_config({"youtube": {"api_key": "k"}})
        for rationed, asked in ((None, 2), (lambda: True, 1)):
            opener = FakeOpener(lambda req: json_resp({"error": {"message": "Backend Error"}}, status=500))
            client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener, may_search=rationed)
            for _ in range(2):
                with self.assertRaises(youtube.YouTubeError) as ctx:
                    client.find_video("SAULT", "Puppet")
                self.assertEqual(ctx.exception.code, "api_error")
            self.assertEqual(self._asked(opener), ["search"] * asked)
        self.assertIsNone(client.find_video("SAULT", "Puppet", search=False))

    def test_many_ids_are_asked_about_fifty_at_a_time(self):
        self._write_config({"youtube": {"api_key": "k"}})
        ids = [f"v{n:03d}" for n in range(120)]
        opener = self._videos(*ids)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        self.assertEqual(client.still_there(ids), set(ids))
        self.assertEqual(len(opener.calls), 3)

    def _saved_before(self, title, video_id, days=40, status="added", **more):
        """A song saved `days` ago, as saved.jsonl held it before #529: no `matched_at` unless given."""
        with mock.patch("onair.saved.time.time", return_value=time.time() - days * 86400):
            entry, _ = self.store.record("KEXP", title, "SAULT", video_id=video_id, url=youtube.video_url(video_id),
                                         music_url=youtube.music_video_url(video_id), playlist_status=status,
                                         playlist_item_id=f"pli-{video_id}" if status == "added" else "", **more)
        return entry

    def test_saved_links_older_than_30_days_are_asked_about_together(self):
        self._connected_config()
        self._saved_before("One", "v1")
        self._saved_before("Two", "gone")
        self._saved_before("Three", "v3", matched_at=int(time.time()))
        opener = self._videos("v1", search=[yt_item("new2", "Two", "SAULT - Topic")])
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        entries = {e["title"]: e for e in client.saved_entries(self.store)}
        self.assertEqual([entries[t]["video_id"] for t in ("One", "Two", "Three")], ["v1", "new2", "v3"])
        self.assertEqual(self._asked(opener), ["videos", "search"])
        self.assertEqual(urllib.parse.parse_qs(urllib.parse.urlparse(opener.calls[0]["url"]).query)["id"], ["gone,v1"])
        self.assertEqual([entries[t]["playlist_status"] for t in ("One", "Two", "Three")], ["added", "pending", "added"])
        self.assertEqual(entries["Two"]["playlist_item_id"], "")
        self.assertEqual([e["title"] for e in self.store.pending()], ["Two"])       # for sync to add
        client.saved_entries(self.store)
        self.assertEqual(len(opener.calls), 2)                      # all fresh now
        self.assertEqual(self.store.find("Two", "SAULT")["music_url"], youtube.music_video_url("new2"))

    def test_a_saved_video_that_is_gone_is_not_said_to_be_in_the_playlist(self):
        self._connected_config()
        self._saved_before("Puppet", "gone")

        def no_search(req, timeout):
            if "/search?" in req.full_url:
                return json_resp({"error": {"errors": [{"reason": "quotaExceeded"}]}}, status=403)
            return json_resp({"items": []})

        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=no_search)
        (entry,) = client.saved_entries(self.store)
        self.assertEqual((entry["playlist_status"], entry["playlist_item_id"], entry["video_id"]), ("pending", "", ""))
        self.assertEqual(self.store.find("Puppet", "SAULT")["video_id"], "gone")    # asked about again next time

        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=self._videos())
        (entry,) = client.saved_entries(self.store)
        self.assertEqual((entry["playlist_status"], entry["video_id"]), ("no_match", ""))

    def test_a_slow_saved_list_does_not_undo_what_happened_while_it_asked(self):
        self._connected_config()
        entry = self._saved_before("Puppet", "gone")

        def overtaken(req, timeout):
            # another request replaces the video and a sync adds it, before this one is answered
            self.store.update(entry["id"], video_id="new1", playlist_status="added",
                              playlist_item_id="pli-new1", matched_at=int(time.time()))
            return json_resp({"items": []})

        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=overtaken)
        (listed,) = client.saved_entries(self.store)
        self.assertEqual((listed["video_id"], listed["playlist_status"], listed["playlist_item_id"]),
                         ("new1", "added", "pli-new1"))
        self.assertEqual(self.store.pending(), [])

    def test_a_song_saved_lately_keeps_its_link_when_youtube_cannot_be_asked(self):
        self._write_config({"youtube": {"refresh_token": "r", "auth_expired": True}})
        self._saved_before("One", "v1", days=5)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=self._videos())
        (entry,) = client.saved_entries(self.store)
        self.assertEqual((entry["video_id"], entry["music_url"]), ("v1", youtube.music_video_url("v1")))

    def test_a_kept_lookup_says_how_old_a_saved_link_is_when_the_song_does_not(self):
        self._write_config({})
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=self._videos())
        for days, video_id, age_days, shown in (
            (5, "kept", 31, ""),             # found long before it was saved
            (40, "kept", 1, "kept"),         # asked about since
            (5, "other", 31, "kept"),        # a lookup of another video says nothing of this one
        ):
            self.store = type(self.store)(self.cache_path.with_name(f"saved-{days}-{age_days}.jsonl"))
            self._kept_on_file(video_id, age=age_days * 86400)
            client.cache = youtube.FileVideoCache(self.cache_path)
            self._saved_before("Puppet", "kept", days=days)
            (entry,) = client.saved_entries(self.store)
            self.assertEqual(entry["video_id"], shown, (days, video_id, age_days))

    def test_sync_asks_nothing_about_an_id_saved_lately(self):
        self._connected_config()
        self._saved_before("Puppet", "v1", days=5, status="pending")
        opener = FakeOpener(lambda req: json_resp({"id": "PL1", "items": []}))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        self.assertEqual(client.sync_pending(self.store)["synced"], 1)
        self.assertNotIn("videos", self._asked(opener))

    def test_a_video_found_gone_stays_due_until_it_is_replaced(self):
        self._connected_config()

        def gone_and_no_search(req, timeout):
            if "/search?" in req.full_url:
                return json_resp({"error": {"errors": [{"reason": "quotaExceeded"}]}}, status=403)
            return json_resp({"items": []})

        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=gone_and_no_search)
        for first in ("saved_entries", "sync_pending"):
            self.store = type(self.store)(self.cache_path.with_name(f"saved-{first}.jsonl"))
            self._kept_on_file("gone", age=31 * 86400)
            client.cache = youtube.FileVideoCache(self.cache_path)
            self._saved_before("Puppet", "gone", days=5, status="pending")
            getattr(client, first)(self.store)
            (listed,) = client.saved_entries(self.store)
            self.assertEqual((listed["video_id"], listed["link_hidden"]), ("", True), first)
            client.sync_pending(self.store)         # and does not add the dead id
            self.assertEqual(self.store.find("Puppet", "SAULT")["playlist_status"], "error", first)
        self.assertNotIn("link_hidden", self.store.find("Puppet", "SAULT"))      # said, never stored

    def test_an_old_saved_link_is_left_out_when_youtube_cannot_be_asked(self):
        self._write_config({})
        self._saved_before("One", "v1")
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=self._videos())
        (entry,) = client.saved_entries(self.store)
        self.assertEqual((entry["video_id"], entry["url"], entry["music_url"]), ("", "", ""))
        self.assertTrue(entry["link_hidden"])
        self.assertEqual(self.store.find("One", "SAULT")["video_id"], "v1")     # still on file

    def test_sync_asks_about_an_old_id_before_adding_it(self):
        self._connected_config()
        self._saved_before("Puppet", "gone", status="error", error="transient")
        calls = self._videos(search=[yt_item("new1", "Puppet", "SAULT - Topic")])
        added = []

        def handle(req, timeout):
            if "/playlistItems?" in req.full_url:
                added.append(json.loads(req.data)["snippet"]["resourceId"]["videoId"])
                return json_resp({"id": "pli"})
            return calls(req, timeout)

        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=handle)
        self.assertEqual(client.sync_pending(self.store)["synced"], 1)
        self.assertEqual(added, ["new1"])
        self.assertEqual(self._asked(calls), ["videos", "search"])

    def test_find_video_with_api_key_and_miss_cache_ttl(self):
        self._write_config({"youtube": {"api_key": "key-only"}})
        opener = FakeOpener(lambda req: json_resp({"items": []}))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)

        with mock.patch("onair.youtube.time.time", return_value=10000):
            self.assertIsNone(client.find_video("Obscure", "Track"))
            self.assertEqual(len(opener.calls), 1)
            self.assertIn("key=key-only", opener.calls[0]["url"])

        # Within 6 hours: cached miss, no HTTP call
        with mock.patch("onair.youtube.time.time", return_value=10000 + 3600):
            self.assertIsNone(client.find_video("Obscure", "Track"))
            self.assertEqual(len(opener.calls), 1)

        # Past 6 hours: re-queries YouTube
        with mock.patch("onair.youtube.time.time", return_value=10000 + youtube.MISS_CACHE_TTL + 5):
            self.assertIsNone(client.find_video("Obscure", "Track"))
            self.assertEqual(len(opener.calls), 2)

    def test_find_video_unconfigured_and_quota_exceeded(self):
        client = youtube.YouTubeClient(self.config_path, self.cache_path)
        with self.assertRaises(youtube.YouTubeError) as ctx:
            client.find_video("SAULT", "Puppet")
        self.assertEqual(ctx.exception.code, "not_configured")

        self._connected_config()
        quota_body = {
            "error": {
                "code": 403,
                "message": "The request cannot be completed because you have exceeded your quota.",
                "errors": [{"reason": "quotaExceeded"}],
            }
        }
        opener = FakeOpener(lambda req: json_resp(quota_body, status=403))
        client2 = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        with self.assertRaises(youtube.YouTubeError) as ctx2:
            client2.find_video("SAULT", "Puppet")
        self.assertEqual(ctx2.exception.code, "quota_exceeded")

    # ---- playlists ----------------------------------------------------------
    def test_ensure_playlist_finds_existing_case_insensitively(self):
        self._connected_config(playlist_id="", playlist_name="On Air")
        opener = FakeOpener(lambda req: json_resp({
            "items": [
                {"id": "PL-other", "snippet": {"title": "Workout"}},
                {"id": "PL-found", "snippet": {"title": "on air"}},
            ]
        }))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        pid, purl = client.ensure_playlist()
        self.assertEqual(pid, "PL-found")
        self.assertEqual(purl, "https://music.youtube.com/playlist?list=PL-found")
        self.assertEqual(len(opener.calls), 1)

        # Subsequent call uses persisted playlist_id without network
        pid2, _ = client.ensure_playlist()
        self.assertEqual(pid2, "PL-found")
        self.assertEqual(len(opener.calls), 1)

    def test_ensure_playlist_creates_private_playlist_when_missing(self):
        self._connected_config(playlist_id="", playlist_name="On Air")

        def handle(req):
            if req["method"] == "GET" and "/playlists?" in req["url"]:
                return json_resp({"items": []})
            if req["method"] == "POST" and "/playlists?" in req["url"]:
                payload = json.loads(req["body"])
                self.assertEqual(payload["snippet"]["title"], "On Air")
                self.assertEqual(payload["status"]["privacyStatus"], "private")
                return json_resp({"id": "PL-new"})
            raise AssertionError(f"Unexpected request: {req}")

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        pid, purl = client.ensure_playlist()
        self.assertEqual(pid, "PL-new")
        self.assertEqual(purl, "https://music.youtube.com/playlist?list=PL-new")

    def test_add_to_playlist_recovers_from_externally_deleted_playlist(self):
        self._connected_config(playlist_id="PL-deleted")
        insert_attempts = []

        def handle(req):
            if req["method"] == "POST" and "/playlistItems?" in req["url"]:
                payload = json.loads(req["body"])
                pid = payload["snippet"]["playlistId"]
                insert_attempts.append(pid)
                if pid == "PL-deleted":
                    return json_resp({"error": {"code": 404, "message": "Playlist not found"}}, status=404)
                return json_resp({"id": "PLI-recreated"})
            if req["method"] == "GET" and "/playlists?" in req["url"]:
                return json_resp({"items": []})
            if req["method"] == "POST" and "/playlists?" in req["url"]:
                return json_resp({"id": "PL-rebuilt"})
            raise AssertionError(f"Unexpected request: {req}")

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        res = client.add_to_playlist("vid-99")
        self.assertEqual(insert_attempts, ["PL-deleted", "PL-rebuilt"])
        self.assertEqual(res["playlist_id"], "PL-rebuilt")
        self.assertEqual(res["playlist_item_id"], "PLI-recreated")
        self.assertEqual(client.status()["playlist_id"], "PL-rebuilt")

    # ---- save_song ----------------------------------------------------------
    def test_save_song_disconnected_records_pending(self):
        client = youtube.YouTubeClient(self.config_path, self.cache_path)
        res = client.save_song("KEXP 90.3", "Puppet", "SAULT", "Chapter 1", store=self.store)
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "saved_locally")
        self.assertTrue(res["needs_setup"])
        self.assertEqual(res["entry"]["playlist_status"], "pending")
        self.assertEqual(len(self.store.pending()), 1)

    def test_save_song_connected_adds_and_handles_already_saved(self):
        self._connected_config()

        def handle(req):
            if "/search?" in req["url"]:
                return json_resp({"items": [yt_item("v-puppet", "Puppet", "SAULT - Topic")]})
            if "/playlistItems?" in req["url"]:
                return json_resp({"id": "pli-1"})
            raise AssertionError(f"Unexpected request: {req}")

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        res = client.save_song("KEXP 90.3", "Puppet", "SAULT", store=self.store)
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "added")
        self.assertFalse(res["needs_setup"])
        self.assertEqual(res["entry"]["video_id"], "v-puppet")
        self.assertEqual(res["entry"]["playlist_item_id"], "pli-1")
        self.assertEqual(res["playlist_url"], "https://music.youtube.com/playlist?list=PL-existing")
        calls_before = len(opener.calls)

        # Second tap returns already_saved with zero API calls
        res2 = client.save_song("KEXP 90.3", "Puppet (Remastered)", "SAULT", store=self.store)
        self.assertEqual(res2["status"], "already_saved")
        self.assertFalse(res2["needs_setup"])
        self.assertEqual(len(opener.calls), calls_before)

    def test_save_song_no_match(self):
        self._connected_config()
        opener = FakeOpener(lambda req: json_resp({"items": []}))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        res = client.save_song("WWOZ", "Live Studio Improv", "Unknown", store=self.store)
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "no_match")
        self.assertEqual(res["entry"]["playlist_status"], "no_match")
        self.assertEqual(self.store.pending(), [])

    def test_save_song_api_error_never_loses_save(self):
        self._connected_config()
        opener = FakeOpener(lambda req: json_resp(
            {"error": {"code": 403, "message": "Quota exceeded", "errors": [{"reason": "quotaExceeded"}]}},
            status=403,
        ))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        res = client.save_song("KEXP", "Wildfires", "SAULT", store=self.store)
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "saved_locally")
        self.assertFalse(res["needs_setup"])
        self.assertIn("Quota exceeded", res["warning"])
        self.assertEqual(res["entry"]["playlist_status"], "error")
        self.assertEqual(len(self.store.pending()), 1)

    def test_save_song_auth_expired_sets_needs_setup(self):
        self._connected_config(access_token="expired", expires_at=time.time() - 10)
        opener = FakeOpener(lambda req: json_resp({"error": "invalid_grant"}, status=400))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        res = client.save_song("KEXP", "Wildfires", "SAULT", store=self.store)
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "saved_locally")
        self.assertTrue(res["needs_setup"])
        self.assertEqual(res["entry"]["playlist_status"], "error")

    # ---- sync_pending -------------------------------------------------------
    def test_sync_pending_chronological_reuses_video_id_and_stops_on_quota(self):
        checked = int(time.time())
        with mock.patch("onair.saved.time.time", side_effect=[100, 200, 300, 400]):
            self.store.record("KEXP", "First Song", "Artist A", video_id="pre-vid",
                              url=youtube.video_url("pre-vid"), music_url=youtube.music_video_url("pre-vid"),
                              matched_at=checked, playlist_status="error", error="transient")
            self.store.record("KEXP", "Missing Song", "Artist B", playlist_status="pending")
            self.store.record("KEXP", "Quota Song", "Artist C", playlist_status="pending")
            self.store.record("KEXP", "After Quota", "Artist D", playlist_status="pending")

        self._connected_config()
        order = []

        def handle(req):
            if "/search?" in req["url"]:
                q = urllib.parse.parse_qs(urllib.parse.urlparse(req["url"]).query)["q"][0]
                order.append(f"search:{q}")
                if "Missing Song" in q:
                    return json_resp({"items": []})
                if "Quota Song" in q:
                    return json_resp(
                        {"error": {"code": 403, "message": "Quota", "errors": [{"reason": "quotaExceeded"}]}},
                        status=403,
                    )
                raise AssertionError(f"Should have stopped before searching {q}")
            if "/playlistItems?" in req["url"]:
                vid = json.loads(req["body"])["snippet"]["resourceId"]["videoId"]
                order.append(f"add:{vid}")
                return json_resp({"id": f"pli-{vid}"})
            raise AssertionError(f"Unexpected request: {req}")

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        res = client.sync_pending(self.store)

        self.assertEqual(order, [
            "add:pre-vid",
            "search:Artist B Missing Song",
            "search:Artist C Quota Song",
        ])
        self.assertEqual(res["synced"], 1)
        self.assertEqual(res["no_match"], 1)
        self.assertEqual(res["failed"], 1)
        self.assertEqual(res["remaining"], 2)  # Quota Song (error) + After Quota (pending)
        self.assertEqual(self.store.find("First Song", "Artist A")["playlist_status"], "added")
        self.assertEqual(self.store.find("Missing Song", "Artist B")["playlist_status"], "no_match")
        self.assertEqual(self.store.find("Quota Song", "Artist C")["playlist_status"], "error")
        self.assertEqual(self.store.find("After Quota", "Artist D")["playlist_status"], "pending")

    def test_401_triggers_one_token_refresh_and_retry(self):
        self._connected_config(access_token="revoked-tok", expires_at=time.time() + 3600)
        attempts = []

        def handle(req):
            attempts.append((req["url"], req["headers"].get("authorization")))
            if req["url"] == youtube.TOKEN_URL:
                return json_resp({"access_token": "reissued-tok", "expires_in": 3600})
            if req["headers"].get("authorization") == "Bearer revoked-tok":
                return json_resp({"error": {"code": 401, "message": "Invalid Credentials"}}, status=401)
            return json_resp({"items": [yt_item("v1", "Puppet", "SAULT - Topic")]})

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        match = client.find_video("SAULT", "Puppet")
        self.assertEqual(match["video_id"], "v1")
        self.assertEqual(len(attempts), 3)

    def test_save_song_adds_best_guess_even_when_not_high_confidence(self):
        self._connected_config()

        def handle(req):
            if "/search?" in req["url"]:
                return json_resp({"items": [yt_item("v-cover", "SAULT - Puppet (Piano Cover)", "PianoCovers")]})
            if "/playlistItems?" in req["url"]:
                return json_resp({"id": "pli-guess"})
            raise AssertionError(f"Unexpected request: {req}")

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        res = client.save_song("KEXP", "Puppet", "SAULT", store=self.store)
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "added")
        self.assertEqual(res["entry"]["video_id"], "v-cover")

    def test_wiim_load_devices_preserves_youtube_config_and_0600_mode(self):
        self._write_config({"leader": "BeatBaton", "auto_join": True, "devices": []})
        client = youtube.YouTubeClient(self.config_path, self.cache_path)

        def fake_sweep(subnets, skip=()):
            # Simulate YouTube credentials being saved concurrently during a network sweep.
            client.save_credentials(client_id="cid-live", client_secret="csec-live", playlist_name="On Air")
            return [wiim.WiiM("192.168.1.42", "BeatBaton", "WiiM_Pro")]

        with mock.patch.object(wiim, "probe_known", return_value=[]), \
                mock.patch.object(wiim, "local_subnet", return_value="192.168.1"), \
                mock.patch.object(wiim, "sweep", side_effect=fake_sweep):
            devices = wiim.load_devices(self.config_path, scan="always")

        self.assertEqual(len(devices), 1)
        self.assertEqual(devices[0].ip, "192.168.1.42")
        cfg = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.assertEqual(cfg["leader"], "BeatBaton")
        self.assertEqual(cfg["auto_join"], True)
        self.assertEqual(cfg["devices"], [{"ip": "192.168.1.42", "name": "BeatBaton", "model": "WiiM_Pro"}])
        self.assertEqual(cfg["youtube"]["client_id"], "cid-live")
        self.assertEqual(cfg["youtube"]["client_secret"], "csec-live")
        mode = stat.S_IMODE(os.stat(self.config_path).st_mode)
        self.assertEqual(mode, 0o600)

    def test_auth_expired_persisted_on_invalid_grant_and_cleared_on_exchange(self):
        self._connected_config(access_token="expired-tok", expires_at=time.time() - 10)
        mode = {"phase": "fail"}

        def handle(req):
            if mode["phase"] == "fail":
                return json_resp({"error": "invalid_grant", "error_description": "Token revoked"}, status=400)
            return json_resp({"access_token": "brand-new", "refresh_token": "new-ref", "expires_in": 3600})

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)

        with self.assertRaises(youtube.YouTubeError) as ctx:
            client._access_token()
        self.assertEqual(ctx.exception.code, "auth_expired")

        st = client.status()
        self.assertFalse(st["connected"])
        self.assertTrue(st["auth_expired"])
        self.assertFalse(st["has_search"])
        persisted = json.loads(self.config_path.read_text(encoding="utf-8"))["youtube"]
        self.assertTrue(persisted["auth_expired"])
        self.assertEqual(persisted["access_token"], "")

        mode["phase"] = "ok"
        st2 = client.exchange_code("fresh-code", "http://127.0.0.1/cb")
        self.assertTrue(st2["connected"])
        self.assertFalse(st2["auth_expired"])
        self.assertTrue(st2["has_search"])

    def test_persistent_401_after_refresh_marks_auth_expired(self):
        self._connected_config(access_token="stale-tok", expires_at=time.time() + 3600)

        def handle(req):
            if req["url"] == youtube.TOKEN_URL:
                return json_resp({"access_token": "still-rejected", "expires_in": 3600})
            return json_resp({"error": {"code": 401, "message": "Invalid Credentials"}}, status=401)

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        with self.assertRaises(youtube.YouTubeError) as ctx:
            client.find_video("SAULT", "Puppet")
        self.assertEqual(ctx.exception.code, "auth_expired")
        st = client.status()
        self.assertFalse(st["connected"])
        self.assertTrue(st["auth_expired"])

    def test_min_save_score_rejects_unrelated_videos(self):
        self._connected_config()
        opener = FakeOpener(lambda req: json_resp({
            "items": [
                yt_item("v-junk", "10 Minute Full Body Workout At Home", "Fitness Channel"),
                yt_item("v-junk2", "How To Bake Sourdough Bread Tutorial", "Bakery"),
            ]
        }))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        self.assertIsNone(client.find_video("SAULT", "Puppet"))

        # save_song treats below-floor results as no_match without inserting into playlist
        client2 = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        res = client2.save_song("KEXP", "Puppet", "SAULT", store=self.store)
        self.assertEqual(res["status"], "no_match")
        self.assertEqual(len(opener.calls), 1)

    def test_low_confidence_cache_expires_after_miss_ttl(self):
        self._connected_config()
        calls = {"n": 0}

        def handle(req):
            calls["n"] += 1
            if calls["n"] == 1:
                return json_resp({"items": [yt_item("v-cover", "SAULT - Puppet (Piano Cover)", "PianoCovers")]})
            return json_resp({"items": [yt_item("v-topic", "Puppet", "SAULT - Topic")]})

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)

        with mock.patch("onair.youtube.time.time", return_value=20000):
            first = client.find_video("SAULT", "Puppet")
            self.assertEqual(first["video_id"], "v-cover")
            self.assertFalse(first["confident"])
            self.assertEqual(len(opener.calls), 1)

        # Within MISS_CACHE_TTL: served from cache
        with mock.patch("onair.youtube.time.time", return_value=20000 + 3600):
            cached = client.find_video("SAULT", "Puppet")
            self.assertEqual(cached["video_id"], "v-cover")
            self.assertEqual(len(opener.calls), 1)

        # Past MISS_CACHE_TTL: re-queried and upgraded to confident official match
        with mock.patch("onair.youtube.time.time", return_value=20000 + youtube.MISS_CACHE_TTL + 5):
            refreshed = client.find_video("SAULT", "Puppet")
            self.assertEqual(refreshed["video_id"], "v-topic")
            self.assertTrue(refreshed["confident"])
            self.assertEqual(len(opener.calls), 2)

    def test_concurrent_refresh_and_save_deduplicate_requests(self):
        self._connected_config(access_token="expired-tok", expires_at=time.time() - 10, playlist_id="")
        counts = {"token": 0, "create_pl": 0, "insert": 0}
        count_lock = threading.Lock()

        def handle(req):
            if req["url"] == youtube.TOKEN_URL:
                time.sleep(0.05)
                with count_lock:
                    counts["token"] += 1
                return json_resp({"access_token": "fresh-tok", "expires_in": 3600})
            if "/search?" in req["url"]:
                return json_resp({"items": [yt_item("v-puppet", "Puppet", "SAULT - Topic")]})
            if req["method"] == "GET" and "/playlists?" in req["url"]:
                return json_resp({"items": []})
            if req["method"] == "POST" and "/playlists?" in req["url"]:
                time.sleep(0.05)
                with count_lock:
                    counts["create_pl"] += 1
                return json_resp({"id": "PL-once"})
            if req["method"] == "POST" and "/playlistItems?" in req["url"]:
                with count_lock:
                    counts["insert"] += 1
                return json_resp({"id": "pli-once"})
            raise AssertionError(f"Unexpected request: {req}")

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        results = []
        errors = []
        barrier = threading.Barrier(4)

        def worker():
            try:
                barrier.wait()
                results.append(client.save_song("KEXP", "Puppet", "SAULT", store=self.store))
            except Exception as exc:
                errors.append(exc)

        threads = [threading.Thread(target=worker) for _ in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(errors, [])
        self.assertEqual(counts["token"], 1)
        self.assertEqual(counts["create_pl"], 1)
        self.assertEqual(counts["insert"], 1)
        statuses = sorted(r["status"] for r in results)
        self.assertEqual(statuses, ["added", "already_saved", "already_saved", "already_saved"])

    def test_video_not_found_404_does_not_wipe_playlist_id(self):
        self._connected_config(playlist_id="PL-keep")
        err_body = {"error": {"code": 404, "message": "Video not found.", "errors": [{"reason": "videoNotFound"}]}}
        opener = FakeOpener(lambda req: json_resp(err_body, status=404))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        with self.assertRaises(youtube.YouTubeError) as ctx:
            client.add_to_playlist("deleted-vid")
        self.assertEqual(ctx.exception.code, "video_not_found")
        self.assertEqual(client.status()["playlist_id"], "PL-keep")
        self.assertEqual(len(opener.calls), 1)

    def test_ensure_playlist_follows_pagination(self):
        self._connected_config(playlist_id="", playlist_name="On Air")

        def handle(req):
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(req["url"]).query)
            if qs.get("pageToken") == ["page-2"]:
                return json_resp({"items": [{"id": "PL-page2", "snippet": {"title": "On Air"}}]})
            return json_resp({
                "items": [{"id": "PL-1", "snippet": {"title": "Other"}}],
                "nextPageToken": "page-2",
            })

        opener = FakeOpener(handle)
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        pid, _ = client.ensure_playlist()
        self.assertEqual(pid, "PL-page2")
        self.assertEqual(len(opener.calls), 2)

    def test_http_exception_raises_youtube_error(self):
        import http.client
        self._connected_config()
        client = youtube.YouTubeClient(self.config_path, self.cache_path)
        with mock.patch.object(youtube.urllib.request, "urlopen", side_effect=http.client.BadStatusLine("bad")):
            with self.assertRaises(youtube.YouTubeError) as ctx:
                client.find_video("SAULT", "Puppet")
        self.assertEqual(ctx.exception.code, "network_error")

    def test_search_cache_prunes_oldest_entries_above_limit(self):
        self._connected_config()
        opener = FakeOpener(lambda req: json_resp({"items": [yt_item("v-new", "Newest", "Artist - Topic")]}))
        client = youtube.YouTubeClient(self.config_path, self.cache_path, opener=opener)
        client.cache._entries = {f"old-{i}": {"found": False, "cached_at": i} for i in range(10)}
        with mock.patch.object(youtube, "MAX_CACHE_ENTRIES", 5):
            client.find_video("Artist", "Newest")
        saved_cache = json.loads(self.cache_path.read_text(encoding="utf-8"))
        self.assertEqual(len(saved_cache), 5)
        self.assertIn(youtube.normalize_song_key("Newest", "Artist"), saved_cache)
        self.assertNotIn("old-0", saved_cache)


class MemoryCredentials:
    """One user's settings, as a database row would hold them."""

    def __init__(self, **values):
        self.values = values

    def read(self):
        return dict(self.values)

    def update(self, change):
        change(self.values)


class MemoryCache(dict):
    def put(self, key, entry):
        self[key] = entry


class InjectedStoresTests(unittest.TestCase):
    """The client with its credentials and cache held elsewhere: no config.json, no youtube_cache.json."""

    def setUp(self):
        for name in ("read_config", "update_config"):
            patcher = mock.patch.object(youtube.config, name, side_effect=AssertionError("a file was touched"))
            patcher.start()
            self.addCleanup(patcher.stop)
        patcher = mock.patch.object(youtube, "_atomic_write_json", side_effect=AssertionError("a file was written"))
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_a_server_key_searches_and_two_clients_share_the_lookup(self):
        cache = MemoryCache()
        opener = FakeOpener(lambda req: json_resp({"items": [yt_item("v1", "Puppet", "SAULT - Topic")]}))
        client = youtube.YouTubeClient(credentials=MemoryCredentials(api_key="k"), cache=cache, opener=opener)
        self.assertEqual(client.find_video("SAULT", "Puppet")["video_id"], "v1")
        other = youtube.YouTubeClient(credentials=MemoryCredentials(), cache=cache, opener=opener)
        self.assertEqual(other.find_video("SAULT", "Puppet")["video_id"], "v1")
        self.assertEqual(len(opener.calls), 1)
        entry = cache[youtube.normalize_song_key("Puppet", "SAULT")]
        self.assertEqual((entry["found"], entry["result"]["video_id"]), (True, "v1"))

    def test_a_miss_is_kept_as_a_miss(self):
        cache = MemoryCache()
        client = youtube.YouTubeClient(credentials=MemoryCredentials(api_key="k"), cache=cache,
                                       opener=FakeOpener(lambda req: json_resp({"items": []})))
        self.assertIsNone(client.find_video("SAULT", "Puppet"))
        self.assertEqual([entry["found"] for entry in cache.values()], [False])

    def test_refresh_and_playlist_are_saved_to_the_users_own_record(self):
        def answer(req):
            if req["url"] == youtube.TOKEN_URL:
                return json_resp({"access_token": "fresh", "expires_in": 3600, "refresh_token": "rotated"})
            if req["url"].startswith(youtube.API_BASE + "/playlistItems"):
                return json_resp({"id": "item-1"})
            if req["method"] == "POST":
                return json_resp({"id": "PL-new"})
            return json_resp({"items": []})

        mine = MemoryCredentials(client_id="c", client_secret="s", access_token="old", refresh_token="r", expires_at=1)
        yours = MemoryCredentials(client_id="c", client_secret="s", refresh_token="yours")
        client = youtube.YouTubeClient(credentials=mine, cache=MemoryCache(), opener=FakeOpener(answer))
        self.assertEqual(client.add_to_playlist("v1")["playlist_item_id"], "item-1")
        self.assertEqual((mine.values["access_token"], mine.values["refresh_token"], mine.values["playlist_id"]),
                         ("fresh", "rotated", "PL-new"))
        self.assertGreater(mine.values["expires_at"], time.time())
        self.assertEqual(client.ensure_playlist()[0], "PL-new")
        self.assertEqual(yours.values, {"client_id": "c", "client_secret": "s", "refresh_token": "yours"})

    def test_a_refused_refresh_is_remembered_there_too(self):
        mine = MemoryCredentials(client_id="c", client_secret="s", refresh_token="r")
        client = youtube.YouTubeClient(credentials=mine, cache=MemoryCache(),
                                       opener=FakeOpener(lambda req: json_resp({"error": "invalid_grant"}, 400)))
        with self.assertRaises(youtube.YouTubeError) as ctx:
            client.ensure_playlist()
        self.assertEqual(ctx.exception.code, "auth_expired")
        self.assertTrue(client.status()["auth_expired"])

    def test_leaving_the_cache_out_is_an_error_and_not_a_file(self):
        with self.assertRaises(TypeError):
            youtube.YouTubeClient(credentials=MemoryCredentials())
        with self.assertRaises(TypeError):
            youtube.YouTubeClient()


if __name__ == "__main__":
    unittest.main()
