"""How many pages are playing each station of the public site right now (#98), and totals of how much and
how long people listen (#270). Numbers, never who.

A page that is really playing says so on the `/api/now` it asks for anyway: `<slot>.<id>` in the
`HEADER`, which the proxy copies from the page. The id is 32 random hex digits that the page makes
when it starts to play, holds in memory only and forgets when it stops, so it names one stretch of
listening (a play) and nothing else. Slot 0 says "not playing any more", once. A page that just goes
away says nothing, and stops counting `KEPT` seconds after its last word.

**What is kept for a while**, so that the counting can be done (store.py):
- `LISTEN#`, for each play in each `BUCKET` of seconds: its id, the slot, the time, how long it has been
  heard, how many of the `MARKS` it has passed, and a keyed hash of the address (auth.py) that is
  another one every `WINDOW` seconds. It counts for `KEPT` seconds and is looked at for `GONE`.
- `PLAY#`, for each play: that its start, and each mark, has been counted. A day.
DynamoDB deletes both within a few days after that. No address, no cookie, no place, no browser, and
nothing of it is logged.

**What is kept for a year** is totals alone, by the quarter of an hour (`TOTAL#`): plays begun, for each
station; plays that passed each mark; and the most and the average number at once, for each station.
No id and no hash is in them. `python3 -m hosted.totals` prints them.

**Time is only ever ours.** A page says that it plays, never for how long: what it has been heard for is the
time between its words by this clock, and no silence counts for more than `KEPT` seconds of it.

**Several instances at once**, each with rows read up to `REUSE` seconds ago:
- A start and each mark are claimed with a write that only one can win (`Store.first`), so each is counted once.
- A play this instance does not know, but whose start was counted, is looked for in the table. So is one that
  only says it stopped, `STOPS_LOOKED_FOR` times between two reads of the rows. One stop more than that is let
  go: its play then counts until its last word runs out, as for a page that just went away.
- The limit for one address (`MOST_HERE`) is worked out from the rows, which costs no write. Pages that come
  at the same moment through several instances can pass it for a moment. The newest of them are then refused
  their next word, and are gone when their last one runs out.

**Capacity** (README.md has the sums). One write for a page every 30 seconds, two more for a start and for each
mark, and two small queries for a warm instance every `REUSE` seconds, however many listen.
"""
import re
import time
from typing import Callable, Collection, Dict, List, Mapping, Optional, Sequence, Tuple

from hosted import store as storage

HEADER = "x-onair-listening"
SHAPE = re.compile(r"(\d{1,3})\.([0-9a-f]{32})")
KEPT = 75           # seconds one word counts for: two of the page's 30 seconds, and some to spare
BUCKET = 90         # seconds of rows under one key; at least KEPT, so two keys hold all that count
AGAIN = 20          # the same station said again sooner than this is not written
SOONEST = 3         # nor is a station from a page written less than this ago; a stop is, once
MOST = 300          # pages counted at once: 10 writes a second of the table's 20
MOST_HERE = 20      # and from one address: a household, an office, phones that share a network's address
WINDOW = 15 * 60    # seconds until an address has another name; more than KEPT
REUSE = 10          # seconds a warm instance uses the rows it read
STOPS_LOOKED_FOR = 10   # in that time, of plays that it does not know
GONE = 10 * 60      # a page silent for longer than this starts its time again, and is still not a new play
MARKS = (3 * 60, 30 * 60, 2 * 3600)     # seconds of one play
# The key for a visitor's local NPR station (#38; `LOCAL_SLOT` in web/src/api/local/pick.ts). Every place
# counts under one name, so that no total says where anybody was.
LOCAL, LOCAL_NAME = 99, "Local NPR"


def names(stations: Collection) -> Dict[int, str]:
    """Each number a page may say it plays, and the name its totals are kept under."""
    return {**{st.slot: st.name for st in stations}, LOCAL: LOCAL_NAME}


Row = dict      # {"slot", "at", "heard", "marks", "from"}; one from before #270 has only the first two


def said(value: str, slots: Collection[int]) -> Optional[Tuple[str, int]]:
    """The page's id and slot (0: it stopped), or None for a header that is not one."""
    found = SHAPE.fullmatch(value or "")
    if not found:
        return None
    slot = int(found.group(1))
    return (found.group(2), slot) if slot == 0 or slot in slots else None


def _began(who: str, row: Row) -> Tuple[float, str]:
    """What puts plays in order, the longest heard first. The same on every instance."""
    return row["at"] - row.get("heard", 0), who


