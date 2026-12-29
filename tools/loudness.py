"""Measure how loud each station runs, and how far apart they are (#247). It changes nothing anywhere.

    python3 -m tools.loudness sample <results.jsonl>                   one round: every station once, 4 at a time
    python3 -m tools.loudness sample <results.jsonl> --only "KEXP 90.3" --seconds 720
    python3 -m tools.loudness table <results.jsonl>                    the tables, as markdown

Run `sample` at several times of day, each time into the same file, then `table`. Each station is listened to
where the public site listens (`st.page_url`), on one connection, under the project's own name, and the audio
is decoded by the Mac's `afconvert` through temporary files that are gone at once. The results file holds
numbers and the stream's titles, never sound: for each sample its loudness, its highest sample, and the
K-weighted energy of each tenth of a second, from which `table` works out shorter stretches.

Loudness is `tools.try_station`'s ITU-R BS.1770 meter, in LUFS: closer to zero is louder. A mono stream counts
as the same sound out of both speakers, which is how a browser plays it, so it reads 3 dB above the one
channel alone. Standard library only.
"""
import argparse
import http.client
import json
import math
import re
import statistics
import sys
import time
from collections import Counter
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, ThreadPoolExecutor, wait
from datetime import datetime
from itertools import combinations
from pathlib import Path
from typing import Callable, Dict, List, Optional, Sequence, Tuple

from onair import guest, nowplaying
from onair.stations import STATIONS, Station
from onair.traits import SOMETIMES, YES
from tools import try_station

SECONDS = 180.0             # of sound measured in one sample
SKIP = 5.0                  # seconds left out at the start of every connection
SKIP_CLIP = 45.0            # and of a stream that can open with a clip: the longest seen was 35 s
AT_ONCE = 4                 # stations listened to side by side
MOST_BYTES_A_SECOND = 80_000        # 640 kbps, above any stream here
ENOUGH = 0.99               # a connection that stalled or fell behind gave no sample: take it again
STRETCH = 100               # tenths of a second in one stretch: 10 s, about what is heard on changing station
ROUND_GAP = 45 * 60         # samples started within this many seconds of a round's first are of that round
TARGETS = (-16.0, -18.0, -20.0)     # other levels to match to, beside the quietest station's own

Row = Dict[str, object]


# ---- sampling ------------------------------------------------------------------------
def skip_for(st: Station) -> float:
    return SKIP_CLIP if st.trait("opens_with_advert") in (YES, SOMETIMES) else SKIP


def too_soon(st: Station, rows: Sequence[Row], now: float) -> bool:
    """A stream that opens with a clip gets one new connection from us in `nowplaying.ADVERT_EVERY`:
    for some each clip is an advert counted as heard."""
    if st.trait("opens_with_advert") not in (YES, SOMETIMES):
        return False
    return any(r["station"] == st.name and now - _when(r) < nowplaying.ADVERT_EVERY for r in rows)


def refused(st: Station, rows: Sequence[Row], now: float) -> int:
    """The status a station's last answer refused us with, while it is still to be left alone, for as long
    as `onair.guest` waits after a first refusal. 0 otherwise. Nothing here tries another way."""
    mine = [r for r in rows if r["station"] == st.name]
    said = re.search(r"answered (\d{3})", str(max(mine, key=_when).get("error", ""))) if mine else None
    code = int(said.group(1)) if said else 0
    return code if code in guest.REFUSALS and now - _when(max(mine, key=_when)) < guest.REFUSALS[code] else 0


