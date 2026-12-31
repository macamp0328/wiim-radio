"""The radio's HTTP API, behind a Lambda Function URL: the same `/api/*` the Mac dashboard answers,
so the page in web/ works against both.

It asks no station anything. It hands out what the poller and the guide refresher left in the store,
through the same rules in onair/ that the Mac uses, and leaves `devices` and `switching` out of
/api/now, which is how the page knows there is no house here.

**Who is let in.** The one caller is meant to be the site's proxy (a Cloudflare Pages Function, #94),
which sends a shared secret in `PROXY_HEADER`. Every request without it is refused, and so is every
request when the function has no secret set: a deployment that forgot it is shut, not open. The
listener's place and state are read from the proxy's headers only after that check, kept nowhere and
logged nowhere. Then the password gate (auth.py): every route but /api/auth/login, /api/auth/logout and
/api/auth/me is answered only to a browser with a good session cookie, and 401 to any other, unless
Miles has opened the door (DOOR, auth.py): then to every browser. A
function whose gate has no password hash or no cookie key is shut too. The proxy sends:

    x-onair-proxy-secret    the shared secret
    x-onair-city            the city, percent-encoded as encodeURIComponent writes it
    x-onair-latitude        numbers, rounded here to one decimal place
    x-onair-longitude
    x-onair-country         the two letters of the visitor's country. /api/now says "abroad": true for one outside
                            the USA, so that nobody there is told to get an antenna (#307)
    x-onair-region          the two letters of the visitor's state, sent in the USA only. /api/now says "state",
                            and the page picks that state's NPR station by it (#38)
    x-onair-address         the visitor's address, for counting wrong passwords, and how many listen from
                            one address
    x-onair-listening       what a page that is playing says, for the listener counts (listeners.py).
                            Read only for /api/now, and only from a browser that is let in.

**Settings** (environment variables, set by template.yaml): TABLE_NAME, PROXY_SECRET,
PASSWORD_HASH, COOKIE_KEY, DOOR and, if song links are to be made, YOUTUBE_API_KEY.

**Share and the quota.** A YouTube key has 100 searches a day (their own allowance since 1 June 2026,
apart from the 10,000 units everything else shares), and the site is public. So a song is searched for
only when a station has really played it (it is in the song log or on the card), no more than
SEARCHES_A_DAY times a day, and every answer is kept for everyone. A search that fails still counts, since
YouTube charges for those too, and its song is left alone for a few minutes (youtube.FAILED_CACHE_TTL); only one
that never reached YouTube is given back. A kept video older than 30 days is asked about by its id before
it is sent on (1 unit, no search: onair/youtube.py).
"""
import base64
import hmac
import json
import os
import re
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Dict, List, Mapping, Optional, Sequence, Tuple
from urllib.parse import unquote
from zoneinfo import ZoneInfo

from hosted import auth, listeners, poller
from hosted import store as storage
from onair import history, live, place, schedule, youtube
from onair.saved import normalize_song_key
from onair.stations import STATIONS, Station

PROXY_HEADER = "x-onair-proxy-secret"
CITY_HEADER, LAT_HEADER, LON_HEADER = "x-onair-city", "x-onair-latitude", "x-onair-longitude"
ADDRESS_HEADER = "x-onair-address"
COUNTRY_HEADER = "x-onair-country"
STATE_HEADER = "x-onair-region"
# The USA and its territories. "XX" is Cloudflare's word for "not known".
HOME = frozenset({"US", "PR", "GU", "VI", "AS", "MP", "UM", "XX"})

NOW_KEPT = 5             # seconds a warm instance reuses the stations it read
GUIDE_KEPT = 60          # and the stored guide
POLL_EVERY = 60          # the poller's schedule (template.yaml)
MAX_BODY = 4096          # bytes; a share is a station, a title and an artist
MAX_FIELD = 500          # characters of any one of them
SEARCHES_A_DAY = 60      # of the 100 that a day allows
SHARE_LOOKS_BACK = 30    # songs of a station's log that can still be shared
LINKS_AT_ONCE = 10       # Shares a warm instance looks up between two reads of the stations

# what the Mac does and this site has no way to
HOUSE_ONLY = re.compile(r"/api/(play/\d{1,3}|stop|presets/apply)")
NOT_YET = ("/api/save", "/api/saved/sync", "/api/youtube/config")

