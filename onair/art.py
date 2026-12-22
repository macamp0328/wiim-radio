"""Cover art for a song whose station sends none, from MusicBrainz and the Cover Art Archive.

The station's own art always wins: `subject` asks for nothing when the feed gave some. The one
rule besides that is that no art is better than wrong art, so a match has to be exact on the title,
agree on the artist, and be a sleeve that is the artist's own: a various-artists collection, a
compilation or a live recording counts only when the feed names that very album. Where a feed's
"artist" is the composer (the `artist_is` trait), any recording of the piece would pass those
tests and almost none of them is the one playing, so nothing is looked up.

MusicBrainz is asked at most about once a second, as it requires (musicbrainz.org/doc/
MusicBrainz_API/Rate_Limiting), and often answers that it is busy; that is no miss, and the song is
tried again later. The archive is only asked whether a sleeve is there. The address handed to a page
is the archive's own, which leads to its copy on archive.org, so a visitor sends nothing but the
request for the picture.

Nothing here is waited for: the Mac looks up on a thread of its own (`Finder`), and the hosted
poller after it has written the cards. tests/test_art.py scores the matching against real plays.

Standard library only.
"""
import json
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import deque
from typing import Callable, Dict, List, NamedTuple, Optional

from onair import nowplaying
from onair.stations import Station

USER_AGENT = "OnAir/1.0 (internet radio cover art lookup)"
SEARCH = "https://musicbrainz.org/ws/2/recording?"
COVER = "https://coverartarchive.org/release-group/{}/front-500"    # 500 px: enough for a lock screen
GAP = 1.1                   # seconds between two requests to MusicBrainz
BUSY_WAIT = 2.0             # and before asking again when it says it is busy
TRIES = 3                   # requests in one lookup that are told "busy" before it gives up
LOOKUPS = 3                 # lookups of one song that may fail before it is left alone
RETRY_AFTER = 60            # seconds before a failed lookup is tried again, times the failures so far
SLEEVES = 3                 # candidates whose sleeve is asked for
KEPT = 500                  # answers kept in memory

_NOT_ITS_OWN = {"compilation", "live", "remix", "dj-mix", "mixtape/street", "demo", "interview", "spokenword"}
_TYPES = {"album": 0, "ep": 1, "single": 2}
_JOINER = re.compile(r"&|,|/|\+|;|\b(?:and|with|x|vs)\b", re.I)       # between one name and the next
_GUEST = re.compile(r"\b(?:feat|ft|featuring)\b", re.I)                  # as `nowplaying.words` cuts it
_LAST_FIRST = re.compile(r"^\s*([\w'-]+),\s+([\w'-]+)\s*$")     # "Stevens, Sufjan", as some DJs type it


class Song(NamedTuple):
    artist: str
    title: str
    album: str

    @property
    def key(self) -> str:
        return "\n".join(part.lower() for part in self)


def subject(st: Station, info: dict) -> Optional[Song]:
    """The song in a card's answer that wants art looked up, or None: it has art already, or it is
    a programme, a break or talk, or nothing a catalogue could be sure of."""
    if (info.get("art") or info.get("note") or info.get("kind") == nowplaying.PROGRAMME
            or not info.get("title") or not info.get("artist") or st.trait("artist_is") == "composer"):
        return None
    return Song(str(info["artist"]), str(info["title"]), str(info.get("album") or ""))


# ---- matching -----------------------------------------------------------------
def _artist(artist: str) -> str:
    flipped = _LAST_FIRST.match(artist)
    return f"{flipped[2]} {flipped[1]}" if flipped else artist


def _same_artist(artist: str, credit: str) -> bool:
    """The same words, or the shorter name is whole names out of the longer: "Orville Peck" is in
    "Orville Peck & Beck", but "Air" is not in "Air Supply"."""
    want, got = set(nowplaying.words(artist)), set(nowplaying.words(credit))
    if not want or not got:
        return False
    if want == got:
        return True
    short, longer = (want, credit) if want < got else (got, artist)
    names = [set(nowplaying.words(name)) for name in _JOINER.split(longer)]
    return set().union(*[name for name in names if name <= short]) == short


def _same_album(album: List[str], release: str) -> bool:
    got = nowplaying.words(release)
    return bool(album) and (got == album or (len(album) > 1 and got[:len(album)] == album))


def _credit(credits) -> str:
    return " & ".join(str(c.get("name") or "") for c in credits or [])


def candidates(data: dict, song: Song) -> List[str]:
    """The release groups in a MusicBrainz recording search whose sleeve would be right for the
    song, best first: the album the feed names, then a credit that is the artist's very name before
    one that only holds it ("Bush" is in "Kate Bush"), then an album before an EP or a single, then
    the earliest."""
    artist, title = _artist(song.artist), nowplaying._song(song.title)
    want = set(nowplaying.words(artist))
    album = nowplaying.words(song.album)
    live = re.search(r"\blive\b", f"{song.title} {song.album}", re.I) is not None
    if not want or not title:
        return []
    found: Dict[str, tuple] = {}
    for recording in data.get("recordings") or []:
        performer = _credit(recording.get("artist-credit"))
        if nowplaying._song(recording.get("title") or "") != title or not _same_artist(artist, performer):
            continue
        partly = set(nowplaying.words(performer)) != want
        live_take = re.search(r"\blive\b", recording.get("disambiguation") or "", re.I) is not None
        for release in recording.get("releases") or []:
            group = release.get("release-group") or {}
            if not group.get("id") or release.get("status") not in (None, "Official"):
                continue
            named = _same_album(album, release.get("title") or "")
            if not named:
                kinds = {str(k).lower() for k in group.get("secondary-types") or []}
                if live:
                    kinds.discard("live")
                credit = _credit(release.get("artist-credit"))     # given only where it differs
                if kinds & _NOT_ITS_OWN or (live_take and not live) or (credit and not _same_artist(artist, credit)):
                    continue
            rank = (not named, partly, _TYPES.get(str(group.get("primary-type")).lower(), 3), release.get("date") or "9999")
            if group["id"] not in found or rank < found[group["id"]]:
                found[group["id"]] = rank
    return sorted(found, key=found.get)


