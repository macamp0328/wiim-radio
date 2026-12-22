"""Where the listener is, to the city, going by this machine's public address. The signal map
draws its route to there.

One outside service is asked (LOOKUP_URL) with no key, no account and nothing but the request
itself; like any website it sees the address the request comes from. Only a city's name and its
latitude and longitude, rounded to one decimal place (about 11 km), ever leave `parse_place`:
the address and everything else in the answer are dropped there, never kept, logged or sent on.
Nothing is written to disk.

`Listener` keeps the answer in memory and follows config.json's "listener_place": "auto" (ask at
start and then once a day), "off" (ask nobody), or a place written by hand.

Standard library only.
"""
import json
import threading
import time
import urllib.request
from typing import Callable, Optional, Tuple

from onair.nowplaying import USER_AGENT

LOOKUP_URL = "https://ipwho.is/"    # free, no key; its terms allow personal use, 1,000 requests a day
LOOKUP_TIMEOUT = 5                  # seconds; a silent service is normal
LOOKUP_EVERY = 86400                # once a day is plenty for a city
RETRY_FIRST = 300                   # after a failure: five minutes, then twice as long each time...
RETRY_MOST = 6 * 3600               # ...up to six hours
CHECK_EVERY = 30                    # how often the setting is read again (no request unless one is due)
MAX_ANSWER = 65536                  # bytes read of an answer; a real one is about 1 KB
MAX_CITY = 80


def city_place(lat, lon, city) -> dict:
    """The three values as the page gets them, rounded, or {} when any of them is not usable."""
    for value, most in ((lat, 90), (lon, 180)):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not -most <= value <= most:
            return {}
    if not isinstance(city, str):
        return {}
    city = " ".join(city.split())[:MAX_CITY]
    try:
        city.encode("utf-8")        # half a surrogate pair would break the answer it is sent in
    except UnicodeError:
        return {}
    if not city:                    # a country and no city: its middle would be a made-up pin
        return {}
    return {"lat": round(float(lat), 1), "lon": round(float(lon), 1), "city": city}


def parse_place(body) -> dict:
    """{"lat", "lon", "city"} from the lookup service's answer (its text, or the JSON already
    read), or {} for a refusal, a changed layout or rubbish. Never raises."""
    try:
        data = json.loads(body) if isinstance(body, (str, bytes, bytearray)) else body
        if data.get("success") is not True:     # its own "no": over the limit, a reserved address
            return {}
        return city_place(data.get("latitude"), data.get("longitude"), data.get("city"))
    except Exception:
        return {}


def fetch_place(timeout: float = LOOKUP_TIMEOUT) -> dict:
    """Ask the service where this machine's public address is. Raises if it cannot be reached.
    The certificate is always checked: there is no unverified fallback here, as feeds have."""
    request = urllib.request.Request(LOOKUP_URL, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as answer:
        return parse_place(answer.read(MAX_ANSWER))


def read_setting(value) -> Tuple[str, dict]:
    """What "listener_place" asks for: ("auto", {}), ("off", {}), ("fixed", place), or
    ("unknown", {}) for anything else, which behaves as "off"."""
    if value in ("auto", "off"):
        return value, {}
    if isinstance(value, dict):
        fixed = city_place(value.get("lat"), value.get("lon"), value.get("city"))
        if fixed:
            return "fixed", fixed
    return "unknown", {}


class Listener:
    """The listener's place for the page, kept in memory and looked up away from any request.

    `setting` is asked each time for config.json's "listener_place". `fetch` does the lookup;
    with none (a trial, a test) nobody outside is ever asked.
    """

    def __init__(self, setting: Callable[[], object], fetch: Optional[Callable[[], dict]] = None,
                 clock: Callable[[], float] = time.monotonic):
        self.setting = setting
        self.fetch = fetch
        self.clock = clock
        self._lock = threading.Lock()
        self._mode, self._fixed, self._found = "off", {}, {}
        self._due = None            # when the next lookup is due; None: as soon as one is wanted
        self._retry = RETRY_FIRST
        self._complained = False    # an unknown setting is reported once, not at every turn
        self._stop = threading.Event()

    def place(self) -> Optional[dict]:
        """{"lat", "lon", "city"}, or None when it is off or not known. From memory: no request."""
        with self._lock:
            found = self._fixed if self._mode == "fixed" else self._found if self._mode == "auto" else {}
            return dict(found) or None

    def look(self) -> None:
        """One turn: read the setting and, under "auto", ask the service if it is time."""
        mode, fixed = read_setting(self.setting())
        with self._lock:
            self._mode, self._fixed = mode, fixed
        if mode == "unknown" and not self._complained:
            # The value itself is not printed: a mistyped hand-written place is still a place.
            print(f'{time.strftime("%H:%M")}  "listener_place" in config.json is not "auto", "off" or '
                  '{"lat", "lon", "city"} (or the file cannot be read), so it counts as "off".', flush=True)
        self._complained = mode == "unknown"
        if mode != "auto" or not self.fetch or (self._due is not None and self.clock() < self._due):
            return
        try:
            found = self.fetch()
        except Exception:
            found = {}              # no network, a silent or changed service: the last answer stands
        with self._lock:
            if found:
                self._found, wait, self._retry = dict(found), LOOKUP_EVERY, RETRY_FIRST
            else:
                wait, self._retry = self._retry, min(self._retry * 2, RETRY_MOST)
            self._due = self.clock() + wait

    def start(self, fetch: Optional[Callable[[], dict]], every: float = CHECK_EVERY) -> None:
        """Look now and keep looking, on a thread of its own that nothing ever waits for."""
        self.fetch = fetch

        def run():
            while True:
                try:
                    self.look()
                except Exception:
                    pass            # one bad turn must not end them all
                if self._stop.wait(every):
                    return

        threading.Thread(target=run, daemon=True).start()

    def stop(self) -> None:
        self._stop.set()
