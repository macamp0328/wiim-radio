"""Saved songs log: tracks the listener wants to remember and sync to YouTube Music.

Each saved song is stored as one JSON line in saved.jsonl (in the same data folder
as config.json). Deduplication uses normalized title + artist words so minor punctuation,
accents, or "feat." differences map to the same entry. Rewrites are atomic via a temporary
file and os.replace.

Standard library only.
"""
import hashlib
import json
import os
import tempfile
import threading
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from onair.nowplaying import words


def normalize_song_key(title: str, artist: str = "") -> str:
    """Stable lookup key for a song across minor spelling, accent, and feat. variations."""
    found = sorted(set(words(title or "") + words(artist or "")))
    return " ".join(found) if found else (title or "").strip().lower()


def _song_id(title: str, artist: str = "") -> str:
    key = normalize_song_key(title, artist)
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]


class SavedSongs:
    def __init__(self, path):
        self.path = Path(path)
        self._lock = threading.Lock()
        self._entries: Dict[str, dict] = {}

    def load(self) -> None:
        """Read JSONL entries from disk, skipping blank or corrupt lines and keeping the
        newest state for each entry id."""
        loaded: Dict[str, dict] = {}
        try:
            lines = self.path.read_text(encoding="utf-8").splitlines()
        except OSError:
            with self._lock:
                self._entries = {}
            return
        for line in lines:
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            if not isinstance(entry, dict):
                continue
            eid = entry.get("id")
            if not isinstance(eid, str) or not eid or not isinstance(entry.get("title"), str):
                continue
            loaded[eid] = entry
        with self._lock:
            self._entries = loaded

    def entries(self) -> List[dict]:
        """Return shallow copies of all saved songs, newest first."""
        with self._lock:
            ordered = sorted(
                enumerate(self._entries.values()),
                key=lambda pair: (pair[1].get("saved_at", 0), pair[0]),
                reverse=True,
            )
            return [dict(entry) for _, entry in ordered]

    def count(self) -> int:
        with self._lock:
            return len(self._entries)

    def find(self, title: str, artist: str = "") -> Optional[dict]:
        eid = _song_id(title, artist)
        with self._lock:
            entry = self._entries.get(eid)
            return dict(entry) if entry is not None else None

    def is_saved(self, title: str, artist: str = "") -> bool:
        return self.find(title, artist) is not None

    def record(
        self,
        station: str,
        title: str,
        artist: str = "",
        album: str = "",
        video_id: str = "",
        url: str = "",
        music_url: str = "",
        playlist_status: str = "pending",
        playlist_item_id: str = "",
        error: str = "",
        matched_at: int = 0,
    ) -> Tuple[dict, bool]:
        """Save a song or update an existing saved entry. Returns (entry_copy, is_new). `matched_at` is
        when YouTube last answered for `video_id`; `youtube.py` says what stands in for it when it is 0."""
        eid = _song_id(title, artist)
        with self._lock:
            existing = self._entries.get(eid)
            if existing is not None:
                updates = {
                    "video_id": video_id,
                    "url": url,
                    "music_url": music_url,
                    "matched_at": matched_at,
                    "playlist_status": playlist_status,
                    "playlist_item_id": playlist_item_id,
                    "error": error,
                }
                for key, value in updates.items():
                    if value:
                        existing[key] = value
                if playlist_status in ("added", "pending", "no_match") and not error:
                    existing["error"] = ""
                self._persist_unlocked()
                return dict(existing), False

            entry = {
                "id": eid,
                "saved_at": int(time.time()),
                "station": (station or "").strip(),
                "title": (title or "").strip(),
                "artist": (artist or "").strip(),
                "album": (album or "").strip(),
                "video_id": video_id or "",
                "url": url or "",
                "music_url": music_url or "",
                "matched_at": matched_at,
                "playlist_status": playlist_status or "pending",
                "playlist_item_id": playlist_item_id or "",
                "error": error or "",
            }
            self._entries[eid] = entry
            self._persist_unlocked()
            return dict(entry), True

    def update(self, entry_id: str, if_video_id: Optional[str] = None, **fields) -> Optional[dict]:
        """Update fields on an existing entry by id and persist atomically. With `if_video_id`, only
        while the entry still holds that video: None, and nothing written, once another has changed it."""
        with self._lock:
            entry = self._entries.get(entry_id)
            if entry is None or (if_video_id is not None and entry.get("video_id") != if_video_id):
                return None
            entry.update(fields)
            self._persist_unlocked()
            return dict(entry)

    def pending(self) -> List[dict]:
        """Entries still waiting to be added to the playlist, oldest first."""
        with self._lock:
            waiting = [
                (idx, entry)
                for idx, entry in enumerate(self._entries.values())
                if entry.get("playlist_status") in ("pending", "error")
            ]
            waiting.sort(key=lambda pair: (pair[1].get("saved_at", 0), pair[0]))
            return [dict(entry) for _, entry in waiting]

    def _persist_unlocked(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=str(self.path.parent),
            prefix=self.path.name + ".",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                for entry in self._entries.values():
                    handle.write(json.dumps(entry, ensure_ascii=False) + "\n")
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, str(self.path))
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise
