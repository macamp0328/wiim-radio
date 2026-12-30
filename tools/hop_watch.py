"""The hops On Air would have made, had it left each station that went to a break (#35). It only watches: it reads
recordings, plays nothing and changes nothing.

    python3 -m tools.hop_watch replay recorded.jsonl --out hops.jsonl     # one line a hop
    python3 -m tools.hop_watch report recorded.jsonl                      # the tables behind docs/hop-on-a-break.md

The recordings are those of `python3 -m tools.grade_now_playing watch`: every station's card each time it changed,
and for the stations it listened to, the titles in the stream. No song's title is printed or written.

**When it leaves.** The card a listener sees goes from a song to no song and stays so for STAYS seconds. A card from
a feed that failed is no break, and nor is a programme the records call talk (`onair/picking.py`). Each break has
one reason, and the four are never added together, since they are not worth the same:

    fact      the feed or the stream itself said there is no song, before the song's time was up
    length    the song's known length ran out (the station's own, or the one that was looked up)
    guess     no length was known, so the usual five minutes were taken
    unknown   the recording cannot say which: those from before 30 Dec 2026 have no lengths

**Where it lands.** On a song that a new listener hears begin NEWEST seconds ago or less: when it reached the live
end plus how far behind that a listener starts, or the feed's start time where the station's `delay` was measured.
A station with neither is never landed on, and nor is one whose stream may open with an advert.

**The truth** is the titles in the streams, for the few stations and hours that were listened to. "Cannot tell" is a
result: a stream that never names anything but songs keeps a title up through the talk after it, so there a title
does not say that the song was still on.

Standard library only.
"""
import argparse
import json
import sys
from bisect import bisect_right
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from statistics import median
from typing import Dict, Iterable, List, Optional, Tuple
from zoneinfo import ZoneInfo

from onair import live, nowplaying, picking
from onair.stations import STATIONS, Station
from onair.traits import NOT_SEEN
from tools import grade_now_playing as grader

STAYS = 20                  # seconds without a song before it is taken for a break
NEWEST = 45                 # seconds ago, at most, that the song landed on began
TALK_SHOW = 20 * 60         # with no song for this long it is a talk show, and no place is looked for any more
HOLE = 60                   # seconds between two looks beyond which nothing is carried over
LOOKED_LATE = 15            # the recorder looks each 10 s, so a card's time may have been up this much before
SHORT_STAY = 180            # the shortest stay that is tried beside none
SAYS_BREAKS = 3             # stretches without a song that a stream must have named before its silence means anything
EXACT = 10                  # the titles are timed to about this many seconds
SOON = 240                  # a song that its stream comes to within this long was named too early, not wrongly
WAITS = (20, 30, 40, 60, 90)    # seconds without a song, tried beside STAYS
REAL_BREAK = 20             # seconds without a song in a stream that count as a break
FACT, LENGTH, GUESS, UNKNOWN = WHYS = ("fact", "length", "guess", "unknown")
SONG, NONE, LOST = "song", "none", "lost"
UNAVAILABLE = "Feed unavailable"    # the note of a feed that has failed for long (live.settle)
EASTERN = ZoneInfo("America/New_York")


# ---- one station's card over time ---------------------------------------------------
@dataclass
class Span:
    """A time in which the card a listener sees shows one song, no song, or nothing to go by."""
    start: float
    end: float
    kind: str
    rows: List[dict]


@dataclass
class Break:
    station: str
    start: float                    # when the listener's card lost its song
    leave: float                    # when that had lasted STAYS seconds
    back: Optional[float]           # when the next song was on the card; None: not in this recording
    end: float                      # the end of what was seen of it
    why: str
    talk: bool                      # a programme that the records call talk
    song: dict                      # what was on before

    @property
    def until(self) -> float:
        """How long a place to land is looked for."""
        return min(self.end, self.start + TALK_SHOW)


@dataclass
class Opening:
    """A time in which one may land on a song at its start."""
    station: str
    start: float
    end: float
    begins: float
    song: dict


