"""Is the song on the card the one in the sound? For stations whose streams have no titles (#273).

    python3 -m tools.sound_check --minutes 15 --stations "WWOZ,KXLU" --out sound.jsonl

Listens to each named station as a listener would while it watches the public site's cards. Then, for each song
a card named, it fetches the 30 seconds that Apple's public catalogue offers as a preview and looks for them in
what was heard. Where they are found, the sound itself says which song was on, and the card is held against that.

**What it says.** A preview that is found tells for the seconds it covers: "right" when a page showed that song
then, and wrong when it showed something else. One that is not found tells nothing (another recording, another
cut, a song talked over, or one that was not on), so it is counted as "cannot tell" and never as right or wrong.
It cannot find a song that no card ever named, so the scores are kind to a station that names the wrong song.

Miles, 24 Dec 2026: on this Mac only. The sound stays in memory, is never written down and never sent anywhere.
Needs `ffmpeg` and `fpcalc` (`brew install ffmpeg chromaprint`), which are run as programs. Standard library only.
"""
import argparse
import json
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from onair import nowplaying
from onair.stations import Station
from tools import grade_now_playing as grader

RATE = 11025                # what chromaprint works at
STEP = 1365 / RATE          # seconds from one number of a fingerprint to the next
OVERLAP = 160               # numbers (20 s) that must lie over each other
FOUND = 0.36                # share of bits that differ. 40 unrelated pairs were never below 0.41 (24 Dec 2026)
AFTER = 120                 # seconds the cards are watched on, for a song that is named late
STALLED = 5                 # a connection that stood still for longer has lost its clock
PREVIEW_WAIT = 3            # seconds between two searches: Apple allows about 20 a minute
AT_ONCE = 5
PAGE_VIEWS = range(0, grader.PAGE_SECONDS, 3)


def fingerprint(audio: bytes) -> List[int]:
    """Chromaprint's numbers for a piece of audio of any kind, one every STEP seconds. Through pipes only."""
    sound = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(RATE), "-f", "s16le", "pipe:1"],
                           input=audio, capture_output=True, timeout=120).stdout
    said = subprocess.run(["fpcalc", "-format", "s16le", "-rate", str(RATE), "-channels", "1", "-raw", "-json",
                           "-length", "0", "-"], input=sound, capture_output=True, timeout=120).stdout
    try:
        return json.loads(said)["fingerprint"]
    except (ValueError, KeyError):
        return []


def find(sound: List[int], preview: List[int]) -> Optional[Tuple[float, int]]:
    """Where in `sound` the preview fits best: the share of bits that differ, and the place of its first
    number, which is negative when it began before the listening did. None where too little lies over it."""
    best = None
    for place in range(OVERLAP - len(preview), len(sound) - OVERLAP + 1):
        low, high = max(0, place), min(len(sound), place + len(preview))
        if high - low < OVERLAP:
            continue
        differ = sum((a ^ b).bit_count() for a, b in zip(sound[low:high], preview[low - place:high - place]))
        error = differ / (32 * (high - low))
        if best is None or error < best[0]:
            best = (error, place)
    return best


def preview_of(artist: str, title: str) -> bytes:
    """The catalogue's 30 seconds of this song, or nothing."""
    query = urllib.parse.urlencode({"term": f"{artist} {title}", "entity": "song", "limit": 5})
    match = nowplaying._itunes_match(nowplaying.http_json("https://itunes.apple.com/search?" + query), artist, title)
    url = str((match or {}).get("previewUrl") or "")
    if not url.startswith("https://") or not (urllib.parse.urlsplit(url).hostname or "").endswith(".apple.com"):
        return b""
    request = urllib.request.Request(url, headers={"User-Agent": nowplaying.USER_AGENT})
    with urllib.request.urlopen(request, timeout=15, context=nowplaying._TLS) as answer:
        return answer.read(4_000_000)


def named_songs(rows: List[dict]) -> List[dict]:
    """The songs the cards named, each once."""
    found: List[dict] = []
    for row in rows:
        if grader.card_kind(row) == "song" and row.get("artist") and not any(grader.same(row, one) for one in found):
            found.append({"title": row["title"], "artist": row["artist"]})
    return found


def judge(cards: grader.Cards, song: dict, begins: float, ends: float) -> dict:
    """The seconds in which this song was surely heard, and how many of them a page showed it."""
    looks = [cards.at(begins + s - back) for s in range(int(ends - begins)) for back in PAGE_VIEWS]
    seen = [card for card in looks if card]             # before the first poll there is no card to be wrong
    whole = int(ends - begins) if seen else 0
    return {"at": round(begins), "show": grader.card_show(cards.at(begins)), "seconds": whole,
            "right": round(sum(grader.same(card, song) for card in seen) * whole / max(1, len(seen)))}


