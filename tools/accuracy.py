"""How right "now playing" is over time: the score sheet behind the `accuracy` issue (#273).

    python3 -m tools.accuracy due                              # the stations to listen to in this part of the day
    python3 -m tools.accuracy score round.jsonl --out s.jsonl  # what a watch of grade_now_playing came to
    python3 -m tools.accuracy add s.jsonl                      # put scores (this, or sound_check's) in the log
    python3 -m tools.accuracy sheet                            # the table, from the log

`.github/workflows/accuracy.yml` runs these eight times a day. Each station whose stream has titles is listened
to once a day, three hours later than the day before, so that mornings, nights and weekends all come round while
the station has one listener more for 40 minutes a day.

The log is the branch `accuracy-log`, a file a month, one line a song: the station, when, the show, how long it
was heard and for how much of that a page was right, and each step's lateness. No titles are kept.

Standard library only.
"""
import argparse
import json
import re
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from statistics import median
from typing import Dict, Iterable, List, Optional
from zoneinfo import ZoneInfo

from onair.stations import STATIONS, Station
from tools import grade_now_playing as grader

ROOT = Path(__file__).resolve().parent.parent
BRANCH = "accuracy-log"
SLOTS = 8                       # parts of a day
WEEK, MONTH = 7 * 86400, 30 * 86400
ENOUGH = 20                     # songs, on both sides, before a station can be said to have fallen
SHOW_ENOUGH = 5                 # songs before a show is named
PARTS = (("night", 0, 6), ("morning", 6, 12), ("afternoon", 12, 18), ("evening", 18, 24))
FALLS = re.compile(r"<!-- fallen: (.*?) -->")


# ---- whose turn ------------------------------------------------------------------
def titled(st: Station) -> bool:
    """Does the station's stream name its songs, so that listening can tell?"""
    return st.trait("stream_text") == "song"


def due(at: float, stations: Iterable[Station] = STATIONS) -> List[Station]:
    slot, day = int(at % 86400 // (86400 / SLOTS)), int(at // 86400)
    return [st for i, st in enumerate(s for s in stations if titled(s)) if (i + day) % SLOTS == slot]


# ---- scores ----------------------------------------------------------------------
def programmes(st: Station, events: List[dict]) -> List[dict]:
    """For a station that names no songs: did the card name the show its schedule has on? Both come from the
    station, so this finds a card that is stuck or late, not a schedule that is wrong."""
    cards = grader.Cards([e for e in events if e["type"] == "card" and e["station"] == st.name and e["site"] == "public"])
    polls = [e["at"] for e in events if e["type"] == "poll" and e["site"] == "public"]
    if not cards.rows or not polls:
        return []
    seconds = right = 0
    for s in range(int(max(polls) - min(polls))):
        card = cards.at(min(polls) + s)
        if card and card.get("guide"):
            seconds += 1
            right += grader.words(card["guide"]) <= grader.words(grader.card_show(card))
    return [{"station": st.name, "kind": "programme", "at": round(min(polls)), "seconds": seconds, "right": right}] if seconds else []


def connected(rounds: List[List[dict]], name: str) -> int:
    """When the station's stream was first connected to."""
    return round(min(e["at"] for events in rounds for e in events if e["type"] == "connect" and e["station"] == name))


def scores(rounds: List[List[dict]], stations: Iterable[Station] = STATIONS) -> List[dict]:
    stations = list(stations)
    lines = []
    for name, one in grader.measure(rounds, stations, "public").items():
        lines += [{"station": name, "kind": "song", **play} for play in one["stream"].get("plays", [])]
        left = one["stream"].get("standing", 0) - sum(play.get("standing", 0) for play in one["stream"].get("plays", []))
        if left >= 1:       # titles that nobody saw begin
            lines.append({"station": name, "kind": "standing", "at": connected(rounds, name), "standing": round(left)})
        doubted = one["stream"].get("doubted", 0)
        if doubted >= 1:    # titles nobody saw begin, where the stream goes back to old lines
            lines.append({"station": name, "kind": "doubted", "at": connected(rounds, name), "doubted": round(doubted),
                          "scored": bool(one["stream"].get("seconds"))})
        if one["ahead"]:
            begun = min(e["at"] for events in rounds for e in events if e["type"] == "ahead" and e["station"] == name)
            lines.append({"station": name, "kind": "ahead", "at": round(begun), "seconds": median(one["ahead"])})
    for st in stations:
        if st.feed == "cadence" and st.trait("timing") == "none":
            lines += [line for events in rounds for line in programmes(st, events)]
    return lines


# ---- the log ---------------------------------------------------------------------
def git(*args: str, cwd: Path = ROOT) -> str:
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True, timeout=120).stdout