@dataclass
class Course:
    """One station through one stretch of a recording."""
    st: Station
    spans: List[Span]
    breaks: List[Break] = field(default_factory=list)
    openings: List[Opening] = field(default_factory=list)

    def song_from(self, at: float) -> Optional[float]:
        """The first moment from `at` on with a song on the card."""
        return next((max(at, s.start) for s in self.spans if s.kind == SONG and s.end > at), None)

    def seconds(self, kind: str, start: float, end: float) -> float:
        return sum(max(0.0, min(end, s.end) - max(start, s.start)) for s in self.spans if s.kind == kind)


def kind_of(row: Optional[dict]) -> str:
    if not row or row.get("stale") or row.get("note") == UNAVAILABLE:
        return LOST
    return SONG if grader.card_kind(row) == "song" else NONE


def one_song(a: dict, b: dict) -> bool:
    return nowplaying.same_song({"title": a["title"], "artist": a.get("artist") or ""},
                                {"title": b["title"], "artist": b.get("artist") or ""})


def spans_of(cards: grader.Cards, end: float) -> List[Span]:
    found: List[Span] = []
    for i, row in enumerate(cards.rows):
        until = cards.rows[i + 1]["at"] if i + 1 < len(cards.rows) else end
        kind = kind_of(row)
        last = found[-1] if found else None
        if last and last.kind == kind and (kind != SONG or one_song(last.rows[-1], row)):
            last.end = until
            last.rows.append(row)
        else:
            found.append(Span(row["at"], until, kind, [row]))
    return [s for s in found if s.end > s.start]


def could_have_length(st: Station, song: dict) -> bool:
    """May this song have had a length that an old recording did not keep?"""
    return bool(song.get("started") or st.trait("timing") in ("start_and_length", "length_only")
                or nowplaying.looks_up_length(st))


def why_left(st: Station, sent: List[dict], at: float) -> str:
    """Why the card had no song at `at`: by the server's answers, not by when a listener came to them."""
    i = bisect_right([row["at"] for row in sent], at) - 1
    while i > 0 and kind_of(sent[i - 1]) == NONE:
        i -= 1
    said = sent[i]
    if said.get("note") and said["note"] != nowplaying.NOTHING:
        return FACT                                             # "Air break": the feed's own word
    if i <= 0 or kind_of(sent[i - 1]) != SONG:
        return UNKNOWN
    song, first = sent[i - 1], i - 1
    for j in range(i - 2, -1, -1):          # one that came back after a line of talk keeps its first time (live.settle)
        if kind_of(sent[j]) == SONG:
            if not one_song(sent[j], song):
                break
            first = j
    began = song.get("started") or (sent[first]["at"] if first else None)   # up from the start: since when is not known
    length = song.get("duration")
    if not began or ("duration" not in song and could_have_length(st, song)):
        return UNKNOWN
    longest = None if song.get("started") else st.trait("longest_piece") or None
    if longest:         # the rule of `live.is_over`: it stays while the stream names it
        runs = max(length, live.TYPICAL_LENGTH) + live.SONG_GRACE if length else longest * 60
    else:
        runs = (length or live.TYPICAL_LENGTH) + live.SONG_GRACE
    if said["at"] - began < runs - LOOKED_LATE:
        return FACT
    return LENGTH if length else GUESS


def is_talk(st: Station, row: dict) -> bool:
    show = row.get("guide") or grader.card_show(row)
    return picking.now(st.name, {"title": show}, datetime.fromtimestamp(row["at"], EASTERN).date()) == picking.TALK


def breaks_of(st: Station, cards: grader.Cards, spans: List[Span], end: float) -> List[Break]:
    found = []
    for i, span in enumerate(spans):
        if not i or span.kind != NONE or spans[i - 1].kind != SONG or span.end - span.start < STAYS:
            continue
        back = next((s.start for s in spans[i + 1:] if s.kind == SONG), None)
        found.append(Break(st.name, span.start, span.start + STAYS, back, end if back is None else back,
                           why_left(st, cards.sent, span.start), is_talk(st, span.rows[0]), spans[i - 1].rows[-1]))
    return found


