"""What is on air now: the latest answer from every station, how each feed is doing, and the
programme guide's part in both.

`NowPlayingCache` keeps all of it in memory and refreshes it in the background, for a server that
stays up (the Mac dashboard). The functions above it are its rules on their own, each worked out
from what it is handed, for a server that starts afresh for every round and keeps the state in a
store of its own (the hosted poller and API). For each station that state is two plain dicts, as
`settle` and `settle_health` return them, with times as ordinary numbers:

    entry   {"info": the card's answer, "heard": the feed's own answer, "at": when, "stale": bool,
             "song": the last song's title and artist, "since": when that song was first heard}
            and "coming": [{"info", "heard"}] where the feed has named what is not heard yet. Read an
            entry through `as_of`, which puts those on when their time comes.
    health  {"good": when it last answered, "heard": when it last named something,
             "failing_since": when, "error": why}

A third thing to keep is the station's badges: hand what `badges.station_badges` returned last
time back to it, with the end of the station's song log.

Standard library only.
"""
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, Iterable, List, Optional, Tuple

from onair import art, badges, history, nowplaying, schedule, traits
from onair.stations import Station

REFRESH_SECONDS = 20     # how fresh station data is kept while someone is looking
LOG_SECONDS = 60         # how often the stations are asked when nobody is, so the song log has no holes
STALE_AFTER = 300        # keep showing the last good answer this long when a feed fails
SELDOM_SECONDS = 60      # and how long an answer from a source that is asked gently is kept (nowplaying.SELDOM)
SONG_GRACE = 30          # how long past its end a song stays on the card; a page asks again every 30 s
TYPICAL_LENGTH = 5 * 60  # what a song with no length at all is taken to run
STILL_NAMED = 180        # a stream that named a piece this lately is taken to name it still: three looks


# ---- the rules, one station at a time ----------------------------------------------
def ask(st: Station) -> dict:
    """The feed's own answer. Tried twice, since most failures are a dropped connection; raises when
    both tries fail. A source that is asked only seldom is not asked again at once."""
    try:
        return nowplaying.now_playing(st)
    except Exception:
        if nowplaying.seldom(st):
            raise
        return nowplaying.now_playing(st)


def with_guide_show(guide: Optional["schedule.Guide"], st: Station, info: dict, at: float) -> dict:
    """The feed's answer with the guide's show on air added, for a feed that names none."""
    on = guide.on_now(st, at) if guide else None
    if on and not on.get("always"):     # one programme all day is the station, not a show
        return nowplaying.with_show(info, schedule.label(on))
    return info


def on_and_next(guide: Optional["schedule.Guide"], st: Station, at: float) -> dict:
    """What the programme guide has on now and next, for the card's "Until 5:00 PM, then ..."
    line. Nothing at all for a station whose schedule is unknown or is one programme all day."""
    if not guide:
        return {}
    on, coming = guide.now_and_next(st, at)
    if on and on.get("always"):
        return {}
    return {key: show for key, show in (("on_now", on), ("up_next", coming)) if show}


def during_advert(guide: Optional["schedule.Guide"], st: Station, previous: Optional[dict], at: float) -> dict:
    """What the card says after a look that `nowplaying.AdvertAgain` passed up. A song stays
    (`song_is_over` takes it off). A programme or a note has no end of its own, and this can go on for
    half an hour, so the guide is asked afresh which show is on now."""
    before = previous or {}
    heard = before.get("heard") or {}
    if heard.get("title") and heard.get("kind") != nowplaying.PROGRAMME:
        return before["info"]
    now = with_guide_show(guide, st, {"note": nowplaying.NOTHING}, at)
    return now if now.get("title") or not heard.get("title") else heard


def split(previous: Optional[dict], said: dict) -> Tuple[dict, List[dict]]:
    """What a feed's answer says is heard now, and what it says is `coming` (nowplaying.as_heard). An
    answer that knows only what is coming, as just after midnight when WXPN begins a new list, leaves
    on what was on before."""
    heard = {key: value for key, value in said.items() if key != "coming"}
    coming = said.get("coming") or []
    before = (previous or {}).get("heard") or {}
    if coming and heard.get("note") == nowplaying.NOTHING and before.get("title"):
        heard = before
    return heard, coming


