#!/usr/bin/env python3
"""On Air: a phone-friendly page showing what each preset station is playing,
with buttons that start a preset on every WiiM streamer in the house, in sync.

    python3 dashboard.py            start the server and print the address to open
    python3 dashboard.py --check    print one round of now-playing data and exit
    python3 dashboard.py --trial    isolated local copy on a free port (safe alongside the real one)

The address is http://onair.local for anything on the same Wi-Fi: the name is announced by
Bonjour while the dashboard runs and follows this computer if its address changes.

Standard library only. Serves on the local network; there is no login, so do not
expose the port to the internet.
"""
import argparse
import gzip
import hashlib
import html
import ipaddress
import json
import os
import re
import secrets
import signal
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from collections import OrderedDict
from concurrent.futures import Future, ThreadPoolExecutor, wait
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from urllib.parse import parse_qs, unquote, urlparse

from house import service, tls, upkeep, webbuild, wiim
from onair import history, icon, nowplaying, place, saved, schedule, traits, youtube
from onair.stations import BY_SLOT, BY_URL, PRESETS, STATIONS, Station
from tools import release

PORT = 8377                  # always served, so an address saved earlier keeps working
WEB_PORT = 80                # also served when it is free, so the address needs no port number
HTTPS_PORT = 443             # served when free and TLS is enabled, for full-screen Android app and native Share
HTTPS_FALLBACK_PORT = 8443   # used if port 443 is busy on this machine
HTTPS_HANDSHAKE_TIMEOUT = 10 # seconds a TLS handshake may take before giving up
TLS_CHECK_SECONDS = 86400    # how often a long-running local CA dashboard checks leaf cert expiry/IP
LOCAL_NAME = "onair.local"   # announced on the home network while the dashboard runs
TRUST_PROXY = False          # trust X-Forwarded-Proto/Host behind a hosted proxy (never enable on direct LAN)
DNS_SD = "/usr/bin/dns-sd"   # Bonjour's command-line tool; part of macOS
NAME_CHECK_SECONDS = 30      # how often to check that the name still points at this computer
HERE = Path(__file__).resolve().parent.parent
STATIC = Path(__file__).resolve().parent / "static"
NEXT = STATIC / "next"       # the built new page (web/), committed by GitHub's release, served at /next/ (see _send_next)
CONFIG = wiim.data_dir(HERE) / "config.json"   # the main checkout, even when run from a git worktree
HISTORY = wiim.data_dir(HERE) / "history"      # the song log, one file per day, kept beside config.json
SAVED_PATH = wiim.data_dir(HERE) / "saved.jsonl"          # songs saved by listeners
YOUTUBE_CACHE = wiim.data_dir(HERE) / "youtube_cache.json"  # cached song-to-video lookups
BACKUPS = wiim.data_dir(HERE) / "backups"      # a streamer's presets as they were, saved before Bring up to date writes
MAX_JSON_BODY = 65536        # max JSON request body accepted by POST endpoints (64 KB)
OAUTH_STATE_TTL = 900        # OAuth CSRF state nonce lifetime in seconds (15 minutes)
REFRESH_SECONDS = 20     # how fresh station data is kept while someone is looking
LOG_SECONDS = 60         # how often the stations are asked when nobody is, so the song log has no holes
STALE_AFTER = 300        # keep showing the last good answer this long when a feed fails
RESCAN_DELAY = 30        # seconds after start before looking for new or moved streamers
STATE_WAIT = 2.0         # longest a page refresh waits for the streamers; a switched-off one must not hold it up
JOIN_PATIENCE = 2.0      # longest Play waits to hear from each other streamer before leaving it out
PLAYING_WAIT = 8.0       # longest a switch stays held, after regrouping, for the leader to say it is playing
PLAYING_POLL = 0.3       # how often it is asked meanwhile
AUTO_JOIN_SECONDS = 10   # how often to look for a streamer that has just been switched on
UPDATE_FIRST = 15        # seconds after start before the first look at GitHub for newer code
UPDATE_SECONDS = 15      # how often to look after that: one small question each time (service._peek)
UPDATE_SLOW = 60         # how often instead while a look cannot be answered or needs a person
SWITCH_PATIENCE = 300    # longest an update waits for a station switch to end before restarting anyway
LEAVE_PATIENCE = 20      # longest the dashboard, asked to exit, waits for a preset write or a station switch
SERVE_POLL = 0.05        # how often a serving port checks whether it was asked to close; Python's own 0.5 s made
                         # every restart wait up to half a second for each of the web and HTTPS ports
BUSY = ("play", "load", "loading")   # player states that mean a streamer is in use
APP_NAME = "On Air"                  # under the icon on a phone's home screen
ICONS = {"/icon-192.png": 192, "/icon-512.png": 512, "/apple-touch-icon.png": 180}   # address -> pixels
NEXT_TYPES = {                # what /next/ serves, by extension: fixed here, not asked of the machine's mime table
    ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".css": "text/css",
    ".json": "application/json", ".map": "application/json", ".webmanifest": "application/manifest+json",
    ".txt": "text/plain", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/vnd.microsoft.icon",
    ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf",
}
NEXT_TEXT = (".html", ".js", ".mjs", ".css", ".json", ".map", ".webmanifest", ".txt", ".svg")   # worth gzipping
NEXT_HASHED = re.compile(r"^assets/[^/]+[-.][A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$")   # the build's names that change with their content
NEXT_NOT_BUILT = (
    "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\">"
    "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>On Air, not built yet</title>"
    "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#14110f;color:#f3ece4;"
    "font:16px/1.5 system-ui,-apple-system,sans-serif;padding:20px;text-align:center}.box{max-width:340px}"
    "h1{font-size:20px;margin:0 0 8px}p{color:#a2978b;margin:0 0 18px}a{color:#ffb347}</style></head><body>"
    "<div class=\"box\"><h1>The new page is not built yet</h1>"
    "<p>It appears here after the next release builds it. Today's page is untouched.</p>"
    "<a href=\"/\">Open On Air</a></div></body></html>"
)


def _accepts_gzip(header: str) -> bool:
    """Does this Accept-Encoding ask for gzip? "" (no header) does not, and neither does `gzip;q=0`.
    `*` speaks for gzip only when gzip is not named; a weight that cannot be read counts as 0; and a client
    that puts plain (`identity`) above gzip gets plain."""
    weights: Dict[str, float] = {}
    for item in header.lower().split(","):
        name, *params = [part.strip() for part in item.split(";")]
        weight = 1.0
        for param in params:
            key, _, value = param.partition("=")
            if key.strip() == "q":
                value = value.strip()
                weight = float(value) if re.fullmatch(r"0(\.\d*)?|1(\.0*)?", value) else 0.0
        if name:
            weights[name] = weight
    wanted = weights.get("gzip", weights.get("x-gzip", weights.get("*", 0.0)))
    return wanted > 0 and wanted >= weights.get("identity", 0.0)


class GzipCache:
    """Gzipped copies of the last few files served, in memory only, so each is compressed once.

    A copy is found by the checksum of the file's bytes, never by its name or time, so a file that
    changed on disk (an update, a build copied in by hand) can never be answered with its old copy."""

    def __init__(self, limit: int = 32):
        self.limit = limit
        self._lock = threading.Lock()
        self._packed: "OrderedDict[bytes, Optional[bytes]]" = OrderedDict()

    def pack(self, data: bytes) -> Optional[bytes]:
        """`data` gzipped, or None when that would not make it smaller."""
        key = hashlib.sha256(data).digest()
        with self._lock:         # held while compressing (some 10 ms), so two phones at once do the work once
            if key not in self._packed:
                packed = gzip.compress(data, mtime=0)
                self._packed[key] = packed if len(packed) < len(data) else None
                if len(self._packed) > self.limit:
                    self._packed.popitem(last=False)
            self._packed.move_to_end(key)
            return self._packed[key]


NEXT_GZIP = GzipCache()


class NowPlayingCache:
    """Keeps the latest answer per station, refreshed in the background.

    Requests never wait on station websites (except the very first), and one slow or
    broken feed cannot hold up the others or blank its own card straight away.

    Every good answer is also offered to `history` (the song log), when there is one.

    `guide` (the programme guide) names the show on air for the feeds that do not, before the
    answer reaches the card or the log. It is asked from memory: no station is contacted for it.
    """

    def __init__(self, stations: List[Station], history: Optional["history.History"] = None,
                 guide: Optional["schedule.Guide"] = None):
        self.stations = stations
        self.history = history
        self.guide = guide
        self._entries: Dict[int, dict] = {}
        self._lock = threading.Lock()
        self._refreshing = False
        self._updated = 0.0
        self._health: Dict[int, dict] = {}     # per station: how its feed has been doing, for the status page
        self._guide_said = ""                  # the guide's last fault as logged, so it is said once

    def _fetch(self, st: Station) -> None:
        info: dict = {}
        heard: dict = {}
        error: Optional[Exception] = None
        try:
            try:
                info = nowplaying.now_playing(st)
            except Exception:
                info = nowplaying.now_playing(st)   # one retry: most failures are a dropped connection
            at, heard = time.time(), info           # `heard` is the feed's own answer, for its health
            info = self._with_show(st, info, at)
            if self.history:
                self.history.note(st, info, at)
        except Exception as e:
            error, at = e, time.time()
        with self._lock:                            # the card and its health change together, so the
            if error is None:                       # status page never sees one without the other
                entry = {"info": info, "heard": heard, "at": at, "stale": False}
            else:
                previous = self._entries.get(st.slot)
                if previous and at - previous["at"] < STALE_AFTER:
                    entry = {**previous, "stale": True}
                else:
                    entry = {"info": {"note": "Feed unavailable"}, "at": 0, "stale": False}
            self._entries[st.slot] = entry
            self._note_health(st.slot, at, info=heard, error=error)

    def _note_health(self, slot: int, at: float, info: Optional[dict] = None, error: Optional[Exception] = None) -> None:
        """Call it with the lock held."""
        h = self._health.setdefault(slot, {"good": None, "heard": None, "failing_since": None, "error": ""})
        if error is None:
            h.update(good=at, failing_since=None, error="")
            if (info or {}).get("title"):
                h["heard"] = at             # a feed can answer and still name nothing: a scraper gone quiet
        else:
            why = " ".join(f"{type(error).__name__}: {error}".split())
            h.update(failing_since=h["failing_since"] or at, error=why[:160])

    def health(self) -> List[dict]:
        """How each station's feed is doing, for the status page. `state` is "ok", "stale" (failing,
        and the card still shows the last good answer), "failing", or "waiting" (not asked yet).
        `good` is when it last answered and `heard` when it last named a song or programme. `said` is
        the station's last real answer, and empty when there is none: never the card's own stand-in."""
        with self._lock:
            rows = []
            for st in self.stations:
                h, entry = self._health.get(st.slot), self._entries.get(st.slot)
                info = entry.get("heard", entry["info"]) if entry and entry["at"] else {}
                if not h:
                    state = "waiting"
                elif h["failing_since"]:
                    state = "stale" if entry and entry["stale"] else "failing"
                else:
                    state = "ok"
                said = " / ".join(filter(None, [info.get("artist"), info.get("title")])) or info.get("note", "")
                rows.append({"slot": st.slot, "name": st.name, "state": state, "said": said, **(h or {})})
            return rows

    def refresh(self) -> None:
        try:
            with ThreadPoolExecutor(max_workers=len(self.stations)) as pool:
                list(pool.map(self._fetch, self.stations))
        finally:
            with self._lock:
                self._updated, self._refreshing = time.time(), False

    def refresh_if_older(self, seconds: float) -> bool:
        """Ask every station again unless that was done within `seconds` or is under way. True if asked."""
        with self._lock:
            due = time.time() - self._updated >= seconds and not self._refreshing
            if due:
                self._refreshing = True
        if due:
            self.refresh()
        return due

    def keep_fresh(self, every: float = LOG_SECONDS) -> None:
        """Keep asking for as long as the dashboard is up, whether or not anyone has the page open.
        A page that is open asks more often than this by itself (REFRESH_SECONDS)."""
        while True:
            time.sleep(5)
            try:
                self.refresh_if_older(every)
            except Exception:
                pass                    # a bad round must not end the log

    def _with_show(self, st: Station, info: dict, at: float) -> dict:
        """The feed's answer with the guide's show on air added. A fault in the guide costs the
        show and nothing else: the card and the song log still get what the feed said."""
        try:
            on = self.guide.on_now(st, at) if self.guide else None
            if on and not on.get("always"):     # one programme all day is the station, not a show
                return nowplaying.with_show(info, schedule.label(on))
        except Exception as e:
            self._guide_fault(e)
        return info

    def _guide_now(self, st: Station) -> dict:
        """What the programme guide has on now and next, for the card's "Until 5:00 PM, then ..."
        line. Nothing at all for a station whose schedule is unknown or is one programme all day,
        or when the guide itself goes wrong."""
        if not self.guide:
            return {}
        try:
            on, coming = self.guide.now_and_next(st, time.time())
        except Exception as e:
            self._guide_fault(e)
            return {}
        if on and on.get("always"):
            return {}
        return {key: show for key, show in (("on_now", on), ("up_next", coming)) if show}

    def _guide_fault(self, e: Exception) -> None:
        """Say in the log that the guide went wrong, once for each kind of fault and not once a look."""
        said = f"{type(e).__name__}: {e}"
        if said != self._guide_said:
            self._guide_said = said
            print(f"{time.strftime('%H:%M')}  The programme guide went wrong, so cards go without its show: {said}", flush=True)

    def snapshot(self) -> dict:
        with self._lock:
            first_run = not self._entries
            due = time.time() - self._updated > REFRESH_SECONDS and not self._refreshing
            if due:
                self._refreshing = True
        if first_run and due:
            self.refresh()
        elif due:
            threading.Thread(target=self.refresh, daemon=True).start()
        with self._lock:
            rows = []
            for st in self.stations:
                entry = self._entries.get(st.slot, {"info": {}, "stale": False})
                rows.append({"slot": st.slot, "preset": st.is_preset, "name": st.name, "city": st.city, "tag": st.tag,
                             "quality": st.quality, "url": st.url, "logo": st.logo,
                             "look": st.look(),
                             "stale": entry["stale"], **entry["info"], **self._guide_now(st)})
            # "age" lets the page see it was handed an old answer (it had been away) and ask again
            # shortly for the one being fetched now, without comparing its clock to this one.
            # Until the first round has finished, "updated" is 0 and the age is enormous, which
            # has the same effect: a page that arrives mid-round asks again for the full answer.
            # "now" lets the page measure song progress by this clock, not the phone's.
            now = time.time()
            return {"updated": self._updated, "age": round(now - self._updated, 1), "now": now, "stations": rows}


