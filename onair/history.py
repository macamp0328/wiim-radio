"""The song log: what each station played, kept for a month, and for good once a station has left.

The dashboard asks every station what is on air (see NowPlayingCache in live.py) and hands
each answer to History.note. A song or programme not seen before becomes one line of JSON in
history/YYYY-MM-DD.jsonl, a file per day, in the folder that also holds config.json:

    {"seen": 1797624580, "station": "KEXP 90.3", "started": 1797624520, "title": "Puppet",
     "artist": "SAULT", "album": "Chapter 1", "duration": 268}

`genre` is Apple's name for it, on the songs whose length had to be looked up there.

`seen` is when the dashboard first saw it and is always there. `started` is the station's own
start time, present only when its feed gives one, moved later by the station's `delay` trait
where one is known, so it is roughly when the house heard the song begin. `kind` is "programme" for a show, a DJ or a
talk segment; a line without it is a song. Stations are recorded by name, not slot, so moving
a station to another preset does not rewrite its past.

**A station that leaves the lineup** keeps what is on file of it, with no end date, since it may be
added back one day (#257). Its lines are copied to history/kept/YYYY-MM-DD.jsonl when the log is
loaded, so a restart with the new lineup is all it takes, and a day file is deleted only once that
is done. Nobody names such a station: it is any in the files that is not among the stations handed
in, so one given another name counts as gone too. When it is back, its list goes on from those lines.
They stay for good; what it plays from then on is kept a month, like everyone's.

What makes an answer a new play is worked out by `entry_for` and `is_new_play` alone, from plain
dicts, so a song log kept anywhere else (the hosted poller's database) can follow the same rules.

Standard library only.
"""
import json
import os
import re
import tempfile
import threading
import time
from collections import deque
from datetime import date, timedelta
from pathlib import Path
from typing import Deque, Dict, Iterable, List, Optional, Tuple

from onair.nowplaying import PROGRAMME, words

KEEP_DAYS = 31        # day files older than this are deleted
PER_STATION = 10      # how many of each kind are kept in memory and shown
REPLAY_GAP = 600      # the same song with feed start times further apart than this was played again
FLAP_WINDOW = 1200    # a feed that flips back to an earlier answer within this long has not replayed it
LONG_WORK = 600       # no pop song runs this long
AHEAD_SLACK = 300     # a start time further in the future than this is a feed's mistake, not a time
SONG = "song"
TEXT = ("title", "artist", "album", "show", "genre")
DAY_FILE = re.compile(r"\d{4}-\d\d-\d\d")
KEPT = "kept"         # the folder in the log's own for the lines of stations that have left
STATION = re.compile(rb'"station": ("(?:[^"\\]|\\.)*")')    # as json.dumps writes it; quotes in a title are escaped


def entry_for(station_name: str, info: dict, at: float) -> Optional[dict]:
    """The log line for one now-playing answer, or None when it names nothing (a break, no data)."""
    title = str(info.get("title") or "").strip()
    if info.get("note") or not title:
        return None
    entry = {"seen": round(at), "station": station_name}
    started = info.get("started")
    if isinstance(started, (int, float)) and not isinstance(started, bool) and 0 < started <= at + AHEAD_SLACK:
        entry["started"] = round(started)
    for key in TEXT:
        raw = info.get(key)
        val = str(raw).strip() if raw else ""
        if val:
            entry[key] = val
    duration = info.get("duration")
    if isinstance(duration, (int, float)) and not isinstance(duration, bool) and duration > 0:
        entry["duration"] = round(duration)
    if info.get("kind") == PROGRAMME:
        entry["kind"] = PROGRAMME
    return entry


def _key(entry: dict) -> tuple:
    """What makes two answers the same song however the feed spelled them: "Title - Artist" in
    one string, an accent dropped, a "feat." credit added."""
    found = sorted(words(entry.get("title", "")) + words(entry.get("artist", "")))
    return tuple(found) or (entry.get("title", "").strip().lower(),)


