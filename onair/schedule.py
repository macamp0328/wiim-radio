"""Programme schedules: what each station has on now and what is coming up.

Shaped like nowplaying.py. Each source is a pure `parse_*` function (unit tested in tests/) and a
thin `fetch_*` that does the network call. A reader returns a list of shows:

    {"start": 1797786000, "end": 1797804000, "title": "The Roadhouse", "host": "Greg Vandy"}

`start` and `end` are seconds since 1970, so the page can show them in the phone's own time zone.
`host` is there only when the source names one, and `about`, the station's own few words about the
programme (plain text, at most `ABOUT_MAX` characters), only when the source says something. It is
for the guide grid: `now_and_next`, which feeds the cards, leaves it out. `usual` marks a guess: the
station publishes nothing ahead, so this is what it had on at the same time last week. `open` marks
an end nobody gave. `always` marks a station that is one programme around the clock.

Every station publishes its schedule its own way (README, "Where the programme guide comes
from"). Which reader a station uses is its `guide` trait. Whether a schedule is read from a web
page, and how often it is read, are facts about the reader and live in `GUIDES` here.

A reader that scrapes a page returns [] for a page it does not recognise; it never raises on a
change of layout. `Guide` treats an empty answer as a failed read and keeps the last good one. The
one exception is a reader that publishes nothing ahead (`Reader.past_only`): when it reads shows and
every one of them is over, nobody is on air, and that is an answer.
"""
import html
import json
import re
import threading
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any, Callable, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from onair import guest, nowplaying, picking
from onair.stations import Station

Show = Dict[str, Any]
Slot = Dict[str, Any]          # one line of a weekly pattern: day (Monday is 0), start and end in minutes

BACK = 2 * 3600                # how far behind now a schedule is kept: the grid opens at the hour before now
AHEAD = 48 * 3600              # and how far ahead the page may ask: the end of tomorrow, wherever the phone is
GAP = 120                      # a gap this short between two shows is how the source writes "then"
GUIDE_SECONDS = 1800           # how often a schedule given day by day is read again
GUIDE_SLOW_SECONDS = 6 * 3600  # and one given as a weekly pattern, which hardly ever changes
RETRY_SECONDS = 300            # how soon a failed read is tried again
LOOK_SECONDS = 60              # how often the guide looks for a schedule that is due
PAGE_WAIT = 15                 # seconds allowed for a large page
ABOUT_MAX = 300                # a show's `about` is cut to this many characters

DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
MONTHS = ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")


# ---- times -------------------------------------------------------------------
def clock_minutes(text, end: bool = False) -> Optional[int]:
    """Minutes past midnight from "07:00", "07:00:00", "0700", "2400", "7:00 PM" or "12:30am".
    An end written one minute short ("23:59", "00:59") is rounded up to the hour it means."""
    text = str(text or "").strip().lower().replace(".", "")
    m = re.fullmatch(r"(\d{1,2}):(\d\d)(?::\d\d)?\s*([ap]m)?", text) or re.fullmatch(r"(\d\d)(\d\d)()", text)
    if not m:
        return None
    hours, minutes, half = int(m.group(1)), int(m.group(2)), m.group(3)
    if half:
        if not 1 <= hours <= 12:
            return None
        hours = hours % 12 + (12 if half == "pm" else 0)
    total = hours * 60 + minutes + (1 if end and minutes == 59 else 0)
    return total if minutes < 60 and 0 <= total <= 1440 else None


def span(now: float, wait: float = GUIDE_SECONDS) -> Tuple[float, float]:
    """The stretch of time a schedule is read for. It reaches past `AHEAD` by `wait`, the time
    until the schedule is read again, so the far end of the guide is not blank in between."""
    return now - BACK, now + AHEAD + wait


def local_days(zone: str, start: float, end: float) -> List[date]:
    """Every calendar day, in the station's zone, that the stretch touches."""
    tz = ZoneInfo(zone)
    day, last = datetime.fromtimestamp(start, tz).date(), datetime.fromtimestamp(end, tz).date()
    days = []
    while day <= last:
        days.append(day)
        day += timedelta(days=1)
    return days


def at(day: date, minutes: int, zone: str) -> int:
    """A station's clock time on one of its days, as seconds since 1970. 1440 is the next midnight."""
    tz = ZoneInfo(zone)
    when, skipped = datetime(day.year, day.month, day.day, tzinfo=tz) + timedelta(minutes=minutes), 0
    # On the night the clocks go forward an hour of clock times never happens. Every time in it
    # is the moment of the jump, so a show listed inside it gets no length and one that ends in
    # it ends at the jump.
    while datetime.fromtimestamp(when.timestamp(), tz).replace(tzinfo=None) != when.replace(tzinfo=None):
        when, skipped = when - timedelta(minutes=1), 60
    return round(when.timestamp()) + skipped


def weekly(slots: List[Slot], zone: str, start: float, end: float) -> List[Show]:
    """A weekly pattern as dated shows, for the stretch between `start` and `end`.
    An end at or before its start means the show runs past midnight. A slot may carry `from`
    and `to`, the first and last day (as "2026-12-21") it applies to."""
    shows: List[Show] = []
    for day in [local_days(zone, start, start)[0] - timedelta(days=1)] + local_days(zone, start, end):
        for slot in slots:
            if slot["day"] != day.weekday():
                continue
            if (slot.get("from") or "") > day.isoformat() or day.isoformat() > (slot.get("to") or "9"):
                continue                        # a slot that has not begun, or has ended, by that day
            first, last = slot["start"], slot["end"]
            if last <= first:
                last += 1440
            begin, finish = at(day, first, zone), at(day, last, zone)
            if finish > begin and finish > start and begin < end:
                shows.append(_show(begin, finish, slot.get("title"), slot.get("host"), about=slot.get("about")))
    return shows


class Week(list):
    """A reader's shows with the names of the station's hosts, all of the week's, for a reader that can tell them
    (`Guide.hosts`). The shows held reach two days ahead only."""

    def __init__(self, shows: List[Show], hosts: List[str]):
        super().__init__(shows)
        self.hosts = hosts


def about_text(markup) -> str:
    """A station's few words about a programme as plain text: no markup, one line, and cut short at
    the end of a sentence, or else of a word. Anything that is not words is ""."""
    if not isinstance(markup, str):
        return ""
    words = re.sub(r"(?is)<!--.*?(?:-->|$)|<(script|style)\b.*?(?:</\1\s*>|$)", " ", markup)
    # The page draws no em dashes, whatever a station writes.
    words = " ".join(_text(words).replace("\u2014", " \u2013 ").split())
    if not any(c.isalnum() for c in words):
        return ""
    if len(words) <= ABOUT_MAX:
        return words
    cut = words[:ABOUT_MAX]
    stop = max(cut.rfind(mark) for mark in (". ", "! ", "? "))
    if stop >= ABOUT_MAX // 2:
        return cut[:stop + 1]
    space = cut.rfind(" ")
    return cut[:space if space > 0 else -1].rstrip(" ,;:-\u2013") + "\u2026"