class SwitchBusyError(Exception):
    """Raised when a station switch is already underway."""

    def __init__(self, message: str, switching: dict):
        super().__init__(message)
        self.switching = switching


class Devices:
    """The streamers on the network. Addresses are remembered in config.json.

    One of them is the leader: pressing play gathers every other streamer into a group
    behind it, so the whole house plays the same station in sync. Set "leader" in
    config.json to choose; by default it is the WiiM Pro.

    Any of them may be switched off at any moment (the Minis sit on switched outlets), so
    nothing here waits long for a streamer or treats a silent one as a fault: it is shown as
    off, left out of the group, and picked up again when it answers.

    Walking into a room and switching its streamer on is enough to hear the house: a streamer
    remembers its group and rejoins as it starts up, and auto_join catches one that does not.
    """

    def __init__(self):
        self.items: Dict[str, wiim.WiiM] = {}
        self._pool = ThreadPoolExecutor(max_workers=8)
        self._state_lock = threading.Lock()
        self._inflight: Dict[tuple, Future] = {}   # (device_ip, leader_ip) -> unfinished status check
        self._silent = set()   # addresses that gave no answer last time; asked again, but not waited for
        self._on: Optional[set] = None   # addresses that answered at the last auto-join look; None before the first
        self._fresh = set()    # switched on since then and not yet joined, grouped by someone, or put to use
        self._grouping = threading.Lock()   # Play and auto-join must not regroup at the same moment
        self._switch_lock = threading.Lock()
        self._switching: Optional[dict] = None
        self._stop_gen = 0
        self._switch_gen = 0

    @property
    def switching(self) -> Optional[dict]:
        with self._switch_lock:
            return dict(self._switching) if self._switching else None

    def _is_cancelled(self, gen: int) -> bool:
        with self._switch_lock:
            return self._stop_gen != gen

    def _await_playing(self, leader: wiim.WiiM, slot: int, stop_gen: int) -> str:
        """Keep a switch held until the leader says it is playing `slot`, which is what lights the
        station on the page. Returns "playing", "cancelled" (Stop arrived) or "waited".

        A streamer answers the Play command at once and then takes a few seconds to start the
        stream. Letting go of the buttons in between left every phone showing nothing playing
        and Stop greyed out (seen on the real house, 19 Dec 2026). A stream that never starts
        must not hold the house either, so this gives up after PLAYING_WAIT."""
        deadline = time.monotonic() + PLAYING_WAIT
        while True:
            if self._is_cancelled(stop_gen):
                return "cancelled"
            try:
                if leader.status().get("state") == "play":
                    playing = BY_URL.get(leader.current_uri())
                    if playing and playing.slot == slot:
                        return "playing"
            except (wiim.WiiMError, ValueError):
                pass                    # busy starting the stream: ask again
            if time.monotonic() >= deadline:
                return "waited"
            time.sleep(PLAYING_POLL)

    def load(self, rescan: bool = True) -> None:
        """Start with the remembered streamers straight away, asking none of them, so the dashboard
        serves at once. Asking takes up to 8 seconds when one is switched off, which is most days,
        and every restart used to wait for it with the page not answering. Nothing needs the
        answer first: the pages, auto-join and the presets watch each ask the streamers themselves.
        Behind that, hear from them (names and moved addresses are kept current in the config
        file), then look for new or moved ones."""
        self.items = {d.ip: d for d in wiim.remembered(CONFIG)}
        threading.Thread(target=self._refresh, args=(rescan,), daemon=True).start()

    def _refresh(self, rescan: bool) -> None:
        self._reload("never")
        if rescan:
            time.sleep(RESCAN_DELAY)   # let the first page load finish before sweeping the network
            self._reload("always")

    def _reload(self, scan: str) -> None:
        try:
            self.items = {d.ip: d for d in wiim.load_devices(CONFIG, scan=scan)}
        except Exception:
            pass   # keep what we have; a failed probe or sweep must not take the dashboard down

    @property
    def leader(self) -> Optional[wiim.WiiM]:
        devices = list(self.items.values())
        wanted = (wiim.read_config(CONFIG).get("leader") or "").lower()
        for d in devices:
            if wanted and wanted in (d.name.lower(), d.ip):
                return d
        return next((d for d in devices if "pro" in d.model.lower()), devices[0] if devices else None)

    def _play_station(self, leader: wiim.WiiM, slot: int) -> None:
        station = BY_SLOT.get(slot)
        if station and not station.is_preset:
            leader.play_url(station.url, title=station.name, art=station.logo)
        else:
            leader.play_preset(slot)

    def play_everywhere(self, slot: int) -> List[str]:
        """Start a station on the leader (by preset or direct URL) and pull every other streamer into its group."""
        leader = self.leader
        if not leader:
            raise wiim.WiiMError("No streamer found on the network")
        others = [d for d in self.items.values() if d.ip != leader.ip]
        with self._grouping:
            if leader.leader_ip():      # leader is stuck following someone: must be freed before it can play
                problems = wiim.gather_group(leader, [])
            else:
                problems = []
            self._play_station(leader, slot)    # sound starts now; followers lock on as they join
            reachable = wiim.probe_known((d.ip for d in others), patience=JOIN_PATIENCE, attempts=1)
            problems += wiim.gather_group(leader, reachable)
        return problems

    def switch_to(self, slot: int) -> dict:
        """Switch the whole house to `slot`, rejecting overlapping switches and skipping
        stream restarts when the leader is already playing that station."""
        leader = self.leader
        if not leader:
            raise wiim.WiiMError("No streamer found on the network")
        station = BY_SLOT.get(slot)
        station_name = station.name if station else f"Station {slot}"
        with self._switch_lock:
            if self._switching is not None:
                raise SwitchBusyError(f"Switching to {self._switching['name']}", dict(self._switching))
            self._switch_gen += 1
            switch_gen = self._switch_gen
            stop_gen = self._stop_gen
            self._switching = {"slot": slot, "name": station_name, "started": round(time.time(), 1)}
        try:
            others = [d for d in self.items.values() if d.ip != leader.ip]
            with self._grouping:
                if self._is_cancelled(stop_gen):
                    return {"ok": True, "cancelled": True, "warnings": []}

                # Already-playing no-op check: avoid restarting the stream (and pre-roll ads)
                already = False
                try:
                    st = leader.status()
                    if st.get("state") == "play" and not leader.leader_ip():
                        playing = BY_URL.get(leader.current_uri())
                        if playing and playing.slot == slot:
                            already = True
                except (wiim.WiiMError, ValueError):
                    already = False

                if self._is_cancelled(stop_gen):
                    return {"ok": True, "cancelled": True, "warnings": []}

                if already:
                    reachable = wiim.probe_known((d.ip for d in others), patience=JOIN_PATIENCE, attempts=1)
                    if self._is_cancelled(stop_gen):
                        return {"ok": True, "cancelled": True, "warnings": []}
                    unsynced = []
                    for d in reachable:
                        try:
                            if d.leader_ip() != leader.ip:
                                unsynced.append(d)
                        except (wiim.WiiMError, ValueError):
                            unsynced.append(d)
                    if not unsynced:
                        return {"ok": True, "noop": True, "already_playing": True, "warnings": []}
                    if self._is_cancelled(stop_gen):
                        return {"ok": True, "cancelled": True, "warnings": []}
                    problems = wiim.gather_group(leader, unsynced)
                    if self._is_cancelled(stop_gen):
                        try:
                            leader.stop()
                        except wiim.WiiMError:
                            pass
                        return {"ok": True, "cancelled": True, "warnings": []}
                    return {"ok": True, "noop": False, "already_playing": True, "warnings": problems}

                if self._is_cancelled(stop_gen):
                    return {"ok": True, "cancelled": True, "warnings": []}

                if leader.leader_ip():      # leader is stuck following someone: must be freed before it can play
                    problems = wiim.gather_group(leader, [])
                else:
                    problems = []

                if self._is_cancelled(stop_gen):
                    return {"ok": True, "cancelled": True, "warnings": []}

                self._play_station(leader, slot)    # sound starts now; followers lock on as they join
                if self._is_cancelled(stop_gen):
                    try:
                        leader.stop()
                    except wiim.WiiMError:
                        pass
                    return {"ok": True, "cancelled": True, "warnings": []}

                reachable = wiim.probe_known((d.ip for d in others), patience=JOIN_PATIENCE, attempts=1)

                if self._is_cancelled(stop_gen):
                    try:
                        leader.stop()
                    except wiim.WiiMError:
                        pass
                    return {"ok": True, "cancelled": True, "warnings": []}

                problems += wiim.gather_group(leader, reachable)
                if self._await_playing(leader, slot, stop_gen) == "cancelled":
                    try:
                        leader.stop()
                    except wiim.WiiMError:
                        pass
                    return {"ok": True, "cancelled": True, "warnings": []}

                return {"ok": True, "noop": False, "warnings": problems}
        finally:
            with self._switch_lock:
                if self._switch_gen == switch_gen:
                    self._switching = None

    def auto_join(self) -> List[str]:
        """Pull streamers that have just been switched on into the leader's group, if it is
        playing. Returns the names joined. Called every AUTO_JOIN_SECONDS by watch().

        A safety net: a streamer that was in the group when it was switched off rejoins by
        itself within a couple of seconds, so usually there is nothing left to do here.

        Unlike Play, this never takes anything over. A streamer is joined once per switching-on,
        and only if it is on its own and idle: one that is already in a group, leads one, or is
        playing something itself is left alone, and so is one that someone ungroups afterwards.
        Switched on while nothing is playing, it joins when the leader next plays. Streamers
        already on when the dashboard starts count as just switched on.
        Set "auto_join": false in config.json to turn this off.
        """
        leader = self.leader
        if not leader or wiim.read_config(CONFIG).get("auto_join", True) is False:
            return []
        if not self._grouping.acquire(blocking=False):
            return []                   # Play is regrouping right now and will take care of everyone
        try:
            others = [d.ip for d in self.items.values() if d.ip != leader.ip]
            on = {d.ip for d in wiim.probe_known(others, patience=JOIN_PATIENCE, attempts=1)}
            self._fresh = (self._fresh | (on - (self._on or set()))) & on
            self._on = on
            if not self._fresh:
                return []
            playing = leader.status()["state"] == "play" and not leader.leader_ip()
            joined = []
            for ip in sorted(self._fresh):
                device = self.items.get(ip)
                try:
                    if not device or device.leader_ip() or device.follower_ips() or device.status()["state"] in BUSY:
                        self._fresh.discard(ip)     # spoken for; from here on it is left alone
                    elif playing:
                        device.follow(leader.ip)
                        self._fresh.discard(ip)
                        joined.append(device.name)
                except wiim.WiiMError:
                    pass                # perhaps still starting up: it stays fresh and is tried again
            return joined
        except wiim.WiiMError:
            return []                   # the leader did not answer; nothing to join
        finally:
            self._grouping.release()

    def watch(self) -> None:
        """Run auto_join for as long as the dashboard is up."""
        while True:
            time.sleep(AUTO_JOIN_SECONDS)
            try:
                for name in self.auto_join():
                    leader = self.leader
                    print(f"{time.strftime('%H:%M')}  {name} came on and joined {leader.name if leader else 'leader'}", flush=True)
            except Exception:
                pass                    # a bad round must not end the watch

    def stop_everywhere(self) -> None:
        with self._switch_lock:
            self._stop_gen += 1
            self._switching = None
        leader = self.leader
        if not leader:
            raise wiim.WiiMError("No streamer found on the network")
        leader.stop()

    def _state(self, device: wiim.WiiM, leader_ip: str) -> dict:
        out = {"ip": device.ip, "name": device.name, "ok": False, "leader": device.ip == leader_ip}
        try:
            out.update(ok=True, **device.status())
            if out["leader"] and out["state"] == "play":
                station = BY_URL.get(device.current_uri())
                out["slot"] = station.slot if station else None
            if not out["leader"]:
                out["synced"] = device.leader_ip() == leader_ip
        except wiim.WiiMError as e:
            out["error"] = str(e)       # why it did not answer; "off" and "blocked by macOS" look different here
        return out

    def states(self) -> List[dict]:
        leader = self.leader
        if not leader:
            return []
        devices = list(self.items.values())
        asked = {}
        new_futures = []
        active_keys = set()
        with self._state_lock:
            for d in devices:
                key = (d.ip, leader.ip)
                active_keys.add(key)
                fut = self._inflight.get(key)
                if fut is None or fut.done():
                    fut = self._pool.submit(self._state, d, leader.ip)
                    self._inflight[key] = fut
                    new_futures.append((d.ip, fut))
                asked[d.ip] = fut
            for key in [k for k, f in self._inflight.items() if k not in active_keys and f.done()]:
                self._inflight.pop(key, None)
            to_wait = [a for ip, a in asked.items() if ip not in self._silent]
        for ip, fut in new_futures:
            fut.add_done_callback(lambda a, ip=ip: self._heard(ip, not a.exception() and a.result()["ok"]))
        # Every streamer is asked every time, so one that has just been switched on shows up on
        # the next refresh. Only those that answered last time are worth holding the page for.
        wait(to_wait, timeout=STATE_WAIT)
        rows = []
        for d in devices:
            answer = asked[d.ip]
            if answer.done() and not answer.exception():
                rows.append(answer.result())
            else:
                with self._state_lock:
                    if not answer.done():
                        self._silent.add(d.ip)
                rows.append({"ip": d.ip, "name": d.name, "ok": False, "leader": d.ip == leader.ip})   # show as off
        return sorted(rows, key=lambda r: not r["leader"])

    def _heard(self, ip: str, answered: bool) -> None:
        with self._state_lock:
            (self._silent.discard if answered else self._silent.add)(ip)