def begins(st: Station, row: dict) -> Optional[float]:
    """When someone who connects now hears, or heard, the card's song begin."""
    if row.get("live_at") and row.get("starts_behind") is not None:
        return row["live_at"] + row["starts_behind"]
    delay = st.trait("delay")
    if row.get("started") and isinstance(delay, (int, float)):
        return row["started"]                                   # the delay is in it (nowplaying.now_playing)
    return None


def may_open_with_advert(st: Station) -> bool:
    return st.trait("opens_with_advert") != NOT_SEEN


def openings_of(st: Station, spans: List[Span]) -> List[Opening]:
    found: List[Opening] = []
    if may_open_with_advert(st):
        return found
    for span in spans:
        for i, row in enumerate(span.rows if span.kind == SONG else []):
            began = begins(st, row)
            until = span.rows[i + 1]["at"] if i + 1 < len(span.rows) else span.end
            if began is None or not max(row["at"], began) < min(until, began + NEWEST):
                continue
            found.append(Opening(st.name, max(row["at"], began), min(until, began + NEWEST), began, row))
    return found


# ---- the recordings -----------------------------------------------------------------
@dataclass
class Stretch:
    """A time in which the recorder never looked away for longer than HOLE seconds."""
    start: float
    end: float
    courses: Dict[str, Course]


def looks(events: List[dict], site: str) -> List[Tuple[float, float]]:
    """The times without a hole."""
    found: List[Tuple[float, float]] = []
    for at in sorted(e["at"] for e in events if e["type"] == "poll" and e.get("site") == site):
        if found and at - found[-1][1] <= HOLE:
            found[-1] = (found[-1][0], at)
        else:
            found.append((at, at))
    return found


def less(one: Tuple[float, float], taken: Iterable[Tuple[float, float]]) -> List[Tuple[float, float]]:
    """What is left of a time once those in `taken` are cut out of it."""
    left = [one]
    for start, end in taken:
        left = [part for a, b in left for part in ((a, min(b, start)), (max(a, end), b)) if part[0] < part[1]]
    return left


def rows_between(rows: List[dict], start: float, end: float) -> List[dict]:
    """The cards of a stretch. A card is written down only when it changes, so the one that was up when the stretch
    began is taken along, but not when it came."""
    inside = [r for r in rows if start < r["at"] <= end]
    up = [r for r in rows if r["at"] <= start]
    return ([{**up[-1], "at": start}] if up else []) + inside


def stretches_of(rounds: List[List[dict]], stations: List[Station], site: str) -> List[Stretch]:
    """Every stretch of every recording. Where two recordings cover the same time it is counted once, by the one
    that has the songs' lengths."""
    def without_lengths(events: List[dict]) -> bool:
        return not any("duration" in e for e in events if e["type"] == "card")

    found: List[Stretch] = []
    taken: List[Tuple[float, float]] = []
    for events in sorted(rounds, key=lambda r: (without_lengths(r), min((e["at"] for e in r if "at" in e), default=0))):
        by_station: Dict[str, List[dict]] = {st.name: [] for st in stations}
        for e in events:
            if e["type"] == "card" and e.get("site") == site and e["station"] in by_station:
                by_station[e["station"]].append(e)
        new = [part for one in looks(events, site) for part in less(one, taken) if part[1] - part[0] > HOLE]
        taken += new
        for start, end in new:
            courses = {}
            for st in stations:
                cards = grader.Cards(rows_between(by_station[st.name], start, end))
                spans = spans_of(cards, end)
                if spans:
                    courses[st.name] = Course(st, spans, breaks_of(st, cards, spans, end), openings_of(st, spans))
            found.append(Stretch(start, end, courses))
    return sorted(found, key=lambda s: s.start)


# ---- what was heard -----------------------------------------------------------------
@dataclass
class Part:
    start: float
    end: float
    song: Optional[dict]
    since: float                    # when its title came up, over reconnections
    seen_to_come: bool