def check(st: Station, stretches: List[dict], rows: List[dict], fetch=preview_of, prints=fingerprint,
          sleep=time.sleep) -> List[dict]:
    """One line for each song that was found in the sound, and one that counts those nothing can be said of."""
    cards, out, untold = grader.Cards(rows), [], 0
    heard = [(one["from"], prints(bytes(one["audio"]))) for one in stretches if one.get("waited", 0) <= STALLED]
    for song in named_songs(cards.rows):
        try:
            preview = prints(fetch(song["artist"], song["title"]))
        except Exception:                       # no answer, or not one that can be read
            preview = []
        sleep(PREVIEW_WAIT)
        places = [(begun, len(sound), find(sound, preview)) for begun, sound in heard if preview]
        places = [(begun, size, at) for begun, size, at in places if at and at[0] <= FOUND]
        if not places:
            untold += 1
            continue
        begun, size, (error, place) = min(places, key=lambda one: one[2][0])
        first, last = max(0, place), min(size, place + len(preview))
        out.append({"station": st.name, "kind": "sound", "error": round(error, 3),
                    **judge(cards, song, begun + first * STEP, begun + last * STEP)})
    if untold:
        out.append({"station": st.name, "kind": "untold", "at": round(cards.times[0]), "songs": untold})
    return out


def listen(stations: List[Station], minutes: float, clock=time.time) -> Tuple[Dict[str, List[dict]], List[dict]]:
    """The sound of each station, by connection, and the public site's cards."""
    until = clock() + minutes * 60
    heard: Dict[str, List[dict]] = {st.name: [] for st in stations}
    events: List[dict] = []

    def note(event: dict) -> None:
        events.append(event)
        if event["type"] == "connect":
            heard[event["station"]].append({"from": event["at"], "audio": bytearray()})
        elif event["type"] == "end":
            heard[event["station"]][-1]["waited"] = event["waited"]

    threads = [threading.Thread(target=grader.poll, daemon=True,
                                args=(until + AFTER, events.append, {"public": grader.SITES["public"]}))]
    for st in stations:
        keep = (lambda piece, name=st.name: heard[name][-1]["audio"].extend(piece))
        threads.append(threading.Thread(target=grader.listen, args=(st, until, note), kwargs={"keep": keep}, daemon=True))
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(max(0.0, until + AFTER - clock()) + 30)
    return heard, [e for e in events if e["type"] == "card"]


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.sound_check", description="Hold the cards against the sound.")
    parser.add_argument("--stations", default="WWOZ,WXYC,KXLU,KALX,104.5", help="how their names start, comma between")
    parser.add_argument("--minutes", type=float, default=15)
    parser.add_argument("--out", type=Path, help="a new file for the scores, for tools.accuracy")
    args = parser.parse_args(argv)
    missing = [tool for tool in ("ffmpeg", "fpcalc") if not shutil.which(tool)]
    if missing:
        parser.error(f"needs {' and '.join(missing)}: brew install ffmpeg chromaprint")
    try:
        stations = grader.chosen(args.stations)
    except ValueError as e:
        parser.error(str(e))
    if len(stations) > AT_ONCE or any(nowplaying.waits_for_advert(st) for st in stations):
        parser.error(f"{AT_ONCE} streams at once at most, and none that opens with an advert")
    if args.out and args.out.exists():
        parser.error(f"{args.out} is already there: give each run its own file")
    print(f"Listening to {len(stations)} for {args.minutes:g} minutes, then about {AFTER // 60} more for late cards.", flush=True)
    heard, cards = listen(stations, args.minutes)
    lines = []
    for st in stations:
        rows = [row for row in cards if row["station"] == st.name]
        mine = check(st, heard[st.name], rows) if rows else []
        lines += mine
        told = [line for line in mine if line["kind"] == "sound"]
        seconds, right = sum(line["seconds"] for line in told), sum(line["right"] for line in told)
        untold = sum(line["songs"] for line in mine if line["kind"] == "untold")
        print(f"{st.name:<16} {len(told)} found in the sound, card right {grader.percent(right, seconds)} of {seconds} s; "
              f"cannot tell: {untold}", flush=True)
    if args.out:
        args.out.write_text("".join(json.dumps(line) + "\n" for line in lines), encoding="utf-8")
        print(f"written to {args.out}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
