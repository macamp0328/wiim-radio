"""Being a good guest on sites that publish their songs for people, not for programs.

Every request to such a site is made inside `visit(site)`, which keeps three promises, whoever asks
(a song reader, a guide reader) and on whatever thread:

- one request at a time, and `GAPS` seconds between two of them. spinitron.com's robots.txt asks for 10.
- a site that refuses us is left alone: for `FIRST_WAIT` seconds, then twice as long for each refusal
  after that, up to a day. Until then `visit` raises `Refused` and nothing is sent. `Retry-After` is
  honoured when it is longer. Nothing here works around a refusal: no other address, no other name.
- it is said who we are: the readers send nowplaying.USER_AGENT.

A site in `SLOWER` is also asked less often once it has refused us, until `CALM` seconds have passed since the last
wait ended (#489): each page of it once in that many seconds, whoever asks. A look that comes sooner raises `NotYet`
and sends nothing. The refusal is kept that long though the site answers again, so another one in that time waits
twice as long, and not the first wait over.

The Mac dashboard keeps all this in memory, and the refusals, with when each page of a slowed site was last
asked, in a small file as well (`kept_at`), so that the restart of an update goes on as before (#524). The hosted
functions start afresh and run side by side, so they do their rounds inside `kept_in(store)`, which keeps the
refusals in the table and has the functions take turns there too.

`dashboard.py --check` runs beside that dashboard: it goes by the same file and never writes it (`go_by`), and what
a refusal read there keeps from being asked raises `Waiting`, which is no failure (#525). A trial dashboard without
--data-dir is given a copy of the file, and a poller run here has its pretend table start with it (`carry_to`).

Standard library only.
"""
import contextlib
import email.utils
import math
import threading
import time
import urllib.error
from datetime import timezone
from pathlib import Path
from typing import Any, Callable, Dict, Iterator, Optional, Set, Tuple

from onair import config

GAPS = {"spinitron.com": 10.0}      # seconds between two requests; a site not named here needs none
REFUSALS = {401: 3600, 403: 3600, 429: 600, 451: 3600, 503: 600}    # status -> the first wait, in seconds
SLOWER = {"spinitron.com": 180.0}   # once it has refused us: the seconds between two looks at one of its pages
CALM = 6 * 3600                     # ... until this long has passed since the last wait ended: the refusals of
                                    # 26 and 27 Dec 2026 came over about five hours of an evening (#489)
EARLY = 30                          # a look this much before its time is taken: looks come about a minute apart
LONGEST_WAIT = 24 * 3600
FORGET = 2 * LONGEST_WAIT           # after this long without a new one, a refusal counts as the first again
TURN_WAIT = 40                      # how long to wait for another function's turn to end
DOUBT = 24 * 3600                   # how long our name counts for nothing once a stream did not know us by it
TABLE_SLACK = 2                     # seconds a wait that is shared through the table may end later there
LONGEST_REQUEST = 20                # seconds a turn is held for while its request is still out

_lock = threading.Lock()                    # over the dicts below, held only for a moment
_turns: Dict[str, threading.Lock] = {}      # site -> held while it is being asked, and while waiting to ask
_asked: Dict[str, float] = {}               # site -> when the last request to it ended, on the monotonic clock
_refused: Dict[str, dict] = {}              # site -> {"at", "until", "times", "code"}, times in seconds since 1970
_spent: Dict[str, float] = {}               # job -> when it may be done again (`once`), on the monotonic clock
_resting: Dict[str, float] = {}             # job -> when to try it again (`rest`), on the monotonic clock
_store: Any = None                          # where the hosted functions share all this
_file: Optional[Path] = None                # where the Mac keeps what is to outlast a restart (`kept_at`)
_pages: Dict[str, float] = {}               # job of `_due` -> when that page was last asked, by the clock, for `_file`
_another: Dict[str, dict] = {}              # site -> the row of `_refused` that `go_by` read, for as long as it stands
_writing = threading.Lock()                 # held for a write of `_file`, so that an older one cannot land last
_on_trust: Set[str] = set()                 # jobs this function goes on with because of our name, until one is answered (`answered`)
_listener = ""                              # the name they all listen to a stream under (`listener`)


