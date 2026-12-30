"""The scheduled Lambda functions: the one-minute station poller and the guide refresher.

    python3 -m hosted.poller        one round of each against the real feeds, into a memory that is
                                    thrown away, and one line per station. Writes nowhere else.

A run starts afresh: what it knows of the last one comes out of the store (store.py), and the rules
for what to make of an answer are onair/'s, the same ones the Mac dashboard follows.

**One slow station.** Every station is asked at once, each on a thread of its own, and each one's card is
written as its answer comes, so a slow one holds back no other. The run waits `FETCH_SECONDS` for all of
them together, and one that has not answered by then counts as a failed look. Its thread is left behind, and while it lives that station is
not asked again, so a feed that hangs never has two requests of ours open.

**Stations that take turns.** Some share a site that wants seconds between two requests
(`nowplaying.spaced`, onair/guest.py). They are asked one after another beside the rest, and their cards
are written as they come too. One whose turn does not come within
`TURNS_SECONDS` is left as it was, the log says so, and it goes first next round: the order is by who
was asked longest ago, so that no station is the one missed every time and there is still about a minute
between two looks at one. A site that refuses us is remembered in the table, and Spinitron is then asked for each
page every 3 minutes for some hours (`guest.SLOWER`): a look in between is passed up, and the card left as it was.

**Cover art** (onair/art.py) is looked up after every card is written, so no catalogue can hold one
back: for songs whose station sends none, `ART_SECONDS` of looking a round, and what is found is
written to the station's item and kept for everyone. A song the round had no time for, or that the
catalogue was too busy for, is tried again by a later round while it is still on. In a round with
stations that take turns, the other stations' art is looked for while those are still being asked, which
is mostly waiting, and theirs then has `ART_NEEDS` seconds afterwards (`ART_SECONDS` where no other wanted
any): one after the other made rounds of 31
seconds (#316).

**A second look** (`SECOND_LOOK`): about half a minute into a round the stations that may be asked again
(`nowplaying.may_look_twice`) are, while those that take turns are finishing, so that a new song waits half as long.
Where a station takes turns for its feed and has a stream of its own that is read too (`nowplaying.reads_both`), the
stream alone is looked at again. Such a station is asked first in its line (`HEAD_START`), so that the two looks
are far enough apart. A second look writes only the cards that changed. One that fails or is slow is dropped: the first look has just been written, and the
next round is near.

**Listener totals** (listeners.py): once the cards are written, each round looks once at how many are
listening, for the quarter's average and highest.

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
import contextlib
import json
import queue
import threading
import time
from pathlib import Path
from typing import Any, Callable, Dict, Hashable, Iterator, List, Optional, Sequence, Tuple

from hosted import listeners, shelf
from hosted import store as storage
from onair import art, badges, config, guest, history, live, nowplaying, schedule
from onair.stations import STATIONS, Station

FETCH_SECONDS = 25      # how long a round waits for the feeds; the function has 40 in all
TURNS_SECONDS = 32      # how far into a round the stations that take turns may be waited for
TURN_REQUEST = 5        # seconds a turn's request is allowed, after its wait, when judging if it fits
SECOND_LOOK = 26        # seconds after the first look; more than nowplaying.STREAM_EVERY
SECOND_PATIENCE = 4     # and how long it waits, so that a round ends by about 32 s (README.md, "Function time")
HEAD_START = 30         # seconds of waiting that a station whose stream is read too is given in the line of turns: more
                        # than its own second look takes from it, less than a missed turn gives another station
CARDS_KEPT = (5, 31)    # seconds into a round by which its two looks are normally in the table, for the API
GUIDE_PATIENCE = 90     # and the refresher for the schedules; it has 120
KEEP_SECONDS = 75       # of keeping the songs of stations that have left, after the schedules
GUIDE_BY = 110          # what it does after them ends by this many seconds into the run
GUIDE_EARLY = 60        # a schedule due within this is read now: the next run is 5 minutes off, give or take
LEASE_SECONDS = 40      # the poller's time limit (template.yaml): no run of it lives longer
POLLER = "poller"
LISTENER = "on-air-hosted-poller"       # who a stream with an opening advert is told is listening (onair/nowplaying.py, `read_icy`)
TOO_SLOW = "no answer in time"
ART_SECONDS = 8         # of looking for cover art, after the feeds' wait and before the function's 40
ART_NEEDS = 3           # no new lookup is started with less than this of them left
ART_BY = 32             # and none goes on past this many seconds into the round

Answer = Tuple[Any, Optional[Exception]]

_asking: Dict[Hashable, threading.Thread] = {}      # who is still being waited for, on a warm instance
_last_asked: Dict[str, float] = {}                 # each station's last look, also one that changed nothing
_opened: Optional[storage.Store] = None


def as_they_come(jobs: Dict[Hashable, Callable[[], Any]], seconds: float) -> Iterator[Tuple[Hashable, Answer]]:
    """Run every job at once and hand back each one's (result, error) as it comes, for `seconds` in all. Last come
    those that are not back by then, with a TimeoutError. Such a job is left to finish by itself, and is not started
    again while it runs."""
    answers: "queue.Queue[Tuple[Hashable, Answer]]" = queue.Queue()

    def run(key, job) -> None:
        try:
            answer = (job(), None)
        except Exception as e:
            answer = (None, e)
        answers.put((key, answer))

    out = set()
    for key, job in jobs.items():
        before = _asking.get(key)
        if before and before.is_alive():
            continue
        _asking[key] = thread = threading.Thread(target=run, args=(key, job), daemon=True)
        thread.start()
        out.add(key)
    end = time.monotonic() + seconds
    back = set()
    while back != out:
        try:
            key, answer = answers.get(timeout=max(0.0, end - time.monotonic()))
        except queue.Empty:
            break
        back.add(key)
        _asking[key].join()         # its answer was the last thing it did: else the next round may find it still there
        yield key, answer
    for key in jobs:
        if key not in back:
            yield key, (None, TimeoutError(TOO_SLOW))


def gather(jobs: Dict[Hashable, Callable[[], Any]], seconds: float) -> Dict[Hashable, Answer]:
    """`as_they_come`, for whoever wants them all together."""
    return dict(as_they_come(jobs, seconds))


def in_turn(stations: Sequence[Station], ask: Callable[[Station], Any], end: float) -> Iterator[Tuple[Station, Answer]]:
    """Ask one station after another on a thread of their own, which starts at once, and hand back each
    answer as it comes, until `end` on the monotonic clock. A turn is begun only if the wait at its site
    (`guest.GAPS`, none for the first) and TURN_REQUEST fit before then: a request sent after the round
    stopped listening would be wasted. Those not asked are not named at all, and once the thread is
    done there is no more waiting, so that the rest of the round has the time."""
    answers: "queue.Queue[Optional[Tuple[Station, Answer]]]" = queue.Queue()     # None: no more will come

    def run() -> None:
        try:
            ask_each()
        finally:
            answers.put(None)

    def ask_each() -> None:
        for i, st in enumerate(stations):
            wait = guest.GAPS.get(nowplaying.SPACED.get(st.feed, ""), 0) if i else 0
            if time.monotonic() + wait + TURN_REQUEST > end:
                return
            try:
                answers.put((st, (ask(st), None)))
            except Exception as e:
                answers.put((st, (None, e)))

    before = _asking.get("in turn")
    started = bool(stations) and not (before and before.is_alive())
    if started:
        _asking["in turn"] = thread = threading.Thread(target=run, daemon=True)
        thread.start()

    def come() -> Iterator[Tuple[Station, Answer]]:
        while started:
            try:
                answer = answers.get(timeout=max(0.01, end - time.monotonic()))
            except queue.Empty:
                return
            if answer is None:
                thread.join()       # as in `as_they_come`
                return
            yield answer
    return come()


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
                answer: Answer, now: float, began: Optional[float] = None) -> Tuple[bool, Optional[dict], dict]:
    """Write what one look at a station came to, in the round that `began` then. Returns three things: whether it
    added a line to the song log; what is needed to write the item again once someone has found art for the card's
    song, or None where there is nothing to look for; and the item as it was kept, for a second look."""
    result, error = answer
    said, at = result if error is None else ({}, now)
    said = _without_notes(guide, st, said)
    heard, sources = live.choose(st, previous.get("entry"), said, at, _guide_show(guide, st, at)) if error is None else ({}, None)
    info = heard
    on: dict = {}
    try:                                        # a fault in the guide costs the show and nothing else
        if error is None:
            info = live.with_guide_show(guide, st, heard, at)
        elif isinstance(error, nowplaying.AdvertAgain):
            info = live.during_advert(guide, st, previous.get("entry"), at)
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
    entry = live.with_timing(st, previous.get("entry"), live.settle(previous.get("entry"), at, info, heard, error, sources),
                             at, looked=_last_asked.get(st.name), cover=cover_of(st, previous))
    if error is None:
        _note_look(st, sources, at)
    health = live.settle_health(previous.get("health"), at, heard=live.named_in(said, heard), error=error,
                                broken=said.get("feed_error", ""))
    if nowplaying.spaced(st):
        health["asked"] = at            # who was asked longest ago goes first next round (`poll`)
    item = {"name": st.name, "entry": entry, "health": health,
            "on": on, "looked": at, "badges": worn, "upto": (previous.get("kept") or {}).get("upto"), "began": began}
    over = live.is_over(st, entry, at)          # ended: nothing left to ask for
    song = None if over else art.subject(st, entry["info"])
    known = previous.get("art") or {}
    if not song or known.get("key") != song.key:
        known = {}
        if song:
            try:                        # asked once, when the song changes: someone may have looked before
                url = store.art(song.key)
                if url is not None:
                    known = {"key": song.key, "url": url}
            except Exception as e:
                _fault(f"{st.name}: kept cover art could not be read", e)
    store.put_station(**item, art=known)
    tries, busy = known.get("tries", 0), known.get("busy", 0)
    wanting = song and "url" not in known and tries < art.LOOKUPS and busy < art.BUSY_LOOKUPS
    kept = {**item, "art": known, "kept": {"upto": item["upto"]}}
    return logged, {"item": item, "song": song, "tries": tries, "busy": busy, "kept": kept} if wanting else None, kept


def _guide_show(guide: Optional[schedule.Guide], st: Station, at: float) -> Optional[dict]:
    try:
        return live.guide_show(guide, st, at)
    except Exception as e:                      # it costs the check for an old line and nothing else
        _fault(f"{st.name}: the programme guide went wrong", e)
        return None


def _without_notes(guide: Optional[schedule.Guide], st: Station, said: dict) -> dict:
    try:
        return live.without_host_notes(guide, st, said)
    except Exception as e:
        _fault(f"{st.name}: the programme guide went wrong", e)
        return said


def _is_news(st: Station, previous: dict, answer: Answer, guide: Optional[schedule.Guide] = None) -> bool:
    """Does a second look say anything that the first did not?"""
    result, error = answer
    entry = previous.get("entry")
    if error is not None or not entry:
        return False
    said, at = result
    if at < entry.get("at", 0):                 # the first look, slow to come, is the newer of the two
        return False
    if entry.get("stale") or (previous.get("health") or {}).get("failing_since"):
        return True
    said = _without_notes(guide, st, said)
    heard, sources = live.choose(st, entry, said, at, _guide_show(guide, st, at))
    in_stream = lambda x: ((x or {}).get("stream") or {}).get("songs")
    if heard != entry.get("heard") or in_stream(sources) != in_stream(entry.get("sources")):
        return True
    _note_look(st, sources, at)                 # nothing to write, but the next change came after this
    return False


def _note_look(st: Station, sources: Optional[dict], at: float) -> None:
    """Remember a look for `live.with_timing`, unless its stream had a line about the station in place of a song."""
    stream = (sources or {}).get("stream")
    if not stream or stream.get("sure") == at:
        _last_asked[st.name] = at


def _find_art(store: storage.Store, wanting: List[dict], look: Callable[[art.Song], str], seconds: float) -> None:
    """Look up cover art for the songs that want it, one at a time, and write what is learnt. A
    lookup still running after `seconds` is left behind: its answer is dropped, so that it can never
    write over a later round's cards. A lookup cut off, or told the catalogue is busy, is no failed
    try: it is counted apart, so that the song goes to the back of the line and is still asked
    about for as long as it is on."""
    started: List[dict] = []
    answers: List[Tuple[dict, Optional[str], str]] = []      # and what to count when there is none

    def work() -> None:
        end = time.monotonic() + seconds
        for want in wanting:
            if started and end - time.monotonic() < ART_NEEDS:
                return
            started.append(want)
            try:
                answers.append((want, look(want["song"]), ""))
            except art.Busy:
                answers.append((want, None, "busy"))
            except Exception as e:
                _fault(f"{want['item']['name']}: cover art could not be looked up", e)
                answers.append((want, None, "tries"))

    out = _asking.get("art")
    if out and out.is_alive():              # MusicBrainz is never asked by two of ours at once
        print(f"A cover art lookup is still out, so no other is begun: {len(wanting)} wait for a later round.", flush=True)
        return
    gather({"art": work}, seconds)
    done = list(answers)
    done += [(want, None, "busy") for want in started[len(done):]]  # cut off: at most the one running
    for want, url, count in done:
        song = want["song"]
        try:
            if url is None:
                known = {"key": song.key, "tries": want["tries"], "busy": want["busy"]}
                known[count] += 1
            else:
                store.put_art(song.key, url)
                known = {"key": song.key, "url": url}
            store.put_station(**want["item"], art=known)
            want["kept"]["art"] = known
        except Exception as e:
            _fault(f"{want['item']['name']}: cover art not written", e)


def cover_of(st: Station, item: dict) -> Optional[str]:
    """The art looked up for the song in a station's kept item, "" for none, or None where that
    has not been found out."""
    song = art.subject(st, (item.get("entry") or {}).get("info") or {})
    if not song:
        return ""
    known = item.get("art") or {}
    return known.get("url") if known.get("key") == song.key else None


def poll(store: storage.Store, stations: Sequence[Station] = STATIONS, clock: Callable[[], float] = time.time,
         ask: Callable[[Station], dict] = live.ask, patience: float = FETCH_SECONDS,
         look: Optional[Callable[[art.Song], str]] = None, art_patience: float = ART_SECONDS,
         second: Optional[float] = None, listen: Callable[[Station], dict] = live.listen_again) -> dict:
    """One round: ask every station, and keep what each said. Returns what was done, for the log.
    `look` finds cover art (`art.find`); without it no catalogue is asked. `second` is how many seconds after the
    first look there is another (SECOND_LOOK); without it there is none. `listen` is that second look for a station of
    whose two sources only the stream may be looked at so soon."""
    began, began_at = time.monotonic(), clock()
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
        logged, failed, unwritten = 0, [], []
        wanting: List[dict] = []
        latest: Dict[str, dict] = {}            # each station's item as this round last kept it
        settling = threading.Lock()             # held for one card: those that take turns are written on a thread of their own

        def settle(st: Station, answer: Answer, want_art: List[dict]) -> None:
            nonlocal logged
            with settling:
                if answer[1] is not None and not isinstance(answer[1], nowplaying.PASSED_UP):
                    failed.append(st.name)
                try:
                    previous = latest.get(st.name) or before.get(st.name) or {}
                    added, want, latest[st.name] = _settle_one(store, guide, st, previous, answer, clock(), began_at)
                    logged += added
                    if want:
                        want_art.append(want)
                except Exception as e:
                    unwritten.append(st.name)
                    _fault(f"{st.name}: not written", e)

        def art_for(found: List[dict], seconds: float) -> None:
            left = min(seconds, ART_BY - (time.monotonic() - began))
            if look and found and left >= min(ART_NEEDS, art_patience):      # too late a start is no try
                _find_art(store, sorted(found, key=lambda want: want["tries"] + want["busy"]), look, left)

        look_at = lambda st: (ask(st), clock())
        with guest.kept_in(store, LISTENER):
            asked_at = lambda st: ((before.get(st.name) or {}).get("health") or {}).get("asked") or 0
            line = sorted((st for st in stations if nowplaying.spaced(st)),
                          key=lambda st: asked_at(st) - (HEAD_START if nowplaying.reads_both(st) else 0))
            turns = in_turn(line, look_at, began + TURNS_SECONDS)
            answered: List[Station] = []
            their_art: List[dict] = []

            def take_turns() -> None:
                for st, answer in turns:
                    answered.append(st)
                    settle(st, answer, their_art)
            turning = threading.Thread(target=take_turns, daemon=True)
            turning.start()
            others = [st for st in stations if not nowplaying.spaced(st)]
            first = time.monotonic()
            by_name = {st.name: st for st in others}
            for name, answer in as_they_come({st.name: (lambda st=st: look_at(st)) for st in others}, patience):
                settle(by_name[name], answer, wanting)
            twice = [st for st in others if second is not None and nowplaying.may_look_twice(st)]
            streams = [st for st in line if second is not None and nowplaying.reads_both(st)]
            seen_again: Dict[Hashable, Answer] = {}

            def look_again() -> None:
                time.sleep(max(0.0, first + second - time.monotonic()))
                jobs = {st.name: (lambda st=st: look_at(st)) for st in twice}
                jobs.update({st.name: (lambda st=st: (listen(st), clock())) for st in streams})
                seen_again.update(gather(jobs, SECOND_PATIENCE))
            another = threading.Thread(target=look_again, daemon=True) if twice or streams else None
            if another:
                another.start()
            meanwhile = None
            if line and wanting:            # their art, while the stations that take turns are still out
                meanwhile = threading.Thread(target=art_for, args=(wanting[:], art_patience), daemon=True)
                wanting.clear()
                meanwhile.start()
            turning.join()
            wanting += their_art
            for st in line:
                if st not in answered:
                    print(f"{st.name}: no turn within {TURNS_SECONDS} s, so its card is left as it was. "
                          "It goes first next round.", flush=True)
            if meanwhile:
                meanwhile.join()            # it keeps to its own time (`_find_art`), and writes cards of the first look
            if another:                     # the first look's art is looked for and written while the second is out
                art_for(wanting, min(art_patience, ART_NEEDS) if meanwhile else art_patience)
                wanting.clear()
                another.join()
                for st in twice + streams:
                    if _is_news(st, latest.get(st.name) or {}, seen_again[st.name], guide):
                        settle(st, seen_again[st.name], wanting)
        try:                                    # a nicety, as in api.py: no page's id may get in the log
            listeners.look(store, listeners.names(stations), clock)
        except Exception as e:
            print(f"The listener totals went wrong: {type(e).__name__}", flush=True)
        art_for(wanting, min(art_patience, ART_NEEDS) if meanwhile else art_patience)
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
    this run is due again its full time after, on the run that comes then.

    With what is left of its time it keeps the songs of stations that have left (shelf.py)."""
    began, started = clock(), time.monotonic()
    guide = held_guide(store, stations, lambda: began)
    due = guide.due(early=GUIDE_EARLY)
    with guest.kept_in(store) if due else contextlib.nullcontext():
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
    done: Dict[str, Any] = {"read": len(due), "failed": failed}
    try:
        kept = shelf.keep_songs(store, stations, clock, min(KEEP_SECONDS, GUIDE_BY - (time.monotonic() - started)))
        if kept:
            done["kept"] = kept
    except Exception as e:                      # the next run goes on where this one was
        _fault("The songs of a station that has left", e)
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
    return poll(_store(), look=art.find, second=SECOND_LOOK)