def _last_song(last: dict, heard: dict, at: float) -> dict:
    """The entry's "song" and "since", given `last` and what is heard from `at` on."""
    if heard.get("title") and heard.get("kind") != nowplaying.PROGRAMME:
        song = [heard["title"], heard.get("artist")]            # a list, as a store gives it back
        if song != last["song"]:
            return {"song": song, "since": at}
    return last


def as_of(entry: Optional[dict], at: float) -> Optional[dict]:
    """The entry with whatever was coming and is heard by `at` put on, so that a title arrives with its
    sound and not at the next look. The entry itself when there is nothing to put on."""
    due = [one for one in (entry or {}).get("coming") or [] if one["info"]["started"] <= at]
    if not entry or not due:
        return entry
    on = {key: value for key, value in entry.items() if key != "coming"}
    last = {"song": entry.get("song"), "since": entry.get("since")}
    for one in due:
        last = _last_song(last, one["heard"], one["info"]["started"])
    later = entry["coming"][len(due):]
    return {**on, **due[-1], **last, **({"coming": later} if later else {})}


def with_song_on(st: Station, entry: Optional[dict], entries: List[dict], at: float) -> List[dict]:
    """The station's last plays, newest first, with the song that has come on since the last look
    (`as_of`), which the song log gets at the next one."""
    now = as_of(entry, at)
    if not now or now is entry:
        return entries
    line = history.entry_for(st.name, now["info"], now["info"]["started"])
    if not line or history.kind_of(line) != history.SONG or not history.is_new_play(line, entries[::-1]):
        return entries
    return [line, *(old for old in entries if history.kind_of(old) == history.SONG)][:history.PER_STATION]


def settle(previous: Optional[dict], at: float, info: dict, heard: dict, error: Optional[Exception] = None,
           coming: Iterable[dict] = ()) -> dict:
    """The station's entry after a look at `at`. `heard` is the feed's own answer and `info` the
    same with the guide's show. A look that failed (`error`) keeps the previous answer for STALE_AFTER.
    One passed up for the stream's advert (`nowplaying.AdvertAgain`) is no failure: the previous answer
    stands for as long as that goes on, with `info` (from `during_advert`) on the card when it is given.
    `coming` is what the feed has named and nobody has heard yet, as {"info", "heard"} each, the soonest
    first. `previous` is as `as_of` gives it.

    The last song and when it was first heard outlast an empty answer and a failing feed, so
    that a title a station is stuck on does not come back as a new song after either."""
    before = previous or {}
    last = {"song": before.get("song"), "since": before.get("since")}
    if error is None:
        coming = list(coming)
        return {"info": info, "heard": heard, "at": at, "stale": False, **_last_song(last, heard, at),
                **({"coming": coming} if coming else {})}
    if isinstance(error, nowplaying.AdvertAgain):
        stands = previous or {"info": {"note": nowplaying.NOTHING}, "at": at, "stale": False, **last}
        return {**stands, "info": info or stands["info"]}
    if previous and at - previous["at"] < STALE_AFTER:
        return {**previous, "stale": True}
    return {"info": {"note": "Feed unavailable"}, "at": 0, "stale": False, **last}


def song_is_over(info: dict, since: Optional[float], at: float) -> bool:
    """Is the song in `info` over, so that the card must stop presenting it as on now?

    Nobody should pick a station for a song that has finished, so it goes SONG_GRACE after its
    end. It is counted from the feed's start time, or where the feed gives none from `since`,
    when this server first heard it. The length is the feed's or the one looked up, and
    TYPICAL_LENGTH where there is neither. A take longer than that length leaves the card while
    it is still playing: the lesser fault of the two."""
    if info.get("note") or not info.get("title") or info.get("kind") == nowplaying.PROGRAMME:
        return False
    began = info.get("started") or since
    if not began:
        return False
    return at > began + (info.get("duration") or TYPICAL_LENGTH) + SONG_GRACE


def is_over(st: Station, entry: dict, at: float) -> bool:
    """`song_is_over` for a station's entry. Where the stream gives no lengths and its pieces are long
    (the `longest_piece` trait), one stays past the typical length for as long as the stream still
    names it, up to that trait's limit: a title may be left standing for hours."""
    info, since = entry["info"], entry.get("since")
    if not song_is_over(info, since, at):
        return False
    longest = st.trait("longest_piece")
    if not longest or info.get("started") or info.get("duration"):
        return True
    return at > since + longest * 60 or at > entry["at"] + STILL_NAMED