def running_version() -> dict:
    """Which code this process loaded and when it started, so a restart can be confirmed."""
    try:
        commit = subprocess.run(["git", "-C", str(HERE), "rev-parse", "--short", "HEAD"],
                                capture_output=True, text=True, timeout=5).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        commit = ""
    return {"commit": commit, "started": time.time(), "folder": str(HERE), "pid": os.getpid(),
            "nudge": hasattr(signal, service.NUDGE)}     # it looks at GitHub when sent that signal (see main)


def manifest() -> dict:
    """What a phone needs for "Add to Home screen" / "Install app": the name, full-screen display,
    and icons (drawn by icon.py). Works identically on https://onair.local and on a hosted site."""
    icons = [{"src": path, "sizes": f"{size}x{size}", "type": "image/png", "purpose": purpose}
             for path, size in ICONS.items() if path.startswith("/icon-") for purpose in ("any", "maskable")]
    return {"id": "/", "name": APP_NAME, "short_name": APP_NAME, "start_url": "/", "scope": "/",
            "display": "standalone", "background_color": "#14110f", "theme_color": "#14110f", "icons": icons}


def service_worker_js() -> str:
    """Minimal network-first service worker for installed apps.

    Only intercepts top-level page navigations so live station data, API calls, OAuth, and
    audio streams always go straight to the network and are never served stale."""
    return (
        '"use strict";\n'
        'self.addEventListener("install", () => self.skipWaiting());\n'
        'self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));\n'
        'self.addEventListener("fetch", event => {\n'
        '  if (event.request.mode !== "navigate") return;\n'
        '  event.respondWith(\n'
        '    fetch(event.request).catch(() => new Response(\n'
        '      "<!DOCTYPE html><html lang=\\"en\\"><head><meta charset=\\"utf-8\\">"\n'
        '      + "<meta name=\\"viewport\\" content=\\"width=device-width,initial-scale=1\\">"\n'
        '      + "<title>On Air offline</title><style>"\n'
        '      + "body{margin:0;min-height:100vh;display:grid;place-items:center;background:#14110f;color:#f3ece4;"\n'
        '      + "font:16px/1.5 system-ui,-apple-system,sans-serif;padding:20px;text-align:center}"\n'
        '      + ".box{max-width:340px}h1{font-size:20px;margin:0 0 8px}p{color:#a2978b;margin:0 0 18px}"\n'
        '      + "button{min-height:44px;padding:0 18px;border-radius:12px;border:0;background:#ffb347;color:#1a1206;font:600 15px/1 system-ui,sans-serif}"\n'
        '      + "</style></head><body><div class=\\"box\\"><h1>On Air is offline</h1>"\n'
        '      + "<p>Check your connection and make sure On Air is running, then try again.</p>"\n'
        '      + "<button type=\\"button\\" onclick=\\"location.reload()\\">Try again</button></div></body></html>",\n'
        '      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }\n'
        '    ))\n'
        '  );\n'
        '});\n'
    )


class ThreadingHTTPSServer(ThreadingHTTPServer):
    """ThreadingHTTPServer that performs TLS handshakes on each worker thread.

    Keeping the listening socket plain TCP prevents a slow client or an untrusted-CA rejection
    from blocking accept() for everyone else, and keeps aborted handshakes quiet. The SSLContext
    can be swapped atomically via `reload_ssl_context` when a leaf certificate renews."""

    def __init__(self, server_address, RequestHandlerClass, ssl_context: ssl.SSLContext):
        self._ssl_lock = threading.Lock()
        self._ssl_context = ssl_context
        super().__init__(server_address, RequestHandlerClass)

    def reload_ssl_context(self, ssl_context: ssl.SSLContext) -> None:
        with self._ssl_lock:
            self._ssl_context = ssl_context

    def process_request_thread(self, request, client_address) -> None:
        try:
            request.settimeout(HTTPS_HANDSHAKE_TIMEOUT)
            with self._ssl_lock:
                ctx = self._ssl_context
            tls_sock = ctx.wrap_socket(request, server_side=True)
            tls_sock.settimeout(None)
        except (ssl.SSLError, OSError):
            self.shutdown_request(request)
            return
        super().process_request_thread(tls_sock, client_address)


class Updater:
    """Keeps a hosted dashboard on GitHub's main without anyone pressing anything.

    Every UPDATE_SECONDS it has `service.auto_update` ask GitHub where its main is. When that has
    moved the main folder forward (the new code passed its offline tests first), this dashboard
    exits and its host starts the new code, as with any restart. Playback is not touched.
    `nudge` (what `python3 service.py wait` sends) makes the next look happen now.

    A copy started by hand, a copy running from a worktree and a trial copy update nothing.
    `"auto_update": false` in config.json switches it off, and is read on every round.
    """

    def __init__(self):
        self._lock = threading.Lock()
        self._nudged = threading.Event()        # set to look now, not at the next turn
        self.checked: Optional[float] = None    # when GitHub was last looked at
        self.result = ""                        # what that look found, in words for the status page
        self.problem = False                    # whether it is something that needs a person
        self.doing = ""                         # what a look in flight is busy with ("testing v23 (ab12cd3)")
        self.again: Optional[float] = None      # seconds until the next look, when the last one asked for one sooner

    def why_off(self) -> str:
        """Why this copy does not update itself, or "" when it does."""
        if not os.environ.get(service.HOSTED):
            return "This copy was started by hand."
        if HERE != service.ROOT:
            return "This copy does not run from the main folder."
        if wiim.read_config(CONFIG).get("auto_update") is False:
            return 'Switched off with "auto_update": false in config.json.'
        return ""

    def status(self) -> dict:
        """For the status page: is it on, the last look, and anything being held or refused."""
        state, why = service.in_force(), self.why_off()
        with self._lock:
            out = {"on": not why, "why": why, "checked": self.checked, "result": self.result, "problem": self.problem,
                   "doing": self.doing}
        out.update(held=service.label(state.get("held")), refused=service.label(state.get("refused")),
                   refused_why=state.get("refused_why", ""), back=service.label(service.back_target()))
        return out

    def _say(self, doing: str) -> None:
        """A look is about to do something slow: note it for the status page and the log."""
        with self._lock:
            self.doing = doing
        print(f"{time.strftime('%H:%M:%S')}  Update check: {doing}", flush=True)

    def check(self) -> bool:
        """Look once. True when the main folder moved and this dashboard should make way for the new code."""
        try:
            found = service.auto_update(doing=self._say)
        except Exception as e:      # a look that blows up must not end the looking
            found = {"moved": False, "problem": True, "result": f"the check failed ({type(e).__name__}: {e})"[:160]}
        with self._lock:
            changed = found["result"] != self.result
            self.checked, self.result, self.problem = time.time(), found["result"], found["problem"]
            self.doing, self.again = "", found.get("again")
        if changed:                 # one line when the answer changes, not one every look
            print(f"{time.strftime('%H:%M:%S')}  Update check: {found['result']}", flush=True)
        return found["moved"]

    def nudge(self) -> None:
        """Look now. Safe to call from a signal handler: it only sets a flag."""
        self._nudged.set()

    def _pause(self, seconds: float) -> None:
        """Wait for the next turn, or less if nudged meanwhile."""
        self._nudged.wait(seconds)
        self._nudged.clear()

    def pause_after_look(self, every: float = UPDATE_SECONDS) -> float:
        """How long to wait after the last look: sooner when it asked to be (a release commit is on
        its way), slower when it could not be answered or needs a person, else the usual."""
        with self._lock:
            if self.again is not None:
                return self.again
            return max(every, UPDATE_SLOW) if self.problem else every

    def watch(self, first: float = UPDATE_FIRST, every: float = UPDATE_SECONDS) -> None:
        self._pause(first)
        while True:
            pause = every
            if not self.why_off():
                if self.check():
                    self.make_way()
                    return
                pause = self.pause_after_look(every)
            self._pause(pause)

    def make_way(self) -> None:
        """Exit so the host starts the new code, but not in the middle of a station switch or of
        writing a streamer's presets."""
        deadline = time.time() + SWITCH_PATIENCE
        while (DEVICES.switching or UPKEEP.writing) and time.time() < deadline:
            time.sleep(1)
        print(f"{time.strftime('%H:%M:%S')}  Restarting onto the new version", flush=True)
        os.kill(os.getpid(), signal.SIGTERM)    # the same tidy exit as `service.py restart` asks for


