#!/usr/bin/env python3
"""On Air: a phone-friendly page showing what each preset station is playing,
with buttons that start a preset on every WiiM streamer in the house, in sync.

    python3 dashboard.py            start the server and print the address to open
    python3 dashboard.py --check    print one round of now-playing data and exit

The address is http://onair.local for anything on the same Wi-Fi: the name is announced by
Bonjour while the dashboard runs and follows this computer if its address changes.

Standard library only. Serves on the local network; there is no login, so do not
expose the port to the internet.
"""
import json
import os
import re
import signal
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, wait
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Dict, List, Optional
from urllib.parse import urlparse

import history
import icon
import nowplaying
import wiim
from stations import BY_SLOT, BY_URL, STATIONS, Station

PORT = 8377                  # always served, so an address saved earlier keeps working
WEB_PORT = 80                # also served when it is free, so the address needs no port number
LOCAL_NAME = "onair.local"   # announced on the home network while the dashboard runs
DNS_SD = "/usr/bin/dns-sd"   # Bonjour's command-line tool; part of macOS
NAME_CHECK_SECONDS = 30      # how often to check that the name still points at this computer
HERE = Path(__file__).resolve().parent
CONFIG = wiim.data_dir(HERE) / "config.json"   # the main checkout, even when run from a git worktree
HISTORY = wiim.data_dir(HERE) / "history"      # the song log, one file per day, kept beside config.json
REFRESH_SECONDS = 20     # how fresh station data is kept while someone is looking
LOG_SECONDS = 60         # how often the stations are asked when nobody is, so the song log has no holes
STALE_AFTER = 300        # keep showing the last good answer this long when a feed fails
RESCAN_DELAY = 30        # seconds after start before looking for new or moved streamers
STATE_WAIT = 2.0         # longest a page refresh waits for the streamers; a switched-off one must not hold it up
JOIN_PATIENCE = 2.0      # longest Play waits to hear from each other streamer before leaving it out
AUTO_JOIN_SECONDS = 10   # how often to look for a streamer that has just been switched on
BUSY = ("play", "load", "loading")   # player states that mean a streamer is in use
APP_NAME = "On Air"                  # under the icon on a phone's home screen
ICONS = {"/icon-192.png": 192, "/icon-512.png": 512, "/apple-touch-icon.png": 180}   # address -> pixels


class NowPlayingCache:
    """Keeps the latest answer per station, refreshed in the background.

    Requests never wait on station websites (except the very first), and one slow or
    broken feed cannot hold up the others or blank its own card straight away.

    Every good answer is also offered to `history` (the song log), when there is one.
    """

    def __init__(self, stations: List[Station], history: Optional["history.History"] = None):
        self.stations = stations
        self.history = history
        self._entries: Dict[int, dict] = {}
        self._lock = threading.Lock()
        self._refreshing = False
        self._updated = 0.0

    def _fetch(self, st: Station) -> None:
        try:
            try:
                info = nowplaying.now_playing(st)
            except Exception:
                info = nowplaying.now_playing(st)   # one retry: most failures are a dropped connection
            entry = {"info": info, "at": time.time(), "stale": False}
            if self.history:
                self.history.note(st, info, entry["at"])
        except Exception:
            previous = self._entries.get(st.slot)
            if previous and time.time() - previous["at"] < STALE_AFTER:
                entry = {**previous, "stale": True}
            else:
                entry = {"info": {"note": "Feed unavailable"}, "at": 0, "stale": False}
        with self._lock:
            self._entries[st.slot] = entry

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

    def snapshot(self) -> dict:
        with self._lock:
            first_run = not self._entries
            due = time.time() - self._updated > REFRESH_SECONDS and not self._refreshing
            if due:
                self._refreshing = True
        if first_run:
            self.refresh()
        elif due:
            threading.Thread(target=self.refresh, daemon=True).start()
        with self._lock:
            rows = []
            for st in self.stations:
                entry = self._entries.get(st.slot, {"info": {}, "stale": False})
                rows.append({"slot": st.slot, "name": st.name, "city": st.city, "tag": st.tag,
                             "quality": st.quality, "stale": entry["stale"], **entry["info"]})
            # "age" lets the page see it was handed an old answer (it had been away) and ask again
            # shortly for the one being fetched now, without comparing its clock to this one.
            # Until the first round has finished, "updated" is 0 and the age is enormous, which
            # has the same effect: a page that arrives mid-round asks again for the full answer.
            # "now" lets the page measure song progress by this clock, not the phone's.
            now = time.time()
            return {"updated": self._updated, "age": round(now - self._updated, 1), "now": now, "stations": rows}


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
        self._silent = set()   # addresses that gave no answer last time; asked again, but not waited for
        self._on: Optional[set] = None   # addresses that answered at the last auto-join look; None before the first
        self._fresh = set()    # switched on since then and not yet joined, grouped by someone, or put to use
        self._grouping = threading.Lock()   # Play and auto-join must not regroup at the same moment

    def load(self) -> None:
        """Start with the remembered streamers straight away, then look for new or moved ones."""
        self.items = {d.ip: d for d in wiim.load_devices(CONFIG, scan="never")}
        threading.Thread(target=self._rescan, daemon=True).start()

    def _rescan(self) -> None:
        time.sleep(RESCAN_DELAY)   # let the first page load finish before sweeping the network
        try:
            self.items = {d.ip: d for d in wiim.load_devices(CONFIG, scan="always")}
        except Exception:
            pass   # keep what we have; a failed sweep must not take the dashboard down

    @property
    def leader(self) -> Optional[wiim.WiiM]:
        devices = list(self.items.values())
        wanted = (wiim.read_config(CONFIG).get("leader") or "").lower()
        for d in devices:
            if wanted and wanted in (d.name.lower(), d.ip):
                return d
        return next((d for d in devices if "pro" in d.model.lower()), devices[0] if devices else None)

    def play_everywhere(self, slot: int) -> List[str]:
        """Start a preset on the leader and pull every other streamer into its group."""
        leader = self.leader
        if not leader:
            raise wiim.WiiMError("No streamer found on the network")
        others = [d for d in self.items.values() if d.ip != leader.ip]
        with self._grouping:
            if leader.leader_ip():      # leader is stuck following someone: must be freed before it can play
                problems = wiim.gather_group(leader, [])
            else:
                problems = []
            leader.play_preset(slot)    # sound starts now; followers lock on as they join
            reachable = wiim.probe_known((d.ip for d in others), patience=JOIN_PATIENCE, attempts=1)
            problems += wiim.gather_group(leader, reachable)
        return problems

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
                leader = self.leader
                for name in self.auto_join():
                    print(f"{time.strftime('%H:%M')}  {name} came on and joined {leader.name}", flush=True)
            except Exception:
                pass                    # a bad round must not end the watch

    def stop_everywhere(self) -> None:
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
        asked = {d.ip: self._pool.submit(self._state, d, leader.ip) for d in devices}
        for ip, answer in asked.items():
            answer.add_done_callback(lambda a, ip=ip: self._heard(ip, not a.exception() and a.result()["ok"]))
        # Every streamer is asked every time, so one that has just been switched on shows up on
        # the next refresh. Only those that answered last time are worth holding the page for.
        wait([a for ip, a in asked.items() if ip not in self._silent], timeout=STATE_WAIT)
        rows = []
        for d in devices:
            answer = asked[d.ip]
            if answer.done() and not answer.exception():
                rows.append(answer.result())
            else:
                self._heard(d.ip, False)
                rows.append({"ip": d.ip, "name": d.name, "ok": False, "leader": d.ip == leader.ip})   # show as off
        return sorted(rows, key=lambda r: not r["leader"])

    def _heard(self, ip: str, answered: bool) -> None:
        (self._silent.discard if answered else self._silent.add)(ip)