def after_the_song(on: dict) -> dict:
    """What a card says in place of a song that is over: the guide's show (`on` is what
    `on_and_next` said), and with no show, that nothing is reported. Nothing of the old song
    is kept. The song log is not told: the song keeps its place there."""
    show = schedule.label(on.get("on_now"))
    return {"title": show, "kind": nowplaying.PROGRAMME} if show else {"note": nowplaying.NOTHING}


def settle_health(previous: Optional[dict], at: float, heard: Optional[dict] = None,
                  error: Optional[Exception] = None) -> dict:
    """The feed's health after the same look."""
    h = dict(previous or {"good": None, "heard": None, "failing_since": None, "error": ""})
    if isinstance(error, nowplaying.AdvertAgain):
        return h                        # nothing was learnt about the feed, good or bad
    if error is None:
        h.update(good=at, failing_since=None, error="")
        if (heard or {}).get("title"):
            h["heard"] = at             # a feed can answer and still name nothing: a scraper gone quiet
    else:
        why = " ".join(f"{type(error).__name__}: {error}".split())
        h.update(failing_since=h["failing_since"] or at, error=why[:160])
    return h


def health_row(st: Station, entry: Optional[dict], h: Optional[dict]) -> dict:
    """How a station's feed is doing, for the status page. `state` is "ok", "stale" (failing,
    and the card still shows the last good answer), "failing", or "waiting" (not asked yet).
    `good` is when it last answered and `heard` when it last named a song or programme. `said` is
    the station's last real answer, and empty when there is none: never the card's own stand-in."""
    info = entry.get("heard", entry["info"]) if entry and entry["at"] else {}
    if not h:
        state = "waiting"
    elif h["failing_since"]:
        state = "stale" if entry and entry["stale"] else "failing"
    else:
        state = "ok"
    said = " / ".join(filter(None, [info.get("artist"), info.get("title")])) or info.get("note", "")
    return {"slot": st.slot, "name": st.name, "state": state, "said": said, **(h or {})}


def station_row(st: Station, entry: Optional[dict], on: dict, at: float, worn: Iterable[dict] = (),
                cover: Optional[str] = "") -> dict:
    """A station's line in /api/now. `on` is what `on_and_next` said, and `at` the time the line
    is for (now). A song long over (`is_over`) gives way to `after_the_song`. `worn` is the
    station's badges, as `badges.station_badges` said from its song log, to which the song on the
    card may add one (`badges.with_song_on`), and `cover` the art looked
    up (art.py) for the song in `entry`, used only where the card still shows that song and
    `art.subject` still asks for one: it has none of its own, or its station's comes second. There
    a `cover` of None, not found out yet, keeps the station's picture off the card for art.HOLD
    seconds from when the song was first heard, so that a wrong one does not show first."""
    entry = as_of(entry, at) or {"info": {}, "stale": False}
    info = entry["info"]
    if is_over(st, entry, at):
        info = after_the_song(on)
    if art.subject(st, info):
        if cover:
            info = {**info, "art": cover}
        elif cover is None and info.get("art") and at - (entry.get("since") or 0) < art.HOLD:
            info = {key: value for key, value in info.items() if key != "art"}
    return {"slot": st.slot, "preset": st.is_preset, "name": st.name, "city": st.city, "tag": st.tag,
            "quality": st.quality, "page_quality": st.page_quality, "url": st.page_url, "logo": st.logo,
            "look": st.look(),
            "stale": entry["stale"], **info, **on,
            "badges": badges.with_song_on(worn, info, entry["stale"], at)}


