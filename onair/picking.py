"""Who picks the music on each station now: a person, or it is talk, or nobody says (#274).

The research behind each record, with its sources, is docs/who-picks-the-music.md. A record says
what a station or solid reporting says, and which of the guide's shows that covers. `now` turns it
into one of three answers for the show on air:

    person    someone chooses what plays at this hour
    talk      the show is talk, not music
    unknown   nothing we can stand on says either

There is no answer "playlist": no station says any of its hours runs with nobody choosing, and a
name missing from a schedule does not say so. Where a record cannot tell, the answer is unknown,
and so it is for a station with no record and for a record older than a year.

A guide's "host" is now and then no person's name ("Festive Music", "Rotating DJ"): a record lists
those under `not_people`, one that only says the station and the show again ("OVERNIGHTS with KALX
Overnights") is known by its words, and `people_only` (the guide's shows) and `people_show` (a feed's own) keep
them off the cards.

Records are dated, and are read again by hand (the document says how). A renamed talk programme
or unnamed hour must be changed here. Standard library only.
"""
import re
from dataclasses import dataclass
from datetime import date
from typing import Any, Dict, Mapping, Optional, Tuple

PERSON, TALK, UNKNOWN = "person", "talk", "unknown"
GOOD_FOR_DAYS = 365

# Which hours a record's "a person picks" covers.
ALL_HOURS = "all"      # every hour, whatever the guide says
NAMED = "named"        # any show the guide lists, but those in `nobody`
HOSTED = "hosted"      # a show the guide gives a host for, but those in `nobody`
ONLY = "only"          # the shows in `only`, and no other
NEVER = "never"        # no hour that anything says


@dataclass(frozen=True)
class Picks:
    checked: str                       # the day the sources were read, "2026-12-24"
    person: str                        # which hours a person picks: one of the five above
    only: Tuple[str, ...] = ()         # for ONLY: the titles
    nobody: Tuple[str, ...] = ()       # words in a title or host that mean nobody is named for the hour
    talk: Tuple[str, ...] = ()         # titles that are talk
    talk_hosts: Tuple[str, ...] = ()   # hosts whose shows are talk
    not_people: Tuple[str, ...] = ()   # what the guide gives as a host that is not a person's name


def _read(person: str, **more: Any) -> Picks:
    return Picks("2026-12-24", person, **more)


# By the station's name, which is what a station is (#257). One on the air with no record here
# fails tests/test_picking.py.
RECORDS: Dict[str, Picks] = {
    "KUTX 98.9": _read(NAMED, nobody=("music mix",)),
    "WFMU 91.1": _read(ALL_HOURS, talk=("Techtonic", "Joe Frank", "Ask Alan")),
    "KEXP 90.3": _read(ALL_HOURS, not_people=("Youth DJ",)),
    "WWOZ 90.7": _read(NAMED, nobody=("overnight music -",)),
    "WFMT 98.7": _read(NEVER),
    "WXYC 89.3": _read(HOSTED),
    "The Current": _read(HOSTED, nobody=("holiday music mixer", "festive music"), not_people=("Festive Music",)),
    "WKCR 89.9": _read(NEVER, talk=("News and Arts",)),
    "WUNC 91.5": _read(NEVER, talk=(
        "1A", "All Things Considered", "BBC Newshour", "BBC World News", "Due South", "Embodied",
        "Fresh Air", "Here & Now", "Latino USA", "Left, Right & Center", "Marketplace",
        "Morning Edition", "No Small Endeavor", "On Point", "On the Media", "Open to Debate", "People's Pharmacy",
        "Radiolab", "Science Friday", "Snap Judgment", "Splendid Table", "The Ezra Klein Show",
        "The Middle with Jeremy Hobson", "The New Yorker Radio Hour", "The Sam Sanders Show",
        "The World", "This American Life", "Travel with Rick Steves", "Wait Wait... Don't Tell Me!",
        "Weekend All Things Considered", "Weekend Edition Saturday", "Weekend Edition Sunday")),
    "KXLU 88.9": _read(NAMED, nobody=("archive", "replay")),
    "WYEP 91.3": _read(NEVER),
    "WNCU 90.7": _read(ONLY, only=("Jazz Network Overnight",), talk=(
        "Democracy Now!", "Mastering Your Money", "The Measure of Everyday Life", "Legal Eagle Review",
        "Snap Judgment", "Fresh Air Weekend")),
    "104.5 Dave FM": _read(NEVER),
    "WMSE 91.7": _read(ALL_HOURS),
    "WXPN 88.5": _read(NEVER),
    "KALX 90.7": _read(HOSTED, nobody=("overnights",), talk_hosts=("Campus Podcasts",),
                       not_people=("Campus Podcasts", "DJ Trainee", "KALX Overnights", "Rotating DJ")),
    "WNXP 91.1": _read(NEVER),
    "The Drop 104.7": _read(NEVER),
}