VERSION_FILE = Path(__file__).with_name("version.json")     # written by package.py into the bundle

Answer = Tuple[int, dict]


class Refused(Exception):
    """A request that is turned down, with the words to say so."""

    def __init__(self, status: int, error: str, **more):
        super().__init__(error)
        self.status, self.error, self.more = status, error, more


class _ServerKey:
    """`youtube.Credentials` holding only the server's search key: nothing is signed in."""

    def __init__(self, api_key: str):
        self.api_key = api_key

    def read(self) -> dict:
        return {"api_key": self.api_key} if self.api_key else {}

    def update(self, change: Callable[[dict], None]) -> None:
        change(self.read())     # nothing a search does is worth keeping


def _built() -> dict:
    try:
        return json.loads(VERSION_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


class Api:
    """One per Lambda instance. `handle` takes a Function URL event and gives its response."""

    def __init__(self, store: storage.Store, gate: Any, secret: str = "", api_key: str = "",
                 stations: Sequence[Station] = STATIONS, clock: Callable[[], float] = time.time,
                 opener: Optional[Callable] = None):
        self.store, self.stations, self.clock = store, list(stations), clock
        self.gate = gate
        self._secret = (secret or "").encode("utf-8")
        self.yt = youtube.YouTubeClient(credentials=_ServerKey(api_key), cache=store.videos, opener=opener,
                                        may_search=self._may_search, not_searched=self._not_searched)
        self.started = clock()
        self.built = _built()
        self._slots = listeners.names(self.stations)
        self.ears = listeners.Listeners(store, clock, self._slots, gate.name)
        self._kept: Dict[str, Tuple[float, Any]] = {}
        self._logs: Dict[Tuple[str, str], List[dict]] = {}      # both start afresh with each read of the stations
        self._links = 0

    def _today(self) -> str:
        """The day of YouTube's quota, which starts afresh at midnight Pacific."""
        return datetime.fromtimestamp(self.clock(), ZoneInfo("America/Los_Angeles")).strftime("%Y-%m-%d")

    def _may_search(self) -> bool:
        return self.store.take("search", self._today(), SEARCHES_A_DAY)

    def _not_searched(self) -> None:
        self.store.give_back("search", self._today())

    # ---- what is read from the store ---------------------------------------------
    def _recall(self, key: str, seconds: float, read: Callable[[], Any]) -> Any:
        held = self._kept.get(key)
        if not held or not 0 <= self.clock() - held[0] < seconds:
            held = self._kept[key] = (self.clock(), read())
        return held[1]

    def _next_look(self, kept: Dict[str, dict], now: float) -> Optional[float]:
        """In how many seconds there will be newer cards in the table (poller.CARDS_KEPT), going by when the last
        round began."""
        began = max((item.get("began") or 0 for item in kept.values()), default=0)
        if not began:
            return None
        into = (now - began) % POLL_EVERY
        return min(at - into for at in (*poller.CARDS_KEPT, POLL_EVERY + poller.CARDS_KEPT[0]) if at > into)

    def _kept_stations(self) -> Dict[str, dict]:
        held = self._kept.get("now")
        if held and self.clock() - held[0] >= (self._next_look(held[1], held[0]) or NOW_KEPT):
            self._kept.pop("now", None)     # newer cards came since it was read, and pages ask just then
        return self._recall("now", NOW_KEPT, self._read_stations)

    def _read_stations(self) -> Dict[str, dict]:
        self._logs, self._links = {}, 0
        return self.store.stations()

    def _log(self, station: str, kind: str = history.SONG, limit: int = SHARE_LOOKS_BACK) -> List[dict]:
        """The end of a station's log, oldest first, kept for as long as the cards are and never older than them."""
        self._kept_stations()
        logs = self._logs
        if (station, kind) not in logs:
            logs[station, kind] = self.store.recent_plays(station, kind, limit=limit)
        return logs[station, kind]

    def _guide(self) -> schedule.Guide:
        return self._recall("guide", GUIDE_KEPT,
                            lambda: poller.held_guide(self.store, self.stations, self.clock))

    # ---- the answers -------------------------------------------------------------
    def _counted(self, heard: Optional[Tuple[str, int]], address: str) -> Dict[int, int]:
        """Listeners by slot, after taking in what this page says. A count is a nicety: the cards go
        without it, and the log is told the kind of fault alone, so that no page's id is in it."""
        try:
            if heard:
                self.ears.hear(*heard, address)
            return self.ears.counts()
        except Exception as e:
            print(f"The listener count went wrong: {type(e).__name__}", flush=True)
            return {}

    def now(self, listener: Optional[dict], heard: Optional[Tuple[str, int]] = None, address: str = "",
            abroad: bool = False, state: str = "") -> dict:
        kept = self._kept_stations()
        try:
            guide: Optional[schedule.Guide] = self._guide()
        except Exception as e:              # the cards must not depend on the guide
            guide = None
            poller._fault("The stored programme guide could not be read", e)
        now = self.clock()
        counted = self._counted(heard, address)
        rows = []
        for st in self.stations:
            item = kept.get(st.name) or {}
            try:
                on = live.on_and_next(guide, st, now)
            except Exception as e:
                on = {}
                poller._fault(f"{st.name}: the programme guide went wrong", e)
            rows.append(live.station_row(st, item.get("entry"), on, now, item.get("badges") or (),
                                         poller.cover_of(st, item)))
            if counted.get(st.slot):                    # nobody, or not known: the row says nothing
                rows[-1]["listeners"] = counted[st.slot]
        updated = max((item.get("looked") or 0 for item in kept.values()), default=0)
        # The page takes a large `age` to mean a fresh answer is on its way, and asks again within
        # seconds. Here the stations are asked once a minute and by nobody's request, so an answer
        # is old only once the next round is late.
        age = max(0.0, now - updated - POLL_EVERY) if updated else now
        coming = self._next_look(kept, now)
        return {"updated": updated, "age": round(age, 1), "now": now, "stations": rows,
                **({"next_look": round(coming, 1)} if coming is not None else {}),
                "listener": listener, **({"abroad": True} if abroad else {}), **({"state": state} if state else {}),
                "saved_count": 0, "youtube": self.yt.status()}

    def station(self, slot: int) -> Station:
        for st in self.stations:
            if st.slot == slot:
                return st
        raise Refused(404, "No such station or action")

    def history(self, slot: int) -> dict:
        st = self.station(slot)
        # songs, or for a station that reports none its programmes: newest first, as on the Mac
        lines = self._log(st.name) or self._log(st.name, history.PROGRAMME, history.PER_STATION)
        return {"slot": st.slot, "name": st.name, "entries": lines[-history.PER_STATION:][::-1]}

    def guide(self) -> dict:
        return live.guide_payload(self._guide(), self.clock())

    def status(self) -> dict:
        kept = self._kept_stations()
        healths = [live.health_row(st, (kept.get(st.name) or {}).get("entry"), (kept.get(st.name) or {}).get("health"))
                   for st in self.stations]
        guide, now = self._guide(), self.clock()
        # no `updates`: nothing here updates itself. No streamers: there is no house.
        return {"now": now, "version": {**self.built, **self.version()},
                "feeds": live.feed_rows(self.stations, healths, guide.health(), guide.on_now, now),
                "streamers": [], "switching": None,
                "youtube": {"connected": False, "auth_expired": False, "playlist_name": "", "saved": 0,
                            "waiting": 0}}

    def version(self) -> dict:
        return {"commit": self.built.get("commit", ""), "started": self.started}

    def saved(self) -> dict:
        return {"items": [], "youtube": self.yt.status(), "pending": 0}

    def share(self, body: dict) -> Answer:
        fields = {key: body.get(key) or "" for key in ("station", "title", "artist")}
        if not all(isinstance(value, str) and len(value) <= MAX_FIELD for value in fields.values()):
            raise Refused(400, "Station, title and artist must be short text")
        if any("\ud800" <= letter <= "\udfff" for value in fields.values() for letter in value):
            raise Refused(400, "Station, title and artist must be text")        # half a letter: no UTF-8 can hold it
        station, title, artist = (value.strip() for value in fields.values())
        if not station or not title:
            raise Refused(400, "Station and title are required")
        if station not in (st.name for st in self.stations):
            raise Refused(400, "No such station")
        key = normalize_song_key(title, artist)
        played = self._played(station, key)
        self._links += 1
        if self._links > LINKS_AT_ONCE:     # the page shares the song without a link then
            raise Refused(429, "Too many songs at once. Try again in a few seconds")
        if played:                          # the log's own spelling, not the caller's
            title, artist = played.get("title", ""), played.get("artist", "")
        # an unplayed song gets only a kept answer that is sure, and no search even if its video is gone
        elif not ((self.store.videos.get(key) or {}).get("result") or {}).get("confident"):
            return 200, {"ok": False, "uncertain": True,
                         "error": "Only a song a station has played lately can be shared"}
        try:
            return 200, youtube.share_answer(self.yt, station, title, artist, search=bool(played))
        except youtube.YouTubeError as e:
            if e.code == "not_configured":
                return 200, {"ok": False, "needs_setup": True, "error": "Song links are not set up on this site yet"}
            if not e.kept:                  # said once, not for every Share while the song is left alone
                poller._fault("A song could not be looked up", e)
            if e.code == "quota_exceeded":
                return 200, {"ok": False, "error": "No more song links today. Try again tomorrow."}
            return 502, {"ok": False, "error": "Could not look that song up just now"}

    def _played(self, station: str, key: str) -> Optional[dict]:
        """The line of the station's log, or its card, that is this song. None when there is none."""
        card = (((self._kept_stations().get(station) or {}).get("entry") or {}).get("info")) or {}
        for line in [card, *reversed(self._log(station))]:
            if (line.get("title") and line.get("kind") != history.PROGRAMME
                    and normalize_song_key(line["title"], line.get("artist", "")) == key):
                return line
        return None

    def _asleep(self, path: str) -> dict:
        """What the lock screen draws: how many keys, in which order and colour, so that they are in
        their places before the password is given. Never the whole look: its position on the
        map and its time zone would say which station it is."""
        if path != "/api/now":
            return {}
        looks = [(st.slot, st.look() or {}) for st in self.stations]
        return {"asleep": [{"slot": slot, "hue": look.get("hue"), "lightness": look.get("lightness")}
                           for slot, look in looks]}

    # ---- the request -------------------------------------------------------------
    def _from_proxy(self, headers: Mapping[str, str]) -> bool:
        return bool(self._secret) and hmac.compare_digest(
            headers.get(PROXY_HEADER, "").encode("utf-8", "replace"), self._secret)

    @staticmethod
    def _abroad(headers: Mapping[str, str]) -> bool:
        """Is the listener known to be outside the USA? A country that is not known counts as home."""
        country = headers.get(COUNTRY_HEADER, "")
        return bool(re.fullmatch(r"[A-Z]{2}", country)) and country not in HOME

    @staticmethod
    def _state(headers: Mapping[str, str]) -> str:
        """The visitor's state, two letters, or "" where it is not known or they are not in the USA."""
        state = headers.get(STATE_HEADER, "")
        return state if headers.get(COUNTRY_HEADER) == "US" and re.fullmatch(r"[A-Z]{2}", state) else ""

    @staticmethod
    def _listener(headers: Mapping[str, str]) -> Optional[dict]:
        try:
            lat, lon = float(headers.get(LAT_HEADER, "")), float(headers.get(LON_HEADER, ""))
        except ValueError:
            return None
        return place.city_place(lat, lon, unquote(headers.get(CITY_HEADER, ""))) or None

    @staticmethod
    def _body(event: Mapping[str, Any], headers: Mapping[str, str]) -> dict:
        # Only JSON said to be JSON: another site's page cannot send that without asking first,
        # and nothing here says yes to asking.
        if headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
            raise Refused(415, "Send JSON")
        raw = event.get("body") or ""
        if len(raw) > 2 * MAX_BODY:
            raise Refused(413, "Request body too large")
        try:
            data = base64.b64decode(raw) if event.get("isBase64Encoded") else raw.encode("utf-8")
            if len(data) > MAX_BODY:
                raise Refused(413, "Request body too large")
            body = json.loads(data.decode("utf-8"))
        except (ValueError, RecursionError):
            raise Refused(400, "Invalid JSON") from None
        if not isinstance(body, dict):
            raise Refused(400, "JSON body must be an object")
        return body

    def _auth(self, method: str, path: str, event: Mapping[str, Any], headers: Mapping[str, str],
              inside: bool) -> Optional[Tuple[int, dict, List[str]]]:
        """The routes that need no session, with the cookies to set. None for any other route."""
        if (method, path) == ("GET", "/api/auth/me"):
            return 200, {"authenticated": inside, "mode": self.gate.mode}, []
        if (method, path) == ("POST", "/api/auth/logout"):
            self._body(event, headers)
            return 200, {"ok": True}, [self.gate.logout()]
        if (method, path) == ("POST", "/api/auth/login"):
            password = self._body(event, headers).get("password")
            try:
                return 200, {"ok": True}, [self.gate.login(password, headers.get(ADDRESS_HEADER, ""))]
            except auth.WrongPassword:
                raise Refused(401, "Wrong password") from None
            except auth.TooManyTries:
                raise Refused(429, "Try again later") from None
        return None

    def _route(self, method: str, path: str, event: Mapping[str, Any], headers: Mapping[str, str]) -> Answer:
        if method == "GET":
            past = re.fullmatch(r"/api/history/(\d{1,3})", path)
            if past:
                return 200, self.history(int(past.group(1)))
            if path == "/api/now":
                return 200, self.now(self._listener(headers),
                                     listeners.said(headers.get(listeners.HEADER, ""), self._slots),
                                     headers.get(ADDRESS_HEADER, ""), self._abroad(headers), self._state(headers))
            answers = {"/api/guide": self.guide, "/api/status": self.status, "/api/version": self.version,
                       "/api/saved": self.saved}
            if path in answers:
                return 200, answers[path]()
        elif method == "POST":
            if path == "/api/share":
                return self.share(self._body(event, headers))
            if HOUSE_ONLY.fullmatch(path):
                raise Refused(501, "That only works in the house")
            if path in NOT_YET:
                raise Refused(501, "Saving songs on this site comes later")
        raise Refused(404, "No such station or action")

    def handle(self, event: Mapping[str, Any]) -> dict:
        cookies: List[str] = []
        try:
            headers = {str(k).lower(): str(v) for k, v in (event.get("headers") or {}).items()}
            if not self._secret:
                print("No PROXY_SECRET is set, so every request is refused.", flush=True)
                raise Refused(503, "This site is not set up yet")
            if not self._from_proxy(headers):
                raise Refused(403, "Not allowed")
            if not self.gate.ready:
                print("PASSWORD_HASH or COOKIE_KEY is missing or not valid, so every request is refused.", flush=True)
                raise Refused(503, "This site is not set up yet")
            method = (((event.get("requestContext") or {}).get("http") or {}).get("method") or "").upper()
            path = event.get("rawPath") or ""
            inside = self.gate.lets_in(auth.read_cookies(event, headers))
            answered = self._auth(method, path, event, headers, inside)
            if answered:
                status, answer, cookies = answered
            elif not inside:
                raise Refused(401, "The password is needed", **self._asleep(path))
            else:
                status, answer = self._route(method, path, event, headers)
        except Refused as e:
            status, answer = e.status, {"ok": False, "error": e.error, **e.more}
        except Exception as e:
            poller._fault("A request went wrong", e)
            status, answer = 500, {"ok": False, "error": "Something went wrong"}
        out = {"statusCode": status,
               "headers": {"content-type": "application/json; charset=utf-8", "cache-control": "no-store"},
               "body": json.dumps(answer, ensure_ascii=False)}
        if cookies:
            out["cookies"] = cookies        # Lambda makes a Set-Cookie header of each
        return out


# ---- on AWS ------------------------------------------------------------------------
_api: Optional[Api] = None


def handler(event, context) -> dict:
    global _api
    if _api is None:
        store = storage.open_store()
        gate = auth.Gate(store, os.environ.get("PASSWORD_HASH", ""), os.environ.get("COOKIE_KEY", ""),
                         door=os.environ.get("DOOR", ""))
        _api = Api(store, gate, secret=os.environ.get("PROXY_SECRET", ""),
                   api_key=os.environ.get("YOUTUBE_API_KEY", ""))
    return _api.handle(event)