def same_play(old: dict, new: dict) -> bool:
    """Is `new` another look at the play already logged as `old`?"""
    if _key(old) != _key(new):
        return False
    a, b = old.get("started"), new.get("started")
    return not (a and b and abs(a - b) > REPLAY_GAP)


def kind_of(entry: dict) -> str:
    """SONG or PROGRAMME: a log line says only the second."""
    return entry.get("kind") or SONG


def is_new_play(entry: dict, recent: Iterable[dict]) -> bool:
    """Is `entry` (from `entry_for`) a play the log does not have yet? `recent` is the end of the
    same station's log, oldest first. Songs and programmes are told apart here, so it may hold
    both, but it must reach back over the last three entries of the entry's own kind."""
    last = [old for old in recent if kind_of(old) == kind_of(entry)][-3:]
    if last and same_play(last[-1], entry):
        return False
    # the two before it: feeds sometimes flip back and forth. For a long work (one with no start time that
    # ran past LONG_WORK) that is counted from when the next one took its place
    for old, after in zip(last, last[1:]):
        long = kind_of(old) == SONG and not old.get("started") and after["seen"] - old["seen"] > LONG_WORK
        left = after["seen"] if long else old["seen"]
        if same_play(old, entry) and entry["seen"] - left < FLAP_WINDOW:
            return False
    return True


def _day(when: float) -> str:
    return time.strftime("%Y-%m-%d", time.localtime(when))