def people_only(name: str, show: Mapping[str, Any], records: Mapping[str, Picks] = RECORDS) -> Dict[str, Any]:
    """A copy of the guide's `show` for the station called `name`, its host left out as far as it is not
    a person's name. Ask `now` about the show as the guide gave it, not about this."""
    shown = dict(show)
    if shown.get("host"):
        host = _people(name, records.get(name), shown.pop("host"), str(shown.get("title") or ""))
        if host:
            shown["host"] = host
    return shown


# What Spinitron calls a show that nobody has named: "KXLU 12/24/26, 5:00 AM". Its calendar has them too (schedule.py).
DATED = re.compile(r"(?:[KW][A-Z]{2,3}\s)?\d{1,2}/\d{1,2}/\d{2,4},?\s\d{1,2}:\d\d\s?[AP]M")


def people_show(name: str, show: str, records: Mapping[str, Picks] = RECORDS) -> str:
    """A feed's own words for the show on air ("Freeform with Rotating DJ"), less a host that is not a
    person's name, and less a date and time standing for a show without a name: then whoever is on is
    the show. "" when they were no more than such a name or time; a talk programme's name stands."""
    record = records.get(name)
    dated = DATED.match(show)
    if dated and (dated.end() == len(show) or show.startswith(" with ", dated.end())):
        show = show[dated.end():][len(" with "):]
    if record and show in record.not_people and show not in record.talk_hosts:
        return ""
    title, joined, host = show.rpartition(" with ")
    if not joined:
        return show
    host = _people(name, record, host, title)
    return f"{title} with {host}" if host else title


def _people(name: str, record: Optional[Picks], host: str, title: str) -> str:
    """`host`, a name or several with commas between, less those the record lists as no person's and
    those that say the station's call sign and otherwise only words of the show's own title."""
    words = lambda text: set(re.findall(r"\w+", text.lower()))
    call = words(" ".join(re.findall(r"\b[KW][A-Z]{2,3}\b", name)))
    said_again = lambda part: bool(call & words(part)) and words(part) <= call | words(title)
    return ", ".join(part for part in host.split(", ")
                     if not (record and part in record.not_people) and not said_again(part))


def now(name: str, show: Optional[Mapping[str, Any]], today: date,
        records: Mapping[str, Picks] = RECORDS) -> str:
    """PERSON, TALK or UNKNOWN for the station called `name`, while the guide's `show` is on
    (None when the guide has nothing). A show marked `always` is the station, not a show, and one
    marked `usual` is the guide's guess from last week, which is no grounds for a claim."""
    record = records.get(name)
    if record is None or (today - date.fromisoformat(record.checked)).days > GOOD_FOR_DAYS:
        return UNKNOWN
    show = show if show and not (show.get("always") or show.get("usual")) else {}
    title, host = str(show.get("title") or ""), str(show.get("host") or "")
    if title in record.talk or (host and host in record.talk_hosts):
        return TALK
    if record.person == ALL_HOURS:
        return PERSON
    if any(word in f"{title}\n{host}".lower() for word in record.nobody):
        return UNKNOWN
    covered = {NAMED: bool(title), HOSTED: bool(host), ONLY: title in record.only}
    return PERSON if covered.get(record.person) else UNKNOWN
