"""Being a good guest on sites that publish their songs for people, not for programs.

Every request to such a site is made inside `visit(site)`, which keeps three promises, whoever asks
(a song reader, a guide reader) and on whatever thread:

- one request at a time, and `GAPS` seconds between two of them. spinitron.com's robots.txt asks for 10.
- a site that refuses us is left alone: for `FIRST_WAIT` seconds, then twice as long for each refusal
  after that, up to a day. Until then `visit` raises `Refused` and nothing is sent. `Retry-After` is
  honoured when it is longer. Nothing here works around a refusal: no other address, no other name.
- it is said who we are: the readers send nowplaying.USER_AGENT.

The Mac dashboard keeps all this in memory. The hosted functions start afresh and run side by side, so
they do their rounds inside `kept_in(store)`, which keeps the refusals in the table and has the
functions take turns there too.

Standard library only.
"""
import contextlib
import threading
import time
import urllib.error
from typing import Any, Dict, Iterator, Optional

GAPS = {"spinitron.com": 10.0}      # seconds between two requests; a site not named here needs none
REFUSALS = {401: 3600, 403: 3600, 429: 600, 451: 3600, 503: 600}    # status -> the first wait, in seconds
LONGEST_WAIT = 24 * 3600
FORGET = 2 * LONGEST_WAIT           # after this long without a new one, a refusal counts as the first again
TURN_WAIT = 40                      # how long to wait for another function's turn to end

_lock = threading.Lock()                    # over the dicts below, held only for a moment
_turns: Dict[str, threading.Lock] = {}      # site -> held while it is being asked, and while waiting to ask
_asked: Dict[str, float] = {}               # site -> when the last request to it ended, on the monotonic clock
_refused: Dict[str, dict] = {}              # site -> {"until", "times", "code"}, times in seconds since 1970
_store: Any = None                          # where the hosted functions share all this


class Refused(Exception):
    """The site has said no, and it is not time to ask again."""

    def __init__(self, site: str, row: dict):
        wait = max(1, round((row["until"] - time.time()) / 60))
        super().__init__(f"{site} refused us ({row['code']}), so it is left alone for another {wait} min")


def _retry_after(e: urllib.error.HTTPError) -> float:
    try:
        return max(0.0, float(e.headers.get("Retry-After")))
    except (AttributeError, TypeError, ValueError):
        return 0.0


def _note_refusal(site: str, e: urllib.error.HTTPError) -> None:
    now = time.time()
    with _lock:
        before = _refused.get(site)
        times = before["times"] + 1 if before and now < before["until"] + FORGET else 1
        wait = min(LONGEST_WAIT, max(REFUSALS[e.code] * 2 ** min(times - 1, 10), _retry_after(e)))
        _refused[site] = row = {"until": round(now + wait), "times": times, "code": e.code}
    print(f"{site} refused us ({e.code}), {times} in a row. Nothing is asked of it for {round(wait / 60)} min.", flush=True)
    if _store:
        _store.put_refusal(site, row)


def _note_welcome(site: str) -> None:
    with _lock:
        if not _refused.pop(site, None):
            return
    if _store:
        _store.put_refusal(site, None)


def _wait_for_turn(site: str) -> None:
    gap = GAPS.get(site)
    if not gap:
        return
    if site in _asked:
        time.sleep(max(0.0, _asked[site] + gap - time.monotonic()))
    store, end = _store, time.monotonic() + TURN_WAIT
    while store and not store.claim(f"turn at {site}", gap):
        if time.monotonic() > end:
            raise TimeoutError(f"no turn at {site} came free")
        time.sleep(1)


@contextlib.contextmanager
def visit(site: str) -> Iterator[None]:
    """Make one request to `site` inside this. Waits for its turn. Raises `Refused`, before anything
    is sent, while the site is being left alone."""
    with _lock:
        turn = _turns.setdefault(site, threading.Lock())
    with turn:
        row = _refused.get(site)
        if row and time.time() < row["until"]:
            raise Refused(site, row)
        _wait_for_turn(site)
        try:
            yield
        except urllib.error.HTTPError as e:
            if e.code in REFUSALS:
                _note_refusal(site, e)
            raise
        else:
            _note_welcome(site)
        finally:
            _asked[site] = time.monotonic()


@contextlib.contextmanager
def kept_in(store: Optional[Any]) -> Iterator[None]:
    """For the hosted functions: go by the refusals in `store` and add to them, and take turns at a
    site with any other function that is running."""
    global _store
    kept = store.refusals()
    with _lock:
        _refused.clear()
        _refused.update(kept)
    _store = store
    try:
        yield
    finally:
        _store = None
