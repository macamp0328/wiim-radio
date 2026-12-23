"""How right is "now playing"? Listen to stations and compare what On Air says with what is in the audio (#273).

    python3 -m tools.grade_now_playing watch --minutes 40 --stations "KUTX,KEXP" --out /tmp/round1.jsonl
    python3 -m tools.grade_now_playing report /tmp/round1.jsonl /tmp/round2.jsonl

`watch` keeps one connection to each named stream, as a listener would, and asks the public site and the
Mac what is on every 10 seconds. It writes down only words and times: the audio is counted frame by frame
and dropped. `report` turns one or more of those files into a table and a grade per station.

**What counts as the truth.** Only the titles inside a stream. A title's place in the audio gives the moment a
listener who connected with this tool hears it: the connection's start plus the seconds of audio before it
(plus any time the stream stood still). That is not the moment it arrived, since a server sends the first
seconds in one burst. Nothing here checks the stream's own titles against the sound, and a stream with no
titles cannot be graded: the report says so and gives only what the card did.

Gentle on purpose: few streams at once, none played or recorded, and a stream that opens with an advert for
On Air (WNXP) gets one connection in half an hour, with no second try.

Standard library only.
"""
import argparse
import html
import http.client
import json
import re
import sys
import tempfile
import threading
import time
import urllib.request
from bisect import bisect_right
from pathlib import Path
from statistics import median
from typing import Callable, Dict, List, Optional, Tuple

from onair import nowplaying
from onair.stations import STATIONS, Station
from tools import try_station

SITES = {"public": "https://impressivelyadequate.com/api/now", "mac": "http://onair.local/api/now"}
POLL_SECONDS = 10           # how often each site is asked. A page asks every 30 s
PAGE_SECONDS = 30           # web/src/api/store.ts REFRESH_MS
AT_ONCE = 6                 # streams at once, at most
RECONNECTS = 5              # per station in a run
BROKEN = (OSError, http.client.HTTPException)    # a connection or an answer cut off
EARLIEST = 240              # how long before a song is heard its card is looked for
LATEST = 180                # and how long after it has ended
TOO_FEW = 5                 # songs below which there is no grade
GRADES = ((90, "A"), (80, "B"), (65, "C"), (50, "D"), (0, "F"))     # by share of song time shown right
ADVERT_GAP = nowplaying.ADVERT_EVERY
TICKER = 360                # seconds a song may be spoken over by a station's line and still be the same song


# ---- the stream ------------------------------------------------------------------
class Demux:
    """Takes the text a server lays into its stream back out of the audio. `feed` gives, in order,
    ("audio", bytes) and ("text", str) for what has arrived."""

    def __init__(self, step: int):
        self.step, self.left, self.held = step, step, b""

    def feed(self, data: bytes) -> List[Tuple[str, object]]:
        if not self.step:
            return [("audio", data)]
        self.held += data
        out: List[Tuple[str, object]] = []
        while self.held:
            if self.left:
                piece, self.held = self.held[:self.left], self.held[self.left:]
                self.left -= len(piece)
                out.append(("audio", piece))
                continue
            size = self.held[0] * 16
            if len(self.held) < 1 + size:
                break
            text = self.held[1:1 + size].decode("utf-8", "replace")
            self.held, self.left = self.held[1 + size:], self.step
            if size:
                out.append(("text", text))
        return out


class FrameClock:
    """The seconds of audio that have gone by, counted from MP3 or AAC frame headers. Keeps no audio."""

    def __init__(self, kind: str):
        self.frame = try_station._mp3_frame if kind == "mp3" else try_station._adts_frame
        self.seconds, self.held = 0.0, b""

    def feed(self, data: bytes) -> float:
        self.held += data
        at = 0
        while at + 7 <= len(self.held):
            found = self.frame(self.held, at)
            if found and at + found[0] + 7 > len(self.held):
                break                           # wait for the header of the frame after it
            if not found or not self.frame(self.held, at + found[0]):
                after = self.held.find(b"\xff", at + 1)
                at = after if after >= 0 else len(self.held)
                continue
            self.seconds += found[1] / found[2]
            at += found[0]
        self.held = self.held[at:]
        return self.seconds


class Player:
    """When a listener on this connection reaches a place in the audio. It plays from the first byte
    at the speed of the sound, and waits whenever the audio has not come yet."""

    def __init__(self, started: float):
        self.started, self.waited = started, 0.0

    def arrived(self, seconds: float, at: float) -> None:
        """`seconds` of audio had come by `at`: had the player caught up, it stood still until now."""
        self.waited = max(self.waited, at - (self.started + seconds))

    def heard(self, seconds: float) -> float:
        return self.started + seconds + self.waited