def _share(what: str, write: Callable[[], Any]) -> None:
    """Write something for the other functions. The site has answered by now, so a table that will not
    take it is said in the log and costs that answer nothing. A turn not ended runs out by itself."""
    try:
        write()
    except Exception as e:
        print(f"{what} could not be kept in the table: {type(e).__name__}: {e}", flush=True)


def _ago(seconds: float) -> str:
    """How long ago, in words that are right in any time zone."""
    minutes = int(seconds // 60)
    if minutes < 1:
        return "just now"
    return f"{minutes} min ago" if minutes < 120 else f"{minutes // 60} h ago"


class Refused(Exception):
    """The site has said no, and it is not time to ask again. Says when it said so (#496), as of this look:
    a row kept without that time says only how long is left."""

    def __init__(self, site: str, row: dict):
        now, at = time.time(), row.get("at")
        when = f" {_ago(now - at)}" if at else ""
        wait = max(1, round((row["until"] - now) / 60))
        super().__init__(f"{site} refused us ({row['code']}){when}, so it is left alone for another {wait} min")


class NotYet(Exception):
    """A site that has refused us is being asked less often, and this page's next look is not due."""

    def __init__(self, site: str, page: str):
        super().__init__(f"{site} is asked less often for now, and {page} is not due yet")


class NoTurn(NotYet):
    """Our own table did not say whether it is our turn, so nothing was asked. The site has no part in it."""

    def __init__(self, job: str):
        Exception.__init__(self, f"our own table did not answer about the {job}, so nothing was asked")


def _from_table(job: str, ask: Callable[[], Any]) -> Any:
    """What the table says before a request. What goes wrong there is for our own log, and not for the station's health,
    where anyone may read it: whoever wanted to ask is told `NoTurn`."""
    try:
        return ask()
    except Exception as e:
        print(f"The {job} could not be looked up in the table, so nothing is asked: {type(e).__name__}: {e}", flush=True)
        raise NoTurn(job) from e


class Waiting(Refused):
    """Not asked, because the running dashboard is waiting out a refusal, by the file it keeps (`go_by`): a wait
    that is not over, or with `page`, that page's next look at the slower pace."""

    def __init__(self, site: str, row: dict, page: str = ""):
        super().__init__(site, row)
        if page:
            left = max(1, round((_spent.get(f"page {page} at {site}", 0.0) - time.monotonic()) / 60))
            self.args = (f"{site} refused us ({row['code']}) and is asked less often for now: "
                         f"{page} is due in {left} min",)


def waiting(error: str) -> str:
    """The words of a `Waiting`, where `error` is one as a health row gives it ("Waiting: ..."). "" for any other."""
    kind, _, why = error.partition(": ")
    return why if kind == Waiting.__name__ else ""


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


def _note_refusal(site: str, e: urllib.error.HTTPError, store: Any) -> None:
    now = time.time()
    with _lock:
        before = _refused.get(site)
        times = before["times"] + 1 if before and now < before["until"] + FORGET else 1
        wait = min(LONGEST_WAIT, max(REFUSALS[e.code] * 2 ** min(times - 1, 10), _retry_after(e)))
        _refused[site] = row = {"at": round(now), "until": round(now + wait), "times": times, "code": e.code}
    _save()
    slower = (f" After that each page of it is asked for every {round(SLOWER[site] / 60)} min, until {round(CALM / 3600)} h "
              "pass with no refusal." if site in SLOWER else "")
    print(f"{site} refused us ({e.code}), {times} in a row. Nothing is asked of it for {round(wait / 60)} min.{slower}",
          flush=True)
    if store:
        _share(f"{site}'s refusal", lambda: store.put_refusal(site, row))


def _note_welcome(site: str, store: Any) -> None:
    if site not in SLOWER:          # one answer does not end the slower pace: `visit` does, after CALM
        _forget(site, store)


def _forget(site: str, store: Any) -> bool:
    """Take the site's refusal as over. False when there was none."""
    with _lock:
        if not _refused.pop(site, None):
            return False
        for job in [job for job in _pages if job.endswith(f" at {site}")]:
            del _pages[job]
    _save()
    if store:
        _share(f"{site}'s welcome", lambda: store.put_refusal(site, None))
    return True


def _due(site: str, page: str, store: Any) -> bool:
    """One look at this page in any SLOWER seconds, less EARLY. The hosted functions count together, and by the
    table alone, so that a copy that was asleep between two rounds has no count of its own that is out."""
    job, every = f"page {page} at {site}", SLOWER[site] - EARLY
    if store:
        return bool(_from_table(job, lambda: store.claim(job, every)))
    with _lock:
        if time.monotonic() < _spent.get(job, 0.0):
            return False
        _spent[job] = time.monotonic() + every
        _pages[job] = time.time()
    _save()
    return True


def _save() -> None:
    """Write what is to outlast a restart, whole or not at all. Called on a change, not on every look. A disk that
    will not take it is said in the log and costs nothing else."""
    if not _file:
        return
    with _writing:
        with _lock:
            kept = {"refused": dict(_refused), "pages": dict(_pages)}
        try:
            config.update_config(_file, lambda _: kept)
        except Exception as e:
            print(f"The refusals could not be kept in {_file.name}: {type(e).__name__}: {e}", flush=True)


def _as_kept(row: Any, now: float) -> Optional[dict]:
    """A refusal as read from the file, or None for one that is not as `_note_refusal` writes them, or is too old
    to count. One from later than now means that the clock has been put back: its wait begins again from now, no
    longer than it was."""
    try:
        at, until = float(row["at"]), float(row["until"])
        times, code = int(row["times"]), int(row["code"])
    except (KeyError, TypeError, ValueError, OverflowError):
        return None
    if not (math.isfinite(at) and math.isfinite(until)) or times < 1:
        return None
    wait = min(LONGEST_WAIT, max(0.0, until - at))
    at = min(at, now)
    if now >= at + wait + FORGET:
        return None
    return {"at": round(at), "until": round(at + wait), "times": times, "code": code}


def _load(path: Path) -> Tuple[Dict[str, dict], bool]:
    """Take up the refusals in the file at `path`, and when each page of a slowed site was last asked. The rows
    taken up, and whether the clock has been put back since one was written. A file that is missing or will not be
    read says nothing."""
    try:
        data = config.read_config(path)
    except Exception:                       # read_config answers {} to most of what can be wrong
        data = {}
    rows, pages = data.get("refused"), data.get("pages")
    now, moved, taken = time.time(), False, {}
    with _lock:
        for site, row in (rows.items() if isinstance(rows, dict) else ()):
            kept = _as_kept(row, now)
            if not kept:
                continue
            _refused[site] = taken[site] = kept
            moved = moved or float(row["at"]) > now + 1
            if now < kept["until"] + (CALM if site in SLOWER else 0):
                print(f"{site} refused us ({kept['code']}) {_ago(now - kept['at'])}, before this start: that still counts.",
                      flush=True)
        for job, asked in (pages.items() if isinstance(pages, dict) else ()):
            site = job.rpartition(" at ")[2]
            if site not in _refused or site not in SLOWER or not isinstance(asked, float) or not math.isfinite(asked):
                continue
            moved = moved or asked > now + 1
            _pages[job] = asked = min(asked, now)
            _spent[job] = time.monotonic() + max(0.0, asked + SLOWER[site] - EARLY - now)
    return taken, moved


def kept_at(path: Optional[Path]) -> None:
    """For the Mac dashboard, at its start: go by the refusals in the file at `path`, and keep them there from
    now on, so that a restart keeps the wait, the count and the slower pace (#524). The file holds clock times,
    since the other kind means nothing after a restart. None keeps them in memory only, as is done until this is
    called."""
    global _file
    _file = path
    if path is not None and _load(path)[1]:     # written once, or each restart would begin the wait again
        _save()


def go_by(path: Path) -> None:
    """For `--check`: go by the refusals in the running dashboard's file and never write it (#525). What one of
    them keeps from being asked raises `Waiting`; a refusal that comes now is a `Refused` like any other."""
    _another.update(_load(path)[0])


def carry_to(store: Any, path: Path) -> None:
    """For a poller run on this computer (`hosted.poller`, `hosted.local`), whose table starts empty: put in it the
    refusals in the running dashboard's file, and when each page of a slowed site was last asked, so that it waits
    as the dashboard does from this address (#539). The file is never written."""
    rows = _load(path)[0]
    for site, row in rows.items():
        store.put_refusal(site, row)
    for job, until in list(_spent.items()):
        if job.startswith("page ") and job.rpartition(" at ")[2] in rows:
            store.put_off(job, max(0.0, until - time.monotonic()))


def _wait_for_turn(site: str, store: Any) -> Optional[str]:
    """Wait until the site may be asked. The token of the turn taken in the table, where there is one."""
    gap = GAPS.get(site)
    if not gap:
        return None
    if site in _asked:
        time.sleep(max(0.0, _asked[site] + gap - time.monotonic()))
    job, end = f"turn at {site}", time.monotonic() + TURN_WAIT
    while store:
        token = _from_table(job, lambda: store.claim(job, gap + LONGEST_REQUEST))
        if token:
            return token
        if time.monotonic() > end:
            raise TimeoutError(f"no turn at {site} came free")
        time.sleep(1)
    return None


def _end_turn(site: str, token: str, store: Any) -> None:
    """The gap between functions runs from when the request ended, not from when it began. The turn
    itself becomes the gap, in one write: given back first, another function could take it in between."""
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
    store, ours = _store, False
    try:
        ours = not store or bool(_from_table(job, lambda: store.claim(job, every)))
    finally:
        if not ours:
            with _lock:
                _spent.pop(job, None)
    return ours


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
    store = _store
    if until is None and store:
        wait = _from_table(job, lambda: store.claimed_for(job))
        trust = bool(wait and _listener and _from_table(job, lambda: store.claimed_for(_known(job))))
        rest(job, 0 if trust else wait)
        with _lock:
            until = _resting[job]
            if trust:
                _on_trust.add(job)
    return until is not None and time.monotonic() < until


@contextlib.contextmanager
def visit(site: str, page: str = "") -> Iterator[None]:
    """Make one request to `site` inside this. Waits for its turn. Raises `Refused`, before anything
    is sent, while the site is being left alone. `page` names what is asked for again and again: of a
    site in `SLOWER` that has refused us, `NotYet` is raised while that page's next look is not due.
    Both are a `Waiting` where the refusal is one that `go_by` read.

    A visit keeps the table it began with. Its answer may come after the round it was made in has ended (`kept_in`),
    and a refusal has to be kept there all the same, or the next round asks a site that has just said no."""
    store = _store
    with _lock:
        turn = _turns.setdefault(site, threading.Lock())
    with turn:
        row = _refused.get(site)
        theirs = row is not None and row is _another.get(site)
        if row and time.time() < row["until"]:
            raise (Waiting if theirs else Refused)(site, row)
        if row and site in SLOWER:
            if time.time() >= row["until"] + CALM:
                if _forget(site, store):
                    print(f"{site} has not refused us for {round(CALM / 3600)} h: it is asked at the usual pace again.",
                          flush=True)
            elif page and not _due(site, page, store):
                raise Waiting(site, row, page) if theirs else NotYet(site, page)
        token = _wait_for_turn(site, store)
        try:
            yield
        except urllib.error.HTTPError as e:
            if e.code in REFUSALS:
                _note_refusal(site, e, store)
            raise
        else:
            _note_welcome(site, store)
        finally:
            _asked[site] = time.monotonic()
            if token:
                _end_turn(site, token, store)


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