def fetched() -> bool:
    """Bring the log here. False while there is none yet."""
    if not git("ls-remote", "--heads", "origin", BRANCH).strip():
        return False
    git("fetch", "--quiet", "origin", f"+refs/heads/{BRANCH}:refs/remotes/origin/{BRANCH}")
    return True


def month_of(line: dict) -> str:
    return datetime.fromtimestamp(line["at"], timezone.utc).strftime("%Y-%m")


def put_in(folder: Path, lines: List[dict]) -> bool:
    """Add the lines the log does not have yet to its files. False when it has them all."""
    changed = False
    for month in sorted({month_of(line) for line in lines}):
        path = folder / "scores" / f"{month}.jsonl"
        had = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
        new = [json.dumps(line, ensure_ascii=False) for line in lines if month_of(line) == month]
        new = [line for line in dict.fromkeys(new) if line not in set(had)]
        if new:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("\n".join(had + new) + "\n", encoding="utf-8")
            changed = True
    return changed


def add(lines: List[dict], tries: int = 3) -> None:
    """Put the lines on the log's branch. It never touches the branch that is checked out here, nor `main`."""
    for left in reversed(range(tries)):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp) / "log"
            if fetched():
                git("worktree", "add", "--quiet", "--detach", str(folder), f"origin/{BRANCH}")
            else:
                git("worktree", "add", "--quiet", "--orphan", "-b", f"{BRANCH}-{time.time_ns()}", str(folder))
            try:
                if not put_in(folder, lines):
                    return
                git("add", "scores", cwd=folder)
                git("commit", "--quiet", "-m", "Accuracy scores", cwd=folder)
                try:
                    git("push", "--quiet", "origin", f"HEAD:refs/heads/{BRANCH}", cwd=folder)
                    return
                except subprocess.CalledProcessError:       # someone else added to it meanwhile
                    if not left:
                        raise
            finally:
                git("worktree", "remove", "--force", str(folder))


def read_lines(text: str) -> List[dict]:
    found = []
    for line in text.splitlines():
        try:
            one = json.loads(line)
            one["station"], one["kind"], one["at"] + 0
        except (ValueError, KeyError, TypeError):
            continue
        found.append(one)
    return found


def logged(now: float) -> List[dict]:
    if not fetched():
        return []
    lines: List[dict] = []
    for month in sorted({month_of({"at": now - back * 86400}) for back in range(0, 62, 10)}):
        try:
            lines += read_lines(git("show", f"origin/{BRANCH}:scores/{month}.jsonl"))
        except subprocess.CalledProcessError:
            pass                                    # no scores that month
    return lines


# ---- the sheet -------------------------------------------------------------------
def tell(lines: List[dict]) -> Optional[dict]:
    seconds = sum(line["seconds"] for line in lines)
    return {"songs": len(lines), "right": 100 * sum(line["right"] for line in lines) / seconds} if seconds else None


def share(lines: List[dict]) -> str:
    said = tell(lines)
    return f"{said['right']:.0f}% ({said['songs']})" if said else "-"


def middle(lines: List[dict], key: str) -> str:
    had = [line[key] for line in lines if key in line]
    return f"{median(had):+.0f} s" if had else "-"


def part_of_day(st: Station, at: float) -> str:
    hour = datetime.fromtimestamp(at, ZoneInfo(st.trait("time_zone"))).hour
    return next(name for name, begins, ends in PARTS if begins <= hour < ends)