VERSION: dict = {}       # filled in by main() when the server starts
RELEASE: dict = {}       # the change log entry this code came with; filled in by main() too
TLS_STATE: dict = {      # filled in by main() when HTTPS is active
    "enabled": False,
    "mode": "off",
    "port": None,
    "url": "",
    "expires": None,
    "ca_cert": None,
    "ca_fingerprint": "",
    "leaf_fingerprint": "",
    "error": "",
}
GUIDE = schedule.Guide(STATIONS)      # asks no station anything until main() starts it
CACHE = NowPlayingCache(STATIONS, guide=GUIDE)
DEVICES = Devices()
UPDATER = Updater()


def listener_setting():
    """config.json's "listener_place", "auto" when it is not there. None when the file is there and
    cannot be read: it may have said "off", so nobody outside is asked."""
    try:
        return json.loads(CONFIG.read_text(encoding="utf-8")).get("listener_place", "auto")
    except FileNotFoundError:
        return "auto"
    except (OSError, ValueError, AttributeError):
        return None


LISTENER = place.Listener(listener_setting)   # the listener's city for the map; asks nobody until main() starts it
# Presets and firmware (upkeep.py). The paths are asked for each time: --trial moves them.
UPKEEP = upkeep.Upkeep(lambda: list(DEVICES.items.values()), PRESETS, lambda: CONFIG, lambda: BACKUPS,
                       lambda: DEVICES.switching)
SAVED: Optional["saved.SavedSongs"] = None
YOUTUBE: Optional["youtube.YouTubeClient"] = None

_OAUTH_STATES: Dict[str, float] = {}
_OAUTH_STATE_LOCK = threading.Lock()


def _saved() -> Optional["saved.SavedSongs"]:
    return SAVED


def _youtube() -> Optional["youtube.YouTubeClient"]:
    return YOUTUBE


def _youtube_status() -> dict:
    yt = _youtube()
    if yt is not None:
        return yt.status()
    return {
        "connected": False,
        "auth_expired": False,
        "has_search": False,
        "has_client": False,
        "playlist_id": "",
        "playlist_name": "On Air",
        "playlist_url": "",
    }


def release_now() -> dict:
    """The newest entry in the change log beside this code: {"name": "v11", "date", "title"}.
    Read once at start, so it names the version that is running, not one pulled since."""
    try:
        entries = release.parse((HERE / "CHANGELOG.md").read_text(encoding="utf-8"))
    except OSError:
        entries = []
    if not entries:
        return {}
    newest = max(entries, key=lambda e: e.version)
    return {"name": newest.tag, "date": newest.date, "title": newest.title}


def _day(iso: str) -> str:
    """ "2026-12-18" as "18 Dec 2026"; anything else comes back as it was."""
    try:
        return time.strftime("%d %b %Y", time.strptime(iso, "%Y-%m-%d")).lstrip("0")
    except (TypeError, ValueError):
        return str(iso or "")


def feed_source(st: Station) -> str:
    """Where a station's now-playing information comes from, in plain words. Asked of its traits."""
    if st.trait("platform"):
        return st.trait("platform")
    if st.trait("scraped") == traits.YES:
        return "A web page"
    return "Text in the audio stream" if st.feed == "icy" else "The station's own feed"


def feed_notes(st: Station) -> List[str]:
    """What is worth knowing about a station's feed, one plain line each, from its traits."""
    notes = []
    if st.trait("scraped") == traits.YES:
        notes.append("Read from a web page, so it stops working when the site is redesigned.")
    timing, delay = st.trait("timing"), st.trait("delay")
    if timing == "start_only":
        notes.append("The feed gives no song lengths. They are looked up, so the pie is rough.")
    elif timing == "none":
        notes.append("The feed gives no start times, so there is no pie.")
    if isinstance(delay, (int, float)) and not isinstance(delay, bool):
        seen = st.observation("delay")
        notes.append(f"The sound runs {delay} s behind the feed" + (f" (measured {_day(seen.on)})." if seen else "."))
    elif delay == traits.UNKNOWN and timing != "none":
        notes.append("Nobody has measured how far the sound runs behind the feed, so the pie probably fills early.")
    advert = st.observation("opens_with_advert")
    if advert and advert.value in (traits.YES, traits.SOMETIMES):
        often = f" on {advert.seen} of {advert.looks} looks" if advert.looks else ""
        notes.append(f"A new connection can open with an advert (seen{often}, {_day(advert.on)}).")
    return notes


def guide_notes(row: dict) -> List[str]:
    """What is worth knowing about a station's programme schedule, one plain line each. `row` is
    the station's line from `schedule.Guide.health`."""
    if row["state"] == "none":
        return ["It has no programme schedule to read."]
    notes = []
    if row["scraped"]:
        notes.append("The schedule is read from a web page, so it stops working when the site is redesigned.")
    if row["limit"]:
        notes.append(row["limit"])
    return notes


def guide_payload() -> dict:
    """The programme guide: every station's shows from two hours ago to two days ahead, which
    covers the hour before now, where the grid opens, to the end of tomorrow wherever the phone
    is. Times are seconds since 1970; the page turns them into its own. `ready` is false until
    every schedule has been tried once after a start. It only reads what the guide already
    holds; it asks no station anything."""
    now = time.time()
    return {"now": now, "ready": GUIDE.ready, "stations": GUIDE.window(now - schedule.BACK, now + schedule.AHEAD)}


def streamer_rows() -> List[dict]:
    """The streamers for the pages: how each is doing now, plus what upkeep last read of its
    presets and firmware."""
    return [{**row, **UPKEEP.row(row["ip"])} for row in DEVICES.states()]


def https_status() -> dict:
    """Public HTTPS summary for /api/status and /https. Never exposes file paths or private keys."""
    if TLS_STATE.get("enabled"):
        return {
            "enabled": True,
            "mode": str(TLS_STATE.get("mode") or "local_ca"),
            "port": TLS_STATE.get("port"),
            "url": str(TLS_STATE.get("url") or ""),
            "expires": TLS_STATE.get("expires"),
            "error": "",
        }
    if TRUST_PROXY:
        return {"enabled": True, "mode": "proxy", "port": None, "url": "", "expires": None, "error": ""}
    return {
        "enabled": False,
        "mode": "off",
        "port": None,
        "url": "",
        "expires": None,
        "error": str(TLS_STATE.get("error") or ""),
    }


def status_payload() -> dict:
    """Everything the status page shows: the version and its updates, each feed, each streamer, YouTube Music.
    It only reads what the dashboard already knows; it asks no station anything."""
    store, yt = _saved(), _youtube_status()
    guides = {row["slot"]: row for row in GUIDE.health()}
    feeds = []
    for st, row in zip(CACHE.stations, CACHE.health()):
        feed = {**row, "preset": st.is_preset, "source": feed_source(st), "scraped": st.trait("scraped") == traits.YES,
                "notes": feed_notes(st)}
        guide = guides.get(st.slot)
        if guide:
            feed["guide"] = {**{k: guide[k] for k in ("state", "source", "scraped", "shows", "good", "error")},
                             "notes": guide_notes(guide)}
        feeds.append(feed)
    return {
        "now": time.time(),
        "version": {**RELEASE, "commit": VERSION.get("commit", ""), "started": VERSION.get("started")},
        "updates": UPDATER.status(),
        "https": https_status(),
        "feeds": feeds,
        "streamers": streamer_rows(),
        "switching": DEVICES.switching,
        "youtube": {"connected": bool(yt.get("connected")), "auth_expired": bool(yt.get("auth_expired")),
                    "playlist_name": str(yt.get("playlist_name") or ""),
                    "saved": store.count() if store else 0, "waiting": len(store.pending()) if store else 0},
    }


def _strip_host_port(host: str) -> str:
    cleaned = (host or "").strip().lower()
    if cleaned.startswith("["):
        end = cleaned.find("]")
        return cleaned[1:end] if end != -1 else cleaned
    return cleaned.split(":", 1)[0]


def _is_public_https_host(host: str) -> bool:
    """True for a non-local domain name (used when hosted behind HTTPS, e.g. R8)."""
    name = _strip_host_port(host)
    if not name or name == "localhost" or name.endswith(".local") or "." not in name:
        return False
    try:
        ipaddress.ip_address(name)
        return False
    except ValueError:
        return True


def _is_local_host(host: str) -> bool:
    cleaned = (host or "").strip().lower()
    m = re.fullmatch(r"(?:localhost|127\.0\.0\.1)(?::(\d{1,5}))?", cleaned)
    if not m:
        return False
    port_str = m.group(1)
    allowed_ports = {str(PORT), str(WEB_PORT), str(HTTPS_PORT), str(HTTPS_FALLBACK_PORT)}
    if TLS_STATE.get("port"):
        allowed_ports.add(str(TLS_STATE["port"]))
    if port_str is not None and port_str not in allowed_ports:
        return False
    return True


def _safe_https_url(url: str) -> str:
    cleaned = (url or "").strip()
    if cleaned.startswith(("https://", "http://")):
        return cleaned
    return ""


def _prune_oauth_states(now: float) -> None:
    expired = [k for k, ts in _OAUTH_STATES.items() if now - ts > OAUTH_STATE_TTL]
    for k in expired:
        _OAUTH_STATES.pop(k, None)


def _new_oauth_state() -> str:
    now = time.time()
    token = secrets.token_urlsafe(24)
    with _OAUTH_STATE_LOCK:
        _prune_oauth_states(now)
        _OAUTH_STATES[token] = now
    return token


def _consume_oauth_state(token: str) -> bool:
    if not token:
        return False
    now = time.time()
    with _OAUTH_STATE_LOCK:
        _prune_oauth_states(now)
        ts = _OAUTH_STATES.pop(token, None)
    return ts is not None and (now - ts) <= OAUTH_STATE_TTL


def _page_shell(title: str, body: str) -> str:
    return (
        "<!doctype html>\n"
        "<html lang=\"en\"><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
        f"<title>{html.escape(title)} | {APP_NAME}</title>"
        "<style>"
        ":root{color-scheme:dark;}"
        "*{box-sizing:border-box;}"
        "body{margin:0;padding:20px 16px 40px;background:#14110f;color:#f3ece3;"
        "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;"
        "line-height:1.5;}"
        ".wrap{max-width:560px;margin:0 auto;}"
        "h1{font-size:1.35rem;margin:0 0 8px;color:#fff8ef;}"
        "h2{font-size:1rem;margin:22px 0 8px;color:#e8c59e;}"
        "p,li{color:#cfc3b4;font-size:.95rem;}"
        "a{color:#f0a868;}"
        ".card{background:#1f1a17;border:1px solid #332b25;border-radius:12px;padding:16px;margin:14px 0;}"
        ".notice-warn{border-color:#9a6b2f;background:#2b2014;}"
        ".notice-err{border-color:#8a3a3a;background:#2b1818;}"
        ".badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:.8rem;font-weight:600;}"
        ".ok{background:#1f3b2a;color:#9ee3b6;}"
        ".warn{background:#3c2a1b;color:#f3c18c;}"
        ".err{background:#422020;color:#f5a3a3;}"
        "label{display:block;font-size:.85rem;color:#d9ccbd;margin:12px 0 4px;}"
        "input{width:100%;padding:11px 12px;border-radius:8px;border:1px solid #3d332c;"
        "background:#14110f;color:#f3ece3;font-size:1rem;min-height:44px;}"
        "code{background:#14110f;border:1px solid #332b25;padding:2px 6px;border-radius:6px;"
        "font-size:.85rem;word-break:break-all;color:#f3d2a8;}"
        "ol{padding-left:20px;margin:8px 0 0;}"
        "li{margin:8px 0;}"
        ".row{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;}"
        "button,.btn{display:inline-flex;align-items:center;justify-content:center;"
        "min-height:44px;padding:10px 16px;border-radius:10px;border:1px solid #4a3c32;"
        "background:#2a221d;color:#f7efe5;font-size:.95rem;font-weight:600;text-decoration:none;cursor:pointer;}"
        "button.primary,.btn.primary{background:#d97b38;border-color:#d97b38;color:#14110f;}"
        "button:disabled{opacity:.6;cursor:wait;}"
        "#msg,#sync-msg{margin-top:12px;font-size:.9rem;min-height:1.2em;color:#f3c18c;}"
        "</style></head><body><div class=\"wrap\">"
        f"{body}"
        "</div></body></html>"
    )