# ---- the store ---------------------------------------------------------------------
class NowPlayingCache:
    """Keeps the latest answer per station, refreshed in the background.

    Requests never wait on station websites (except the very first), and one slow or
    broken feed cannot hold up the others or blank its own card straight away.

    Every good answer is also offered to `history` (the song log), when there is one. The log is
    also where each station's badges come from (badges.py), so with no log there are none.

    `finder` (art.py) looks up cover art, in its own time, for the songs whose station sends none;
    with none, only the stations' own art is shown.

    `guide` (the programme guide) names the show on air for the feeds that do not, before the
    answer reaches the card or the log. It is asked from memory: no station is contacted for it.

    A round asks everyone at once, but for two kinds of station (nowplaying.py says which). One whose
    source is asked `seldom` is left out of a round that comes within SELDOM_SECONDS of its last
    answer. Those that wait their turn at a site they share (`spaced`), and those whose stream may
    hold a look while it plays an advert, are asked `apart`: one after another on a thread of their
    own, so a round, and a page's first load, never waits for them.
    """

    def __init__(self, stations: List[Station], history: Optional["history.History"] = None,
                 guide: Optional["schedule.Guide"] = None, finder: Optional["art.Finder"] = None):
        self.finder = finder
        self.stations = stations
        self.history = history
        self.guide = guide
        self._entries: Dict[int, dict] = {}
        self._lock = threading.Lock()
        self._refreshing = False
        self._updated = 0.0
        self._answered: Dict[int, float] = {}  # per station: when the last look at it ended, on the monotonic clock
        self._walker: Optional[threading.Thread] = None     # asks the stations that nobody waits for
        self._walked: Optional[float] = None   # when it last set out, on the monotonic clock
        self._health: Dict[int, dict] = {}     # per station: how its feed has been doing, for the status page
        self._guide_said = ""                  # the guide's last fault as logged, so it is said once
        self._badges: Dict[int, list] = {}     # per station: the badges it had at the last look

    def _fetch(self, st: Station) -> None:
        info: dict = {}
        heard: dict = {}
        coming: List[dict] = []
        error: Optional[Exception] = None
        try:
            said = ask(st)
            at = time.time()
            heard, later = split(as_of(self._entries.get(st.slot), at), said)      # the feed's own answer
            info = self._with_show(st, heard, at)
            coming = [{"info": self._with_show(st, one, one["started"]), "heard": one} for one in later]
            if self.history:
                self.history.note(st, info, at)
        except Exception as e:
            error, at = e, time.time()
            if isinstance(e, nowplaying.AdvertAgain):
                try:
                    info = during_advert(self.guide, st, self._entries.get(st.slot), at)
                except Exception as fault:
                    self._guide_fault(fault)
        with self._lock:                            # the card and its health change together, so the
                                                    # status page never sees one without the other
            self._answered[st.slot] = time.monotonic()
            self._badges_now(st, at)                # kept up while nobody is looking, too
            self._entries[st.slot] = settle(as_of(self._entries.get(st.slot), at), at, info, heard, error, coming)
            self._note_health(st.slot, at, info=heard, error=error)
            entry = self._entries[st.slot]
            over = is_over(st, entry, time.time())
            song = None if over else art.subject(st, entry["info"])
        if self.finder:
            self.finder.want(st.name, song)

    def _note_health(self, slot: int, at: float, info: Optional[dict] = None, error: Optional[Exception] = None) -> None:
        """Call it with the lock held."""
        self._health[slot] = settle_health(self._health.get(slot), at, heard=info, error=error)

    def health(self) -> List[dict]:
        """How each station's feed is doing, for the status page (see `health_row`)."""
        with self._lock:
            return [health_row(st, self._entries.get(st.slot), self._health.get(st.slot)) for st in self.stations]

    def _due(self, st: Station) -> bool:
        """May this station be asked now? Always, but for one whose source is asked seldom."""
        last = self._answered.get(st.slot)
        return last is None or not nowplaying.seldom(st) or time.monotonic() - last >= SELDOM_SECONDS

    @staticmethod
    def _apart(st: Station) -> bool:
        return nowplaying.spaced(st) or nowplaying.waits_for_advert(st)

    def _walk(self) -> None:
        """Ask the stations that nobody waits for, one after another. Every one of them, each time:
        how often is settled by when the walk sets out (`_set_out`), not by when each last answered,
        which the wait between two of them would put later for every one after the first."""
        for st in self.stations:
            if self._apart(st):
                self._fetch(st)

    def _set_out(self) -> None:
        """Start a walk, unless one is under way or the last set out within SELDOM_SECONDS."""
        if (self._walker and self._walker.is_alive()) or not any(map(self._apart, self.stations)):
            return
        now = time.monotonic()
        if self._walked is not None and now - self._walked < SELDOM_SECONDS:
            return
        self._walked = now
        self._walker = threading.Thread(target=self._walk, daemon=True)
        self._walker.start()

    def wait_for_everyone(self, seconds: float) -> None:
        """Wait until the stations that take turns have been asked too: for `--check`, not for a page."""
        if self._walker:
            self._walker.join(seconds)

    def refresh(self) -> None:
        try:
            self._set_out()
            now = [st for st in self.stations if not self._apart(st) and self._due(st)]
            with ThreadPoolExecutor(max_workers=max(1, len(now))) as pool:
                list(pool.map(self._fetch, now))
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

    def _badges_now(self, st: Station, at: float) -> list:
        """The station's badges as of `at`, going by its song log. Call it with the lock held.
        A badge is a nicety: whatever goes wrong, the card goes without it."""
        try:
            entries = self.history.recent(st.name) if self.history else []
            self._badges[st.slot] = badges.station_badges(entries, at, self._badges.get(st.slot, ()))
        except Exception:
            self._badges[st.slot] = []
        return self._badges[st.slot]

    def last_plays(self, st: Station) -> List[dict]:
        """The station's last songs, newest first, the one on its card among them."""
        entries = self.history.recent(st.name) if self.history else []
        with self._lock:
            return with_song_on(st, self._entries.get(st.slot), entries, time.time())

    def _cover(self, st: Station, at: float) -> Optional[str]:
        """The art found for the song on the station's card, "" for none, or None while it is looked
        for. Call it with the lock held."""
        entry = as_of(self._entries.get(st.slot), at)
        if not (self.finder and entry):
            return ""
        return self.finder.known(art.subject(st, entry["info"]))

    def _with_show(self, st: Station, info: dict, at: float) -> dict:
        """The feed's answer with the guide's show on air added. A fault in the guide costs the
        show and nothing else: the card and the song log still get what the feed said."""
        try:
            return with_guide_show(self.guide, st, info, at)
        except Exception as e:
            self._guide_fault(e)
            return info

    def _guide_now(self, st: Station) -> dict:
        """`on_and_next`, or nothing at all when the guide itself goes wrong."""
        try:
            return on_and_next(self.guide, st, time.time())
        except Exception as e:
            self._guide_fault(e)
            return {}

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
            now = time.time()
            rows = [station_row(st, self._entries.get(st.slot), self._guide_now(st), now, self._badges_now(st, now),
                                self._cover(st, now))
                    for st in self.stations]
            # "age" lets the page see it was handed an old answer (it had been away) and ask again
            # shortly for the one being fetched now, without comparing its clock to this one.
            # Until the first round has finished, "updated" is 0 and the age is enormous, which
            # has the same effect: a page that arrives mid-round asks again for the full answer.
            # "now" lets the page measure song progress by this clock, not the phone's.
            return {"updated": self._updated, "age": round(now - self._updated, 1), "now": now, "stations": rows}