class Heard:
    """What one station's stream said was on, for the times it was listened to."""

    def __init__(self, st: Station, rounds: List[List[dict]]):
        self.parts: List[Part] = []
        self.believed = grader.believed_for(st)
        self.falls_back = st.trait("falls_back") != NOT_SEEN
        last: Optional[Part] = None
        taken: List[Tuple[float, float]] = []       # what another recording has heard already: it counts once
        for events in sorted(rounds, key=lambda r: min((e["at"] for e in r if "at" in e), default=0)):
            mine = [e for e in events if e.get("station") == st.name]
            shows = [grader.words(e["show"]) for e in mine if e["type"] == "card" and e.get("show")]
            streams = grader.stretches([e for e in mine if e["type"] in ("connect", "title", "end")],
                                       max((e["at"] for e in events if e["type"] == "poll"), default=0))
            for stream in streams:
                titles = [t for t in stream["titles"] if t["at"] < stream["to"]]
                for i, part in enumerate(grader.heard_as(st, titles, stream["to"], shows)):
                    for start, end in less((part["from"], part["to"]), taken):
                        one = Part(start, end, part["song"], part["from"], i > 0)
                        if (not i and last and last.song and one.song and 0 <= start - last.end <= self.believed
                                and self.as_before(last, one)):
                            one.since, one.seen_to_come = last.since, last.seen_to_come
                        self.parts.append(one)
                        last = one
            taken += [(stream["from"], stream["to"]) for stream in streams]
        self.parts = self.joined(self.parts)
        # a stream that never names a break leaves its last song's title up through one
        self.says_breaks = len(self.breaks()) >= SAYS_BREAKS

    def joined(self, parts: List[Part]) -> List[Part]:
        """In order of time, with what one recording broke off in the middle of and another heard on made one again."""
        found: List[Part] = []
        for part in sorted(parts, key=lambda p: p.start):
            before = found[-1] if found else None
            if before and before.end == part.start and self.as_before(before, part):
                before.end = part.end
                if part.seen_to_come and not before.seen_to_come:
                    before.since, before.seen_to_come = part.since, True
            else:
                found.append(part)
        return found

    @staticmethod
    def as_before(last: Part, one: Part) -> bool:
        """The same song still, or still none?"""
        if not last.song or not one.song:
            return not last.song and not one.song
        return grader.named_by(one.song) == grader.named_by(last.song)

    def breaks(self) -> List[Part]:
        return [p for p in self.parts if not p.song and p.seen_to_come and p.end - p.start >= REAL_BREAK]

    def at(self, moment: float) -> Optional[Part]:
        """What was on, or None where that cannot be told."""
        part = next((p for p in self.parts if p.start <= moment < p.end), None)
        if not part or (not part.song and not part.seen_to_come):
            return None                                         # before a connection's first song nothing is known
        if part.song and (moment - part.since > self.believed or (self.falls_back and not part.seen_to_come)):
            return None
        return part

    def leaving(self, song: dict, moment: float) -> str:
        """Was it right to leave after `song`?"""
        part = self.at(moment)
        if not part:
            return "cannot tell"
        if not part.song:
            return "no song"
        if grader.same(song, part.song):
            return "same song" if self.says_breaks else "cannot tell"
        return "next song" if part.seen_to_come else "cannot tell"

    def next_song(self, moment: float) -> Optional[float]:
        """Seconds until the stream names a song again, if it was listened to till then."""
        i = next((i for i, p in enumerate(self.parts) if p.start <= moment < p.end), len(self.parts))
        for before, part in zip(self.parts[i:], self.parts[i + 1:]):
            if not part.seen_to_come or part.start > before.end:
                return None                                     # the connection was lost in between
            if part.song:
                return part.start - moment
        return None

    def landing(self, song: dict, moment: float) -> Tuple[str, Optional[float]]:
        """Was the song named the one that was on, and how many seconds in? Less than none: it had yet to begin, and
        till then one hears the end of the song before it, or talk."""
        part = self.at(moment)
        if not part:
            return "cannot tell", None
        if part.song and grader.same(song, part.song):
            return "right", moment - part.since if part.seen_to_come else None
        coming = next((p for p in self.parts if moment < p.start <= moment + SOON and p.song and grader.same(song, p.song)), None)
        if coming:
            return "right" if coming.start - moment <= EXACT else "too early", moment - coming.start
        return "another song" if part.song else "no song", None