def safe(text: str) -> str:
    """A show's name as plain words: it comes from outside, and must not reach anyone or draw anything."""
    plain = re.sub(r"[^\w\s.,'&!?:-]", " ", str(text))
    return " ".join(re.sub(r"(?i)\bwww\.", "www ", plain).split())[:60]       # GitHub makes a link of www.


def fallen(by_station: Dict[str, List[dict]], now: float) -> List[str]:
    """The stations whose last week is a letter or more below the weeks before it."""
    found = []
    for name, lines in by_station.items():
        week, before = tell([x for x in lines if x["at"] > now - WEEK]), tell([x for x in lines if x["at"] <= now - WEEK])
        if week and before and min(week["songs"], before["songs"]) >= ENOUGH:
            if grader.letter(week["right"]) > grader.letter(before["right"]):       # A comes before F
                found.append(name)
    return found


def sheet(lines: List[dict], now: float, stations: Iterable[Station] = STATIONS) -> str:
    stations = list(stations)
    lines = [line for line in lines if now - MONTH < line["at"] <= now + 3600]
    kinds = {kind: {st.name: [x for x in lines if x["station"] == st.name and x["kind"] == kind] for st in stations}
             for kind in ("song", "standing", "doubted", "sound", "untold", "programme", "ahead")}
    # Since 28 Dec 2026 the grader counts a title only while it can be believed. The log's lines from before that day
    # have the whole time a title was left standing in one number, and are left out.
    still = {st.name: [x for x in kinds["song"][st.name] if x["seconds"] > grader.believed_for(st) + 1] for st in stations}
    songs = {st.name: [x for x in kinds["song"][st.name] if x not in still[st.name]] for st in stations}
    recent = lambda some: [x for x in some if x["at"] > now - WEEK]
    out = [f"Written by `.github/workflows/accuracy.yml`, {datetime.fromtimestamp(now, timezone.utc):%d %b %Y %H:%M} UTC. "
           "How this is measured, and what it cannot say: `docs/now-playing-accuracy.md`.", "",
           "**Right** is the share of a song's time that a page showed it; the number of songs is in brackets. Times are "
           "the middle value, against the moment a new listener hears the song (minus: before).", "",
           "| Station | Grade | Right, 7 days | Right, 30 days | Title in the stream | Station's feed | Card | Starts behind live |",
           "| --- | --- | --- | --- | --- | --- | --- | --- |"]
    for st in stations:
        mine = songs[st.name]
        month = tell(mine)
        if month:
            week = recent(mine)
            grade = grader.letter(month["right"]) if month["songs"] >= grader.TOO_FEW else "too few"
            ahead = kinds["ahead"][st.name]
            out.append(f"| {st.name} | {grade} | {share(week)} | {share(mine)} | {middle(week, 'stream')} | "
                       f"{middle(week, 'source')} | {middle(week, 'card')} | "
                       + (f"{median(x['seconds'] for x in ahead):.0f} s |" if ahead else "- |"))
    unscored = []       # watches with no score, the connection perhaps on an old line (#536)
    for st in stations:
        days = [f"{datetime.fromtimestamp(x['at'], ZoneInfo(st.trait('time_zone'))):%d %b}"
                for x in sorted(kinds["doubted"][st.name], key=lambda x: x["at"]) if not x.get("scored")]
        if days:
            unscored.append(f"{st.name} on {', '.join(dict.fromkeys(days))}")
    if unscored:
        out += ["", "**No score** from these watches, since the one connection may have stood on an old line (every song it "
                    "named was one nobody saw begin, on a stream that goes back to old lines), 30 days: " + "; ".join(unscored) + "."]
    doubted = {st.name: sum(x.get("doubted", 0) for x in kinds["doubted"][st.name]) for st in stations}
    stood = {name: sum(x["seconds"] for x in still[name]) + sum(x.get("standing", 0) for x in songs[name] + kinds["standing"][name])
             for name in songs}
    if any(stood.values()):
        out += ["", "**Left out:** the time in which a title stood for longer than one is believed for, since nothing says what was on then, 30 days: "
                + ", ".join(f"{name} {seconds / 60:.0f} min" for name, seconds in stood.items() if seconds) + "."]
    if any(doubted.values()):
        out += ["", "**Also left out:** titles nobody saw begin, on a stream that goes back to old lines, 30 days: "
                + ", ".join(f"{name} {seconds / 60:.0f} min" for name, seconds in doubted.items() if seconds) + "."]
    out += ["", "**By the station's own time of day,** 30 days:", "",
            "| Station | " + " | ".join(name.capitalize() for name, *_ in PARTS) + " |", "| --- |" + " --- |" * len(PARTS)]
    for st in stations:
        if songs[st.name]:
            out.append(f"| {st.name} | " + " | ".join(
                share([x for x in songs[st.name] if part_of_day(st, x["at"]) == name]) for name, *_ in PARTS) + " |")
    shows = []
    for st in stations:
        for show in sorted({x.get("show") or "" for x in songs[st.name]} - {""}):
            said = tell([x for x in songs[st.name] if x.get("show") == show])
            if said and said["songs"] >= SHOW_ENOUGH and said["right"] < 65:
                shows.append((said["right"], f"| {st.name} | {safe(show)} | {said['right']:.0f}% ({said['songs']}) |"))
    if shows:
        out += ["", "**Shows whose songs are right less than 65% of the time,** 30 days, worst first:", "",
                "| Station | Show | Right |", "| --- | --- | --- |"] + [line for _, line in sorted(shows)[:15]]
    if any(kinds["sound"].values()) or any(kinds["untold"].values()):
        out += ["", "**Held against the sound itself** (`tools/sound_check.py`, run by hand), 30 days:", "",
                "| Station | Right where the song was found | Cannot tell |", "| --- | --- | --- |"]
        for st in stations:
            found, untold = kinds["sound"][st.name], sum(x.get("songs", 0) for x in kinds["untold"][st.name])
            if found or untold:
                out.append(f"| {st.name} | {share(found)} | {untold} |")
    for st in stations:
        named = tell(kinds["programme"][st.name])
        if named:
            out += ["", f"**{st.name}** plays programmes, not songs: its card named the show its schedule has on "
                        f"{named['right']:.0f}% of the time."]
    return "\n".join(out + ["", f"<!-- fallen: {', '.join(fallen(songs, now))} -->"]) + "\n"


