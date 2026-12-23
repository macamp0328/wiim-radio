"""The songs of a station that has left the lineup, kept for good (#257).

A line of the song log is written with the day it runs out, a month on, and DynamoDB deletes it by
itself. A station that leaves may be added back one day, so its lines must not go: `keep_songs` takes
the end date off them. The guide refresher runs it every five minutes, after its own work, so a deploy
that takes a station out starts it and nobody has to do anything.

**Who has left** is nobody's list: it is any station with a card in the table (the poller writes one
for each it asks, and they stay) that is not among the stations handed in. One given another name
counts as gone too.

**Gently.** A run looks at `ROWS` rows at most and writes `A_SECOND` a second, beside the poller, the
listeners and everyone else (README.md, "Free tier arithmetic"). It takes the rows nearest their end
first, from every station that has left.

**It may stop anywhere and run twice.** A row is written again as it was, without its end. How far it
is stands beside the station's last card, and is written after the rows: a run that dies looks at some
rows again and finds them done. Once all is done that is all it reads.

**When the station is back**, the poller's new cards say only how far this came (`upto`), not that it is
done. So should it leave again, this goes on right after the rows kept before, and the thousands of
them take no time from the new ones, which may be about to run out. The lines kept stay for good, and its list goes on from them. What it plays
from then on is kept a month, like everyone's.
"""
import time
from typing import Callable, Sequence

from hosted import store as storage
from onair import history, nowplaying
from onair.stations import Station

ROWS = 300              # looked at in one run, all stations together
A_SECOND = 5            # written, of the table's 20
QUIET = 180             # a station's last round is this old before it is begun: none may still be writing
KINDS = (history.SONG, nowplaying.PROGRAMME)


def keep_songs(store: storage.Store, stations: Sequence[Station], clock: Callable[[], float], seconds: float) -> int:
    """One run, of `seconds` at most. Returns how many rows it took the end date off."""
    end = time.monotonic() + seconds
    here = {st.name for st in stations}
    notes = {name: {"upto": {}, "done": [], **(card.get("kept") or {})} for name, card in store.stations().items()
             if name not in here and clock() - (card.get("looked") or 0) > QUIET}
    jobs = [(note["upto"].get(kind, ""), name, kind) for name, note in notes.items() for kind in KINDS
            if kind not in note["done"]]
    written = 0
    for after, name, kind in sorted(jobs):
        share = max(1, ROWS // len(jobs))
        found = store.log_from(name, kind, after, share)
        looked = 0
        for row in found:
            if row["expires"] is not None:
                if time.monotonic() >= end:
                    break
                store.keep_for_good(name, kind, row)
                written += 1
                time.sleep(1 / A_SECOND)
            looked += 1
        note = notes[name]
        if looked:
            note["upto"][kind] = found[looked - 1]["sk"]
        if looked == len(found) < share:
            note["done"].append(kind)
        if looked or kind in note["done"]:
            store.put_kept(name, note)
        if time.monotonic() >= end:
            break
    return written