# ---- the pretend listener -----------------------------------------------------------
@dataclass(frozen=True)
class Habit:
    returns: bool                   # goes back to its own station once the music is back there
    stay: float                     # the shortest stay on a station, in seconds
    alike: bool = False             # only to the same kind of music

    def __str__(self) -> str:
        return (f"{'comes back' if self.returns else 'stays'}, {f'{self.stay / 60:.0f} min at least' if self.stay else 'no shortest stay'}, "
                f"{'same kind of music' if self.alike else 'any station'}")


HABITS = [Habit(returns, stay, alike) for alike in (False, True) for returns in (True, False) for stay in (0, SHORT_STAY)]


@dataclass
class Hop:
    at: float
    source: str
    to: str
    why: str                        # one of WHYS, or "back": home again
    into: float                     # seconds from the song's start, as the card has it
    left: Optional[Break] = None
    landed: Optional[Opening] = None


def kinds(st: Station) -> frozenset:
    """The kinds of music a station says it plays, from its own line: "Jazz / roots" is jazz and roots."""
    return frozenset(part.strip().lower() for part in st.tag.split("/"))


def places(stretch: Stretch, source: Station, start: float, end: float, alike: bool = False) -> List[Opening]:
    """The openings elsewhere at the first moment in [start, end) that has any, the newest song first."""
    open_ones = [o for course in stretch.courses.values() if course.st.name != source.name
                 and (not alike or kinds(course.st) & kinds(source))
                 for o in course.openings if o.end > start and o.start < end]
    if not open_ones:
        return []
    first = max(start, min(o.start for o in open_ones))
    return sorted((o for o in open_ones if o.start <= first), key=lambda o: (-o.begins, o.station))


def follow(stretch: Stretch, home: Station, habit: Habit) -> List[Hop]:
    """The hops of one listener who starts on `home` when the stretch begins."""
    hops: List[Hop] = []
    here, free = stretch.courses[home.name], stretch.start      # `free`: when the shortest stay is over
    now = stretch.start
    while True:
        returning = None
        if habit.returns and here.st.name != home.name:
            returning = stretch.courses[home.name].song_from(max(now, free))
        hop = None
        for one in here.breaks:
            ready = max(one.leave, free)
            if one.end <= now or one.talk or ready >= one.until:
                continue
            if returning is not None and returning <= ready:
                break
            found = places(stretch, here.st, ready, one.until, habit.alike)
            if found:
                at = max(ready, found[0].start)
                hop = Hop(at, here.st.name, found[0].station, one.why, at - found[0].begins, one, found[0])
                break
        if returning is not None and (hop is None or returning <= hop.at):
            span = next(s for s in stretch.courses[home.name].spans if s.kind == SONG and s.end > returning)
            hop = Hop(returning, here.st.name, home.name, "back", returning - span.start)
        if hop is None:
            return hops
        hops.append(hop)
        here, now, free = stretch.courses[hop.to], hop.at, hop.at + habit.stay


def legs(stretch: Stretch, home: str, hops: List[Hop]) -> List[Tuple[str, float, float]]:
    """Where the listener was, from when to when."""
    turns = [stretch.start] + [h.at for h in hops] + [stretch.end]
    return list(zip([home] + [h.to for h in hops], turns, turns[1:]))