def _render_youtube_setup(status: dict, pending_count: int, redirect_uri: str, is_local: bool = True) -> str:
    connected = bool(status.get("connected"))
    auth_expired = bool(status.get("auth_expired"))
    has_client = bool(status.get("has_client"))
    playlist_name = str(status.get("playlist_name") or "On Air")
    playlist_url = _safe_https_url(str(status.get("playlist_url") or ""))

    expired_html = ""
    if auth_expired:
        expired_html = (
            "<div class=\"card notice-err\" role=\"alert\">"
            "<span class=\"badge err\">Sign-in expired</span>"
            "<p>Your YouTube sign-in expired. Click below to reconnect.</p>"
            "</div>"
        )

    local_note = ""
    if not is_local:
        local_note = (
            "<div class=\"card notice-warn\" role=\"note\">"
            "<span class=\"badge warn\">Open on your Mac</span>"
            f"<p>Open http://localhost:{PORT}/youtube/setup on the Mac running On Air "
            "to finish Google sign-in, since Google redirects back to localhost.</p>"
            "</div>"
        )

    if connected:
        if playlist_url:
            pl_html = (
                f"<p>Playlist: <a href=\"{html.escape(playlist_url)}\" target=\"_blank\" rel=\"noopener\">"
                f"{html.escape(playlist_name)}</a></p>"
            )
        else:
            pl_html = f"<p>Playlist: <strong>{html.escape(playlist_name)}</strong></p>"
        sync_html = ""
        if pending_count > 0:
            noun = "song" if pending_count == 1 else "songs"
            sync_html = (
                f"<p id=\"pendingCount\">{pending_count} saved {noun} waiting to sync.</p>"
                "<div class=\"row\"><button type=\"button\" id=\"syncBtn\">Sync pending songs</button></div>"
                "<div id=\"sync-msg\" role=\"status\" aria-live=\"polite\"></div>"
            )
        status_card = (
            "<div class=\"card\">"
            "<span class=\"badge ok\">Connected to YouTube Music</span>"
            f"{pl_html}{sync_html}"
            "</div>"
        )
    elif auth_expired:
        status_card = ""
    else:
        status_card = (
            "<div class=\"card\">"
            "<span class=\"badge warn\">Not connected</span>"
            "<p>Connect a free Google OAuth client so saved songs go straight into your YouTube Music playlist "
            "and Share produces direct song links.</p>"
            "</div>"
        )

    id_placeholder = "Leave blank to keep saved Client ID" if has_client else "1234567890-xxxx.apps.googleusercontent.com"
    sec_placeholder = "Leave blank to keep saved Client Secret" if has_client else "GOCSPX-..."
    btn_label = "Reconnect with Google" if (connected or auth_expired) else "Save & Sign in with Google"

    body = (
        "<p><a href=\"/\">&larr; Back to On Air</a></p>"
        "<h1>YouTube Music Setup</h1>"
        f"{expired_html}"
        f"{local_note}"
        f"{status_card}"
        "<div class=\"card\">"
        "<h2>One-time Google setup (free)</h2>"
        "<ol>"
        "<li>Open <a href=\"https://console.cloud.google.com/\" target=\"_blank\" rel=\"noopener\">"
        "Google Cloud Console</a>, create or select a project, and enable <strong>YouTube Data API v3</strong>.</li>"
        "<li>Open <strong>Google Auth Platform / OAuth consent screen</strong> (External) and set "
        "Publishing status to <strong>In production</strong> so refresh tokens do not expire after 7 days.</li>"
        "<li>Under <strong>Clients / Credentials</strong>, create an <strong>OAuth client ID</strong> "
        "(Web application) with Authorized redirect URI:<br>"
        f"<code>{html.escape(redirect_uri)}</code></li>"
        "<li>Paste the Client ID and Client Secret below.</li>"
        "</ol>"
        "</div>"
        "<div class=\"card\">"
        "<h2>Credentials</h2>"
        "<form id=\"ytForm\">"
        "<label for=\"client_id\">Client ID</label>"
        f"<input id=\"client_id\" name=\"client_id\" autocomplete=\"off\" placeholder=\"{html.escape(id_placeholder)}\">"
        "<label for=\"client_secret\">Client Secret</label>"
        f"<input id=\"client_secret\" name=\"client_secret\" type=\"password\" autocomplete=\"off\" placeholder=\"{html.escape(sec_placeholder)}\">"
        "<label for=\"playlist_name\">Playlist Name</label>"
        f"<input id=\"playlist_name\" name=\"playlist_name\" value=\"{html.escape(playlist_name)}\" placeholder=\"On Air\">"
        "<div class=\"row\">"
        f"<button type=\"submit\" class=\"primary\" id=\"saveBtn\">{html.escape(btn_label)}</button>"
        "<a class=\"btn\" href=\"/\">Back to On Air</a>"
        "</div>"
        "<div id=\"msg\" role=\"status\" aria-live=\"polite\"></div>"
        "</form>"
        "</div>"
        "<script>"
        "const form=document.getElementById('ytForm');"
        "const msg=document.getElementById('msg');"
        "const saveBtn=document.getElementById('saveBtn');"
        "form.addEventListener('submit',async(e)=>{"
        "e.preventDefault();"
        "msg.textContent='Saving...';"
        "saveBtn.disabled=true;"
        "try{"
        "const payload={"
        "client_id:document.getElementById('client_id').value.trim(),"
        "client_secret:document.getElementById('client_secret').value.trim(),"
        "playlist_name:document.getElementById('playlist_name').value.trim()"
        "};"
        "const r=await fetch('/api/youtube/config',{method:'POST',"
        "headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});"
        "const d=await r.json();"
        "if(!r.ok||!d.ok){msg.textContent=d.error||'Could not save credentials.';saveBtn.disabled=false;return;}"
        "if(d.authorize_url){msg.textContent='Redirecting to Google...';window.location.href=d.authorize_url;return;}"
        "msg.textContent='Saved. Add a Client ID and Client Secret to sign in with Google.';"
        "}catch(err){msg.textContent='Request failed: '+err;}"
        "saveBtn.disabled=false;"
        "});"
        "const syncBtn=document.getElementById('syncBtn');"
        "const syncMsg=document.getElementById('sync-msg');"
        "const pendingEl=document.getElementById('pendingCount');"
        "if(syncBtn){syncBtn.addEventListener('click',async()=>{"
        "syncBtn.disabled=true;"
        "if(syncMsg)syncMsg.textContent='Syncing pending songs...';"
        "try{"
        "const r=await fetch('/api/saved/sync',{method:'POST'});"
        "const d=await r.json();"
        "if(d.ok){"
        "const synced=Number(d.synced||0);"
        "const rem=Number(d.remaining!=null?d.remaining:0);"
        "if(syncMsg){syncMsg.textContent='Synced '+synced+' song'+(synced===1?'':'s')+(rem>0?' ('+rem+' remaining).':'.');}"
        "if(pendingEl){pendingEl.textContent=rem>0?(rem+' saved '+(rem===1?'song':'songs')+' waiting to sync.'):'All saved songs are synced.';}"
        "if(rem===0){syncBtn.style.display='none';}"
        "}else{if(syncMsg)syncMsg.textContent=d.error||'Sync failed.';}"
        "}catch(err){if(syncMsg)syncMsg.textContent='Sync failed: '+err;}"
        "syncBtn.disabled=false;"
        "});}"
        "</script>"
    )
    return _page_shell("YouTube Music Setup", body)


def _render_oauth_result(ok: bool, title: str, detail: str, playlist_name: str = "",
                         playlist_url: str = "", synced: int = 0, warning: bool = False) -> str:
    if ok and warning:
        badge = "<span class=\"badge warn\">Connected with warning</span>"
    elif ok:
        badge = "<span class=\"badge ok\">Connected</span>"
    else:
        badge = "<span class=\"badge err\">Sign-in failed</span>"
    extra = ""
    safe_url = _safe_https_url(playlist_url)
    if ok and safe_url:
        extra += (
            f"<p>Playlist: <a href=\"{html.escape(safe_url)}\" target=\"_blank\" rel=\"noopener\">"
            f"{html.escape(playlist_name or 'On Air')}</a></p>"
        )
    if ok and synced > 0:
        noun = "song" if synced == 1 else "songs"
        extra += f"<p>Synced {synced} pending {noun} into your playlist.</p>"
    action = "<a class=\"btn primary\" href=\"/\">Back to On Air</a>" if ok else (
        "<a class=\"btn primary\" href=\"/youtube/setup\">Try again</a>"
        "<a class=\"btn\" href=\"/\">Back to On Air</a>"
    )
    body = (
        f"<h1>{html.escape(title)}</h1>"
        "<div class=\"card\">"
        f"{badge}"
        f"<p>{html.escape(detail)}</p>"
        f"{extra}"
        f"<div class=\"row\">{action}</div>"
        "</div>"
    )
    return _page_shell(title, body)