def measure(audio: bytes, skip: float, seconds: float) -> Row:
    """What one connection's audio says: the loudness of `seconds` of it, after the first `skip`."""
    found = try_station.measure(audio)
    if not found:
        return {"error": "no MP3, AAC or FLAC frames in what was sent"}
    decoded = try_station.decode(audio, found, patience=300)
    if not decoded:
        return {"error": "afconvert could not decode it"}
    channels, rate = decoded
    channels = [c[int(skip * rate):int((skip + seconds) * rate)] for c in channels]
    length = len(channels[0]) / rate
    if length < seconds * ENOUGH:
        return {"error": f"only {length:.0f} s of sound after the opening, of {seconds:.0f} s"}
    peak = max(max(max(c), -min(c)) for c in channels)
    tenths = try_station.powers(channels, rate)
    if len(channels) == 1:
        tenths = [2 * p for p in tenths]            # the same sound out of both speakers
    level = try_station.gated(tenths)
    if level is None:
        return {"error": "silence"}
    return {"lufs": round(level, 2), "peak": round(20 * math.log10(peak), 2), "seconds": round(length),
            "channels": len(channels), "rate": rate, "codec": found.codec, "kbps": round(found.kbps),
            "powers": [float(f"{p:.4g}") for p in tenths]}


def hear(st: Station, seconds: float, web: Optional[try_station.Web] = None) -> Tuple[Row, bytes]:
    """Listen once. The record so far, and the audio still to be measured."""
    skip = skip_for(st)
    row: Row = {"station": st.name, "at": datetime.now().astimezone().isoformat(timespec="seconds")}
    try:
        heard = try_station.listen(web or try_station.Web(), st.page_url, skip + seconds,
                                   most=int((skip + seconds + 30) * MOST_BYTES_A_SECOND),
                                   agent=nowplaying.USER_AGENT)
    except (OSError, http.client.HTTPException, ValueError) as e:
        return {**row, "error": " ".join(f"{type(e).__name__}: {e}".split())[:120]}, b""
    return {**row, "titles": heard.titles, "advert": heard.advert}, heard.audio


def read(path: Path) -> List[Row]:
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def sample(path: Path, stations: Sequence[Station], seconds: float, say: Callable[[str], None] = print,
           hear=hear, listeners=ThreadPoolExecutor, meters=ProcessPoolExecutor) -> int:
    """One round. Listening is in threads and measuring in processes beside them, so that the sums for one
    station do not hold up the next connection. Returns how many gave no level."""
    before, wanted = read(path), []
    for st in stations:
        code = refused(st, before, time.time())
        if code:
            say(f"{st.name}: left alone, it answered {code} a short while ago")
        elif too_soon(st, before, time.time()):
            say(f"{st.name}: left out, it opens with a clip and was connected to under half an hour ago")
        else:
            wanted.append(st)
    failed = 0
    with listeners(AT_ONCE) as ears, meters(AT_ONCE) as sums:
        jobs = {ears.submit(hear, st, seconds): (st, None) for st in wanted}
        while jobs:
            done, _ = wait(jobs, return_when=FIRST_COMPLETED)
            for job in done:
                st, row = jobs.pop(job)
                if row is None:
                    row, audio = job.result()
                    if audio:
                        jobs[sums.submit(measure, audio, skip_for(st), seconds)] = (st, row)
                        continue
                    row.setdefault("error", "nothing was sent")
                else:
                    try:
                        row.update(job.result())
                    except Exception as e:                 # one station's sums must not cost the round
                        row["error"] = f"{type(e).__name__}: {e}"[:120]
                with path.open("a") as out:
                    out.write(json.dumps(row) + "\n")
                if "lufs" in row:
                    say(f"{st.name:20}{row['lufs']:7.1f} LUFS  peak {row['peak']:+.1f} dBFS  {row['seconds']} s")
                else:
                    failed += 1
                    say(f"{st.name:20}not measured: {row['error']}")
    return failed


# ---- what the samples say ------------------------------------------------------------
def _when(row: Row) -> float:
    return datetime.fromisoformat(str(row["at"])).timestamp()


def rounds(rows: Sequence[Row]) -> List[Dict[str, Row]]:
    """The measured samples as rounds, each {station: sample}, so that stations are compared at one time."""
    out: List[Dict[str, Row]] = []
    began = None
    for row in sorted((r for r in rows if "lufs" in r), key=_when):
        if began is None or _when(row) - began > ROUND_GAP:
            began = _when(row)
            out.append({})
        out[-1][str(row["station"])] = row
    return out