def refresh_guide(event, context) -> dict:
    return refresh(_store())


# ---- on this computer ----------------------------------------------------------------
def lines(store: storage.Store, stations: Sequence[Station], now: float) -> List[str]:
    """One line per station: its card as /api/now would give it, its feed and its schedule."""
    kept, guides, out = store.stations(), store.guides(), []
    for st in stations:
        item = kept.get(st.name) or {}
        row = live.station_row(st, item.get("entry"), item.get("on") or {}, now, item.get("badges") or (),
                               cover_of(st, item))
        state = live.health_row(st, item.get("entry"), item.get("health"))["state"]
        text = " / ".join(filter(None, [row.get("artist"), row.get("title")])) or row.get("note", "")
        show = f"   [{row['show']}]" if row.get("show") else ""
        show += "   (art)" if row.get("art") else ""
        then = f"   then: {schedule.label(row['up_next'])}" if row.get("up_next") else ""
        guide = guides.get(st.name) or {}
        schedule_said = guide.get("error") or f"{len(guide.get('shows', []))} shows"
        size = len(json.dumps(item, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        out.append(f"{st.slot:>2} {st.name:<16} {state:<7} {text}{show}{then}"
                   f"   (schedule: {schedule_said}; {size} B kept)")
    return out


def wait_with_the_dashboard(store: storage.Store) -> None:
    """A poller run on this computer asks the stations from the dashboard's address, so it waits out what the
    dashboard has been refused."""
    guest.carry_to(store, config.data_dir(Path(__file__).resolve().parent.parent) / "refusals.json")


def main() -> int:
    store = storage.Store(storage.MemoryTable())
    wait_with_the_dashboard(store)
    began = time.monotonic()
    guide = refresh(store)
    read = time.monotonic()
    done = poll(store, look=art.find)
    print(f"Schedules read in {read - began:.1f} s, stations asked in {time.monotonic() - read:.1f} s.\n")
    for line in lines(store, STATIONS, time.time()):
        print(line)
    return 1 if done["failed"] or done["unwritten"] or guide["failed"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
