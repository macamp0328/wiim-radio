"""Count the clips a station plays to each new listener before its radio starts (#250).

    python3 -m tools.opening_clips record <folder> "WFMU 91.1" "KALX 90.7"      five rounds over nine hours
    python3 -m tools.opening_clips compare <folder>                             what the recordings say

`record` sleeps between rounds, so start it in the background and leave it, under `caffeinate -i` so that the
Mac stays awake. <folder> must be outside the repository: the recordings are a station's
sound, never to be committed, and are deleted once compared. A stream that refuses is not asked again. A
station with a second address for browsers has both listened to, in no more than 12 connections.

In each round a stream is opened twice, `SECOND_AFTER` seconds apart, `SECONDS` each. `compare` looks for:

  same opening   both connections start with the same bytes. A server's burst of recent live sound cannot do
                 that: the later connection's burst starts later in the broadcast than the earlier one's.
  own opening    the later connection has bytes before it falls in step with the earlier one. Live sound it is
                 sent is in the earlier one too, so those bytes were put in for it alone.
  extra ahead    one connection ends further ahead of the clock than the other: it was sent more than the
                 other's burst, as a clip sent all at once would be.
  repeated       the same bytes in recordings made in different rounds. A live encoder never makes the same
                 bytes twice, so they are a file put into the stream.
  marked         the stream's own text says it is in an advert.

A clip given to the first connection alone and sent at the pace of the sound, a new one every round, would
pass all five. Nobody listens by ear. Standard library only.
"""
import argparse
import collections
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

from onair.stations import STATIONS
from tools import try_station

ROOT = Path(__file__).resolve().parent.parent
SECONDS = 45.0
SECOND_AFTER = 10.0
HOURS = (0, 1.5, 3, 4.5, 9)        # when the five rounds start, with a long gap before the last
HOUSE_ROUNDS = (1, 4)              # with a second address, the house's is heard in these rounds and the page's in all but round 4
ENOUGH = 2.0                       # seconds of sound that make a finding, as in try_station
HEAD = 40.0                        # seconds of each recording searched for bytes repeated across rounds
CHUNK = 2048


# ---- recording -----------------------------------------------------------------------
class _Timed:
    """A `try_station.Web` that notes how long after the answer the last bytes came."""

    def __init__(self, web: try_station.Web, clock=time.monotonic):
        self.web, self.clock, self.elapsed = web, clock, 0.0

    def open(self, url: str, headers: dict, seconds: float) -> try_station.Opened:
        opened = self.web.open(url, headers, seconds)
        began = self.clock()

        def read(most: int) -> bytes:
            more = opened.read(most)
            if more:
                self.elapsed = self.clock() - began
            return more

        return opened._replace(read=read)


def streams(name: str, rounds: int) -> List[Tuple[str, str, List[int]]]:
    """(label, address, rounds it is heard in) for a station."""
    st = next((s for s in STATIONS if s.name == name), None)
    if st is None:
        raise SystemExit(f"no station named {name!r} in the lineup")
    every = list(range(1, rounds + 1))
    if st.page_url == st.url:
        return [(name, st.url, every)]
    house = [n for n in HOUSE_ROUNDS if n <= rounds]
    return [(f"{name} (page)", st.page_url, [n for n in every if n != HOUSE_ROUNDS[-1]]),
            (f"{name} (house)", st.url, house)]


def hear(folder: Path, label: str, url: str, round_: int, which: str, after: float) -> str:
    """One connection. Returns "" or what went wrong."""
    time.sleep(after)
    web = _Timed(try_station.Web())
    at = time.strftime("%Y-%m-%d %H:%M:%S")
    try:
        heard = try_station.listen(web, url, SECONDS)
    except Exception as e:
        return " ".join(f"{type(e).__name__}: {e}".split())[:120]
    stem = f"{label.replace(' ', '_')}--{round_}--{which}"
    (folder / f"{stem}.audio").write_bytes(heard.audio)
    (folder / f"{stem}.json").write_text(json.dumps(
        {"label": label, "round": round_, "which": which, "at": at, "elapsed": web.elapsed,
         "titles": heard.titles, "advert": heard.advert}), encoding="utf-8")
    return ""