def stretches(tenths: Sequence[float], length: int = STRETCH) -> List[float]:
    """The loudness of each whole stretch of a sample. A silent one is left out."""
    found = (try_station.gated(tenths[i:i + length]) for i in range(0, len(tenths) - length + 1, length))
    return [level for level in found if level is not None]


def part(values: Sequence[float], share: float) -> float:
    """The value that `share` of them are at or under."""
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, max(0, math.ceil(share * len(ordered)) - 1))]


class Level:
    """One station's samples."""

    def __init__(self, name: str, samples: Sequence[Row]):
        self.name = name
        self.levels = [float(s["lufs"]) for s in samples]
        self.middle = statistics.median(self.levels)
        self.low, self.high = min(self.levels), max(self.levels)
        self.peak = max(float(s["peak"]) for s in samples)
        self.short = [x for s in samples for x in stretches(s["powers"])]
        self.times = [datetime.fromisoformat(str(s["at"])).strftime("%H:%M") for s in samples]
        self.channels = Counter(s["channels"] for s in samples).most_common(1)[0][0]


def levels(rows: Sequence[Row], order: Sequence[str]) -> List[Level]:
    """Each station that was measured, in the lineup's order. One never measured has no level."""
    found = []
    for name in order:
        mine = sorted((r for r in rows if r["station"] == name and "lufs" in r), key=_when)
        if mine:
            found.append(Level(name, mine))
    return found


def steps_without(by_round: Sequence[Dict[str, Row]], left_out: int) -> Dict[str, float]:
    """Each station's middle level from the other rounds, so that a step is never judged on the sound it was
    taken from. A station with no other round has none."""
    seen: Dict[str, List[float]] = {}
    for i, one in enumerate(by_round):
        if i != left_out:
            for name, row in one.items():
                seen.setdefault(name, []).append(float(row["lufs"]))
    return {name: statistics.median(found) for name, found in seen.items()}


def jumps(by_round: Sequence[Dict[str, Row]], pairs: Sequence[Tuple[str, str]], matched: bool) -> List[Tuple[float, str, str]]:
    """How far apart the two of each pair were, sample against sample of one round: (dB, louder, quieter).
    `matched` takes each station's fixed step off first."""
    out = []
    for i, one in enumerate(by_round):
        step = steps_without(by_round, i) if matched else {}
        for a, b in pairs:
            if a in one and b in one and (not matched or (a in step and b in step)):
                apart = float(one[a]["lufs"]) - step.get(a, 0) - float(one[b]["lufs"]) + step.get(b, 0)
                out.append((abs(apart), a, b) if apart >= 0 else (abs(apart), b, a))
    return out


def changes(by_round: Sequence[Dict[str, Row]], names: Sequence[str], matched: bool) -> List[float]:
    """Every change of station the samples allow: a 10 s stretch of one against a stretch of another in the
    same round, in dB apart."""
    out: List[float] = []
    for i, one in enumerate(by_round):
        step = steps_without(by_round, i) if matched else {}
        short = {n: [x - step.get(n, 0) for x in stretches(one[n]["powers"])]
                 for n in names if n in one and (not matched or n in step)}
        for a, b in combinations(short, 2):
            out.extend(abs(x - y) for x in short[a] for y in short[b])
    return out


def matching(found: Sequence[Level], target: float) -> Tuple[float, int, float]:
    """Turning down, to `target`, every station above it: (the furthest one comes down, how many stay under the
    target because nothing turns a station up, how far under it the quietest then is)."""
    down = max(max(0.0, s.middle - target) for s in found)
    under = [target - s.middle for s in found if s.middle < target - 0.05]
    return down, len(under), max(under, default=0.0)


