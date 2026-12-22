"""Badges: things worth saying about a station on its key, read from its song log.

One so far, the Christmas tree (issue #34): a station whose recent songs are mostly Christmas
music. A badge is a plain dict, sent in each station row of /api/now as `badges`:

    {"id": "christmas", "name": "Christmas music",
     "reason": "7 of the last 10 songs were Christmas music"}

`station_badges` works from plain song log entries (see history.entry_for), newest first, so it
can read the log from any store, and no station is ever judged by name. It keeps nothing: the
one thing it needs from last time is which badges the station had, which the caller hands back,
so that a badge comes on at one line and goes off well below it and never flickers.

Standard library only.
"""
import re
import time
import unicodedata
from typing import Iterable, List, Optional

from onair import christmas_songs
from onair.nowplaying import PROGRAMME, words

CHRISTMAS = "christmas"
LAST_SONGS = 10            # the most songs looked at
RECENT = 75 * 60           # "about the last hour": older songs say nothing about now
MIN_SONGS = 5              # with fewer recent songs than this, say nothing
ON_SHARE = 0.6             # 6 of the last 10 puts the tree up
OFF_SHARE = 0.4            # below 4 of 10 takes it down: between the two it stays as it was
SEASON_START = (11, 20)    # month and day, both ends included
SEASON_END = (1, 6)

# The curly one, and the byte some playlists send for it (Windows-1252 read as Latin-1).
_APOSTROPHES = str.maketrans({"\u2019": "'", "\x92": "'"})

# Matched against a title or an album with case and accents removed and hyphens inside words read as spaces.
# "Holiday" alone is left out on purpose (Madonna, Green Day and many more are not about
# Christmas), and so are "Santa" alone (Santa Monica, Santa Fe), "sleigh" alone, and "Noel" in
# front of another name (Noel Gallagher). Songs that none of these words find are listed one a
# line in christmas_songs.py.
_WORDS = re.compile(
    r"\b(?:christmas\w*|x ?mas|first now?ell?|noel(?!(?:'s)? +(?!noel)[a-z])|yuletide|yule|navidad|nativity|"
    r"wassail\w*|mistletoe|nutcracker|sleigh ride|jingle bells?|jingle all the way|silent night|"
    r"o holy night|holy night|silver bells|santa clause?|santa baby|santa's|here comes santa|"
    r"rudolph the red|red nosed reindeer|frosty the snowman|let it snow|winter wonderland|"
    r"holly jolly|deck the halls?|drummer boy|god rest ye|good king wenceslas|o come all ye faithful|we three kings|hark!? the herald|"
    r"happy holidays?|(?:for|of) the holidays|holiday soul party|joyful holiday|season'?s greetings)\b")


def _key_words(text) -> list:
    """`words` of a title, an artist or a song listed in christmas_songs.py."""
    text = str(text or "").translate(_APOSTROPHES).replace("'", "")
    return ["o" if word == "oh" else word for word in words(text)]


def song_key(title) -> str:
    """A title as the list of songs compares it, so that spelling does not defeat a match."""
    return " ".join(_key_words(str(title or "").split(" - ")[0]))


def _known_songs(listed: str) -> dict:
    """christmas_songs.SONGS as {key: who has to be playing it}; None when the title is enough."""
    found = {}
    for line in listed.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        title, _, who = line.partition("|")
        names = tuple(frozenset(_key_words(name)) for name in who.split(";") if name.strip())
        found[song_key(title)] = names or None
    return found


_KNOWN = _known_songs(christmas_songs.SONGS)


def _known_christmas_song(entry: dict) -> bool:
    """Is its title in christmas_songs.py, and played by who the line asks for?"""
    key = song_key(entry.get("title"))
    if key not in _KNOWN:
        return False
    names = _KNOWN[key]
    if names is None:
        return True
    there = [set(_key_words(entry.get(field))) for field in ("artist", "album")]
    return any(name <= found for name in names for found in there)


def in_season(at: float) -> bool:
    """Late November to early January, by the clock of the machine asking."""
    now = time.localtime(at)
    day = (now.tm_mon, now.tm_mday)
    return day >= SEASON_START or day <= SEASON_END


def _plain(text) -> str:
    text = unicodedata.normalize("NFKD", str(text or "")).lower()
    text = "".join(c for c in text if not unicodedata.combining(c)).translate(_APOSTROPHES)
    # "Jingle-Bells" is two words; a spaced hyphen stays, as it starts a tail such as " - Live"
    return re.sub(r"(?<=\w)[-_](?=\w)", " ", text)


def _christmas_genre(genre) -> bool:
    """Apple's genre names: "Christmas", "Christmas: Pop", "Holiday". Not "Holiday: Hanukkah"."""
    g = _plain(genre).strip()
    return g == "holiday" or g.startswith("christmas") or g == "holiday: christmas"


def is_christmas(entry: dict) -> bool:
    """Does this song log entry look like Christmas music?"""
    return (_christmas_genre(entry.get("genre"))
            or _known_christmas_song(entry)
            or any(_WORDS.search(_plain(entry.get(key))) for key in ("title", "album")))


def recent_songs(entries: Iterable[dict], at: float) -> List[dict]:
    """The songs (never programmes) among `entries` (newest first) that began in the last RECENT
    seconds, at most LAST_SONGS of them."""
    found = []
    for entry in entries:
        began = entry.get("started") or entry.get("seen")
        if entry.get("kind") == PROGRAMME or not began or at - began > RECENT:
            continue
        found.append(entry)
        if len(found) == LAST_SONGS:
            break
    return found


def christmas_badge(entries: Iterable[dict], at: float, was_on: bool = False) -> Optional[dict]:
    """The tree for one station, or None. `was_on` is whether it had it last time."""
    if not in_season(at):
        return None
    songs = recent_songs(entries, at)
    if len(songs) < MIN_SONGS:
        return None
    merry = sum(1 for song in songs if is_christmas(song))
    if merry / len(songs) < (OFF_SHARE if was_on else ON_SHARE):
        return None
    return {"id": CHRISTMAS, "name": "Christmas music",
            "reason": f"{merry} of the last {len(songs)} songs were Christmas music"}


def station_badges(entries: Iterable[dict], at: float, had: Iterable[dict] = ()) -> List[dict]:
    """Every badge a station has now. `entries` is its song log, newest first; `had` is what this
    returned for it last time (nothing after a restart)."""
    entries = list(entries)
    was = {badge.get("id") for badge in had}
    return [badge for badge in (christmas_badge(entries, at, CHRISTMAS in was),) if badge]