def search_url(song: Song, with_album: bool) -> str:
    """The search for a recording of the song, and with `with_album` only those on the album named."""
    plain = lambda text: re.sub(r"[(\[].*?[)\]]", " ", text)
    title = _GUEST.split(plain(song.title.split(" - ")[0]))[0]
    said = lambda text: '"' + " ".join(text.replace("\\", " ").replace('"', " ").split()) + '"'
    names = " AND ".join(nowplaying.words(_artist(song.artist)))
    query = f"recording:{said(title)} AND artist:({names})"
    if with_album:
        query += f" AND release:{said(plain(song.album))}"
    return SEARCH + urllib.parse.urlencode({"query": query, "fmt": "json", "limit": 100})


# ---- the catalogues -----------------------------------------------------------
class _NoFollow(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None                 # the archive's redirect is the answer: there is a sleeve


_turn = threading.Lock()
_asked_at = 0.0


def _open(url: str, method: str, timeout: float):
    request = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
    opener = urllib.request.build_opener(_NoFollow, urllib.request.HTTPSHandler(context=nowplaying._TLS))
    return opener.open(request, timeout=timeout)


def search(url: str, timeout: float = 6) -> dict:
    """One MusicBrainz search, in turn with every other. Raises if it cannot be had."""
    global _asked_at
    for attempt in range(TRIES):
        with _turn:
            time.sleep(max(0.0, _asked_at + (BUSY_WAIT if attempt else GAP) - time.monotonic()))
            _asked_at = time.monotonic()
        try:
            with _open(url, "GET", timeout) as answer:
                return json.loads(answer.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            if e.code != 503 or attempt == TRIES - 1:
                raise
    raise AssertionError("unreachable")


def has_sleeve(url: str, timeout: float = 6) -> bool:
    """Whether the archive has a front cover at `url`. Raises when it does not say."""
    try:
        with _open(url, "HEAD", timeout):
            return True
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308):
            return True
        if e.code in (400, 404):
            return False
        raise


def find(song: Song) -> str:
    """The address of the song's cover art, or "" when there is none to be sure of. Raises when a
    catalogue cannot be asked, which says nothing about the song."""
    if not nowplaying.words(_artist(song.artist)) or not nowplaying._song(song.title):
        return ""           # "The The", "!!!": nothing to search for, and nothing could match
    groups: List[str] = []
    if nowplaying.words(song.album):
        groups = candidates(search(search_url(song, True)), song)
    if not groups:
        groups = candidates(search(search_url(song, False)), song)
    for group in groups[:SLEEVES]:
        url = COVER.format(group)
        if has_sleeve(url):
            return url
    return ""


# ---- looked up in the background ------------------------------------------------
class Finder:
    """Cover art for a server that stays up (the Mac dashboard). `want` puts a song in line and
    returns at once; `known` says what has been found. One thread does the looking, so the
    catalogues are asked one thing at a time. Answers, misses among them, are kept in memory."""

    def __init__(self, look: Callable[[Song], str] = find):
        self._look = look
        self._found: Dict[str, str] = {}
        self._failed: Dict[str, tuple] = {}          # key: (how often, not before)
        self._line: deque = deque()
        self._waiting: set = set()
        self._lock = threading.Lock()
        self._working = False

    def known(self, song: Optional[Song]) -> str:
        with self._lock:
            return self._found.get(song.key, "") if song else ""

    def want(self, song: Optional[Song]) -> None:
        if not song:
            return
        with self._lock:
            times, after = self._failed.get(song.key, (0, 0.0))
            if (song.key in self._found or song.key in self._waiting or times >= LOOKUPS
                    or time.monotonic() < after):
                return
            self._waiting.add(song.key)
            self._line.append(song)
            if not self._working:
                self._working = True
                threading.Thread(target=self._work, daemon=True).start()

    def _work(self) -> None:
        while True:
            with self._lock:
                if not self._line:
                    self._working = False
                    return
                song = self._line.popleft()
            try:
                url: Optional[str] = self._look(song)
            except Exception:
                url = None
            with self._lock:
                self._waiting.discard(song.key)
                if len(self._found) > KEPT or len(self._failed) > KEPT:
                    self._found.clear()
                    self._failed.clear()
                if url is None:
                    times = self._failed.get(song.key, (0, 0.0))[0] + 1
                    self._failed[song.key] = (times, time.monotonic() + RETRY_AFTER * times)
                else:
                    self._found[song.key] = url