def _render_https_setup(info: dict, scheme: str, host: str, ca_fingerprint: str = "") -> str:
    mode = info.get("mode", "off")
    enabled = bool(info.get("enabled"))
    https_url = _safe_https_url(str(info.get("url") or ""))
    if not https_url and enabled and host:
        https_url = f"https://{host}"
    expires = info.get("expires")
    exp_text = time.strftime("%d %b %Y", time.gmtime(expires)).lstrip("0") if isinstance(expires, (int, float)) else ""

    if scheme == "https":
        conn_card = (
            "<div class=\"card\">"
            "<span class=\"badge ok\">Using HTTPS now</span>"
            "<p>This page is loaded over a secure connection. Full-screen app install on Android, "
            "the native Share sheet, and clipboard copy are unlocked here.</p>"
            "</div>"
        )
    elif enabled:
        conn_card = (
            "<div class=\"card notice-warn\">"
            "<span class=\"badge warn\">Currently on plain HTTP</span>"
            "<p>HTTPS is running on this server, so you can switch to the secure address once your phone trusts it.</p>"
            "</div>"
        )
    else:
        err = html.escape(str(info.get("error") or ""))
        err_p = f"<p>Details: {err}</p>" if err else ""
        conn_card = (
            "<div class=\"card notice-err\">"
            "<span class=\"badge err\">HTTPS is off</span>"
            "<p>HTTPS is not active on this copy of On Air.</p>"
            f"{err_p}"
            "</div>"
        )

    if mode == "local_ca":
        open_btn = (
            f"<a class=\"btn\" href=\"{html.escape(https_url)}\">Open {html.escape(https_url)}</a>"
            if https_url else ""
        )
        fp_html = (
            "<p>CA SHA-256 fingerprint (check against <code>python3 -m house.tls status</code> on the Mac "
            f"before installing):<br><code>{html.escape(ca_fingerprint)}</code></p>"
            if ca_fingerprint else ""
        )
        exp_html = (
            f"<p>Server certificate valid through <strong>{html.escape(exp_text)}</strong> "
            "(renews automatically without reinstalling the CA).</p>"
            if exp_text else ""
        )
        steps_card = (
            "<div class=\"card\">"
            "<h2>One-time setup on Android (local certificate)</h2>"
            "<div class=\"row\">"
            "<a class=\"btn primary\" href=\"/https/ca.crt\">Download CA certificate</a>"
            f"{open_btn}"
            "</div>"
            "<ol>"
            "<li>Tap <strong>Download CA certificate</strong> above to save <code>onair-local-ca.crt</code>.</li>"
            "<li>Because this page is over plain HTTP, compare the CA SHA-256 fingerprint below against "
            "<code>python3 -m house.tls status</code> on the Mac before installing.</li>"
            "<li>Open Android <strong>Settings &gt; Security &amp; privacy &gt; More security &amp; privacy &gt; "
            "Encryption &amp; credentials &gt; Install a certificate &gt; CA certificate</strong> "
            "(on Samsung: <strong>Other security settings &gt; Install from device storage &gt; CA certificate</strong>), "
            "tap <strong>Install anyway</strong>, and choose the downloaded file.</li>"
            f"<li>Open <code>{html.escape(https_url or 'https://onair.local')}</code> in Chrome and confirm there is no certificate warning.</li>"
            "<li>Tap Chrome's three-dot menu and choose <strong>Add to Home screen</strong> &gt; <strong>Install</strong> "
            "(or <strong>Install app</strong>) to launch On Air full screen without the address bar.</li>"
            "</ol>"
            f"{exp_html}"
            f"{fp_html}"
            "<p>Guests do not need to install anything: plain <code>http://onair.local</code> keeps working as before.</p>"
            "</div>"
        )
    elif mode in ("custom", "proxy"):
        open_row = (
            f"<div class=\"row\"><a class=\"btn primary\" href=\"{html.escape(https_url)}\">Open {html.escape(https_url)}</a></div>"
            if https_url and scheme != "https" else ""
        )
        exp_html = f"<p>Certificate valid through <strong>{html.escape(exp_text)}</strong>.</p>" if exp_text else ""
        steps_card = (
            "<div class=\"card\">"
            "<h2>Install as a full-screen app on Android</h2>"
            "<p>HTTPS is served with a standard certificate, so phones do not need a custom CA installed.</p>"
            f"{open_row}"
            "<ol>"
            "<li>Open On Air over HTTPS in Chrome on Android.</li>"
            "<li>Tap the three-dot menu and choose <strong>Install app</strong> (or <strong>Add to Home screen</strong> &gt; <strong>Install</strong>).</li>"
            "</ol>"
            f"{exp_html}"
            "</div>"
        )
    else:
        steps_card = (
            "<div class=\"card\">"
            "<h2>Enabling HTTPS</h2>"
            "<p>Start the dashboard normally on the Mac (without <code>--no-tls</code> or "
            "<code>\"https\": false</code> in <code>config.json</code>), supply <code>--tls-cert</code> "
            "and <code>--tls-key</code>, or run behind a hosted HTTPS proxy with <code>--trust-proxy</code>.</p>"
            "</div>"
        )

    body = (
        "<p><a href=\"/\">&larr; Back to On Air</a> &middot; <a href=\"/status\">Status</a></p>"
        "<h1>HTTPS &amp; Full Screen App</h1>"
        f"{conn_card}"
        f"{steps_card}"
    )
    return _page_shell("HTTPS & Full Screen", body)


