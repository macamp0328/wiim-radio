"""How many pages are playing each station of the public site right now (#98). A number, never who.

A page that is really playing says so on the `/api/now` it asks for anyway: `<slot>.<id>` in the
`HEADER`, which the proxy copies from the page. The id is 32 random hex digits that the page makes
when it starts to play, holds in memory only and forgets when it stops, so it names one stretch of
listening and nothing else. Slot 0 says "not playing any more", once. A page that just goes away
says nothing, and stops counting `KEPT` seconds after its last word.

**What is kept**, and only this: the id, the slot and the time, in a row under the `BUCKET` of
seconds it was written in (store.py, `LISTEN#`). No address, no cookie, no place, no browser, and
nothing of it is logged. A row counts for `KEPT` seconds; DynamoDB deletes it within a few days.

**Capacity** (README.md has the sums). One write for a page every 30 seconds, and two small queries
for a warm instance every `REUSE` seconds, however many listen.
"""
import re
import time
from typing import Callable, Collection, Dict, Optional, Tuple

from hosted import store as storage

HEADER = "x-onair-listening"
SHAPE = re.compile(r"(\d{1,3})\.([0-9a-f]{32})")
KEPT = 75           # seconds one word counts for: two of the page's 30 seconds, and some to spare
BUCKET = 90         # seconds of rows under one key; at least KEPT, so two keys hold all that count
AGAIN = 20          # the same station said again sooner than this is not written
SOONEST = 3         # nor is a station from a page written less than this ago; a stop is, once
MOST = 300          # pages counted at once: 10 writes a second of the table's 20
REUSE = 10          # seconds a warm instance uses the rows it read


def said(value: str, slots: Collection[int]) -> Optional[Tuple[str, int]]:
    """The page's id and slot (0: it stopped), or None for a header that is not one."""
    found = SHAPE.fullmatch(value or "")
    if not found:
        return None
    slot = int(found.group(1))
    return (found.group(2), slot) if slot == 0 or slot in slots else None


class Listeners:
    def __init__(self, store: storage.Store, clock: Callable[[], float] = time.time):
        self.store, self.clock = store, clock
        self._rows: Dict[str, Tuple[int, float]] = {}      # id -> slot, when
        self._read: Optional[float] = None

    def _known(self) -> Dict[str, Tuple[int, float]]:
        now = self.clock()
        if self._read is None or not 0 <= now - self._read < REUSE:
            bucket = int(now // BUCKET)
            rows: Dict[str, Tuple[int, float]] = {}
            for one in (bucket - 1, bucket):                # a later word replaces an earlier one
                for who, row in self.store.listening(one).items():
                    if who not in rows or row["at"] >= rows[who][1]:
                        rows[who] = (row["slot"], row["at"])
            self._rows, self._read = rows, now
        return self._rows

    def hear(self, who: str, slot: int) -> None:
        rows, now = self._known(), self.clock()
        held = rows.get(who)
        if held:
            since = now - held[1]
            # A page says it stopped only once, so that is never too soon. Said again, it is nothing new.
            if (slot and since < SOONEST) or (held[0] == slot and (not slot or since < AGAIN)):
                return
        elif len(rows) >= MOST:
            return
        self.store.put_listening(int(now // BUCKET), who, slot, now, now + KEPT)
        rows[who] = (slot, now)

    def counts(self) -> Dict[int, int]:
        """Pages by slot. A station nobody plays is not in it."""
        since, found = self.clock() - KEPT, {}
        for slot, at in self._known().values():
            if slot and at > since:
                found[slot] = found.get(slot, 0) + 1
        return found
