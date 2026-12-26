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
import email.utils
import threading
import time
import urllib.error
from datetime import timezone
from typing import Any, Callable, Dict, Iterator, Optional, Set

GAPS = {"spinitron.com": 10.0}      # seconds between two requests; a site not named here needs none
REFUSALS = {401: 3600, 403: 3600, 429: 600, 451: 3600, 503: 600}    # status -> the first wait, in seconds
LONGEST_WAIT = 24 * 3600
FORGET = 2 * LONGEST_WAIT           # after this long without a new one, a refusal counts as the first again
TURN_WAIT = 40                      # how long to wait for another function's turn to end
DOUBT = 24 * 3600                   # how long our name counts for nothing once a stream did not know us by it
TABLE_SLACK = 2                     # seconds a wait that is shared through the table may end later there
LONGEST_REQUEST = 20                # seconds a turn is held for while its request is still out

_lock = threading.Lock()                    # over the dicts below, held only for a moment
_turns: Dict[str, threading.Lock] = {}      # site -> held while it is being asked, and while waiting to ask
_asked: Dict[str, float] = {}               # site -> when the last request to it ended, on the monotonic clock
_refused: Dict[str, dict] = {}              # site -> {"until", "times", "code"}, times in seconds since 1970
_spent: Dict[str, float] = {}               # job -> when it may be done again (`once`), on the monotonic clock
_resting: Dict[str, float] = {}             # job -> when to try it again (`rest`), on the monotonic clock
_store: Any = None                          # where the hosted functions share all this
_on_trust: Set[str] = set()                 # jobs this function goes on with because of our name, until one is answered (`answered`)
_listener = ""                              # the name they all listen to a stream under (`listener`)


def _share(what: str, write: Callable[[], Any]) -> None:
    """Write something for the other functions. The site has answered by now, so a table that will not
    take it is said in the log and costs that answer nothing. A turn not ended runs out by itself."""
    try:
        write()
    except Exception as e:
        print(f"{what} could not be kept in the table: {type(e).__name__}: {e}", flush=True)


class Refused(Exception):
    """The site has said no, and it is not time to ask again."""

    def __init__(self, site: str, row: dict):
        wait = max(1, round((row["until"] - time.time()) / 60))
        super().__init__(f"{site} refused us ({row['code']}), so it is left alone for another {wait} min")


def _retry_after(e: urllib.error.HTTPError) -> float:
    """The seconds a site asked for, given as a number or as a date. 0 where it asked for nothing."""
    try:
        said = e.headers.get("Retry-After")
    except AttributeError:
        return 0.0
    try:
        return max(0.0, float(said))
    except (TypeError, ValueError):
        pass
    try:
        when = email.utils.parsedate_to_datetime(said)
        if when.tzinfo is None:
            when = when.replace(tzinfo=timezone.utc)
        return max(0.0, when.timestamp() - time.time())
    except (TypeError, ValueError, OverflowError):
        return 0.0


def _note_refusal(site: str, e: urllib.error.HTTPError) -> None:
    now = time.time()
    with _lock:
        before = _refused.get(site)
        times = before["times"] + 1 if before and now < before["until"] + FORGET else 1
        wait = min(LONGEST_WAIT, max(REFUSALS[e.code] * 2 ** min(times - 1, 10), _retry_after(e)))
        _refused[site] = row = {"until": round(now + wait), "times": times, "code": e.code}
    print(f"{site} refused us ({e.code}), {times} in a row. Nothing is asked of it for {round(wait / 60)} min.", flush=True)
    store = _store
    if store:
        _share(f"{site}'s refusal", lambda: store.put_refusal(site, row))


def _note_welcome(site: str) -> None:
    with _lock:
        if not _refused.pop(site, None):
            return
    store = _store
    if store:
        _share(f"{site}'s welcome", lambda: store.put_refusal(site, None))


def _wait_for_turn(site: str) -> Optional[str]:
    """Wait until the site may be asked. The token of the turn taken in the table, where there is one."""
    gap = GAPS.get(site)
    if not gap:
        return None
    if site in _asked:
        time.sleep(max(0.0, _asked[site] + gap - time.monotonic()))
    store, end = _store, time.monotonic() + TURN_WAIT
    while store:
        token = store.claim(f"turn at {site}", gap + LONGEST_REQUEST)
        if token:
            return token
        if time.monotonic() > end:
            raise TimeoutError(f"no turn at {site} came free")
        time.sleep(1)
    return None