# ---- the tables ----------------------------------------------------------------------
def table(rows: Sequence[Row], stations: Sequence[Station] = STATIONS) -> str:
    order = [st.name for st in stations]
    found = levels(rows, order)
    if not found:
        return "No station has a sample yet."
    by_round = rounds(rows)
    quietest = min(s.middle for s in found)
    out = ["| Station | Middle level | Samples: lowest to highest | 10 s stretches, 1 in 10 to 9 in 10 | Highest peak "
           "| Turned down to match | Samples |",
           "| --- | --- | --- | --- | --- | --- | --- |"]
    for s in sorted(found, key=lambda s: -s.middle):
        out.append(f"| {s.name} | {s.middle:.1f} | {s.low:.1f} to {s.high:.1f} ({s.high - s.low:.1f}) | "
                   f"{part(s.short, .1):.1f} to {part(s.short, .9):.1f} | {s.peak:+.1f} | {s.middle - quietest:.1f} | "
                   f"{len(s.levels)} |")
    missing = [n for n in order if n not in {s.name for s in found}]
    if missing:
        out += ["", "Not measured: " + ", ".join(missing) + "."]

    out += ["", "| Round (began) | " + " | ".join(str(i + 1) for i in range(len(by_round))) + " |",
            "| --- |" + " --- |" * len(by_round),
            "| When | " + " | ".join(datetime.fromtimestamp(min(map(_when, one.values()))).strftime("%a %H:%M")
                                     for one in by_round) + " |"]
    for s in found:
        out.append(f"| {s.name} | " + " | ".join(f"{float(one[s.name]['lufs']):.1f}" if s.name in one else ""
                                                for one in by_round) + " |")

    names = [s.name for s in found]
    dial = [st.name for st in sorted(stations, key=lambda st: (st.trait("frequency"), st.slot)) if st.name in names]
    groups = [("Any two stations", list(combinations(names, 2))),
              ("Neighbours on the keys", list(zip(names, names[1:]))),
              ("Neighbours on the FM dial", list(zip(dial, dial[1:])))]
    out += ["", "| Biggest jump | As sent: middle levels | As sent: any one round | With one fixed step: any one round |",
            "| --- | --- | --- | --- |"]
    middle = {s.name: s.middle for s in found}
    for title, pairs in groups:
        a, b = max(pairs, key=lambda p: abs(middle[p[0]] - middle[p[1]]), default=("", ""))
        cells = [f"{abs(middle[a] - middle[b]):.1f} dB ({a}, {b})" if pairs else ""]
        for matched in (False, True):
            every = jumps(by_round, pairs, matched)
            if every:
                apart, louder, other = max(every)
                cells.append(f"{apart:.1f} dB ({louder} over {other})")
            else:
                cells.append("needs two rounds")
        out.append(f"| {title} | " + " | ".join(cells) + " |")

    out += ["", "| Changing station, 10 s against 10 s | Half of changes are under | 9 in 10 under | 99 in 100 under |",
            "| --- | --- | --- | --- |"]
    for title, matched in (("As sent", False), ("With one fixed step", True)):
        every = changes(by_round, names, matched)
        out.append(f"| {title} | " + (" | ".join(f"{part(every, q):.1f} dB" for q in (.5, .9, .99)) if every else
                                      "needs two rounds | |") + " |")

    out += ["", "| Match to | The loudest comes down | Stations left quieter than it | The furthest of those |",
            "| --- | --- | --- | --- |"]
    for target in (quietest,) + TARGETS:
        down, under, short = matching(found, target)
        out.append(f"| {target:.1f} LUFS | {down:.1f} dB | {under} | {f'{short:.1f} dB' if under else 'none'} |")
    return "\n".join(out)


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.loudness", description="How loud each station runs.")
    parser.add_argument("what", choices=("sample", "table"))
    parser.add_argument("results", type=Path, help="the file the samples are kept in (numbers only, no sound)")
    parser.add_argument("--only", nargs="+", metavar="NAME", help="these stations alone")
    parser.add_argument("--seconds", type=float, default=SECONDS, help="of sound in one sample (default %(default)s)")
    args = parser.parse_args(argv)
    if args.what == "table":
        print(table(read(args.results)))
        return 0
    stations = [st for st in STATIONS if not args.only or st.name in args.only]
    unknown = set(args.only or ()) - {st.name for st in stations}
    if unknown:
        parser.error("not in the lineup: " + ", ".join(sorted(unknown)))
    return 1 if sample(args.results, stations, args.seconds) else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