def running_version() -> dict:
    """Which code this process loaded and when it started, so a restart can be confirmed."""
    try:
        commit = subprocess.run(["git", "-C", str(HERE), "rev-parse", "--short", "HEAD"],
                                capture_output=True, text=True, timeout=5).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        commit = ""
    return {"commit": commit, "started": time.time(), "folder": str(HERE), "pid": os.getpid()}


def manifest() -> dict:
    """What a phone needs for "Add to Home screen": the name and the icon (drawn by icon.py).

    `standalone` asks to open without the browser's address bar. Chrome on Android only honours
    that for a page served over https, which this is not, so there the icon opens an ordinary
    tab. It is declared anyway so that nothing here changes on the day https exists."""
    icons = [{"src": path, "sizes": f"{size}x{size}", "type": "image/png", "purpose": purpose}
             for path, size in ICONS.items() if path.startswith("/icon-") for purpose in ("any", "maskable")]
    return {"name": APP_NAME, "short_name": APP_NAME, "start_url": "/", "scope": "/", "display": "standalone",
            "background_color": "#14110f", "theme_color": "#14110f", "icons": icons}


VERSION: dict = {}       # filled in by main() when the server starts
CACHE = NowPlayingCache(STATIONS)
DEVICES = Devices()


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body, content_type: str = "application/json", cache: str = "no-store") -> None:
        data = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body)).encode()
        text = content_type.startswith("text/") or content_type.endswith("json")
        self.send_response(code)
        self.send_header("Content-Type", f"{content_type}; charset=utf-8" if text else content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        past = re.fullmatch(r"/api/history/(\d{1,2})", path)
        if path == "/":
            self._send(200, (HERE / "dashboard.html").read_bytes(), "text/html")
        elif path == "/api/now":
            self._send(200, {**CACHE.snapshot(), "devices": DEVICES.states()})
        elif past and int(past.group(1)) in BY_SLOT:
            station = BY_SLOT[int(past.group(1))]
            entries = CACHE.history.recent(station.name) if CACHE.history else []
            self._send(200, {"slot": station.slot, "name": station.name, "entries": entries})
        elif path == "/api/version":
            self._send(200, VERSION)
        elif path == "/manifest.webmanifest":
            self._send(200, manifest(), "application/manifest+json")
        elif path in ICONS:
            self._send(200, icon.png(ICONS[path]), "image/png", cache="max-age=86400")
        else:
            self._send(404, {"ok": False})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        play = re.fullmatch(r"/api/play/(\d{1,2})", path)
        try:
            if play and int(play.group(1)) in BY_SLOT:
                self._send(200, {"ok": True, "warnings": DEVICES.play_everywhere(int(play.group(1)))})
            elif path == "/api/stop":
                DEVICES.stop_everywhere()
                self._send(200, {"ok": True})
            else:
                self._send(404, {"ok": False, "error": "No such preset or action"})
        except wiim.WiiMError as e:
            self._send(502, {"ok": False, "error": str(e)})

    def log_message(self, *args) -> None:   # keep the terminal quiet
        pass


def check() -> int:
    """One round of lookups, printed as a table. Exit code 1 if any feed failed."""
    failures = 0
    for row in CACHE.snapshot()["stations"]:
        ok = row.get("note") != "Feed unavailable"
        failures += not ok
        text = " / ".join(filter(None, [row.get("artist"), row.get("title")])) or row.get("note", "")
        clock = lambda seconds: f"{int(seconds) // 60}:{int(seconds) % 60:02d}"
        timing = ""
        if row.get("started"):
            timing = f"   ({clock(max(0, time.time() - row['started']))} of {clock(row['duration']) if row.get('duration') else '?'})"
        print(f"{'ok ' if ok else 'ERR'} {row['slot']:>2} {row['name']:<16} {text}" + (f"   [{row['show']}]" if row.get("show") else "") + timing)
    return 1 if failures else 0


def url(host: str, port: int) -> str:
    return f"http://{host}" if port == 80 else f"http://{host}:{port}"


def advert_command(name: str, address: str, port: int) -> List[str]:
    """The dns-sd call that announces `name` on the local network as the machine at `address`."""
    return [DNS_SD, "-P", "On Air", "_http._tcp", "local", str(port), name, address]


def startup_lines(streamers: str, address: str, port: int, name: Optional[str]) -> List[str]:
    """What to print once the server is up. The first address is the one to give people."""
    best = url(name or address, port)
    others = ([url(address, port)] if name else []) + ([url(address, PORT)] if port != PORT else [])
    lines = [f"Streamers: {streamers}", f"On Air dashboard:  {best}   (Ctrl+C to stop)"]
    if others:
        lines.append(f"       also at:    {'  or  '.join(others)}")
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
        self._stopped = threading.Event()

    def start(self) -> bool:
        """True if the name is being announced. False where there is no dns-sd or no network."""
        if not Path(DNS_SD).exists() or not self._announce(_lan_address()):
            return False
        threading.Thread(target=self._watch, daemon=True).start()
        return True

    def _announce(self, address: str) -> bool:
        if address == "localhost":
            return False
        self._withdraw()
        try:
            self._process = subprocess.Popen(advert_command(self.name, address, self.port),
                                             stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                             stderr=subprocess.DEVNULL)
        except OSError:
            return False
        self.address = address
        return True

    def _withdraw(self) -> None:
        if self._process and self._process.poll() is None:
            self._process.terminate()
            try:
                self._process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self._process.kill()
        self._process = None

    def _watch(self) -> None:
        while not self._stopped.wait(NAME_CHECK_SECONDS):
            address = _lan_address()
            gone = self._process is None or self._process.poll() is not None
            if address != self.address or gone:
                self._announce(address)

    def stop(self) -> None:
        self._stopped.set()
        self._withdraw()


def _interrupt(signum, frame) -> None:
    raise KeyboardInterrupt   # closing the Terminal window or `kill` should tidy up like Ctrl+C does


def main() -> int:
    nowplaying.check_tls()
    if "--check" in sys.argv:
        return check()
    VERSION.update(running_version())
    try:
        server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    except OSError as e:
        print(f"Could not start on port {PORT}: {e}. Is the dashboard already running in another window?")
        return 1
    try:   # the plain web port too, when nothing else on this computer is using it
        web = ThreadingHTTPServer(("0.0.0.0", WEB_PORT), Handler)
    except OSError:
        web = None
    port = WEB_PORT if web else PORT
    for sig in ("SIGTERM", "SIGHUP"):
        if hasattr(signal, sig):
            signal.signal(getattr(signal, sig), _interrupt)
    local_name = LocalName(LOCAL_NAME, port)
    try:
        DEVICES.load()
        threading.Thread(target=DEVICES.watch, daemon=True).start()
        CACHE.history = history.History(HISTORY, STATIONS)      # only now: `--check` and a copy that could
        CACHE.history.load()                                    # not get the port must never write to it
        threading.Thread(target=CACHE.keep_fresh, daemon=True).start()
        streamers = ", ".join(d.name for d in DEVICES.items.values()) or "none found"
        named = local_name.start()
        if web:
            threading.Thread(target=web.serve_forever, daemon=True).start()
        print("\n".join(startup_lines(streamers, _lan_address(), port, LOCAL_NAME if named else None)), flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        local_name.stop()
    return 0


def _lan_address() -> str:
    import socket
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
    except OSError:
        return "localhost"


if __name__ == "__main__":
    sys.exit(main())