def _end_turn(site: str, token: str) -> None:
    """The gap between functions runs from when the request ended, not from when it began. The turn
    itself becomes the gap, in one write: given back first, another function could take it in between."""
    store = _store
    _share(f"The gap at {site}", lambda: store.hold(f"turn at {site}", token, GAPS[site]))


def once(job: str, every: float) -> bool:
    """One go at `job` in any `every` seconds, for what costs a station something each time. True when
    this is it. The hosted functions count together. A go that another function has had is not counted
    here as ours: that would put the next one off by `every` seconds from now, for each new instance
    again, and with a few deploys in an hour it never came (#340)."""
    with _lock:
        if time.monotonic() < _spent.get(job, 0.0):
            return False
        _spent[job] = time.monotonic() + every
    if not _store or _store.claim(job, every):
        return True
    with _lock:
        _spent.pop(job, None)
    return False


def listener() -> str:
    """The name to give a stream that asks who is listening. All instances of the hosted poller are one listener,
    whatever address AWS gives them. "" on the Mac, whose address stays the same."""
    return _listener


def _known(job: str) -> str:
    return f"{job}, as {_listener}"


def _doubted(job: str) -> str:
    return f"{job}, not as {_listener}"


def answered(job: str) -> None:
    """A look at `job` came to its end. An advert after this one is the stream's own doing, and not our name's."""
    with _lock:
        _on_trust.discard(job)


def now_known(job: str, seconds: float) -> None:
    """Our go at `job` is done, and the stream knows our name by it. For `seconds`, as long as that go counts, a hosted
    function that has just started need not leave the job alone (`resting`). Not while the name is in doubt (`rest`)."""
    store = _store
    if store and _listener:
        _share(f"The {job}", lambda: store.claimed_for(_doubted(job)) or store.put_off(_known(job), seconds))


def rest(job: str, seconds: float, everyone: bool = False) -> None:
    """Leave `job` alone for a while. `everyone` has the hosted functions that start in that time leave
    it alone too, our name or not, and then ours ends a little after theirs: the table counts in whole seconds, and
    whoever comes back while it still says no is refused (`once`). If this one had only just started and went by our
    name, the name does not help from a new address: for DOUBT each new one waits, as it would without a name."""
    store, slack = _store, 0
    if everyone and store:
        _share(f"The {job}", lambda: store.put_off(job, seconds))
        if _listener:
            _share(f"The {job}", lambda: store.put_off(_known(job), -TABLE_SLACK))      # it did not know us after all
            if job in _on_trust:
                _share(f"The {job}", lambda: store.put_off(_doubted(job), DOUBT))
                print(f"The {job}: a new copy was not known by its name, so for a day new ones wait.", flush=True)
                answered(job)
        slack = TABLE_SLACK
    with _lock:
        _resting[job] = time.monotonic() + seconds + slack
    if seconds > 0:
        print(f"The {job}: left alone for {round(seconds / 60)} min.", flush=True)


def resting(job: str) -> bool:
    """Is `job` being left alone? A hosted function that has just started knows nothing, and by its address it is
    somebody new to the station. So it asks the table first, and leaves the job alone for as long as
    another's go at it (`once`) still counts, unless that one had the station know us by name (`now_known`)."""
    with _lock:
        until = _resting.get(job)
    if until is None and _store:
        wait = _store.claimed_for(job)
        trust = bool(wait and _listener and _store.claimed_for(_known(job)))
        rest(job, 0 if trust else wait)
        with _lock:
            until = _resting[job]
            if trust:
                _on_trust.add(job)
    return until is not None and time.monotonic() < until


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
        token = _wait_for_turn(site)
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
            if token and _store:
                _end_turn(site, token)


@contextlib.contextmanager
def kept_in(store: Optional[Any], listener: str = "") -> Iterator[None]:
    """For the hosted functions: go by the refusals in `store` and add to them, and take turns at a
    site with any other function that is running. `listener` is the name to listen to streams under."""
    global _store, _listener
    kept = store.refusals()
    with _lock:
        _refused.clear()
        _refused.update(kept)
    _store, _listener = store, listener
    try:
        yield
    finally:
        _store, _listener = None, ""