def record(folder: Path, names: List[str], say: Callable[[str], None] = print) -> None:
    folder = folder.resolve()
    if folder == ROOT or ROOT in folder.parents:
        raise SystemExit("recordings stay outside the repository")
    if any(folder.glob("*.audio")) or any(folder.glob("*.json")):     # compare would pair old with new
        raise SystemExit(f"{folder} already holds recordings: use an empty folder")
    folder.mkdir(parents=True, exist_ok=True)
    wanted = [s for name in names for s in streams(name, len(HOURS))]
    refused: set = set()
    start = time.time()
    for round_, hours in enumerate(HOURS, 1):
        while time.time() < start + hours * 3600:          # by the wall clock: a Mac that slept is not behind
            time.sleep(30)
        now = [(label, url) for label, url, rounds in wanted if round_ in rounds and url not in refused]
        say(f"round {round_}: {time.strftime('%H:%M')}, {len(now)} streams")
        with ThreadPoolExecutor(2 * len(now) or 1) as pool:
            jobs = [(label, url, which, pool.submit(hear, folder, label, url, round_, which, after))
                    for label, url in now for which, after in (("first", 0), ("second", SECOND_AFTER))]
            for label, url, which, job in jobs:
                wrong = job.result()
                if wrong:
                    say(f"  {label}, {which} connection: {wrong}")
                    if "answered 4" in wrong or "answered 503" in wrong:
                        refused.add(url)
        sys.stdout.flush()


# ---- comparing -----------------------------------------------------------------------
def _telling(chunk: bytes) -> bool:
    """Is this more than silence, which every stream repeats byte for byte?"""
    return len(set(chunk)) > 60


def run_at(a: bytes, b: bytes, i: int, j: int) -> Tuple[int, int, int]:
    """The run alike around a[i] == b[j]: where it starts in each, and how long it is."""
    step = 256
    while i >= step and j >= step and a[i - step:i] == b[j - step:j]:
        i, j = i - step, j - step
    while i and j and a[i - 1] == b[j - 1]:
        i, j = i - 1, j - 1
    n = 0
    while i + n + step <= len(a) and j + n + step <= len(b) and a[i + n:i + n + step] == b[j + n:j + n + step]:
        n += step
    while i + n < len(a) and j + n < len(b) and a[i + n] == b[j + n]:
        n += 1
    return i, j, n


def in_step(a: bytes, b: bytes) -> Optional[Tuple[int, int, int]]:
    """Where two connections carry the same broadcast: (start in a, start in b, length) of the earliest long run at
    the distance apart that most of b's pieces are found at. None where they share no sound."""
    found = collections.defaultdict(list)
    for j in range(0, len(b) - CHUNK, CHUNK * 4):
        piece = b[j:j + CHUNK]
        i = a.find(piece)
        if i >= 0 and _telling(piece) and a.find(piece, i + 1) < 0:
            found[i - j].append(j)
    if not found:
        return None
    apart, places = max(found.items(), key=lambda item: len(item[1]))
    if len(places) < 3:
        return None
    return run_at(a, b, places[0] + apart, places[0])