class History:
    def __init__(self, folder, stations: Iterable, keep_days: int = KEEP_DAYS, per_station: int = PER_STATION):
        self.folder = Path(folder)
        self.keep_days, self.per_station = keep_days, per_station
        self._names = [st.name for st in stations]
        self._recent: Dict[Tuple[str, str], Deque[dict]] = {}   # (station, kind) -> entries, newest last
        self._lock = threading.Lock()
        self._today = ""          # the day last written to; a new one triggers a tidy-up
        self._complained = False

    def _list(self, name: str, kind: str) -> Deque[dict]:
        return self._recent.setdefault((name, kind), deque(maxlen=self.per_station))

    # ---- reading back ---------------------------------------------------------
    def _day_files(self, folder: Optional[Path] = None) -> List[Path]:
        try:
            return sorted(p for p in (folder or self.folder).glob("*.jsonl") if DAY_FILE.fullmatch(p.stem))
        except OSError:
            return []

    def _files_to_read(self) -> List[Path]:
        """The day files, and the kept file of each day that has none any more, oldest first. While
        both are there the day file has every line of the kept one."""
        days = {path.stem: path for path in self._day_files(self.folder / KEPT)}
        days.update((path.stem, path) for path in self._day_files())
        return [days[day] for day in sorted(days)]

    def load(self) -> None:
        """Remember the newest entries per station from the day files, newest file first, until
        every station has a full list or the files run out. Without this every restart of the
        dashboard (each deploy is one) would log the song on air a second time."""
        for path in self._day_files():
            self._set_aside(path)
        self.prune()
        found: Dict[Tuple[str, str], List[dict]] = {}          # newest first while reading backwards

        def full(name: str) -> bool:
            songs = len(found.get((name, SONG), []))
            return songs >= self.per_station or (songs == 0 and len(found.get((name, PROGRAMME), [])) >= self.per_station)

        for path in reversed(self._files_to_read()):
            try:
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            if path.parent != self.folder and not any(
                    json.dumps(name, ensure_ascii=False) in text for name in self._names if not full(name)):
                continue                                         # only stations still gone, as is usual
            for line in reversed(text.split("\n")):      # not splitlines: a title may have one of its odd ends
                try:
                    entry = json.loads(line)
                    name, kind = entry["station"], kind_of(entry)
                    entry["seen"], entry["title"]                # a line without these is not one of ours
                except (ValueError, KeyError, TypeError):
                    continue                                     # half a line after a crash: skip it
                if name in self._names and len(found.setdefault((name, kind), [])) < self.per_station:
                    found[(name, kind)].append(entry)
            if all(full(name) for name in self._names):
                break
        with self._lock:
            self._recent = {key: deque(reversed(entries), maxlen=self.per_station) for key, entries in found.items()}

    def recent(self, name: str) -> List[dict]:
        """A station's last songs, newest first. A station that reports no songs at all (a news
        station) gets its last programmes instead."""
        with self._lock:
            songs, programmes = self._list(name, SONG), self._list(name, PROGRAMME)
            return [dict(entry) for entry in reversed(songs or programmes)]

    # ---- writing ----------------------------------------------------------------
    def hold(self, wait: float = 2.0) -> bool:
        """The dashboard is about to end its process without waiting for anything: let a line that is
        being written finish, and let no other start. Returns whether the log was had in time."""
        return self._lock.acquire(timeout=wait)

    def note(self, station, info: dict, at: Optional[float] = None) -> Optional[dict]:
        """Log this answer if it is a play not seen before. Returns the new entry, else None.
        Never raises: the dashboard's cards must not depend on the log."""
        try:
            entry = entry_for(station.name, info, time.time() if at is None else at)
            if not entry:
                return None
            with self._lock:
                recent = self._list(station.name, kind_of(entry))
                if not is_new_play(entry, recent):
                    return None
                recent.append(entry)
                self._write(entry)
            return entry
        except Exception as e:
            self._complain(e)
            return None

    def _write(self, entry: dict) -> None:
        day = _day(entry["seen"])
        try:
            self.folder.mkdir(parents=True, exist_ok=True)
            with open(self.folder / f"{day}.jsonl", "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except OSError as e:
            self._complain(e)
            return
        if day != self._today:
            self._today = day
            self.prune(date(*map(int, day.split("-"))))

    def _set_aside(self, path: Path) -> bool:
        """Copy a day file's lines of stations not in the lineup to the kept file of that day.
        Returns whether they are all there, so whether the day file may go. The kept file is
        replaced in one step and has a line once however often this runs, so the process may end
        at any moment: nothing is lost, nothing is there twice."""
        try:
            data = path.read_bytes()
            gone = {name for name in set(STATION.findall(data)) if json.loads(name) not in self._names}
            if not gone:
                return True
            found = []
            for line in data.splitlines():
                named = STATION.search(line)
                if named and named.group(1) in gone:
                    try:
                        json.loads(line)
                    except ValueError:
                        continue                                 # half a line after a crash
                    found.append(line)
            kept = self.folder / KEPT / path.name
            before = kept.read_bytes().splitlines() if kept.exists() else []
            lines = list(dict.fromkeys(before + found))
            if len(lines) > len(before):
                self._replace(kept, b"".join(line + b"\n" for line in lines))
            return True
        except (OSError, ValueError) as e:
            self._complain(e)
            return False

    @staticmethod
    def _replace(path: Path, data: bytes) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, temp = tempfile.mkstemp(dir=str(path.parent), prefix=path.name + ".", suffix=".tmp")
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())                        # the day file is deleted on the strength of it
            os.replace(temp, path)
        except BaseException:
            Path(temp).unlink(missing_ok=True)
            raise

    def prune(self, today: Optional[date] = None) -> None:
        """Delete day files older than keep_days, once the lines of stations that have left are
        set aside. One where that fails stays, and is tried again the next day or restart."""
        oldest = ((today or date.today()) - timedelta(days=self.keep_days)).isoformat()
        for path in self._day_files():
            if path.stem < oldest and self._set_aside(path):
                try:
                    path.unlink()
                except OSError:
                    pass

    def _complain(self, error: Exception) -> None:
        if not self._complained:            # once: this runs every minute and the log file is small
            self._complained = True
            print(f"{time.strftime('%H:%M')}  Song log not written ({error}); carrying on without it", flush=True)
