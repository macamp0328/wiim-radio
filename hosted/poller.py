"""The scheduled Lambda functions: the one-minute station poller and the guide refresher.

    python3 -m hosted.poller        one round of each against the real feeds, into a memory that is
                                    thrown away, and one line per station. Writes nowhere else.

A run starts afresh: what it knows of the last one comes out of the store (store.py), and the rules
for what to make of an answer are onair/'s, the same ones the Mac dashboard follows.

**One slow station.** Every station is asked at once, each on a thread of its own, and the run waits
`FETCH_SECONDS` for all of them together. One that has not answered by then counts as a failed look,
and what the others said is written. Its thread is left behind, and while it lives that station is
not asked again, so a feed that hangs never has two requests of ours open.

**The song log stays right when a run goes wrong.**
- A run holds a lease in the table while it works. A second run that overlaps it (Lambda may deliver
  a minute twice) finds the lease taken and does nothing. A run that dies holds it only until the
  function's own time limit is over.
- A run that comes after another one finds that one's lines in the log (a consistent read), so the
  same song is not written again.
- A station's line is written before its snapshot. A run that dies between the two leaves a logged
  song that the next run recognises, rather than a snapshot of a song that was never logged.
- One station's write failing stops only that station, and the next minute tries again.
"""
import json
import threading
import time
from typing import Any, Callable, Dict, Hashable, List, Optional, Sequence, Tuple

from hosted import store as storage
from onair import badges, history, live, schedule
from onair.stations import STATIONS, Station

FETCH_SECONDS = 25      # how long a round waits for the feeds; the function has 40 in all
GUIDE_PATIENCE = 90     # and the refresher for the schedules; it has 120
GUIDE_EARLY = 60        # a schedule due within this is read now: the next run is 5 minutes off, give or take
LEASE_SECONDS = 40      # the poller's time limit (template.yaml): no run of it lives longer
POLLER = "poller"
TOO_SLOW = "no answer in time"

Answer = Tuple[Any, Optional[Exception]]

_asking: Dict[Hashable, threading.Thread] = {}      # who is still being waited for, on a warm instance
_opened: Optional[storage.Store] = None


def gather(jobs: Dict[Hashable, Callable[[], Any]], seconds: float) -> Dict[Hashable, Answer]:
    """Run every job at once and wait `seconds` for them all. (result, error) for each, the error a
    TimeoutError for one that is not back. It is left to finish by itself, and its job is not
    started again while it runs."""
    found: Dict[Hashable, Answer] = {}

    def run(key, job) -> None:
        try:
            found[key] = (job(), None)
        except Exception as e:
            found[key] = (None, e)

    started = []
    for key, job in jobs.items():
        before = _asking.get(key)
        if before and before.is_alive():
            continue
        _asking[key] = thread = threading.Thread(target=run, args=(key, job), daemon=True)
        thread.start()
        started.append(thread)
    end = time.monotonic() + seconds
    for thread in started:
        thread.join(max(0.0, end - time.monotonic()))
    done = dict(found)
    return {key: done.get(key, (None, TimeoutError(TOO_SLOW))) for key in jobs}


def held_guide(store: storage.Store, stations: Sequence[Station], clock: Callable[[], float]) -> schedule.Guide:
    """A guide holding what the refresher last stored."""
    guide = schedule.Guide(list(stations), clock=clock)
    kept = store.guides()
    for st in stations:
        if st.name in kept:
            guide.put_back(st, kept[st.name])
    return guide


def _fault(what: str, e: Exception) -> None:
    print(f"{what}: {type(e).__name__}: {e}", flush=True)


def _settle_one(store: storage.Store, guide: Optional[schedule.Guide], st: Station, previous: dict,
                answer: Answer, now: float) -> bool:
    """Write what one look at a station came to. True when it added a line to the song log."""
    result, error = answer
    heard, at = result if error is None else ({}, now)
    info = heard
    on: dict = {}
    try:                                        # a fault in the guide costs the show and nothing else
        if error is None:
            info = live.with_guide_show(guide, st, heard, at)
        on = live.on_and_next(guide, st, at)
    except Exception as e:
        _fault(f"{st.name}: the programme guide went wrong", e)
    logged = False
    festive = badges.in_season(at)
    songs = None                                # the end of the song log, oldest first, once read
    line = history.entry_for(st.name, info, at) if error is None else None
    if line:
        kind = history.kind_of(line)
        # in season one read serves the song log and the badges both
        limit = badges.LAST_SONGS if festive and kind == history.SONG else 3
        recent = store.recent_plays(st.name, kind, limit=limit, consistent=True)
        if history.is_new_play(line, recent):
            store.add_play(line)
            logged = True
            recent = (recent + [line])[-limit:]
        if kind == history.SONG:
            songs = recent
    worn: list = []
    if festive:
        try:                                    # a badge is a nicety: the card goes without it
            if songs is None:
                songs = store.recent_plays(st.name, limit=badges.LAST_SONGS, consistent=True)
            worn = badges.station_badges(reversed(songs), at, previous.get("badges") or ())
        except Exception as e:
            _fault(f"{st.name}: the badges went wrong", e)
    store.put_station(st.name, live.settle(previous.get("entry"), at, info, heard, error),
                      live.settle_health(previous.get("health"), at, heard=heard, error=error), on, looked=at,
                      badges=worn)
    return logged