def _show(start, end, title, host=None, **extra) -> Show:
    show: Show = {"start": start, "end": end, "title": " ".join(nowplaying.visible(html.unescape(str(title or ""))).split())}
    host = " ".join(nowplaying.visible(html.unescape(str(host or ""))).split())
    if host:
        show["host"] = host
    show.update({k: v for k, v in extra.items() if v})
    return show


def tidy(shows: List[Show], now: float = 0) -> List[Show]:
    """One station's shows in order, as the grid wants them.

    Where two overlap, the one that starts later wins and the earlier is cut short. A gap of a
    minute or two is closed. A show with no end runs to the next one; the last such is marked
    `open` and gets an hour past the last time it was listed, or past `now` if it is still on.
    Neighbours that are the same show become one, as does the same show listed twice over the
    same hours. A show with no length is dropped. A host already named in the title is not
    repeated."""
    out: List[Show] = []
    reaches = 0
    usable = (dict(s) for s in shows if s.get("title") and s.get("start") and (s.get("end") is None or s["end"] > s["start"]))
    for show in sorted(usable, key=lambda s: s["start"]):
        if show.get("host") and show["host"].lower() in show["title"].lower():
            del show["host"]
        joined = False
        while out and not joined:
            before = out[-1]
            touching = before.get("end") is None or show["start"] - before["end"] <= GAP
            if touching and _same(before, show):
                ends = [e for e in (before.get("end"), show.get("end")) if e is not None and e > show["start"]]
                before["end"] = max(ends) if ends else None
                joined = True
                break
            if touching:
                before["end"] = show["start"]
            if before["end"] > before["start"]:
                break
            out.pop()                           # two with one start: the later listed replaces it
        if not joined:
            out.append(show)
        reaches = show["start"]
    if out and out[-1].get("end") is None:
        out[-1].update(end=int(max(reaches, now)) + 3600, open=True)
    return [s for s in out if s["end"] > s["start"]]


def _same(a: Show, b: Show) -> bool:
    keys = ("title", "host", "usual", "always")
    return all(a.get(k) == b.get(k) for k in keys)


def label(show: Optional[Show]) -> str:
    """ "The Roadhouse with Greg Vandy": a show in a few words, for a card."""
    if not show:
        return ""
    return show["title"] + (f" with {show['host']}" if show.get("host") else "")


def _text(markup: str) -> str:
    """The words of a piece of a web page."""
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", markup or ""))).strip()


# A station's answer is whatever its site sends that day. These three take a piece of one and
# give back something safe to read, so a parser skips what it does not recognise and never raises.
def _dict(thing) -> dict:
    return thing if isinstance(thing, dict) else {}


def _list(thing) -> list:
    return thing if isinstance(thing, list) else []


def _words(thing) -> str:
    return thing.strip() if isinstance(thing, str) else ""


# ---- NPR station sites: Composer (KUTX) and Cadence (WYEP, WBGO, WUNC) -------------
def parse_composer_day(data: dict, zone: str) -> List[Show]:
    """One day of a Composer station. Its `start_utc` is not UTC, so the local clock times are read."""
    shows = []
    for event in map(_dict, _list(_dict(data).get("onToday"))):
        try:
            day = date.fromisoformat(str(event.get("date")))
        except ValueError:
            continue
        first, last = clock_minutes(event.get("start_time")), clock_minutes(event.get("end_time"), end=True)
        programme = _dict(event.get("program"))
        name = _words(programme.get("name"))
        if first is None or last is None or not name:
            continue
        if last <= first:
            last += 1440
        hosts = [_words(h) or _words(_dict(h).get("name")) for h in _list(programme.get("hosts"))]
        shows.append(_show(at(day, first, zone), at(day, last, zone), name, ", ".join(filter(None, hosts)),
                           about=about_text(programme.get("program_desc"))))
    return shows


def fetch_composer(st: Station, now: float) -> List[Show]:
    zone, shows = st.trait("feed_zone"), []
    for day in local_days(zone, *span(now)):
        shows += parse_composer_day(nowplaying.http_json(
            f"https://api.composer.nprstations.org/v1/widget/{st.feed_arg}/day?date={day.isoformat()}&format=json",
            PAGE_WAIT), zone)
    return shows


def parse_cadence_day(data: dict) -> List[Show]:
    shows = []
    for item in map(_dict, _list(_dict(data).get("episodes"))):
        episode = _dict(item.get("episode"))
        start = nowplaying.to_epoch(_words(_dict(episode.get("start")).get("utc")))
        end = nowplaying.to_epoch(_words(_dict(episode.get("end")).get("utc")))
        if start and end and _words(episode.get("programName")):
            name = _words(episode["programName"])
            shows.append(_show(round(start), round(end), name, nowplaying.cadence_hosts(item.get("hosts"), name),
                               about=about_text(item.get("programDescription"))))
    return shows


def fetch_cadence(st: Station, now: float) -> List[Show]:
    shows: List[Show] = []
    for day in local_days(st.trait("feed_zone") or "America/New_York", *span(now)):
        shows += parse_cadence_day(nowplaying.http_json(
            f"https://cadence.nprstations.org/api/cadence/widget/{st.feed_arg}/day?date={day.isoformat()}", PAGE_WAIT))
    return shows


def _say(slot: Slot, about: Optional[str]) -> None:
    """Give a slot its programme's description, where there is one."""
    if about:
        slot["about"] = about


# ---- Descriptions that are a request of their own ------------------------------------
# What a few stations say about their programmes is in a second list, not in the schedule. It hardly
# ever changes, so it is asked for once a day at most: station slot -> (the day, name -> about).
_REMEMBERED = threading.Lock()     # held while anything a reader remembers between reads is changed
_ABOUT: Dict[int, Tuple[str, Dict[str, str]]] = {}


def _key(title) -> str:
    """A programme's name as two lists of one station would both write it."""
    return " ".join(html.unescape(str(title or "")).split()).lower()


def _day(st: Station, when: float) -> str:
    return local_days(st.trait("feed_zone") or "America/New_York", when, when)[0].isoformat()


def programme_notes(st: Station, now: float, ask: Callable[[], Dict[str, str]]) -> Dict[str, str]:
    """A station's descriptions by programme name, from `ask` the first time each day. A list that
    cannot be read keeps yesterday's and is not asked for again before tomorrow: the schedule is
    worth having without it."""
    today = _day(st, now)
    with _REMEMBERED:
        day, notes = _ABOUT.get(st.slot, ("", {}))
    if day != today:
        try:
            notes = ask() or notes
        except Exception:
            pass
        with _REMEMBERED:
            _ABOUT[st.slot] = (today, notes)
    return notes


def recall_about(st: Station, shows: List[Show], good: Optional[float] = None) -> None:
    """Take the descriptions back out of a schedule held from before, so that a reader started
    afresh (the hosted site's) does not ask again for what was read today."""
    notes = {_key(s.get("title")): s["about"] for s in shows if s.get("about")}
    if not notes or not good:
        return
    day = _day(st, good)
    with _REMEMBERED:
        if _ABOUT.get(st.slot, ("", {}))[0] < day:
            _ABOUT[st.slot] = (day, notes)