def title_of(text: str) -> str:
    start = text.find("StreamTitle='")
    stop = text.find("';", start + 13)
    return html.unescape(text[start + 13:stop].strip()) if start >= 0 and stop >= 0 else ""


def listen(st: Station, until: float, note: Callable[[dict], None], web=None, clock=time.time,
           sleep=time.sleep) -> None:
    """Stay connected to one station until `until`, writing down each title with the time it is heard."""
    web = web or try_station.Web()
    advert = nowplaying.waits_for_advert(st)
    for _ in range(1 if advert else RECONNECTS + 1):
        if clock() >= until:
            return
        try:
            opened = web.open(st.page_url, {"User-Agent": nowplaying.USER_AGENT, "Icy-MetaData": "1"},
                              until - clock())
        except BROKEN as e:
            note({"type": "drop", "station": st.name, "at": clock(), "why": type(e).__name__})
            sleep(20)
            continue
        player = None
        try:
            if opened.status != 200:
                raise OSError(f"answered {opened.status}")
            demux = Demux(int(opened.headers.get("icy-metaint") or 0))
            sound = FrameClock("mp3" if "mpeg" in (opened.headers.get("content-type") or "") else "aac")
            said = None
            while clock() < until:
                data = opened.read(8192)
                if not data:
                    break
                now = clock()
                if player is None:
                    player = Player(now)
                    note({"type": "connect", "station": st.name, "at": now, "text": bool(demux.step)})
                for kind, value in demux.feed(data):
                    if kind == "audio":
                        sound.feed(value)
                        player.arrived(sound.seconds, now)
                        continue
                    title = title_of(value)
                    if title != said:
                        said = title
                        note({"type": "title", "station": st.name, "at": player.heard(sound.seconds),
                              "came": now, "text": title, "advert": "adw_ad='true'" in value})
        except BROKEN as e:
            note({"type": "drop", "station": st.name, "at": clock(), "why": type(e).__name__})
        finally:
            opened.close()
            if player:      # what the listener has heard by now, not what has been sent
                note({"type": "end", "station": st.name, "at": clock()})
        sleep(5)


# ---- what On Air says ------------------------------------------------------------
CARD = ("title", "artist", "kind", "note", "show", "started", "stale")


def get_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": nowplaying.USER_AGENT})
    with urllib.request.urlopen(request, timeout=8) as answer:
        return json.load(answer)


def poll(until: float, note: Callable[[dict], None], sites: Dict[str, str], get=get_json, clock=time.time,
         sleep=time.sleep) -> None:
    """Ask each site what is on, and write down each card when it changes."""
    last: Dict[Tuple[str, str], dict] = {}
    while clock() < until:
        began = clock()
        for site, url in sites.items():
            try:
                answer = get(url)
                at = clock()
                for row in answer["stations"]:
                    card = {key: row.get(key) for key in CARD}
                    if last.get((site, row["name"])) != card:
                        last[(site, row["name"])] = card
                        note({"type": "card", "site": site, "station": row["name"], "at": at, **card})
                note({"type": "poll", "site": site, "at": at})
            except BROKEN + (ValueError, KeyError) as e:
                note({"type": "missed_poll", "site": site, "at": clock(), "why": type(e).__name__})
        sleep(max(0.0, POLL_SECONDS - (clock() - began)))


def advert_allowed(stamp: Path, now: float) -> bool:
    """One connection in half an hour to a stream that plays On Air an advert, across runs on this machine."""
    try:
        if now - float(stamp.read_text()) < ADVERT_GAP:
            return False
    except (OSError, ValueError):
        pass
    stamp.write_text(str(now))
    return True


def chosen(names: str) -> List[Station]:
    """The stations named by how their names start, comma between."""
    wanted = [n.strip().lower() for n in names.split(",") if n.strip()]
    found = []
    for name in wanted:
        match = [st for st in STATIONS if st.name.lower().startswith(name)]
        if not match:
            raise ValueError(f"no station starts with {name!r}")
        found += match[:1]
    return found