class Handler(BaseHTTPRequestHandler):
    timeout = 30

    def _request_scheme(self) -> str:
        if isinstance(getattr(self, "connection", None), ssl.SSLSocket):
            return "https"
        if TRUST_PROXY:
            proto = (self.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip().lower()
            if proto in ("http", "https"):
                return proto
        return "http"

    def _request_host(self) -> str:
        if TRUST_PROXY:
            fwd = (self.headers.get("X-Forwarded-Host") or "").split(",")[0].strip()
            if fwd:
                return fwd
        return (self.headers.get("Host") or "").strip()

    def _is_same_origin(self) -> bool:
        origin = (self.headers.get("Origin") or "").strip()
        if not origin:
            return True
        host = self._request_host().lower()
        if not host:
            return False
        parsed = urlparse(origin)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            return False
        if parsed.scheme != self._request_scheme():
            return False
        default_port = ":80" if parsed.scheme == "http" else ":443"
        norm = lambda h: h[:-len(default_port)] if h.endswith(default_port) else h
        return norm(parsed.netloc.lower()) == norm(host)

    def _send(self, code: int, body, content_type: str = "application/json", cache: str = "no-store",
              extra_headers: Optional[Dict[str, str]] = None) -> None:
        data = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body)).encode()
        text = content_type.startswith("text/") or content_type.endswith(("json", "javascript"))
        self.send_response(code)
        self.send_header("Content-Type", f"{content_type}; charset=utf-8" if text else content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def _read_json(self) -> dict:
        raw_len = self.headers.get("Content-Length")
        if not raw_len:
            return {}
        try:
            length = int(raw_len)
        except ValueError as e:
            raise ValueError("Invalid Content-Length") from e
        if length < 0 or length > MAX_JSON_BODY:
            raise ValueError("Request body too large")
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        if not raw.strip():
            return {}
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as e:
            raise ValueError(f"Invalid JSON: {e}") from e
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object")
        return data

    def _oauth_redirect_uri(self) -> str:
        host = self._request_host().lower()
        scheme = self._request_scheme()
        if scheme == "https" and _is_public_https_host(host):
            return f"https://{host}/oauth/callback"
        if _is_local_host(host):
            return f"{scheme}://{host}/oauth/callback"
        return f"http://localhost:{PORT}/oauth/callback"

    def _handle_oauth_callback(self, query: str) -> None:
        params = parse_qs(query, keep_blank_values=True)
        error = (params.get("error") or [""])[0].strip()
        code = (params.get("code") or [""])[0].strip()
        state = (params.get("state") or [""])[0].strip()

        if not _consume_oauth_state(state):
            self._send(400, _render_oauth_result(
                False, "YouTube Music Sign-in Expired",
                "The sign-in state token was missing or expired. Please start again from YouTube setup."
            ), "text/html")
            return
        if error:
            self._send(400, _render_oauth_result(
                False, "YouTube Music Sign-in Cancelled",
                f"Google returned an error: {error}"
            ), "text/html")
            return
        if not code:
            self._send(400, _render_oauth_result(
                False, "Missing Authorization Code",
                "Google did not return an authorization code. Please try again."
            ), "text/html")
            return
        yt = _youtube()
        if yt is None:
            self._send(503, _render_oauth_result(
                False, "YouTube Music Unavailable",
                "YouTube integration is not initialized on the server."
            ), "text/html")
            return
        try:
            yt.exchange_code(code, self._oauth_redirect_uri())
        except youtube.YouTubeError as e:
            self._send(502, _render_oauth_result(
                False, "YouTube Music Connection Failed", str(e)
            ), "text/html")
            return

        synced = 0
        setup_error = ""
        try:
            yt.ensure_playlist()
            store = _saved()
            if store is not None:
                res = yt.sync_pending(store)
                synced = int(res.get("synced", 0))
        except youtube.YouTubeError as e:
            setup_error = str(e)

        st = yt.status()
        if setup_error:
            self._send(200, _render_oauth_result(
                True, "Connected to YouTube Music",
                f"Connected to YouTube Music, but playlist setup hit an error: {setup_error} "
                "Your next Save will retry automatically.",
                playlist_name=str(st.get("playlist_name") or "On Air"),
                playlist_url=str(st.get("playlist_url") or ""),
                synced=synced,
                warning=True,
            ), "text/html")
            return

        self._send(200, _render_oauth_result(
            True, "Connected to YouTube Music",
            "Your On Air dashboard is now connected to YouTube Music.",
            playlist_name=str(st.get("playlist_name") or "On Air"),
            playlist_url=str(st.get("playlist_url") or ""),
            synced=synced,
        ), "text/html")

    def _send_next(self, rest: str) -> None:
        """Serve the built new page (`NEXT`) at /next/: reads only, and nothing outside that folder.

        `rest` is the path after /next/, still percent-encoded. It is decoded once and every piece of
        it checked: no empty, dot or dotted-name piece (so no `..`, no dotfiles, no
        `%2e%2e`), no backslash or NUL; then the real path (symlinks followed) must still
        be a file inside the folder. Anything else is a plain 404 that says nothing about why.
        The entry page is never cached; the build's hashed files (`assets/name-hash.ext`) for a year.
        Text files (`NEXT_TEXT`) go out gzipped to a client that accepts it, when that is smaller.
        """
        wanted = unquote(rest)
        if wanted:
            pieces = wanted.split("/")
            if "\\" in wanted or "\0" in wanted or any(not p or p.startswith(".") for p in pieces):
                self._send(404, {"ok": False})
                return
        else:
            wanted = webbuild.ENTRY
        root = NEXT.resolve()
        try:
            target = (root / wanted).resolve()
            ok = root in target.parents and target.is_file()
        except (OSError, ValueError):
            ok = False
        if not ok:
            if wanted == webbuild.ENTRY:             # nothing built yet: say so, kindly, instead of a bare 404
                self._send(200, NEXT_NOT_BUILT, "text/html")
            else:
                self._send(404, {"ok": False})
            return
        rel = target.relative_to(root).as_posix()
        kind = NEXT_TYPES.get(target.suffix.lower(), "application/octet-stream")
        cache = "public, max-age=31536000, immutable" if NEXT_HASHED.match(rel) else "no-cache"
        data = target.read_bytes()
        headers = {"X-Content-Type-Options": "nosniff"}
        if target.suffix.lower() in NEXT_TEXT:
            headers["Vary"] = "Accept-Encoding"      # on the plain answer too: a cache must keep the two apart
            if _accepts_gzip(",".join(self.headers.get_all("Accept-Encoding") or [])):
                packed = NEXT_GZIP.pack(data)
                if packed is not None:
                    data = packed
                    headers["Content-Encoding"] = "gzip"
        self._send(200, data, kind, cache=cache, extra_headers=headers)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        past = re.fullmatch(r"/api/history/(\d{1,3})", path)
        if path == "/":
            self._send(200, (STATIC / "dashboard.html").read_bytes(), "text/html")
        elif path == "/api/now":
            store = _saved()
            self._send(200, {
                **CACHE.snapshot(),
                "devices": streamer_rows(),
                "switching": DEVICES.switching,
                "listener": LISTENER.place(),     # from memory: the lookup is never made inside a request
                "saved_count": store.count() if store else 0,
                "youtube": _youtube_status(),
            })
        elif past and int(past.group(1)) in BY_SLOT:
            station = BY_SLOT[int(past.group(1))]
            entries = CACHE.history.recent(station.name) if CACHE.history else []
            self._send(200, {"slot": station.slot, "name": station.name, "entries": entries})
        elif path == "/api/saved":
            store = _saved()
            self._send(200, {
                "items": store.entries() if store else [],
                "youtube": _youtube_status(),
                "pending": len(store.pending()) if store else 0,
            })
        elif path == "/youtube/setup":
            store = _saved()
            pending = len(store.pending()) if store else 0
            host = self._request_host()
            scheme = self._request_scheme()
            direct_oauth = _is_local_host(host) or (scheme == "https" and _is_public_https_host(host))
            self._send(
                200,
                _render_youtube_setup(
                    _youtube_status(),
                    pending,
                    self._oauth_redirect_uri(),
                    is_local=direct_oauth,
                ),
                "text/html",
            )
        elif path == "/oauth/callback":
            self._handle_oauth_callback(parsed.query)
        elif path == "/api/guide":
            self._send(200, guide_payload())
        elif path == "/api/version":
            self._send(200, VERSION)
        elif path == "/status":
            self._send(200, (STATIC / "status.html").read_bytes(), "text/html")
        elif path == "/api/status":
            self._send(200, status_payload())
        elif path == "/https":
            self._send(
                200,
                _render_https_setup(
                    https_status(),
                    self._request_scheme(),
                    self._request_host(),
                    ca_fingerprint=str(TLS_STATE.get("ca_fingerprint") or ""),
                ),
                "text/html",
            )
        elif path == "/https/ca.crt":
            ca_path = TLS_STATE.get("ca_cert")
            if TLS_STATE.get("mode") == "local_ca" and ca_path and Path(ca_path).is_file():
                self._send(
                    200,
                    Path(ca_path).read_bytes(),
                    "application/x-x509-ca-cert",
                    cache="no-store",
                    extra_headers={"Content-Disposition": 'attachment; filename="onair-local-ca.crt"'},
                )
            else:
                self._send(404, {"ok": False, "error": "Local CA certificate is not available"})
        elif path == "/manifest.webmanifest":
            self._send(200, manifest(), "application/manifest+json")
        elif path == "/sw.js":
            self._send(
                200,
                service_worker_js(),
                "application/javascript",
                cache="no-cache",
                extra_headers={"Service-Worker-Allowed": "/"},
            )
        elif path in ICONS:
            self._send(200, icon.png(ICONS[path]), "image/png", cache="max-age=86400")
        elif path == "/next":
            self._send(302, b"", "text/plain", extra_headers={"Location": "/next/" + (f"?{parsed.query}" if parsed.query else "")})
        elif path.startswith("/next/"):
            self._send_next(path[len("/next/"):])
        else:
            self._send(404, {"ok": False})

    def do_POST(self) -> None:
        if not self._is_same_origin():
            self._send(403, {"ok": False, "error": "Cross-origin request rejected"})
            return
        path = urlparse(self.path).path
        play = re.fullmatch(r"/api/play/(\d{1,3})", path)
        try:
            if play and int(play.group(1)) in BY_SLOT:
                self._send(200, DEVICES.switch_to(int(play.group(1))))
            elif path == "/api/stop":
                DEVICES.stop_everywhere()
                self._send(200, {"ok": True})
            elif path == "/api/presets/apply":      # the status page's Bring up to date button
                try:
                    self._send(200, UPKEEP.bring_up_to_date(str(self._read_json().get("ip") or "")))
                except upkeep.Refused as e:
                    self._send(409, {"ok": False, "error": str(e)})
            elif path == "/api/save":
                body = self._read_json()
                station = str(body.get("station") or "").strip()
                title = str(body.get("title") or "").strip()
                artist = str(body.get("artist") or "").strip()
                album = str(body.get("album") or "").strip()
                if not station or not title:
                    self._send(400, {"ok": False, "error": "Station and title are required"})
                    return
                yt = _youtube()
                if yt is None:
                    self._send(503, {"ok": False, "error": "YouTube integration is not initialized"})
                    return
                store = _saved()
                if store is None and not yt.status().get("connected"):
                    self._send(503, {"ok": False, "error": "Song storage is not ready"})
                    return
                result = yt.save_song(station, title, artist, album, store=store)
                if isinstance(result, dict):
                    result = {**result, "saved_count": store.count() if store else 0}
                self._send(200, result)
            elif path == "/api/share":
                body = self._read_json()
                station = str(body.get("station") or "").strip()
                title = str(body.get("title") or "").strip()
                artist = str(body.get("artist") or "").strip()
                if not station or not title:
                    self._send(400, {"ok": False, "error": "Station and title are required"})
                    return
                yt = _youtube()
                if yt is None or not yt.status().get("has_search"):
                    self._send(200, {
                        "ok": False,
                        "needs_setup": True,
                        "error": "Connect YouTube Music first to share direct song links",
                    })
                    return
                match = yt.find_video(artist, title)
                if not match or not match.get("confident"):
                    self._send(200, {
                        "ok": False,
                        "uncertain": True,
                        "error": "Could not find a confident YouTube match for that song",
                    })
                    return
                link = match.get("url") or match.get("music_url") or ""
                self._send(200, {
                    "ok": True,
                    "link": link,
                    "music_link": match.get("music_url") or "",
                    "message": youtube.format_share_message(station, title, artist, link),
                    "video_title": match.get("title") or "",
                    "channel": match.get("channel") or "",
                })
            elif path == "/api/saved/sync":
                yt = _youtube()
                if yt is None or not yt.status().get("connected"):
                    self._send(200, {
                        "ok": False,
                        "needs_setup": True,
                        "error": "Connect YouTube Music first",
                    })
                    return
                store = _saved()
                if store is None:
                    self._send(200, {"ok": True, "synced": 0, "failed": 0, "no_match": 0, "remaining": 0})
                    return
                res = yt.sync_pending(store)
                self._send(200, {"ok": True, **res})
            elif path == "/api/youtube/config":
                body = self._read_json()
                yt = _youtube()
                if yt is None:
                    self._send(503, {"ok": False, "error": "YouTube integration is not initialized"})
                    return
                st = yt.save_credentials(
                    client_id=str(body.get("client_id") or "").strip(),
                    client_secret=str(body.get("client_secret") or "").strip(),
                    api_key=str(body.get("api_key") or "").strip(),
                    playlist_name=str(body.get("playlist_name") or "").strip(),
                )
                authorize_url = ""
                if st.get("has_client"):
                    state = _new_oauth_state()
                    authorize_url = yt.authorize_url(self._oauth_redirect_uri(), state=state)
                self._send(200, {"ok": True, "status": st, "authorize_url": authorize_url})
            else:
                self._send(404, {"ok": False, "error": "No such station or action"})
        except ValueError as e:
            self._send(400, {"ok": False, "error": str(e)})
        except SwitchBusyError as e:
            self._send(409, {"ok": False, "busy": True, "switching": e.switching, "error": str(e)})
        except youtube.YouTubeError as e:
            needs_setup = getattr(e, "code", "") in ("not_configured", "auth_expired")
            self._send(502, {"ok": False, "error": str(e), "needs_setup": needs_setup})
        except wiim.WiiMError as e:
            self._send(502, {"ok": False, "error": str(e)})

    def log_message(self, *args) -> None:   # keep the terminal quiet
        pass


def check() -> int:
    """One round of lookups, printed as a table: every feed, then every programme schedule.
    Exit code 1 if any of either failed."""
    failures = 0
    GUIDE.refresh(everything=True)          # first, so each feed's line can name the show on air
    for row in CACHE.snapshot()["stations"]:
        ok = row.get("note") != "Feed unavailable"
        failures += not ok
        text = " / ".join(filter(None, [row.get("artist"), row.get("title")])) or row.get("note", "")
        clock = lambda seconds: f"{int(seconds) // 60}:{int(seconds) % 60:02d}"
        timing = ""
        if row.get("started"):
            timing = f"   ({clock(max(0, time.time() - row['started']))} of {clock(row['duration']) if row.get('duration') else '?'})"
        print(f"{'ok ' if ok else 'ERR'} {row['slot']:>2} {row['name']:<16} {text}" + (f"   [{row['show']}]" if row.get("show") else "") + timing)
    print()
    for line, ok in schedule_lines(GUIDE, time.time()):
        failures += not ok
        print(line)
    return 1 if failures else 0


def schedule_lines(guide, now: float) -> List[Tuple[str, bool]]:
    """One line per station for `--check`: how many shows its schedule gave, what is on and what is
    next. Each comes with whether it counts as working: a station with no schedule to read does,
    one whose schedule gave nothing does not."""
    lines = []
    for st, row in zip(guide.stations, guide.health()):
        ok = row["state"] in ("ok", "none")
        if row["state"] == "none":
            text = "no schedule to read"
        elif not ok:
            text = row["error"] or "not read"
        else:
            on, then = guide.now_and_next(st, now)
            text = f"{row['shows']} shows   on now: {schedule.label(on) or 'nothing listed'}"
            if on and on.get("always"):
                text = "one programme around the clock"
            if then:
                text += f"   then: {'usually ' if then.get('usual') else ''}{schedule.label(then)}"
        lines.append((f"{'ok ' if ok else 'ERR'} {st.slot:>2} {st.name:<16} schedule: {text}", ok))
    return lines


def url(host: str, port: int, scheme: str = "http") -> str:
    default_port = 443 if scheme == "https" else 80
    return f"{scheme}://{host}" if port == default_port else f"{scheme}://{host}:{port}"


def advert_command(name: str, address: str, port: int) -> List[str]:
    """The dns-sd call that announces `name` on the local network as the machine at `address`."""
    return [DNS_SD, "-P", "On Air", "_http._tcp", "local", str(port), name, address]


def startup_lines(streamers: str, address: str, port: int, name: Optional[str],
                  also_port: Optional[int] = PORT, https_port: Optional[int] = None) -> List[str]:
    """What to print once the server is up. The first address is the one to give people."""
    best = url(name or address, port)
    others = ([url(address, port)] if name else []) + ([url(address, also_port)] if also_port and port != also_port else [])
    lines = [f"Streamers: {streamers}", f"On Air dashboard:  {best}   (Ctrl+C to stop)"]
    if others:
        lines.append(f"       also at:    {'  or  '.join(others)}")
    if https_port:
        secure = url(name or address, https_port, scheme="https")
        lines.append(f"       HTTPS at:   {secure}   (phone setup: {best}/https)")
    return lines


class LocalName:
    """Keeps `name` (onair.local) pointing at this computer for everything on the same network.

    Bonjour does the work: a `dns-sd` process holds the announcement for as long as it lives, so
    the name disappears when the dashboard stops. The computer's address comes from the router
    and can change, so it is checked now and then and the announcement is replaced if it moved.
    """

    def __init__(self, name: str, port: int):
        self.name, self.port = name, port
        self.address = ""
        self._process: Optional[subprocess.Popen] = None
        self._lock = threading.Lock()
        self._stopped = threading.Event()

    def start(self) -> bool:
        """True if the name is being announced right now. Keeps watching when Wi-Fi is not up yet."""
        if not Path(DNS_SD).exists():
            return False
        announced = self._announce(_lan_address())
        threading.Thread(target=self._watch, daemon=True).start()
        return announced

    def _announce(self, address: str) -> bool:
        with self._lock:
            if self._stopped.is_set():
                return False
            if address == "localhost":
                self._withdraw_locked()
                self.address = ""
                return False
            self._withdraw_locked()
            try:
                self._process = subprocess.Popen(advert_command(self.name, address, self.port),
                                                 stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                                 stderr=subprocess.DEVNULL)
            except OSError:
                return False
            self.address = address
            return True

    def _withdraw_locked(self) -> None:
        if self._process and self._process.poll() is None:
            self._process.terminate()
            try:
                self._process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self._process.kill()
        self._process = None

    def _withdraw(self) -> None:
        with self._lock:
            self._withdraw_locked()

    def _watch(self) -> None:
        while not self._stopped.wait(NAME_CHECK_SECONDS):
            address = _lan_address()
            with self._lock:
                gone = self._process is None or self._process.poll() is not None
                changed = address != self.address or (gone and address != "localhost")
            if changed:
                self._announce(address)

    def stop(self) -> None:
        with self._lock:
            self._stopped.set()
            self._withdraw_locked()


def _interrupt(signum, frame) -> None:
    raise KeyboardInterrupt   # closing the Terminal window or `kill` should tidy up like Ctrl+C does


def _serve(extra) -> None:
    """Answer on one of the extra ports (web, HTTPS) from a thread of its own. `_close_ports` ends it."""
    threading.Thread(target=extra.serve_forever, kwargs={"poll_interval": SERVE_POLL}, daemon=True).start()


def _close_ports(server, web, web_serving: bool, https=None, https_serving: bool = False) -> None:
    """Give all ports back now, the auxiliary web and HTTPS ports before the main one.

    Left to themselves they go at different moments: the main port as soon as main() returns,
    the web and HTTPS ports only when the process is gone, which waits for any station still
    being asked (seconds). A copy started in between, as on a reload of the menu bar item, got
    the main port and not the web or HTTPS ones, and `onair.local` stopped answering until the
    next restart.
    """
    for extra, serving in ((https, https_serving), (web, web_serving)):
        if extra:
            if serving:
                extra.shutdown()    # ends its loop first; only safe once that loop has been started
            extra.server_close()
    server.server_close()


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="On Air dashboard server.")
    parser.add_argument("--check", action="store_true", help="print one round of now-playing data and exit")
    parser.add_argument("--trial", action="store_true",
                        help="isolated copy on localhost with a free port, temp data dir, no Bonjour and no auto-join")
    parser.add_argument("--host", help="address to bind (default: 0.0.0.0, or 127.0.0.1 with --trial)")
    parser.add_argument("--port", type=int, help="serve HTTP on this single port only (0 picks any free port)")
    parser.add_argument("--https-port", type=int, help="serve HTTPS on this port (0 picks any free port)")
    parser.add_argument("--tls-cert", help="path to a TLS certificate PEM file (requires --tls-key)")
    parser.add_argument("--tls-key", help="path to a TLS private key PEM file (requires --tls-cert)")
    parser.add_argument("--no-tls", action="store_true", help="do not start an HTTPS listener")
    parser.add_argument("--trust-proxy", action="store_true",
                        help="trust X-Forwarded-Proto and X-Forwarded-Host behind a hosted reverse proxy (never use with direct LAN access)")
    parser.add_argument("--data-dir", help="folder for config.json, history/, saved.jsonl, certs/, and youtube_cache.json")
    parser.add_argument("--no-bonjour", action="store_true", help="do not announce onair.local via dns-sd")
    return parser.parse_args(argv)