# ---- the tables ---------------------------------------------------------------------
def middle(values: List[float], sign: str = "") -> str:
    """The middle value and the range of the middle eight in ten."""
    if not values:
        return "-"
    ordered = sorted(values)
    low, high = ordered[int(0.1 * (len(ordered) - 1))], ordered[round(0.9 * (len(ordered) - 1))]
    return f"{median(ordered):{sign}.0f} s ({low:{sign}.0f} to {high:{sign}.0f})"


def an_hour(number: float, hours: float) -> str:
    return f"{number / hours:.1f}" if hours else "-"


def table(heads: List[str], rows: List[List[object]]) -> List[str]:
    return ["| " + " | ".join(str(cell) for cell in row) + " |" for row in [heads, ["---"] * len(heads)] + rows]


def count(values: Iterable[str], names: Iterable[str]) -> str:
    values = list(values)
    return " / ".join(str(values.count(name)) for name in names)


LEFT_ON = ("no song", "same song", "next song", "cannot tell")
LANDED_ON = ("right", "too early", "another song", "no song", "cannot tell")


class Report:
    def __init__(self, rounds: List[List[dict]], stations: List[Station] = STATIONS, site: str = "public"):
        self.stretches = stretches_of(rounds, stations, site)
        with_songs = {name for s in self.stretches for name, c in s.courses.items() if any(p.kind == SONG for p in c.spans)}
        self.stations = [st for st in stations if st.name in with_songs]        # one with programmes only has no breaks
        self.left_out = [st.name for st in stations if st.name not in with_songs]
        self.heard = {st.name: Heard(st, rounds) for st in stations}
        self.breaks = [(s, b) for s in self.stretches for st in self.stations if st.name in s.courses
                       for b in s.courses[st.name].breaks]
        self.hours = sum(s.end - s.start for s in self.stretches) / 3600

    def of(self, st: Station) -> List[Tuple[Stretch, Break]]:
        return [(s, b) for s, b in self.breaks if b.station == st.name and not b.talk]

    def left_on(self, one: Break) -> str:
        return self.heard[one.station].leaving(one.song, one.leave)

    def same_again(self, some: List[Tuple[Stretch, Break]]) -> int:
        """The breaks after which the same song was on the card again: it had been on all the time, most likely."""
        return sum(1 for s, b in some if any(one_song(b.song, span.rows[0]) for span in s.courses[b.station].spans
                                             if span.kind == SONG and span.start == b.back))

    def back_after(self, some: List[Tuple[Stretch, Break]]) -> List[float]:
        return [b.back - b.leave for _, b in some if b.back is not None and b.back - b.start < TALK_SHOW]

    def soon(self, some: List[Tuple[Stretch, Break]], alike: bool = False) -> str:
        """The breaks with a place to land at once, and within NEWEST seconds of leaving, music back or not."""
        by_name = {st.name: st for st in self.stations}
        seen = [(s, b) for s, b in some if s.end >= b.leave + NEWEST]
        good = lambda wait: grader.percent(sum(bool(places(s, by_name[b.station], b.leave, b.leave + wait, alike))
                                               for s, b in seen), len(seen))
        return f"{good(1)}, {good(NEWEST)}"

    def leaving(self) -> List[str]:
        rows = []
        for st in self.stations:
            mine = self.of(st)
            rows.append([st.name, *(count([b.why for _, b in mine], [why]) for why in WHYS),
                         count([self.left_on(b) for _, b in mine], LEFT_ON) if self.heard[st.name].parts else "not listened to",
                         self.same_again(mine), middle(self.back_after(mine)),
                         sum(1 for _, b in mine if b.end - b.start >= TALK_SHOW),
                         self.soon(mine, False), self.soon(mine, True)])
        return table(["Station", "Fact", "Length", "Guess", "Unknown", "What the stream had on: " + " / ".join(LEFT_ON),
                      "The same song came back", "Its next song, after leaving", "Breaks of 20 min or more",
                      f"A place to land at once, and within {NEWEST} s: any station", "Same kind of music"], rows)

    def by_why(self) -> List[str]:
        rows = []
        for why in WHYS:
            mine = [(s, b) for s, b in self.breaks if b.why == why and not b.talk]
            told = [self.left_on(b) for _, b in mine]
            rows.append([why, len(mine), count(told, LEFT_ON), middle(self.back_after(mine)), self.soon(mine), self.soon(mine, True)])
        return table(["Why", "Breaks", "What the stream had on: " + " / ".join(LEFT_ON), "The next song, after leaving",
                      f"A place to land at once, and within {NEWEST} s: any station", "Same kind of music"], rows)

    def landing(self) -> List[str]:
        rows = []
        for st in self.stations:
            songs, told, into = 0, [], []
            for course in (s.courses[st.name] for s in self.stretches if st.name in s.courses):
                songs += sum(1 for s in course.spans if s.kind == SONG)
                last = None
                for one in course.openings:                     # once a song, at the first moment it is on offer
                    if last and one_song(last, one.song):
                        continue
                    last = one.song
                    said, seconds = self.heard[st.name].landing(one.song, one.start)
                    told.append(said)
                    into += [] if seconds is None else [seconds]
            why = ("an advert may come first" if may_open_with_advert(st) else "" if told else
                   "nothing says when its songs are heard")
            rows.append([st.name, songs, why or len(told),
                         count(told, LANDED_ON) if self.heard[st.name].parts and told else "-", middle(into, "+")])
        return table(["Station", "Songs on the card", "Of those, on offer to land on",
                      "What the stream had on: " + " / ".join(LANDED_ON), "How far into the song (minus: before it)"], rows)

    def waits(self) -> List[str]:
        """What a longer wait before leaving would have done, where the stream names its breaks."""
        rows: List[List[object]] = []
        for wait in WAITS:
            told: List[Tuple[str, str, Optional[float]]] = []
            for _, b in self.breaks:
                heard, at = self.heard[b.station], b.start + wait
                if not b.talk and b.end >= at and heard.says_breaks:
                    told.append((b.why, heard.leaving(b.song, at), heard.next_song(at)))
            rows.append([f"{wait} s", *(count([said for why, said, _ in told if why == one], LEFT_ON) for one in WHYS),
                         middle([after for _, said, after in told if said == "no song" and after is not None])])
        return table(["Leaving after", *(f"{why}: {' / '.join(LEFT_ON)}" for why in WHYS),
                      "Where the stream had no song, its next one began after"], rows)

    def listeners(self, habit: Habit) -> List[Tuple[Stretch, Station, List[Hop]]]:
        return [(s, st, follow(s, st, habit)) for s in self.stretches for st in self.stations if st.name in s.courses]

    def habits(self) -> List[str]:
        """`HABITS` and staying put, side by side. The hours are those of all the listeners together."""
        rows = []
        still = [(s, st, []) for s in self.stretches for st in self.stations if st.name in s.courses]
        for name, runs in [("never hops", still)] + [(str(h), self.listeners(h)) for h in HABITS]:
            hours = sum(s.end - s.start for s, _, _ in runs) / 3600
            hops = [h for _, _, some in runs for h in some]
            quiet = sum(s.courses[at].seconds(NONE, a, b) for s, st, some in runs for at, a, b in legs(s, st.name, some))
            stays = [b.at - a.at for _, _, some in runs for a, b in zip(some, some[1:]) if a.why != "back"]
            into = [h.into for h in hops if h.why == "back"]
            rows.append([name, *(an_hour(sum(1 for h in hops if h.why == why), hours) for why in (*WHYS, "back")),
                         middle(stays), middle(into), an_hour(quiet / 60, hours)])
        return table(["Habit", *(f"Hops an hour: {why}" for why in WHYS), "Ways back an hour", "Stay on a station it hopped to",
                      "How far into its own station's song it comes back", "Minutes an hour with no song on the card"], rows)

    def each_station(self) -> List[str]:
        rows = []
        for st in self.stations:
            row: List[object] = [st.name]
            for habit in HABITS[:4]:
                runs = [(s, follow(s, st, habit)) for s in self.stretches if st.name in s.courses]
                hours = sum(s.end - s.start for s, _ in runs) / 3600
                row.append(an_hour(sum(len(hops) for _, hops in runs), hours))
            rows.append(row)
        return table(["Starting on"] + [str(h).removesuffix(", any station") for h in HABITS[:4]], rows)

    def real_breaks(self) -> List[str]:
        """The other way round: of the breaks a stream named, how many did the rule leave, and how late?"""
        rows = []
        for st in self.stations:
            heard = self.heard[st.name]
            if not heard.says_breaks:
                continue
            real = [p for p in heard.breaks() if any(s.start <= p.start and p.end <= s.end for s in self.stretches)]
            late = []
            for p in real:
                left = next((b for _, b in self.of(st) if p.start - STAYS <= b.leave < p.end), None)
                late += [left.leave - p.start] if left else []
            rows.append([st.name, len(real), middle([p.end - p.start for p in real]), len(late), middle(late, "+")])
        return table(["Station", f"Breaks of {REAL_BREAK} s or more in its stream", "How long", "Left while it was on",
                      "Left, after it began"], rows)

    def text(self) -> str:
        when = lambda at: datetime.fromtimestamp(at, EASTERN).strftime("%a %-d %b %-I:%M %p")
        seen = [f"- {when(s.start)} to {when(s.end)}" for s in self.stretches]
        talk = sum(1 for _, b in self.breaks if b.talk)
        parts = [
            ("What was watched", [f"{self.hours:.1f} hours in {len(seen)} stretches, Eastern time:", "", *seen, "",
                                  f"Left out, no songs: {', '.join(self.left_out) or 'none'}. "
                                  f"Not counted as breaks, a talk programme by the guide: {talk}."]),
            ("Leaving, by station", self.leaving()), ("Leaving, by why", self.by_why()),
            ("Landing: every song that was on offer", self.landing()),
            ("The breaks the streams named", self.real_breaks()),
            ("A longer wait before leaving, on the stations whose stream names its breaks", self.waits()),
            ("The habits", self.habits()), ("Moves an hour, there and back, by the station one starts on", self.each_station())]
        return "\n".join(line for title, lines in parts for line in (f"## {title}", "", *lines, ""))

    def log(self) -> List[dict]:
        """A line for every hop of every listener, with no song named."""
        lines = []
        for habit in HABITS:
            for _, st, hops in self.listeners(habit):
                for h in hops:
                    line = {"habit": str(habit), "started_on": st.name, "at": round(h.at), "from": h.source, "to": h.to,
                            "why": h.why, "into": round(h.into)}
                    if h.left and h.landed:
                        landed, into = self.heard[h.to].landing(h.landed.song, h.at)
                        line.update(card_lost_song=round(h.left.start), left_on=self.heard[h.source].leaving(h.left.song, h.at),
                                    landed_on=landed, heard_into=None if into is None else round(into),
                                    next_song_there=h.left.back and round(h.left.back))
                    lines.append(line)
        return lines


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.hop_watch", description="The hops On Air would have made.")
    commands = parser.add_subparsers(dest="command", required=True)
    for name, what in (("replay", "write down each hop"), ("report", "the tables")):
        one = commands.add_parser(name, help=what)
        one.add_argument("files", nargs="+", type=Path, help="recordings of tools.grade_now_playing")
        one.add_argument("--site", default="public", choices=sorted(grader.SITES))
        if name == "replay":
            one.add_argument("--out", type=Path, help="a new file, instead of the screen")
    args = parser.parse_args(argv)
    report = Report([grader.read(path) for path in args.files], STATIONS, args.site)
    if args.command == "report":
        print(report.text())
        return 0
    lines = "".join(json.dumps(line) + "\n" for line in report.log())
    if not args.out:
        sys.stdout.write(lines)
        return 0
    try:
        with args.out.open("x", encoding="utf-8") as out:       # never over a recording
            out.write(lines)
    except FileExistsError:
        print(f"{args.out} is already there", file=sys.stderr)
        return 2
    print(f"{lines.count(chr(10))} hops written to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