def watch(stations: List[Station], minutes: float, out: Path, sites: Dict[str, str]) -> int:
    lock = threading.Lock()
    until = time.time() + minutes * 60
    stamp = Path(tempfile.gettempdir()) / "onair-advert-connection"
    try:
        log = out.open("x", encoding="utf-8")   # one run a file: a second would cut off the first's connections
    except FileExistsError:
        print(f"{out} is already there: give each round its own file (report takes several)", file=sys.stderr)
        return 2
    with log:
        def note(event: dict) -> None:
            with lock:
                log.write(json.dumps(event) + "\n")
                log.flush()

        threads = [threading.Thread(target=poll, args=(until, note, sites), daemon=True)]
        for st in stations:
            if nowplaying.waits_for_advert(st) and not advert_allowed(stamp, time.time()):
                print(f"{st.name}: left out, it was connected to within the last half hour")
                continue
            threads.append(threading.Thread(target=listen, args=(st, until, note), daemon=True))
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(max(0.0, until - time.time()) + 30)
    print(f"written to {out}")
    return 0


# ---- the report ------------------------------------------------------------------
def words(text: Optional[str]) -> set:
    return set(nowplaying.words(re.sub("['\u2019`]", "", text or "")))  # streams drop or swap apostrophes


def stream_song(st: Station, text: str, shows: List[set]) -> Optional[dict]:
    """The song a stream's title names, or None for talk, a break, a show's name or nothing. A title
    that says "Song by Artist" is read so whatever the station's order, and The Current's is cut as
    On Air cuts it. A station naming itself or its web site ("Listen at kutx.org - https://...") is
    not a song."""
    if "http" in text or "www." in text.lower():
        return None
    if st.feed == "current":
        info = nowplaying.parse_current_stream(text)
    else:
        info = nowplaying.parse_icy(text, st.trait("stream_text_order"))
        parts = [p.strip() for p in text.split(" - ")]
        if st.trait("stream_text_order") == "title-artist" and len(parts) >= 4:
            # a title with the separator in it, then artist and album: count from the end (#320)
            info = {"title": " - ".join(parts[:-2]), "artist": parts[-2]}
        if not info.get("artist") and " by " in text:
            info = nowplaying.parse_title_by_artist(text)
    title, artist = info.get("title"), info.get("artist") or ""
    if not title or not (artist or (st.feed == "current" and "-" in title)):
        return None
    call = re.match(r"[KW][A-Z]{2,3}\b", st.name)
    for part in (words(title), words(artist)):
        if call and call.group().lower() in part:
            return None
        if len(part) > 1 and any(part <= show for show in shows):
            return None
    return {"title": title, "artist": artist}


def heard_as(st: Station, titles: List[dict], to: float, shows: List[set]) -> List[dict]:
    """A stretch's titles as what was on: {"from", "to", "song": a song or None}. Some streams take turns
    between the song and a line about the station, so a song that comes back within TICKER seconds
    never left."""
    found: List[dict] = []
    for i, title in enumerate(titles):
        end = titles[i + 1]["at"] if i + 1 < len(titles) else to
        song = None if title.get("advert") else stream_song(st, title["text"], shows)
        if song:
            for back in range(len(found) - 1, -1, -1):
                earlier = found[back]["song"]
                if earlier:
                    if ((words(earlier["title"]), words(earlier["artist"])) == (words(song["title"]), words(song["artist"]))
                            and title["at"] - found[back]["to"] <= TICKER):
                        del found[back + 1:]
                        found[back]["to"], song = end, None
                    break
            if not song:
                continue
        if found and not song and not found[-1]["song"]:
            found[-1]["to"] = end
        else:
            found.append({"from": title["at"], "to": end, "song": song})
    return found


def same(card: Optional[dict], song: dict) -> bool:
    """Is the card showing this song? By the words, either way round, since feeds spell differently."""
    if not card or not card.get("title") or card.get("kind") == nowplaying.PROGRAMME or card.get("note"):
        return False
    mine, by = words(card["title"]), words(card.get("artist"))
    for title, artist in ((song["title"], song["artist"]), (song["artist"], song["title"])):
        theirs = words(title)
        if mine and theirs and len(mine & theirs) >= 0.75 * min(len(mine), len(theirs)):
            if not by or not words(artist) or by & words(artist):
                return True
    return False


class Cards:
    """One site's card for one station over time."""

    def __init__(self, rows: List[dict]):
        self.rows = sorted(rows, key=lambda r: r["at"])
        self.times = [r["at"] for r in self.rows]

    def at(self, moment: float) -> Optional[dict]:
        i = bisect_right(self.times, moment) - 1
        return self.rows[i] if i >= 0 else None