# ---- Stations that publish a weekly pattern ----------------------------------------
def _kexp_tags(tags) -> str:
    """ "Rock,Eclectic" as "Rock \u00b7 Eclectic". The station's own name as a tag says nothing."""
    return about_text(" \u00b7 ".join(t.strip() for t in _words(tags).split(",") if t.strip() not in ("", "KEXP")))


def parse_kexp_programs(data: dict) -> Dict[str, str]:
    """What KEXP says about each programme, by name. Where its description is only the list of tags
    again, or the station's name, the tags stand for it."""
    notes: Dict[str, str] = {}
    for row in map(_dict, _list(_dict(data).get("results"))):
        said = about_text(row.get("description"))
        if said == "KEXP" or said == _words(row.get("tags")):
            said = ""
        said = said or _kexp_tags(row.get("tags"))
        if said and _words(row.get("name")):
            notes[_key(row["name"])] = said
    return notes


def parse_kexp_slots(data: dict) -> List[Slot]:
    """KEXP's time slots: weekday 1 is Monday, times are Seattle's. A slot that is about to end,
    or has not begun, says which days it applies to, and `weekly` keeps it to those."""
    slots = []
    for row in map(_dict, _list(_dict(data).get("results"))):
        first, last = clock_minutes(row.get("start_time")), clock_minutes(row.get("end_time"), end=True)
        weekday = row.get("weekday")
        if first is None or last is None or isinstance(weekday, bool) or not isinstance(weekday, int) or not 1 <= weekday <= 7:
            continue
        if _words(row.get("program_name")):
            slot = {"day": weekday - 1, "start": first, "end": last, "title": _words(row["program_name"]),
                    "host": ", ".join(filter(None, map(_words, _list(row.get("host_names")))))}
            _say(slot, _kexp_tags(row.get("program_tags")))
            for key, field in (("from", "start_date"), ("to", "end_date")):
                if isinstance(row.get(field), str) and row[field]:
                    slot[key] = row[field][:10]
            slots.append(slot)
    return slots


def _noted(st: Station, now: float, slots: List[Slot], ask: Callable[[], Dict[str, str]]) -> List[Slot]:
    """The slots with the descriptions from the station's second list, where it has one for them."""
    if slots:
        notes = programme_notes(st, now, ask)
        for slot in slots:
            _say(slot, notes.get(_key(slot["title"])))
    return slots


def fetch_kexp(st: Station, now: float) -> List[Show]:
    slots = parse_kexp_slots(nowplaying.http_json("https://api.kexp.org/v2/timeslots/?limit=200", PAGE_WAIT))
    _noted(st, now, slots, lambda: parse_kexp_programs(
        nowplaying.http_json("https://api.kexp.org/v2/programs/?limit=200", PAGE_WAIT)))
    return weekly(slots, st.trait("feed_zone"), *span(now, GUIDE_SLOW_SECONDS))


def parse_wxpn_programs(rows) -> List[Slot]:
    """WXPN lists its programmes, each with the days and times it airs, in Philadelphia's time."""
    slots = []
    for row in map(_dict, _list(rows)):
        fields = _dict(row.get("acf"))
        title = _words(_dict(row.get("title")).get("rendered"))
        hosts = [_words(_dict(h).get("post_title")) for h in _list(fields.get("host"))]
        about = about_text(fields.get("header_paragraph")) or about_text(fields.get("description"))
        for airing in map(_dict, _list(fields.get("schedule"))):
            first, last = clock_minutes(airing.get("start")), clock_minutes(airing.get("end"), end=True)
            for name in _list(airing.get("day_of_the_week")):
                if title and first is not None and last is not None and str(name).lower() in DAYS:
                    slot = {"day": DAYS.index(str(name).lower()), "start": first, "end": last, "title": title,
                            "host": ", ".join(filter(None, hosts))}
                    _say(slot, about)
                    slots.append(slot)
    return slots


def fetch_wxpn(st: Station, now: float) -> List[Show]:
    rows = nowplaying.http_json("https://xpn.org/wp-json/wp/v2/program?per_page=100&_fields=title,acf", PAGE_WAIT)
    return weekly(parse_wxpn_programs(rows), st.trait("feed_zone"), *span(now, GUIDE_SLOW_SECONDS))


def parse_wncu(data: dict) -> Tuple[List[Slot], str]:
    """WNCU's week and the zone it is written in. Its day 0 is Sunday."""
    slots = []
    for show in map(_dict, _list(_dict(data).get("shows"))):
        if show.get("hidden") or not _words(show.get("title")):
            continue
        for slot in map(_dict, _list(show.get("slots"))):
            first, last = clock_minutes(slot.get("start")), clock_minutes(slot.get("end"), end=True)
            day = slot.get("day")
            if first is not None and last is not None and isinstance(day, int) and not isinstance(day, bool) and 0 <= day <= 6:
                slots.append({"day": (day - 1) % 7, "start": first, "end": last, "title": _words(show["title"])})
    return slots, _words(_dict(data).get("tz"))


def parse_wncu_shows(rows) -> Dict[str, str]:
    """What WNCU's page for each show says, by the show's name. The newest page of a name wins."""
    notes: Dict[str, str] = {}
    for row in map(_dict, _list(rows)):
        name = _key(_words(_dict(row.get("title")).get("rendered")))
        said = about_text(_dict(row.get("content")).get("rendered"))
        if name and said:
            notes.setdefault(name, said)
    return notes


def _zone_or_own(zone: str, st: Station) -> str:
    """The zone a source says its times are in, or the station's where it gives none that is known."""
    try:
        ZoneInfo(zone)
        return zone
    except Exception:                           # no zone given, or one this Mac does not know
        return st.trait("feed_zone") or "America/New_York"


def fetch_wncu(st: Station, now: float) -> List[Show]:
    slots, zone = parse_wncu(nowplaying.http_json("https://www.wncu.org/wp-json/onair/v1/schedule", PAGE_WAIT))
    _noted(st, now, slots, lambda: parse_wncu_shows(
        nowplaying.http_json("https://www.wncu.org/wp-json/wp/v2/onair?per_page=100&_fields=title,content", PAGE_WAIT)))
    return weekly(slots, _zone_or_own(zone, st), *span(now, GUIDE_SLOW_SECONDS))


class NoShows(Exception):
    """A station's page came, with no week in it: a new layout, or something else in its place."""


class BotCheck(NoShows):
    """The site sent a "checking your browser" page in place of its own, so its schedule could not be looked
    at from here. Another machine may still be let in: GitHub's gets such pages from sites that answer a
    house (#490). Nothing here tries to get past one."""


# The titles such pages have, without their dots: the first from KXLU's and WMSE's sites to GitHub's machines
# (27 and 28 Dec 2026), the others Cloudflare's and its like.
BOT_CHECKS = ("one moment, please", "just a moment", "checking your browser")


def is_bot_check(error: str) -> bool:
    """Is `error`, as `Guide.health` gives it, a `BotCheck`?"""
    return error.startswith(f"{BotCheck.__name__}:")