def poll(store: storage.Store, stations: Sequence[Station] = STATIONS, clock: Callable[[], float] = time.time,
         ask: Callable[[Station], dict] = live.ask, patience: float = FETCH_SECONDS) -> dict:
    """One round: ask every station, and keep what each said. Returns what was done, for the log."""
    token = store.claim(POLLER, LEASE_SECONDS)
    if not token:
        print("Another round is under way, so this one does nothing.", flush=True)
        return {"skipped": True}
    try:
        before = store.stations()
        try:
            guide: Optional[schedule.Guide] = held_guide(store, stations, clock)
        except Exception as e:
            guide = None
            _fault("The stored programme guide could not be read", e)
        answers = gather({st.name: (lambda st=st: (ask(st), clock())) for st in stations}, patience)
        now = clock()
        logged, failed, unwritten = 0, [], []
        for st in stations:
            if answers[st.name][1] is not None:
                failed.append(st.name)
            try:
                logged += _settle_one(store, guide, st, before.get(st.name) or {}, answers[st.name], now)
            except Exception as e:
                unwritten.append(st.name)
                _fault(f"{st.name}: not written", e)
        done = {"asked": len(stations), "failed": failed, "logged": logged, "unwritten": unwritten}
        print(json.dumps(done), flush=True)
        return done
    finally:
        store.release(POLLER, token)


def refresh(store: storage.Store, stations: Sequence[Station] = STATIONS, clock: Callable[[], float] = time.time,
            patience: float = GUIDE_PATIENCE) -> dict:
    """Read the programme schedules that are due, by the same rules as the Mac (`Guide.due`), and
    keep each. One that gives nothing keeps the shows stored before. Running it twice does no harm:
    each station's item is simply written again.

    Every read is stamped with the time the run began, not when it came back, so that one tried in
    this run is due again its full time after, on the run that comes then."""
    began = clock()
    guide = held_guide(store, stations, lambda: began)
    due = guide.due(early=GUIDE_EARLY)
    answers = gather({("guide", st.name): (lambda st=st: guide.read(st)) for st in due}, patience)
    failed = []
    for st in due:
        good, error = answers[("guide", st.name)]
        if error is not None:
            guide.give_up(st, f"{type(error).__name__}: {error}")
        if not good:
            failed.append(st.name)
        try:
            store.put_guide(st.name, guide.held(st))
        except Exception as e:
            _fault(f"{st.name}: guide not written", e)
    done = {"read": len(due), "failed": failed}
    print(json.dumps(done), flush=True)
    return done


# ---- on AWS ------------------------------------------------------------------------
def _store() -> storage.Store:
    """One store for as long as the instance lives, so that its client is made once."""
    global _opened
    if _opened is None:
        _opened = storage.open_store()
    return _opened


def handler(event, context) -> dict:
    return poll(_store())


def refresh_guide(event, context) -> dict:
    return refresh(_store())


# ---- on this computer ----------------------------------------------------------------
def lines(store: storage.Store, stations: Sequence[Station], now: float) -> List[str]:
    """One line per station: its card as /api/now would give it, its feed and its schedule."""
    kept, guides, out = store.stations(), store.guides(), []
    for st in stations:
        item = kept.get(st.name) or {}
        row = live.station_row(st, item.get("entry"), item.get("on") or {}, now, item.get("badges") or ())
        state = live.health_row(st, item.get("entry"), item.get("health"))["state"]
        text = " / ".join(filter(None, [row.get("artist"), row.get("title")])) or row.get("note", "")
        show = f"   [{row['show']}]" if row.get("show") else ""
        then = f"   then: {schedule.label(row['up_next'])}" if row.get("up_next") else ""
        guide = guides.get(st.name) or {}
        schedule_said = guide.get("error") or f"{len(guide.get('shows', []))} shows"
        size = len(json.dumps(item, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        out.append(f"{st.slot:>2} {st.name:<16} {state:<7} {text}{show}{then}"
                   f"   (schedule: {schedule_said}; {size} B kept)")
    return out


def main() -> int:
    store = storage.Store(storage.MemoryTable())
    began = time.monotonic()
    guide = refresh(store)
    read = time.monotonic()
    done = poll(store)
    print(f"Schedules read in {read - began:.1f} s, stations asked in {time.monotonic() - read:.1f} s.\n")
    for line in lines(store, STATIONS, time.time()):
        print(line)
    return 1 if done["failed"] or done["unwritten"] or guide["failed"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
