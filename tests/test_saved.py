"""Offline tests for saved songs persistence (saved.py).
Run from the project folder:  python3 -m unittest tests.test_saved
"""
import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import saved  # noqa: E402


class NormalizeKeyTests(unittest.TestCase):
    def test_same_song_with_punctuation_accents_and_feat_matches(self):
        a = saved.normalize_song_key("Déjà Vu (Remastered 2021)", "Crosby, Stills & Nash")
        b = saved.normalize_song_key("Deja Vu feat. Guest", "Crosby Stills and Nash")
        self.assertEqual(a, b)

    def test_one_string_title_matches_split_title_and_artist(self):
        a = saved.normalize_song_key("SAULT - Puppet")
        b = saved.normalize_song_key("Puppet", "SAULT")
        self.assertEqual(a, b)

    def test_fallback_when_words_empty(self):
        self.assertEqual(saved.normalize_song_key("  The  "), "the")
        self.assertEqual(saved.normalize_song_key("!!!"), "!!!")


class SavedSongsTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.path = self.folder / "saved.jsonl"
        self.store = saved.SavedSongs(self.path)

    def test_load_missing_file_is_empty(self):
        self.store.load()
        self.assertEqual(self.store.count(), 0)
        self.assertEqual(self.store.entries(), [])
        self.assertEqual(self.store.pending(), [])

    def test_record_new_and_reload(self):
        with mock.patch("onair.saved.time.time", return_value=1700000100):
            entry, is_new = self.store.record(
                " KEXP 90.3 ",
                " Puppet ",
                artist=" SAULT ",
                album=" Chapter 1 ",
            )
        self.assertTrue(is_new)
        self.assertEqual(entry["saved_at"], 1700000100)
        self.assertEqual(entry["station"], "KEXP 90.3")
        self.assertEqual(entry["title"], "Puppet")
        self.assertEqual(entry["artist"], "SAULT")
        self.assertEqual(entry["album"], "Chapter 1")
        self.assertEqual(entry["playlist_status"], "pending")
        self.assertEqual(len(entry["id"]), 12)
        self.assertTrue(self.store.is_saved("Puppet", "SAULT"))
        self.assertEqual(self.store.count(), 1)

        reloaded = saved.SavedSongs(self.path)
        reloaded.load()
        self.assertEqual(reloaded.count(), 1)
        self.assertEqual(reloaded.find("Puppet", "SAULT"), entry)

    def test_record_deduplicates_and_updates_non_empty_fields(self):
        first, is_new = self.store.record(
            "KEXP 90.3",
            "Déjà Vu",
            artist="Crosby, Stills & Nash",
            playlist_status="error",
            error="Temporary error",
        )
        self.assertTrue(is_new)

        second, is_new_again = self.store.record(
            "KCRW",
            "Deja Vu (Remastered)",
            artist="Crosby Stills and Nash",
            video_id="vid123",
            url="https://www.youtube.com/watch?v=vid123",
            music_url="https://music.youtube.com/watch?v=vid123",
            playlist_status="added",
            playlist_item_id="item456",
        )
        self.assertFalse(is_new_again)
        self.assertEqual(second["id"], first["id"])
        self.assertEqual(self.store.count(), 1)
        self.assertEqual(second["video_id"], "vid123")
        self.assertEqual(second["playlist_status"], "added")
        self.assertEqual(second["playlist_item_id"], "item456")
        self.assertEqual(second["error"], "")

    def test_record_clears_stale_error_on_no_match_and_pending(self):
        self.store.record("KEXP", "Song One", "Artist A", playlist_status="error", error="Quota exceeded")
        updated_no_match, is_new = self.store.record("KEXP", "Song One", "Artist A", playlist_status="no_match")
        self.assertFalse(is_new)
        self.assertEqual(updated_no_match["playlist_status"], "no_match")
        self.assertEqual(updated_no_match["error"], "")

        self.store.record("KEXP", "Song Two", "Artist B", playlist_status="error", error="Network down")
        updated_pending, is_new2 = self.store.record("KEXP", "Song Two", "Artist B", playlist_status="pending")
        self.assertFalse(is_new2)
        self.assertEqual(updated_pending["playlist_status"], "pending")
        self.assertEqual(updated_pending["error"], "")

    def test_entries_newest_first_and_pending_oldest_first(self):
        with mock.patch("onair.saved.time.time", side_effect=[100, 200, 300, 400]):
            self.store.record("KEXP", "First", "A", playlist_status="pending")
            self.store.record("KEXP", "Second", "B", playlist_status="added")
            self.store.record("KEXP", "Third", "C", playlist_status="error", error="boom")
            self.store.record("KEXP", "Fourth", "D", playlist_status="no_match")

        self.assertEqual([e["title"] for e in self.store.entries()], ["Fourth", "Third", "Second", "First"])
        self.assertEqual([e["title"] for e in self.store.pending()], ["First", "Third"])

    def test_entries_same_second_reversed_insertion_order(self):
        with mock.patch("onair.saved.time.time", return_value=500):
            self.store.record("KEXP", "Alpha", "A")
            self.store.record("KEXP", "Beta", "B")
            self.store.record("KEXP", "Gamma", "C")
        self.assertEqual([e["title"] for e in self.store.entries()], ["Gamma", "Beta", "Alpha"])
        self.assertEqual([e["title"] for e in self.store.pending()], ["Alpha", "Beta", "Gamma"])

    def test_shallow_copies_protect_internal_state(self):
        self.store.record("KEXP", "Puppet", "SAULT")
        found = self.store.find("Puppet", "SAULT")
        found["title"] = "Mutated"
        self.assertEqual(self.store.find("Puppet", "SAULT")["title"], "Puppet")

        listed = self.store.entries()
        listed[0]["artist"] = "Mutated"
        self.assertEqual(self.store.entries()[0]["artist"], "SAULT")

    def test_update_existing_and_missing(self):
        entry, _ = self.store.record("KEXP", "Puppet", "SAULT")
        updated = self.store.update(entry["id"], playlist_status="added", video_id="abc")
        self.assertEqual(updated["playlist_status"], "added")
        self.assertEqual(updated["video_id"], "abc")
        self.assertIsNone(self.store.update("doesnotexist", playlist_status="added"))

        reloaded = saved.SavedSongs(self.path)
        reloaded.load()
        self.assertEqual(reloaded.find("Puppet", "SAULT")["playlist_status"], "added")

    def test_load_recovers_corrupt_lines_and_deduplicates_by_id(self):
        eid = saved._song_id("Puppet", "SAULT")
        lines = [
            "",
            "not json at all",
            json.dumps([1, 2, 3]),
            json.dumps({"id": "missing_title"}),
            json.dumps({"id": eid, "saved_at": 100, "station": "KEXP", "title": "Puppet",
                        "artist": "SAULT", "playlist_status": "pending"}),
            "{truncated line",
            json.dumps({"id": eid, "saved_at": 100, "station": "KEXP", "title": "Puppet",
                        "artist": "SAULT", "playlist_status": "added", "video_id": "v99"}),
        ]
        self.path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        self.store.load()
        self.assertEqual(self.store.count(), 1)
        entry = self.store.find("Puppet", "SAULT")
        self.assertEqual(entry["playlist_status"], "added")
        self.assertEqual(entry["video_id"], "v99")

    def test_atomic_persist_leaves_no_temp_files(self):
        self.store.record("KEXP", "Puppet", "SAULT")
        self.store.record("KEXP", "Wildfires", "SAULT")
        files = [p.name for p in self.folder.iterdir()]
        self.assertEqual(files, ["saved.jsonl"])

    def test_concurrent_records_are_thread_safe(self):
        errors = []

        def worker(idx):
            try:
                self.store.record("KEXP", f"Song {idx}", f"Artist {idx}")
                self.store.entries()
            except Exception as exc:
                errors.append(exc)

        threads = [threading.Thread(target=worker, args=(i,)) for i in range(12)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(errors, [])
        self.assertEqual(self.store.count(), 12)


if __name__ == "__main__":
    unittest.main()