def repeated(a: bytes, b: bytes, least: int) -> int:
    """The longest run of at least `least` bytes that two recordings share, wherever it is in each. 0 if none."""
    best, j = 0, 0
    while j + CHUNK <= len(a):
        piece = a[j:j + CHUNK]
        i = b.find(piece) if _telling(piece) else -1
        if i >= 0:
            _, start, n = run_at(b, a, i, j)
            if n >= least and n > best:
                best = n
            j = max(j + CHUNK, start + n)
        else:
            j += max(CHUNK, least // 2 - CHUNK)
    return best


def pair(one: bytes, two: bytes, one_elapsed: float, two_elapsed: float) -> Dict[str, object]:
    """What two connections of one round say, in seconds of sound. The average bit rate stands for every
    stretch, so for FLAC, whose rate moves with the music, the lengths are rough."""
    found = try_station.measure(one) or try_station.measure(two)
    if found is None:
        return {"unread": True}
    second = found.kbps * 1000 / 8
    skip = found.start if found.header else 0
    a, b = one[skip:], two[skip:]
    alike, _ = try_station.same_opening(try_station.Heard(one, [], False), try_station.Heard(two, [], False), found)
    run = in_step(a, b)
    own = None
    if run and alike < ENOUGH:
        start = run[1]
        if found.codec != "FLAC":          # the second connection's first frame may be half a frame
            start -= (try_station.measure(two) or found).start
        own = max(0.0, start / second)
    return {"same": alike, "own": own, "shared": run[2] / second if run else 0.0,
            "lead_one": len(one) / second - one_elapsed, "lead_two": len(two) / second - two_elapsed,
            "rate": second}


def said(found: Dict[str, object]) -> str:
    if found.get("unread"):
        return "could not read the audio"
    out = []
    if found["same"] >= ENOUGH:
        out.append(f"same opening, {found['same']:.0f} s")
    if found["own"] is not None and found["own"] >= ENOUGH:
        out.append(f"own opening on the second, {found['own']:.0f} s")
    extra = found["lead_one"] - found["lead_two"]
    if abs(extra) >= ENOUGH:
        out.append(f"extra ahead on the {'first' if extra > 0 else 'second'}, {abs(extra):.0f} s")
    if found["same"] < ENOUGH and not found["shared"]:
        out.append("no shared sound, so bursts and clips cannot be told apart")
    return "; ".join(out) or f"clear ({found['shared']:.0f} s shared live, burst {max(0, found['lead_two']):.0f} s)"


def compare(folder: Path, say: Callable[[str], None] = print) -> None:
    heard: Dict[str, Dict[Tuple[int, str], Tuple[bytes, dict]]] = collections.defaultdict(dict)
    for path in sorted(folder.glob("*.json")):
        about = json.loads(path.read_text(encoding="utf-8"))
        heard[about["label"]][about["round"], about["which"]] = (path.with_suffix(".audio").read_bytes(), about)
    for label, got in sorted(heard.items()):
        say(f"\n{label}")
        for round_ in sorted({r for r, _ in got}):
            both = [got.get((round_, which)) for which in ("first", "second")]
            if not all(both):
                say(f"  round {round_}: only one connection answered")
                continue
            (one, first), (two, second) = both
            line = said(pair(one, two, first["elapsed"], second["elapsed"]))
            if first["advert"] or second["advert"]:
                line += "; marked as an advert in the stream's text"
            found = try_station.measure(one)
            say(f"  round {round_} ({first['at']}, {try_station.quality(found) if found else '?'}): {line}")
        keys = sorted(got)
        for n, key in enumerate(keys):
            for other in keys[n + 1:]:
                found = try_station.measure(got[key][0])
                if key[0] == other[0] or not found:
                    continue
                second = found.kbps * 1000 / 8
                head = int(HEAD * second)
                alike = repeated(got[key][0][found.start:head], got[other][0][found.start:head], int(ENOUGH * second))
                if alike:
                    say(f"  repeated: {alike / second:.0f} s the same in round {key[0]} {key[1]} and round {other[0]} {other[1]}")
        titles = list(dict.fromkeys(t for key in keys for t in got[key][1]["titles"]))
        say(f"  stream text: {titles if titles else 'none'}")


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.opening_clips", description="Count opening clips.")
    parser.add_argument("what", choices=("record", "compare"))
    parser.add_argument("folder", type=Path, help="where the recordings are, outside the repository")
    parser.add_argument("names", nargs="*", help="for record: station names, as in onair/stations.py")
    args = parser.parse_args(argv)
    if args.what == "compare":
        compare(args.folder)
    elif args.names:
        record(args.folder, args.names)
    else:
        parser.error("name the stations to record")
    return 0


if __name__ == "__main__":
    sys.exit(main())