def _title(page: str) -> Optional[str]:
    found = re.search(r"(?is)<title[^>]*>(.{0,300}?)</title>", page)
    return _text(found.group(1)).replace("\u2014", "-")[:60] if found else None


def _came(page: str) -> str:
    """A page in a few words for an error: its size and title."""
    title = _title(page)
    return f"{len(page)} characters, " + (f'titled "{title}"' if title is not None else "with no title")


def _page(url: str) -> str:
    """A station's web page. Raises `BotCheck` for one that only asks whether we are a browser."""
    page = nowplaying.http_get(url, PAGE_WAIT)
    if (_title(page) or "").casefold().rstrip(" .\u2026") in BOT_CHECKS:
        raise BotCheck(f"a browser check came in place of the page ({_came(page)})")
    return page


def _week_on(url: str, parse: Callable[[str], Any]) -> Any:
    """What `parse` finds on a station's page. When that is nothing, `NoShows` says what came instead, as the
    page's size and title: a new layout and something else in its place look the same without it (#421)."""
    page = _page(url)
    found = parse(page)
    if not (found[0] if isinstance(found, tuple) else found):
        raise NoShows(f"no schedule on the page that came ({_came(page)})")
    return found


def parse_wwoz(page: str) -> List[Slot]:
    """WWOZ's week is one table on its site: a row per half hour, a column per day, and a show's
    cell stretched down over the rows it lasts. Anything that does not add up to whole days is
    treated as a page that has changed."""
    start = page.find("<table")
    table = page[start:page.find("</table>", start)] if start >= 0 else ""
    head, body = table[table.find("<thead"):table.find("</thead>")], table[table.find("<tbody"):]
    columns = [_text(cell).lower() for cell in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", head, re.S)][1:]
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", body, re.S)
    if not rows or 1440 % len(rows) or not columns or any(name not in DAYS for name in columns):
        return []
    step, busy, slots = 1440 // len(rows), [0] * len(columns), []
    for row in rows:
        cells = re.findall(r"<td([^>]*)>(.*?)</td>", row, re.S)
        first = clock_minutes(_text(cells[0][1])) if cells else None
        rest = cells[1:]
        if first is None:
            return []
        for column, name in enumerate(columns):
            if busy[column]:
                busy[column] -= 1
                continue
            if not rest:
                return []
            attributes, inner = rest.pop(0)
            rowspan = re.search(r'rowspan="(\d+)"', attributes)
            length = int(rowspan.group(1)) if rowspan else 1
            busy[column] = length - 1
            if _text(inner):
                slots.append({"day": DAYS.index(name), "start": first, "end": min(first + length * step, 1440),
                              "title": _text(inner)})
        if rest:
            return []
    filled = {day: sum(s["end"] - s["start"] for s in slots if s["day"] == day) for day in range(7)}
    return slots if all(0 < minutes <= 1440 for minutes in filled.values()) and len(columns) == 7 else []


def fetch_wwoz(st: Station, now: float) -> List[Show]:
    return weekly(_week_on("https://www.wwoz.org/schedule", parse_wwoz), st.trait("feed_zone"), *span(now, GUIDE_SLOW_SECONDS))


def parse_wfmu(page: str) -> List[Slot]:
    """WFMU's week is one table on its site: a row per half hour from 6 AM, a column per day from
    Monday, and a show's cell stretched down over the rows it lasts. The rows past midnight belong
    to the next day. A table that does not add up to whole days is a page that has changed."""
    found = re.search(r"(?is)<table\b.*?</table>", page)
    rows = re.split(r"(?i)<tr\b[^>]*>", found.group(0))[1:] if found else []
    days = [[_text(c).lower() for c in re.findall(r'(?is)<th class="day">(.*?)</th>', row)] for row in rows]
    head = next((i for i, names in enumerate(days) if [n for n in names if n in DAYS] == list(DAYS)), None)
    body = []
    for row in rows[head + 1:] if head is not None else []:
        if re.search(r"(?i)<th\b", row):
            break                               # the days again, under the table
        body.append(row)
    opening = re.search(r'class="hour">\s*(\d{1,2})\s*([ap]m)\s*<', body[0]) if body else None
    first = clock_minutes(f"{opening.group(1)}:00{opening.group(2)}") if opening else None
    if first is None or 1440 % len(body):
        return []
    step, busy, slots = 1440 // len(body), [0] * 7, []
    for number, row in enumerate(body):
        cells = [c for c in re.findall(r"(?s)<td\b([^>]*)>(.*?)</td>", row) if 'class="program"' in c[0]]
        for column in range(7):
            if busy[column]:
                busy[column] -= 1
                continue
            if not cells:
                return []
            attributes, inner = cells.pop(0)
            rowspan = re.search(r'rowspan="(\d+)"', attributes)
            length = int(rowspan.group(1)) if rowspan else 1
            busy[column] = length - 1
            begins = first + number * step
            for offset, ends, title, host, about in _wfmu_cell(inner, begins % 1440, length * step):
                day, minutes = (column + (begins + offset) // 1440) % 7, (begins + offset) % 1440
                slot = {"day": day, "start": minutes, "end": minutes + ends - offset, "title": title, "host": host}
                _say(slot, about)
                slots.append(slot)
        if cells:
            return []
    return [] if any(busy) else slots


def _wfmu_cell(inner: str, begins: int, length: int) -> List[Tuple[int, int, str, str, str]]:
    """The shows in one cell as (minutes into it, where it ends, title, host, about). A cell shared
    by two shows says when each has it, "(3 - 3:01)", on a twelve-hour clock. Where it does not
    say, both are named."""
    parts = []
    for piece in re.split(r'<span class="show-title">', inner)[1:]:
        name = re.search(r"(?s)<a\b([^>]*)>(.*?)</a>", piece)
        if not name or not _text(name.group(2)):
            continue
        said = re.search(r'title="([^"]*)"', name.group(1))
        hosts = re.search(r'(?s)<span class="djs">(.*?)</span>', piece)
        host = re.sub(r"^with\s+", "", _text(hosts.group(1))) if hosts else ""
        about = about_text(html.unescape(said.group(1)).split("Click here")[0]) if said else ""
        hours = re.search(r"\(\s*(\d{1,2})(?::(\d\d))?\s*-\s*(\d{1,2})(?::(\d\d))?\s*\)", piece)
        parts.append((_text(name.group(2)), host, about, hours))
    if len(parts) < 2:
        return [(0, length, title, host, about) for title, host, about, _ in parts]
    shows = []
    for title, host, about, hours in parts:
        if not hours:
            break
        first, last = (int(h) % 12 * 60 + int(m or 0) for h, m in (hours.group(1, 2), hours.group(3, 4)))
        offset = (first - begins) % 720
        ends = (last - begins) % 720 or 720
        if not offset < ends <= length:
            break
        shows.append((offset, ends, title, host, about))
    if len(shows) == len(parts):
        return shows
    return [(0, length, " / ".join(p[0] for p in parts), ", ".join(filter(None, (p[1] for p in parts))), "")]


def fetch_wfmu(st: Station, now: float) -> List[Show]:
    return weekly(_week_on("https://wfmu.org/table", parse_wfmu), st.trait("feed_zone"),
                  *span(now, GUIDE_SLOW_SECONDS))


def parse_kxlu(page: str) -> List[Slot]:
    """KXLU draws its week as seven columns, Sunday first, each show with its times written out.
    A page without all seven days is a page that has changed."""
    slots: List[Slot] = []
    for column in page.split('class="schedule-days-column"')[1:]:
        heading = re.search(r"<h2>\s*([A-Za-z]{3})\s*</h2>", column)
        day = next((i for i, d in enumerate(DAYS) if heading and d.startswith(heading.group(1).lower())), None)
        for item in column.split('class="day-item-content"')[1:]:
            name = re.search(r"(?s)<h3>(.*?)</h3>", item)
            hours = re.search(r'<span class="time">([^<]*?)\s+-\s+([^<]*?)</span>', item)
            if day is None or not name or not hours:
                continue
            first, last = clock_minutes(hours.group(1)), clock_minutes(hours.group(2), end=True)
            # A long name is broken in two with a tag that the page writes out as text.
            title = _text(html.unescape(name.group(1)))
            # One that ends when it starts is a slip in the page, not a show all day long.
            if first is not None and last is not None and first != last and title:
                slots.append({"day": day, "start": first, "end": last, "title": title})
    return slots if {s["day"] for s in slots} == set(range(7)) else []


def fetch_kxlu(st: Station, now: float) -> List[Show]:
    return weekly(_week_on("https://kxlu.com/schedule/", parse_kxlu), st.trait("feed_zone"),
                  *span(now, GUIDE_SLOW_SECONDS))


def parse_wmse(page: str) -> Tuple[List[Slot], str]:
    """WMSE's page of shows carries its week as data, and the zone it is written in. The first day
    is Sunday and times are seconds past midnight. Two shows listed for the same hours take turns,
    and nothing says whose week it is, so both are named."""
    found = re.search(r"(?s)<script[^>]*\bdata-wmse-schedule\b[^>]*>(.*?)</script>", page)
    try:
        data = _dict(json.loads(found.group(1))) if found else {}
    except (ValueError, RecursionError):
        data = {}
    days = _list(data.get("days"))
    if len(days) != 7:
        return [], ""
    slots: List[Slot] = []
    for number, listed in enumerate(days):
        hours: Dict[Tuple[int, int], List[Tuple[str, str]]] = {}
        for show in map(_dict, _list(listed)):
            first, last, title = show.get("start"), show.get("end"), _words(show.get("title"))
            if title and all(type(t) is int and 0 <= t <= 86400 for t in (first, last)) and first < 86400 and first != last:
                hours.setdefault((first // 60, last // 60), []).append((title, _words(show.get("djs"))))
        for (first, last), shows in hours.items():
            slots.append({"day": (number - 1) % 7, "start": first, "end": last,
                          "title": " / ".join(title for title, _ in shows),
                          "host": ", ".join(filter(None, (host for _, host in shows)))})
    return slots, _words(data.get("tz"))


def fetch_wmse(st: Station, now: float) -> List[Show]:
    slots, zone = _week_on("https://wmse.org/the-shows/", parse_wmse)
    return weekly(slots, _zone_or_own(zone, st), *span(now, GUIDE_SLOW_SECONDS))


def _person(slug: str, title: str) -> str:
    """The name of the person whose page on the station's site is `slug`: the show's title where that is the name
    ("Celia Gregory"), else the address's own words ("erica-schultz", who has "The Brunch")."""
    parts = slug.split("-")
    return title if nowplaying.words(title, every=True) == parts else " ".join(part.capitalize() for part in parts)


def parse_wnxp(page: str) -> List[Slot]:
    """WNXP's schedule page holds its week twice, as a grid and as a list for each day. The list is
    read. A page without all seven days is a page that has changed. A show that links to a person's
    page has that person as `who`: the card does not name them, but the guide knows its hosts by it."""
    slots: List[Slot] = []
    for column in page.split('class="mptt-column-title"')[1:]:
        heading = re.match(r"\s*>\s*([A-Za-z]+)\s*<", column)
        name = heading.group(1).lower() if heading else ""
        if name not in DAYS:
            continue
        for item in column.split('class="mptt-list-event"')[1:]:
            item = item.split("</li>")[0]
            first = re.search(r'<time datetime="([^"]*)" class="timeslot-start"', item)
            last = re.search(r'<time datetime="([^"]*)" class="timeslot-end"', item)
            linked = re.search(r'(?s)<a\b([^>]*class="mptt-event-title"[^>]*)>(.*?)</a>', item)
            title = _text(linked.group(2) if linked else item.partition(">")[2].split("<p")[0])
            person = re.search(r'href="(?:https://wnxp\.org)?/people/([a-z0-9-]+)/?"', linked.group(1) if linked else "")
            first, last = clock_minutes(first.group(1) if first else ""), clock_minutes(last.group(1) if last else "", end=True)
            if title and first is not None and last is not None and first != last:
                slots.append({"day": DAYS.index(name), "start": first, "end": last, "title": title,
                              **({"who": _person(person.group(1), title)} if person else {})})
    return slots if {s["day"] for s in slots} == set(range(7)) else []


def fetch_wnxp(st: Station, now: float) -> List[Show]:
    slots = _week_on("https://wnxp.org/schedule/", parse_wnxp)
    return Week(weekly(slots, st.trait("feed_zone"), *span(now, GUIDE_SLOW_SECONDS)),
                sorted({slot["who"] for slot in slots if slot.get("who")}))


# ---- Stations read from a web page, day by day ---------------------------------------
def parse_wqxr_day(page: str, day: date, zone: str) -> List[Show]:
    """WQXR's page for one day gives each show's start. A show ends when the next begins, and the
    last one at midnight."""
    found = []
    # Comments go first: the site keeps old markup in them, inside a show's description.
    for event in re.split(r'<div class="event"', re.sub(r"(?s)<!--.*?-->", " ", page))[1:]:
        when = re.search(r'<div class="time">(.*?)</div>', event, re.S)
        name = re.search(r'<div class="program">(.*?)</div>', event, re.S)
        first = clock_minutes(_text(when.group(1))) if when else None
        if first is None or not name or not _text(name.group(1)):
            continue
        hosts = [_text(h) for h in re.findall(r'<li>\s*<a href="/people/[^"]*">(.*?)</a>\s*</li>', event, re.S)]
        tease = re.search(r'<div class="no-object">(.*?)</div>', event, re.S)
        found.append((first, _text(name.group(1)), ", ".join(filter(None, hosts)),
                      about_text(tease.group(1)) if tease else ""))
    found.sort()
    return [_show(at(day, first, zone), at(day, found[i + 1][0] if i + 1 < len(found) else 1440, zone), title, host,
                  about=about)
            for i, (first, title, host, about) in enumerate(found)]


def fetch_wqxr(st: Station, now: float) -> List[Show]:
    zone, shows = st.trait("feed_zone"), []
    for day in local_days(zone, *span(now)):
        address = (f"https://wqxr-legacy.prod.nypr.digital/schedule/{day.year}/{MONTHS[day.month - 1]}/{day.day:02d}/"
                   "?scheduleStation=wqxr")
        shows += parse_wqxr_day(_page(address), day, zone)
    return shows


def parse_wfuv(page: str, now: float, zone: str) -> List[Show]:
    """WFUV's home page lists the show on air and the next few: "Starting Dec 20 at 04:00 PM".
    No year is given, so it is the one that puts the date nearest to now. The show on air comes
    back with no start; `fetch_wfuv` fills that in."""
    start = page.find("on-air-carousel")
    shows: List[Show] = []
    here = datetime.fromtimestamp(now, ZoneInfo(zone))
    for item in re.split(r'<div class="carousel-item', page[start:])[1:] if start >= 0 else []:
        name = re.search(r'<p class="text">(.*?)</p>', item, re.S)
        if not name or not _text(name.group(1)):
            continue
        when = re.search(r"Starting\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\s+at\s+(\d{1,2}:\d\d\s*[AaPp][Mm])", _text(item))
        if when and when.group(1).lower() in MONTHS:
            month, day, minutes = MONTHS.index(when.group(1).lower()) + 1, int(when.group(2)), clock_minutes(when.group(3))
            times = []
            for year in (here.year - 1, here.year, here.year + 1):
                try:
                    times.append(at(date(year, month, day), minutes or 0, zone))
                except ValueError:
                    pass                        # 29 Feb in a year without one
            if minutes is not None and times:
                shows.append(_show(min(times, key=lambda t: abs(t - now)), None, _text(name.group(1))))
        elif "On air now" in item and not shows:
            shows.append(_show(None, None, _text(name.group(1))))
    return shows


# What two readers remember between reads. Each station has its own, and `_REMEMBERED` is held
# while one is changed, so a second station on the same reader, or two reads at once, is safe.
_WFUV_STARTS: Dict[int, Dict[str, List[int]]] = {}   # station slot -> show -> the starts the site gave while they were still to come


def recall_wfuv(st: Station, shows: List[Show], good: Optional[float] = None) -> None:
    """Remember the starts in a schedule held from before, so that a reader started afresh still
    knows when the show on air began."""
    with _REMEMBERED:
        known = _WFUV_STARTS.setdefault(st.slot, {})
        for show in shows:
            if show.get("start") and show["start"] not in known.setdefault(show["title"], []):
                known[show["title"]].append(show["start"])


def fetch_wfuv(st: Station, now: float) -> List[Show]:
    shows = parse_wfuv(_page("https://wfuv.org/"), now, st.trait("feed_zone"))
    with _REMEMBERED:
        known = _WFUV_STARTS.setdefault(st.slot, {})
        for title in list(known):
            known[title] = [start for start in known[title] if start >= now - 24 * 3600]
            if not known[title]:
                del known[title]
        for show in shows:
            if show["start"] and show["start"] not in known.setdefault(show["title"], []):
                known[show["title"]].append(show["start"])
        if shows and not shows[0]["start"]:
            # The show on air began at the latest start it was given that has passed. The same show
            # is often listed again further on ("FUV Music"), and that later start is not this one's.
            starts = known.setdefault(shows[0]["title"], [])
            begun = [start for start in starts if start <= now]
            if not begun:
                # Not seen while it was coming up (the dashboard has only just started): the top of
                # this hour, remembered so it does not move on an hour with every read.
                begun = [int(now // 3600 * 3600)]
                starts.append(begun[0])
            shows[0]["start"] = max(begun)
    return shows


_CURRENT_SHOW = re.compile(r'"hostName":"((?:[^"\\]|\\.)*)","showName":"((?:[^"\\]|\\.)*)","id":\d+,'
                           r'"startTime":"([^"]*)","endTime":"([^"]*)"')


def parse_current_schedule(page: str) -> List[Show]:
    """The Current's schedule page for one day, which holds its shows as data inside the page.
    Today's page has only what has aired and the show on air."""
    shows = []
    for host, title, start, end in _CURRENT_SHOW.findall(page.replace('\\"', '"')):
        first, last = nowplaying.to_epoch(start), nowplaying.to_epoch(end)
        if first and last and title:
            host = _unescaped(host)
            shows.append(_show(round(first), round(last), _unescaped(title),
                               "" if host.lower().startswith("more ") else host))   # "more at carbonsound.fm" is not a host
    return shows


def _unescaped(text: str) -> str:
    try:
        return json.loads('"' + text.replace("\\\\", "\\") + '"')
    except ValueError:
        return text


def usual_after(real: List[Show], last_week: List[Show], until: float, zone: str) -> List[Show]:
    """Last week's shows moved a week on, for the hours the station has said nothing about yet:
    from the end of the last real show. They are marked `usual`. A week on is the same time on
    the station's clock, which is not 168 hours later in a week when the clocks change."""
    known = max((s["end"] for s in real), default=0)
    tz = ZoneInfo(zone)
    week_on = lambda when: round((datetime.fromtimestamp(when, tz) + timedelta(days=7)).timestamp())
    guesses = []
    for show in last_week:
        start, end = week_on(show["start"]), week_on(show["end"])
        if end > known and start < until:
            guesses.append({**show, "start": max(start, known), "end": end, "usual": True})
    return guesses


# station slot -> day -> (its shows, when it was asked for). A day that is over never changes, so it is read once.
_CURRENT_PAST: Dict[int, Dict[str, Tuple[List[Show], float]]] = {}
EMPTY_AGAIN_SECONDS = 3600     # but a past day's page that gave nothing is asked for again after this long


def fetch_current(st: Station, now: float) -> List[Show]:
    zone, address = st.trait("feed_zone"), "https://www.thecurrent.org/schedule/the-current"
    real = parse_current_schedule(_page(address))
    if not real:
        return []
    last_week: List[Show] = []
    for day in local_days(zone, now, span(now)[1]):
        key = (day - timedelta(days=7)).isoformat()
        with _REMEMBERED:
            past, asked = _CURRENT_PAST.setdefault(st.slot, {}).get(key, ([], 0))
        if not past and now - asked >= EMPTY_AGAIN_SECONDS:
            try:
                past = parse_current_schedule(_page(f"{address}/{key}"))
            except Exception:
                continue                        # the real shows are still worth having
            with _REMEMBERED:
                _CURRENT_PAST[st.slot][key] = (past, now)
        last_week += past
    with _REMEMBERED:
        days = _CURRENT_PAST.setdefault(st.slot, {})
        for key in sorted(days)[:-8]:
            del days[key]
    return real + usual_after(real, last_week, span(now)[1], zone)


# ---- Calendars and feeds that stations publish, asked gently ------------------------
def _ask_gently(site: str, url: str) -> Any:
    """A site's JSON answer, asked as guest.py says: in turn with the song readers, and not at all
    while the site is being left alone after a refusal."""
    with guest.visit(site):
        return nowplaying.http_json(url, PAGE_WAIT)


def parse_spinitron(rows, call: str) -> List[Show]:
    """A station's Spinitron calendar: each show's name, its DJ in `text`, and its start and end
    with their offset. It holds what has aired and what is booked for the next few days. The
    station's own call sign in place of a DJ says nothing and is left out. A show nobody has named has a date
    for its title: whoever is on is then the show, and with nobody named either it is left out."""
    shows = []
    for row in map(_dict, _list(rows)):
        start = nowplaying.to_epoch(_words(row.get("start")))
        end = nowplaying.to_epoch(_words(row.get("end")))
        title, host = _words(row.get("title")), _words(row.get("text"))
        host = "" if host.upper() == call else host
        if picking.DATED.fullmatch(title):
            title, host = host, ""
        if start and end and title:
            shows.append(_show(round(start), round(end), title, host))
    return shows


def fetch_spinitron(st: Station, now: float) -> List[Show]:
    call = st.trait("spinitron")
    if not call:
        return []
    zone = ZoneInfo(st.trait("feed_zone") or "America/New_York")
    first, last = (datetime.fromtimestamp(t, zone).strftime("%Y-%m-%dT%H:%M:%S") for t in span(now, GUIDE_SLOW_SECONDS))
    address = f"https://spinitron.com/{urllib.parse.quote(call)}/calendar-feed?start={first}&end={last}"
    return parse_spinitron(_ask_gently("spinitron.com", address), call.upper())


def parse_wxyc(data: dict) -> List[Show]:
    """WXYC's playlist feed lists the shows its latest entries belong to, each with its DJ. Few have
    a name; the rest are its freeform programming. The one on air has no end yet."""
    on_air = _dict(_dict(data).get("on_air")).get("show_id")
    shows = []
    for row in map(_dict, _list(_dict(data).get("shows"))):
        start = nowplaying.to_epoch(_words(row.get("start_time")))
        end = nowplaying.to_epoch(_words(row.get("end_time")))
        if not start or (not end and (on_air is None or row.get("id") != on_air)):
            continue                            # no end, and the station does not say it is still on
        name = (_words(row.get("show_name")) or _words(row.get("specialty"))
                or _words(_dict(row.get("specialty")).get("name")))
        shows.append(_show(round(start), round(end) if end else None, name or "Freeform", _words(row.get("dj_name"))))
    return shows


def fetch_wxyc(st: Station, now: float) -> List[Show]:
    return parse_wxyc(_ask_gently("api.wxyc.org", "https://api.wxyc.org/flowsheet?limit=100&page=0"))


# ---- A station that is one programme around the clock --------------------------------
def fetch_one_programme(st: Station, now: float) -> List[Show]:
    start, end = span(now, GUIDE_SLOW_SECONDS)
    return [_show(int(start // 3600 * 3600), int(end), st.name, always=True)]


@dataclass(frozen=True)
class Reader:
    fetch: Callable[[Station, float], List[Show]]
    source: str                      # where the schedule comes from, in plain words
    scraped: bool = False            # read from a web page, so it breaks when the site is redesigned
    every: int = GUIDE_SECONDS       # how often it is read again
    limit: str = ""                  # what this schedule cannot show, one plain sentence
    past_only: bool = False          # lists only what has begun, so a stretch with no show is an answer (#353)
    # hand a fresh reader the shows held before, and when they were read
    recall: Optional[Callable[[Station, List[Show], Optional[float]], None]] = None


REGULAR_WEEK = "It is the station's regular week, so a guest host or a special is not shown."

GUIDES: Dict[str, Reader] = {
    "composer": Reader(fetch_composer, "NPR Composer, day by day"),
    "cadence": Reader(fetch_cadence, "NPR Cadence, day by day"),
    "kexp": Reader(fetch_kexp, "The station's weekly time slots", every=GUIDE_SLOW_SECONDS, limit=REGULAR_WEEK,
                   recall=recall_about),
    "wxpn": Reader(fetch_wxpn, "The station's list of programmes, a weekly pattern", every=GUIDE_SLOW_SECONDS,
                   limit=REGULAR_WEEK),
    "wncu": Reader(fetch_wncu, "The station's weekly schedule", every=GUIDE_SLOW_SECONDS, limit=REGULAR_WEEK,
                   recall=recall_about),
    "wwoz": Reader(fetch_wwoz, "The weekly table on the station's site", scraped=True, every=GUIDE_SLOW_SECONDS,
                   limit=REGULAR_WEEK),
    "wfmu": Reader(fetch_wfmu, "The weekly table on the station's site", scraped=True, every=GUIDE_SLOW_SECONDS,
                   limit=REGULAR_WEEK),
    "kxlu": Reader(fetch_kxlu, "The weekly grid on the station's site", scraped=True, every=GUIDE_SLOW_SECONDS,
                   limit=REGULAR_WEEK),
    "wmse": Reader(fetch_wmse, "The weekly schedule inside the station's page of shows", scraped=True,
                   every=GUIDE_SLOW_SECONDS,
                   limit="It is the station's regular week. Shows that take turns in one slot are both named."),
    "wnxp": Reader(fetch_wnxp, "The weekly timetable on the station's site", scraped=True, every=GUIDE_SLOW_SECONDS,
                   limit=REGULAR_WEEK),
    "wqxr": Reader(fetch_wqxr, "The station's schedule page for each day", scraped=True),
    "wfuv": Reader(fetch_wfuv, "The next few shows on the station's home page", scraped=True, recall=recall_wfuv,
                   limit="The station lists only its next few shows, about ten hours ahead."),
    "current": Reader(fetch_current, "The station's schedule page", scraped=True,
                      limit="The station publishes nothing ahead, so its later hours are what it had on a week before, marked usually."),
    "spinitron": Reader(fetch_spinitron, "The station's calendar on Spinitron", every=GUIDE_SLOW_SECONDS,
                        limit="It is read every six hours, so a late change of DJ may not show."),
    "wxyc": Reader(fetch_wxyc, "The station's own playlist feed", past_only=True,
                   limit="The station publishes nothing ahead, and a new DJ can take up to half an hour to show."),
    "one_programme": Reader(fetch_one_programme, "One programme around the clock", every=GUIDE_SLOW_SECONDS),
}


# ---- the store ---------------------------------------------------------------------
class Guide:
    """Every station's schedule, kept in memory and read again in the background.

    Nothing here is written to disk, and nothing is read until `start` or `refresh` is called, so
    importing the dashboard or running its tests asks no station anything. A read that fails, or
    that finds no shows, keeps the schedule read before it and is tried again sooner (but see
    `Reader.past_only`: nobody on air is a good read, of no shows)."""

    def __init__(self, stations: List[Station], clock: Callable[[], float] = time.time):
        self.stations = list(stations)
        self._clock = clock
        self._shows: Dict[int, List[Show]] = {}
        self._health: Dict[int, dict] = {}       # per station: tried, good, error
        self._hosts: Dict[int, List[str]] = {}   # per station: the week's hosts, where its reader gives them
        self._lock = threading.Lock()
        self._started = False

    @staticmethod
    def reader(st: Station) -> Optional[Reader]:
        return GUIDES.get(st.trait("guide"))

    def read(self, st: Station) -> bool:
        """Read one station's schedule now. True if the read did well: it gave shows, or said that
        nobody is on air (`Reader.past_only`). Never raises."""
        reader, now = self.reader(st), self._clock()
        if not reader:
            return False
        hosts: List[str] = []
        try:
            start, end = span(now, reader.every)
            found = reader.fetch(st, now)
            hosts = list(getattr(found, "hosts", ()))
            listed = tidy(found, now)
            shows = [s for s in listed if s["end"] > start and s["start"] < end]
            # Every show read is over: nobody has been on since. An answer with no show in it at all
            # may be a changed layout, and is still a failed read.
            nobody_on = reader.past_only and bool(listed) and all(s["end"] <= start for s in listed)
            error = "" if shows or nobody_on else "no shows found"
        except Exception as e:
            shows, error = [], " ".join(f"{type(e).__name__}: {e}".split())[:160]
        self._note(st, now, shows, error, hosts)
        return not error

    def _note(self, st: Station, now: float, shows: List[Show], error: str, hosts: Optional[List[str]] = None) -> None:
        with self._lock:
            health = self._health.setdefault(st.slot, {"tried": None, "good": None, "error": ""})
            health.update(tried=now, error=error)
            if not error:
                health["good"] = now
                self._shows[st.slot] = shows
                self._hosts[st.slot] = hosts or []

    def give_up(self, st: Station, why: str) -> None:
        """Count a read that has not come back as a failed one, for a server that cannot wait for it.
        The shows held before stay, as after any failed read."""
        self._note(st, self._clock(), [], why[:160])

    def held(self, st: Station) -> dict:
        """All that is held for one station, as plain data to keep in a store and `put_back` later:
        {"shows": [...], "tried", "good", "error"}, and "hosts" where the reader gives them."""
        with self._lock:
            health = self._health.get(st.slot) or {"tried": None, "good": None, "error": ""}
            hosts = self._hosts.get(st.slot)
            return {"shows": [dict(s) for s in self._shows.get(st.slot, [])], **health,
                    **({"hosts": list(hosts)} if hosts else {})}

    def put_back(self, st: Station, held: dict) -> None:
        """Start from what an earlier guide held, for a server that starts afresh for every round."""
        with self._lock:
            self._health[st.slot] = {"tried": held.get("tried"), "good": held.get("good"), "error": held.get("error") or ""}
            self._shows[st.slot] = [dict(s) for s in held.get("shows") or []]
            self._hosts[st.slot] = list(held.get("hosts") or [])
        reader = self.reader(st)
        if reader and reader.recall:
            reader.recall(st, held.get("shows") or [], held.get("good"))

    def _due(self, st: Station, now: float) -> bool:
        reader = self.reader(st)
        with self._lock:
            health = self._health.get(st.slot)
        if not reader:
            return False
        if not health or not health["tried"]:
            return True
        return now - health["tried"] >= (RETRY_SECONDS if health["error"] else reader.every)

    def due(self, everything: bool = False, early: float = 0) -> List[Station]:
        """The stations whose schedule should be read now: never tried, `every` seconds old, or
        RETRY_SECONDS after a failed read. `everything` gives every station that has a schedule.
        `early` also takes those due within that many seconds, for a server that only looks now
        and then."""
        now = self._clock() + early
        return [st for st in self.stations if self.reader(st) and (everything or self._due(st, now))]

    def refresh(self, everything: bool = False) -> None:
        """Read every schedule that is due, a few at a time. `everything` reads them all."""
        due = self.due(everything)
        if due:
            with ThreadPoolExecutor(max_workers=4) as pool:
                list(pool.map(self.read, due))

    def start(self) -> None:
        """Keep the schedules fresh for as long as the dashboard is up."""
        with self._lock:
            if self._started:
                return
            self._started = True
        threading.Thread(target=self._keep_fresh, daemon=True).start()

    def _keep_fresh(self) -> None:
        while True:
            try:
                self.refresh()
            except Exception:
                pass                            # a bad round must not end the guide
            time.sleep(LOOK_SECONDS)

    # ---- asking ------------------------------------------------------------------
    def shows(self, st: Station) -> List[Show]:
        with self._lock:
            return [dict(s) for s in self._shows.get(st.slot, [])]

    def hosts(self, st: Station) -> List[str]:
        """The names of the station's hosts: the week's, where its reader gives them (`Week`), and those of the
        shows held, less what is no person's name (picking.py)."""
        with self._lock:
            found = list(self._hosts.get(st.slot, []))
        for show in self.shows(st):
            host = picking.people_only(st.name, show).get("host", "")
            found += re.split(r",\s*|\s+(?:and|&)\s+", host)
        return sorted({name.strip() for name in found if name.strip()})

    def now_and_next(self, st: Station, when: Optional[float] = None) -> Tuple[Optional[Show], Optional[Show]]:
        """The show on air and the one after it, from one look at the station's shows. The one
        after is the first to start from now on, but not across a gap of more than a few minutes
        after the show on air, where nobody knows what fills it. Neither carries `about`: these
        go to the cards, which do not draw it, every few seconds."""
        when = self._clock() if when is None else when
        on = coming = None
        for show in self.shows(st):                 # in order of start
            if show["start"] <= when < show["end"]:
                on = show
            elif show["start"] > when:
                coming = show
                break
        if coming and on and coming["start"] - on["end"] > GAP:
            coming = None
        for show in (on, coming):
            if show:
                show.pop("about", None)         # `shows` gave copies, so the held ones keep it
        return on, coming

    def on_now(self, st: Station, when: Optional[float] = None) -> Optional[Show]:
        return self.now_and_next(st, when)[0]

    def up_next(self, st: Station, when: Optional[float] = None) -> Optional[Show]:
        return self.now_and_next(st, when)[1]

    @property
    def ready(self) -> bool:
        """Has every station with a schedule been tried at least once?"""
        with self._lock:
            return all(self._health.get(st.slot, {}).get("tried") for st in self.stations if self.reader(st))

    def health(self) -> List[dict]:
        """How each station's schedule is doing, for the status page and the grid. `state` is "ok"
        (with no `shows` when nobody is on air),
        "failing" (the last read gave nothing; older shows may still be showing), "waiting" (not
        read yet) or "none" (the station has no schedule to read)."""
        rows = []
        with self._lock:
            for st in self.stations:
                reader, health = self.reader(st), self._health.get(st.slot)
                if not reader:
                    state = "none"
                elif not health or not health["tried"]:
                    state = "waiting"
                else:
                    state = "failing" if health["error"] else "ok"
                rows.append({"slot": st.slot, "name": st.name, "state": state,
                             "source": reader.source if reader else "", "scraped": bool(reader and reader.scraped),
                             "limit": reader.limit if reader else "",
                             "shows": len(self._shows.get(st.slot, [])),
                             "good": (health or {}).get("good"), "error": (health or {}).get("error", "")})
        return rows

    def window(self, start: float, end: float) -> List[dict]:
        """Every station's row for the grid: its shows that touch the stretch, and how it is doing."""
        rows = []
        for st, health in zip(self.stations, self.health()):
            shows = [s for s in self.shows(st) if s["end"] > start and s["start"] < end]
            rows.append({"slot": st.slot, "name": st.name, "state": health["state"], "scraped": health["scraped"],
                         "shows": shows})
        return rows