def _reset_tls_state() -> None:
    TLS_STATE.clear()
    TLS_STATE.update({
        "enabled": False,
        "mode": "off",
        "port": None,
        "url": "",
        "expires": None,
        "ca_cert": None,
        "ca_fingerprint": "",
        "leaf_fingerprint": "",
        "error": "",
    })


def maybe_renew_tls(
    https_server: ThreadingHTTPSServer,
    data_dir: Path,
    local_hostname: str,
    lan_ip: str = "",
    force: bool = False,
) -> bool:
    """Renew and hot-reload the local leaf certificate if it is nearing expiry or the LAN IP changed."""
    if TLS_STATE.get("mode") != "local_ca":
        return False
    ips = ["127.0.0.1"] + ([lan_ip] if tls._valid_ip(lan_ip) else [])
    bundle = tls.ensure_server_cert(data_dir / "certs", hosts=(local_hostname, "localhost"), ips=ips, force=force)
    new_fp = str((bundle.get("info") or {}).get("fingerprint") or "")
    if not force and new_fp and new_fp == TLS_STATE.get("leaf_fingerprint"):
        return False
    https_server.reload_ssl_context(tls.build_ssl_context(bundle["cert"], bundle["key"]))
    TLS_STATE["expires"] = (bundle.get("info") or {}).get("not_after")
    TLS_STATE["leaf_fingerprint"] = new_fp
    return True


def _watch_tls(https_server: ThreadingHTTPSServer, data_dir: Path, local_hostname: str,
               stop_event: threading.Event, every: float = TLS_CHECK_SECONDS) -> None:
    """Periodically check local leaf certificate expiry and LAN IP while the dashboard stays running."""
    while not stop_event.wait(every):
        try:
            if maybe_renew_tls(https_server, data_dir, local_hostname, lan_ip=_lan_address()):
                print(f"{time.strftime('%H:%M')}  Renewed local HTTPS certificate", flush=True)
        except Exception as e:
            print(f"{time.strftime('%H:%M')}  HTTPS certificate renewal check failed: {type(e).__name__}: {e}", flush=True)


def _start_https_server(
    host: str,
    data_dir: Path,
    cfg: dict,
    args: argparse.Namespace,
    display_host: str,
    local_hostname: str,
) -> Optional[ThreadingHTTPSServer]:
    """Bind an HTTPS server when enabled. Returns the server or None."""
    _reset_tls_state()
    explicit_tls = args.https_port is not None or bool(args.tls_cert or args.tls_key)
    single_port = args.port is not None or args.trial
    if args.no_tls or (single_port and not explicit_tls):
        return None
    try:
        bundle = tls.resolve_tls(
            data_dir=data_dir,
            config=cfg,
            cert_arg=args.tls_cert,
            key_arg=args.tls_key,
            hostname=local_hostname,
            lan_ip=display_host,
            disabled=False,
        )
        if bundle is None:
            return None
        ssl_ctx = tls.build_ssl_context(bundle["cert"], bundle["key"])
    except tls.TLSError as e:
        TLS_STATE["error"] = str(e)
        print(f"HTTPS disabled: {e}", flush=True)
        return None

    ports_to_try = [args.https_port] if args.https_port is not None else [HTTPS_PORT, HTTPS_FALLBACK_PORT]
    https_server: Optional[ThreadingHTTPSServer] = None
    last_err: Optional[OSError] = None
    for candidate in ports_to_try:
        try:
            https_server = ThreadingHTTPSServer((host, candidate), Handler, ssl_ctx)
            break
        except OSError as e:
            last_err = e
    if https_server is None:
        TLS_STATE["error"] = f"Could not bind HTTPS port: {last_err}"
        print(f"HTTPS disabled: {TLS_STATE['error']}", flush=True)
        return None

    actual_https_port = https_server.server_address[1]
    info = bundle.get("info") or {}
    ca_info = bundle.get("ca_info") or {}
    TLS_STATE.update({
        "enabled": True,
        "mode": bundle["mode"],
        "port": actual_https_port,
        "url": "",
        "expires": info.get("not_after"),
        "ca_cert": str(bundle["ca_cert"]) if bundle.get("ca_cert") else None,
        "ca_fingerprint": str(ca_info.get("fingerprint") or ""),
        "leaf_fingerprint": str(info.get("fingerprint") or ""),
        "error": "",
    })
    return https_server


def _prepare_trial_config(source: Path, dest: Path) -> None:
    """Copy non-secret streamer settings into a trial data dir, leaving OAuth tokens out."""
    data = wiim.read_config(source) if source.exists() else {}
    safe = {k: data[k] for k in ("devices", "leader") if k in data}
    safe["auto_join"] = False
    safe["auto_update"] = False
    wiim.update_config(dest, lambda _: safe)


def _configure_paths(folder: Path, backups: bool = True) -> None:
    """Keep the data files in `folder`. A trial keeps `backups` where it was, in the main folder:
    its own folder is thrown away, and a backup of a real streamer's presets must not go with it."""
    global CONFIG, HISTORY, SAVED_PATH, YOUTUBE_CACHE, BACKUPS
    if backups:
        BACKUPS = folder / "backups"
    CONFIG = folder / "config.json"
    HISTORY = folder / "history"
    SAVED_PATH = folder / "saved.jsonl"
    YOUTUBE_CACHE = folder / "youtube_cache.json"


def main(argv: Optional[List[str]] = None) -> int:
    nowplaying.check_tls()
    args = parse_args(argv)
    if args.check:
        return check()

    trial_tmp = None
    orig_config = CONFIG
    if args.data_dir:
        target_dir = Path(args.data_dir).expanduser().resolve()
        target_dir.mkdir(parents=True, exist_ok=True)
        if args.trial and not (target_dir / "config.json").exists():
            _prepare_trial_config(orig_config, target_dir / "config.json")
        _configure_paths(target_dir, backups=not args.trial)
    elif args.trial:
        trial_tmp = tempfile.TemporaryDirectory(prefix="onair-trial-")
        target_dir = Path(trial_tmp.name)
        _prepare_trial_config(orig_config, target_dir / "config.json")
        _configure_paths(target_dir, backups=False)

    host = args.host or ("127.0.0.1" if args.trial else "0.0.0.0")
    single_port = args.port is not None or args.trial
    bind_port = args.port if args.port is not None else (0 if args.trial else PORT)
    use_bonjour = not (args.no_bonjour or args.trial)
    cfg = wiim.read_config(CONFIG)

    global TRUST_PROXY
    TRUST_PROXY = bool(args.trust_proxy or os.environ.get("ONAIR_TRUST_PROXY") == "1" or cfg.get("trust_proxy"))

    VERSION.update(running_version())
    RELEASE.update(release_now())
    try:
        server = ThreadingHTTPServer((host, bind_port), Handler)
    except OSError as e:
        if trial_tmp:
            trial_tmp.cleanup()
        print(f"Could not start on port {bind_port}: {e}. Is the dashboard already running in another window?")
        return 1
    actual_port = server.server_address[1]
    web = None
    if not single_port:
        try:   # the plain web port too, when nothing else on this computer is using it
            web = ThreadingHTTPServer((host, WEB_PORT), Handler)
        except OSError:
            web = None
    display_host = host if host != "0.0.0.0" else _lan_address()
    https = _start_https_server(host, CONFIG.parent, cfg, args, display_host, LOCAL_NAME)
    if https is None and (args.https_port is not None or args.tls_cert or args.tls_key) and not args.no_tls:
        _close_ports(server, web, False)
        if trial_tmp:
            trial_tmp.cleanup()
        return 1
    port = WEB_PORT if web else actual_port
    for sig in ("SIGTERM", "SIGHUP"):
        if hasattr(signal, sig):
            signal.signal(getattr(signal, sig), _interrupt)
    if hasattr(signal, service.NUDGE):          # `python3 service.py wait`: look at GitHub now, not at the next turn
        signal.signal(getattr(signal, service.NUDGE), lambda *_: UPDATER.nudge())
    local_name = LocalName(LOCAL_NAME, port)
    tls_stop = threading.Event()
    web_serving = False
    https_serving = False
    try:
        global SAVED, YOUTUBE
        DEVICES.load(rescan=not args.trial)
        if not args.trial:
            threading.Thread(target=DEVICES.watch, daemon=True).start()
        CACHE.history = history.History(HISTORY, STATIONS)      # only now: `--check` and a copy that could
        CACHE.history.load()                                    # not get the port must never write to it
        SAVED = saved.SavedSongs(SAVED_PATH)
        SAVED.load()
        YOUTUBE = youtube.YouTubeClient(CONFIG, YOUTUBE_CACHE)
        threading.Thread(target=CACHE.keep_fresh, daemon=True).start()
        GUIDE.start()                                           # the programme guide: reads public pages, writes nothing
        LISTENER.start(None if args.trial else place.fetch_place)   # a trial asks nobody where this computer is
        threading.Thread(target=UPKEEP.watch, daemon=True).start()   # in a trial too: looking only reads
        if not args.trial:
            if os.environ.get(service.HOSTED):                  # only a copy that a host keeps running
                threading.Thread(target=UPDATER.watch, daemon=True).start()
        streamers = ", ".join(d.name for d in DEVICES.items.values()) or "none found"
        named = local_name.start() if use_bonjour else False
        if https:
            TLS_STATE["url"] = url(LOCAL_NAME if named else display_host, https.server_address[1], scheme="https")
            _serve(https)
            https_serving = True
            if TLS_STATE.get("mode") == "local_ca":
                threading.Thread(
                    target=_watch_tls,
                    args=(https, CONFIG.parent, LOCAL_NAME, tls_stop),
                    daemon=True,
                ).start()
        if web:
            _serve(web)
            web_serving = True
        lines = startup_lines(streamers, display_host, port, LOCAL_NAME if named else None,
                              also_port=None if single_port else PORT,
                              https_port=https.server_address[1] if https else None)
        if args.trial:
            lines.append(f"Trial mode: isolated data in {CONFIG.parent}, no Bonjour, no auto-join.")
        print("\n".join(lines), flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        try:
            _close_ports(server, web, web_serving, https, https_serving)
        finally:
            try:
                local_name.stop()
            finally:
                service.stop_preflight()    # a test run of newer code in flight must not outlive this dashboard
                tls_stop.set()
                if trial_tmp:
                    trial_tmp.cleanup()
    return 0


def _lan_address() -> str:
    import socket
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
    except OSError:
        return "localhost"


def _leave(code: int) -> None:
    """End this process now. Left to itself Python first waits for every station, schedule and
    streamer read still in flight (up to about 10 seconds), and whoever restarts the dashboard
    only starts the next copy once this one is gone. By now the ports are closed, the name is
    withdrawn and a test run of newer code has been ended, so all that is left is those reads.

    What must not be cut short is waited for first. A streamer's presets being written, or the
    house being switched to a station: commands to real streamers, half way through. The ports
    are closed by now, so no new one can start, and almost always there is none. And a line being
    added to the song log: that is written under the log's lock, so the lock is taken and never
    given back.
    """
    deadline = time.time() + LEAVE_PATIENCE
    while (DEVICES.switching or UPKEEP.writing) and time.time() < deadline:
        time.sleep(0.05)
    if CACHE.history is not None:
        CACHE.history.hold()
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(code)


if __name__ == "__main__":
    _leave(main())