class Listeners:
    """`stations` names each slot, for the totals, and `name` gives an address its name in a window
    (`auth.Gate.name`). Only `hear` needs them."""

    def __init__(self, store: storage.Store, clock: Callable[[], float] = time.time,
                 stations: Optional[Mapping[int, str]] = None,
                 name: Callable[[str, str, int], str] = lambda purpose, address, window: ""):
        self.store, self.clock, self.stations, self.name = store, clock, stations or {}, name
        self._rows: Dict[str, Row] = {}
        self._read: Optional[float] = None
        self._stops = 0             # looked for since then

    def _known(self) -> Dict[str, Row]:
        now = self.clock()
        if self._read is None or not 0 <= now - self._read < REUSE:
            bucket = int(now // BUCKET)
            rows: Dict[str, Row] = {}
            for one in (bucket - 1, bucket):                # a later word replaces an earlier one
                for who, row in self.store.listening(one).items():
                    if who not in rows or row["at"] >= rows[who]["at"]:
                        rows[who] = row
            self._rows, self._read, self._stops = rows, now, 0
        return self._rows

    def _room(self, who: str, held: Optional[Row], names: Sequence[str], now: float) -> bool:
        """May this page be counted? One that stopped a moment ago still takes a place: it was written too."""
        current = {one: row for one, row in self._rows.items() if one != who and now - row["at"] <= KEPT}
        here = [_began(one, row) for one, row in current.items() if row.get("from") in names]
        if held and now - held["at"] <= KEPT:               # counted already: only those before it matter
            return sum(began < _began(who, held) for began in here) < MOST_HERE
        return len(current) < MOST and len(here) < MOST_HERE

    def _before(self, who: str, now: float, seconds: float) -> Optional[Row]:
        """The last word of a page that the rows here do not have, from the last `seconds` or so."""
        bucket = int(now // BUCKET)
        for one in range(bucket, int((now - seconds) // BUCKET) - 1, -1):
            row = self.store.heard(one, who)
            if row:
                return row
        return None

    def hear(self, who: str, slot: int, address: str = "") -> None:
        rows, now = self._known(), self.clock()
        held = rows.get(who)
        if held:
            since = now - held["at"]
            # A page says it stopped only once, so that is never too soon. Said again, it is nothing new.
            if (slot and since < SOONEST) or (held["slot"] == slot and (not slot or since < AGAIN)):
                return
        window = int(now // WINDOW)
        names = [self.name("listening", address, one) for one in (window, window - 1)]
        if slot and not self._room(who, held, names, now):
            return
        begins = bool(slot) and not held and self.store.first(who, "start")
        if not held and not slot:
            self._stops += 1
            if self._stops > STOPS_LOOKED_FOR:
                return
        if not held and not begins:
            held = self._before(who, now, GONE if slot else KEPT)
            if not held and not slot:                       # it stopped, and was never counted
                return
        heard, marks = (held.get("heard", 0), held.get("marks", 0)) if held else (0, 0)
        if held and held["slot"]:
            heard += min(max(0, now - held["at"]), KEPT)
        passed: List[int] = []
        while marks < len(MARKS) and heard >= MARKS[marks]:
            if self.store.first(who, str(MARKS[marks])):
                passed.append(MARKS[marks])
            marks += 1
        row = {"slot": slot, "at": round(now, 1), "heard": round(heard, 1), "marks": marks, "from": names[0]}
        self.store.put_listening(int(now // BUCKET), who, row, now + GONE)
        rows[who] = row
        if begins:
            self.store.tally(now, f"{storage.PLAYS}#{self.stations.get(slot, slot)}")
        for mark in passed:
            self.store.tally(now, f"{storage.LONG}#{mark}")

    def counts(self) -> Dict[int, int]:
        """Pages by slot. A station nobody plays is not in it."""
        since, found = self.clock() - KEPT, {}
        for row in self._known().values():
            if row["slot"] and row["at"] > since:
                found[row["slot"]] = found.get(row["slot"], 0) + 1
        return found


def look(store: storage.Store, stations: Mapping[int, str], clock: Callable[[], float] = time.time) -> None:
    """Add how many are listening now to the quarter's sums. The poller does this once a round, and only one
    round runs at a time, so that reading the sums and writing them back is safe. A look at nobody counts
    too: without it the average would be of the busy minutes alone."""
    counts, now = Listeners(store, clock).counts(), clock()
    crowd = store.crowd(now) or {"looks": 0, "all": [0, 0], "stations": {}}

    def add(sums: Sequence[int], number: int) -> List[int]:
        return [sums[0] + number, max(sums[1], number)]

    crowd["looks"] += 1
    crowd["all"] = add(crowd["all"], sum(counts.values()))
    for slot, number in counts.items():
        name = stations.get(slot, str(slot))
        crowd["stations"][name] = add(crowd["stations"].get(name, (0, 0)), number)
    store.put_crowd(now, crowd)