def news(before: str, after: str) -> str:
    """What to say in a comment: the stations that have fallen since the sheet before. "" for nothing."""
    was, now = (set(filter(None, m.group(1).split(", "))) if m else set() for m in (FALLS.search(before), FALLS.search(after)))
    fresh = sorted(now - was)
    return ("A full grade or more below its usual over the last 7 days, with at least "
            f"{ENOUGH} songs on each side: {', '.join(fresh)}.\n") if fresh else ""


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.accuracy", description="The accuracy score sheet.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("due", help="the stations to listen to now, comma between")
    c = commands.add_parser("score", help="the scores of one or more watches")
    c.add_argument("files", nargs="+", type=Path)
    c.add_argument("--out", type=Path, required=True)
    a = commands.add_parser("add", help="put scores in the log (pushes to its branch)")
    a.add_argument("files", nargs="+", type=Path)
    s = commands.add_parser("sheet", help="print the table from the log")
    s.add_argument("--before", type=Path, help="the sheet before, to tell what is new")
    s.add_argument("--news", type=Path, help="where to write what is new, if anything")
    args = parser.parse_args(argv)
    if args.command == "due":
        print(",".join(st.name for st in due(time.time())))
    elif args.command == "score":
        lines = scores([grader.read(path) for path in args.files])
        args.out.write_text("".join(json.dumps(line, ensure_ascii=False) + "\n" for line in lines), encoding="utf-8")
        print(f"{len(lines)} lines written to {args.out}")
    elif args.command == "add":
        add([line for path in args.files for line in read_lines(path.read_text(encoding="utf-8"))])
    else:
        now = time.time()
        said = sheet(logged(now), now)
        print(said, end="")
        if args.news:
            args.news.write_text(news(args.before.read_text(encoding="utf-8") if args.before else "", said), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