# ---- in plain words, for the pages --------------------------------------------------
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
    elif timing == "length_only":
        notes.append("The feed gives song lengths and no start times, so there is no pie.")
    if isinstance(delay, (int, float)) and not isinstance(delay, bool):
        seen = st.observation("delay")
        notes.append(f"The sound runs {delay} s behind the feed" + (f" (measured {_day(seen.on)})." if seen else "."))
        if st.trait("named_early") == traits.YES:
            notes.append("It names a song before it is heard, so a new title waits for its sound.")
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


def feed_rows(stations: List[Station], healths: List[dict], guide_healths: List[dict]) -> List[dict]:
    """The status page's line for each station: its feed, and its programme schedule under "guide".
    `healths` are the stations' `health_row`s in the same order, and `guide_healths` is what
    `schedule.Guide.health` gives."""
    guides = {row["slot"]: row for row in guide_healths}
    feeds = []
    for st, row in zip(stations, healths):
        feed = {**row, "preset": st.is_preset, "source": feed_source(st), "scraped": st.trait("scraped") == traits.YES,
                "notes": feed_notes(st)}
        guide = guides.get(st.slot)
        if guide:
            feed["guide"] = {**{k: guide[k] for k in ("state", "source", "scraped", "shows", "good", "error")},
                             "notes": guide_notes(guide)}
        feeds.append(feed)
    return feeds


def guide_payload(guide: "schedule.Guide", now: Optional[float] = None) -> dict:
    """The programme guide: every station's shows from two hours ago to two days ahead, which
    covers the hour before now, where the grid opens, to the end of tomorrow wherever the phone
    is. Times are seconds since 1970; the page turns them into its own. `ready` is false until
    every schedule has been tried once after a start. It only reads what the guide already
    holds; it asks no station anything."""
    now = time.time() if now is None else now
    return {"now": now, "ready": guide.ready, "stations": guide.window(now - schedule.BACK, now + schedule.AHEAD)}