def card_kind(card: Optional[dict]) -> str:
    if not card:
        return "unseen"
    if card.get("note"):
        return "nothing"
    if card.get("kind") == nowplaying.PROGRAMME:
        return "show"
    return "song" if card.get("title") else "nothing"


def stretches(events: List[dict], last: float = 0.0) -> List[dict]:
    """One station's connections: {"from", "to", "titles": [title events in order]}. A run that was
    stopped wrote no end: such a connection is taken to have lasted until `last`."""
    found: List[dict] = []
    open_one = None
    for e in events:
        if e["type"] == "connect":
            open_one = {"from": e["at"], "to": e["at"], "titles": []}
            found.append(open_one)
        elif open_one and e["type"] == "title":
            open_one["titles"].append(e)
        elif open_one and e["type"] == "end":
            open_one["to"], open_one = e["at"], None
    if open_one:
        open_one["to"] = max(open_one["to"], last)
    return found


def grade_stream(st: Station, streams: List[dict], cards: Cards) -> dict:
    """The card set against the titles heard. A stretch's first title began before it was connected,
    so it is never timed. A title heard after the watch ended is not counted."""
    shows = [words(r.get("show")) for r in cards.rows if r.get("show")]
    out = {"songs": 0, "missed": 0, "lags": [], "right": 0, "wrong_song": 0, "show": 0, "nothing": 0, "seconds": 0,
           "talk": {"song": 0, "show": 0, "nothing": 0}, "talk_seconds": 0, "texts": 0}
    for stretch in streams:
        titles = [t for t in stretch["titles"] if t["at"] < stretch["to"]]
        out["texts"] += sum(1 for t in titles if t["text"])
        first_song = True
        parts = heard_as(st, titles, stretch["to"], shows)
        for i, part in enumerate(parts):
            start, end, song = part["from"], part["to"], part["song"]
            # a second of listening, seen through a page that last asked 0 to PAGE_SECONDS ago
            seen = [cards.at(start + s - back) for s in range(int(end - start)) for back in range(0, PAGE_SECONDS, 3)]
            seen = [c for c in seen if c]
            if not seen:
                continue
            share = len(seen) / (PAGE_SECONDS // 3)
            if song is None:
                if i:       # before the first title nothing is known
                    out["talk_seconds"] += share
                    for c in seen:
                        out["talk"][card_kind(c)] += share / len(seen)
                continue
            out["seconds"] += share
            for c in seen:
                kind = card_kind(c)
                out["right" if same(c, song) else "wrong_song" if kind == "song" else kind] += share / len(seen)
            if first_song:
                first_song = False
                continue    # it may have begun before the connection
            if i + 1 >= len(parts) and end - start < 90:
                continue    # cut off by the end of the watch: too short to call it missed
            first = next((r for r in cards.rows if start - EARLIEST <= r["at"] <= end + LATEST and same(r, song)), None)
            if same(cards.at(start - EARLIEST), song) or (first and first is cards.rows[0]):
                continue    # already up: no telling when it came
            out["songs"] += 1
            if first:
                out["lags"].append(first["at"] - start)
            else:
                out["missed"] += 1
    return out


def card_only(cards: Cards, begun: float, ended: float) -> dict:
    """What the card did, for a station where nothing says what was heard."""
    out = {"song": 0, "show": 0, "nothing": 0, "unseen": 0, "songs": 0, "after_start": []}
    moment = begun
    while moment < ended:
        out[card_kind(cards.at(moment))] += 1
        moment += 1
    previous = None
    for i, row in enumerate(cards.rows):
        if card_kind(row) != "song":
            continue
        key = (row["title"], row.get("artist"))
        if key != previous:
            previous = key
            out["songs"] += 1
            if i and row.get("started"):
                out["after_start"].append(row["at"] - row["started"])
    return out


def letter(right: float) -> str:
    return next(name for floor, name in GRADES if right >= floor)


def percent(part: float, whole: float) -> str:
    return f"{100 * part / whole:.0f}%" if whole else "-"


def spread(lags: List[float]) -> str:
    """The middle value, and the range of the middle eight in ten."""
    if not lags:
        return "-"
    ordered = sorted(lags)
    low, high = ordered[int(0.1 * (len(ordered) - 1))], ordered[round(0.9 * (len(ordered) - 1))]
    return f"{median(ordered):+.0f} s ({low:+.0f} to {high:+.0f})"


def merge(rounds: List[dict]) -> dict:
    total: dict = {}
    for one in rounds:
        for key, value in one.items():
            if key not in total:
                total[key] = dict(value) if isinstance(value, dict) else list(value) if isinstance(value, list) else value
            elif isinstance(value, dict):
                total[key] = {k: total[key].get(k, 0) + v for k, v in value.items()}
            else:
                total[key] = total[key] + value
    return total


def read(path: Path) -> List[dict]:
    events = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            events.append(json.loads(line))
        except ValueError:
            pass                                # a run that was stopped mid-line
    return events


def measure(rounds: List[List[dict]], stations: List[Station], site: str) -> Dict[str, dict]:
    """Per station, what every round together says about one site."""
    out = {}
    for st in stations:
        graded, seen = [], []
        for events in rounds:
            mine = [e for e in events if e.get("station") == st.name]
            cards = Cards([e for e in mine if e["type"] == "card" and e.get("site") == site])
            polls = [e["at"] for e in events if e["type"] == "poll" and e.get("site") == site]
            if not cards.rows or not polls:
                continue
            seen.append(card_only(cards, min(polls), max(polls)))
            streams = stretches([e for e in mine if e["type"] in ("connect", "title", "end")],
                                 max(polls))
            if streams:
                graded.append(grade_stream(st, streams, cards))
        out[st.name] = {"stream": merge(graded), "card": merge(seen)}
    return out


def report(rounds: List[List[dict]], stations: List[Station], site: str) -> str:
    found = measure(rounds, stations, site)
    graded = ["| Station | Grade | Songs counted | Right on the page | Card changes, against the listener | "
              "Missed | Wrong song up | Show, break or nothing up | During talk and breaks: song / show / break or nothing |",
              "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    untold = ["| Station | Evidence in the stream | Song / show / break or nothing on the card | Songs on the card | "
              "Card shows a song, after the feed's start time |", "| --- | --- | --- | --- | --- |"]
    for st in stations:
        stream, card = found[st.name]["stream"], found[st.name]["card"]
        if stream.get("seconds"):
            own = st.feed == "icy"
            right = 100 * stream["right"] / stream["seconds"] if stream["seconds"] else 0
            grade = letter(right) if stream["songs"] >= TOO_FEW else "too few"
            talk, t = stream["talk"], stream["talk_seconds"]
            graded.append(
                f"| {st.name} | {grade}{' (timing only)' if own else ''} | {stream['songs']} | "
                f"{percent(stream['right'], stream['seconds'])} | {spread(stream['lags'])} | "
                f"{stream['missed']} | {percent(stream['wrong_song'], stream['seconds'])} | "
                f"{percent(stream['show'] + stream['nothing'], stream['seconds'])} | "
                + (f"{percent(talk['song'], t)} / {percent(talk['show'], t)} / {percent(talk['nothing'], t)} "
                   f"of {t / 60:.0f} min |" if t >= 60 else "under a minute |"))
        elif card:
            whole = card["song"] + card["show"] + card["nothing"]
            why = ("titles, but no song was heard" if stream.get("texts") else
                   "no titles" if stream else "not listened to")
            untold.append(f"| {st.name} | {why} | {percent(card['song'], whole)} / {percent(card['show'], whole)} / "
                          f"{percent(card['nothing'], whole)} | {card['songs']} | {spread(card['after_start'])} |")
    return "\n".join(["Graded against the titles in the stream:", ""] + graded
                     + ["", "Cannot be told this way (what the card did, nothing about what was heard):", ""] + untold)


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.grade_now_playing", description="Grade now playing.")
    commands = parser.add_subparsers(dest="command", required=True)
    w = commands.add_parser("watch", help="listen and write down what happens")
    w.add_argument("--stations", default="", help='how their names start, such as "KUTX,KEXP"; none: cards only')
    w.add_argument("--minutes", type=float, default=30)
    w.add_argument("--out", type=Path, required=True, help="a new .jsonl file")
    w.add_argument("--no-mac", action="store_true", help="ask the public site only")
    r = commands.add_parser("report", help="the table from one or more of those files")
    r.add_argument("files", nargs="+", type=Path)
    r.add_argument("--site", default="public", choices=sorted(SITES))
    args = parser.parse_args(argv)
    if args.command == "report":
        print(report([read(path) for path in args.files], STATIONS, args.site))
        return 0
    try:
        stations = chosen(args.stations)
    except ValueError as e:
        parser.error(str(e))
    if len(stations) > AT_ONCE:
        parser.error(f"{AT_ONCE} streams at once at most: each counts as a listener")
    sites = {name: url for name, url in SITES.items() if not (args.no_mac and name == "mac")}
    return watch(stations, args.minutes, args.out, sites)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
