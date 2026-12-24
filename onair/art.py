"""Cover art for a song whose station sends none, from MusicBrainz and the Cover Art Archive.

The station's own art wins: `subject` asks for nothing when the feed gave some. The exception is a
station with the `art_first` trait set to "lookup", which is looked up all the same: what is found
goes on the card, and its own picture only where nothing is (live.station_row). The one
rule besides that is that no art is better than wrong art, so a match has to be exact on the title,
agree on the artist, and be a sleeve that is the artist's own: a various-artists collection, a
compilation or a live recording counts only when the feed names that very album. Where a feed's
"artist" is the composer (the `artist_is` trait), any recording of the piece would pass those
tests and almost none of them is the one playing, so nothing is looked up.

A feed that names a remix ("(... Remix)", " - ... Mix") gets a sleeve only from a release holding
that very remix (`remix_of`). "(Remastered)", "(Remastered Mix)", "(Live)", "(Radio Edit)" and "(Single Version)" name
no remix.

MusicBrainz is asked at most about once a second, as it requires (musicbrainz.org/doc/
MusicBrainz_API/Rate_Limiting), and often answers that it is busy (503, for everyone at once, with a
`Retry-After`). That is neither a miss nor a failure (`Busy`): nothing is asked until the time it
names, and the song is asked about again, ever less often, for as long as it is on a card. The archive is only asked whether a sleeve is there. The address handed to a page
is the archive's own, which leads to its copy on archive.org, so a visitor sends nothing but the
request for the picture.

A station's own picture is sometimes far smaller than the page draws it. For the two hosts that
keep a larger copy at an address that can be worked out, `larger` names it, and the card carries
both: the page asks for the larger and falls back to the feed's own, so nothing here has to ask
whether it is there.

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
from typing import Callable, Dict, List, NamedTuple, Optional

from onair import nowplaying
from onair.stations import Station

# MusicBrainz wants a way to reach whoever asks: the project's address, never a person's (Miles, 22 Dec 2026)
USER_AGENT = "OnAir/1.0 ( https://github.com/macamp0328/wiim-radio )"
SEARCH = "https://musicbrainz.org/ws/2/recording?"
COVER = "https://coverartarchive.org/release-group/{}/front-500"    # 500 px: enough for a lock screen
GAP = 1.1                   # seconds between two requests to MusicBrainz
BUSY_WAIT = 2.0             # and before asking again when it says it is busy
TRIES = 3                   # requests in one lookup that are told "busy" before it gives up
PATIENT = 5.0               # the longest a lookup waits its turn; told to wait more, it gives up
BUSY_STEP = 5.0             # seconds before a busy song is asked about again, times the busy lookups
BUSY_MOST = 30.0            # and never longer than this
BUSY_LOOKUPS = 40           # busy lookups of one song, some twenty minutes, before it is left alone
LOOKUPS = 3                 # lookups of one song that may fail before it is left alone
RETRY_AFTER = 60            # seconds before a failed lookup is tried again, times the failures so far
SLEEVES = 3                 # candidates whose sleeve is asked for
KEPT = 500                  # answers kept in memory
HOLD = 60                   # seconds a station's own picture is kept off a card while ours is looked for

_NOT_ITS_OWN = {"compilation", "live", "remix", "dj-mix", "mixtape/street", "demo", "interview", "spokenword"}
_TYPES = {"album": 0, "ep": 1, "single": 2}
_JOINER = re.compile(r"&|,|/|\+|;|\b(?:and|with|x|vs)\b", re.I)       # between one name and the next
_GUEST = re.compile(r"\b(?:feat|ft|featuring)\b", re.I)                  # as `nowplaying.words` cuts it
_LAST_FIRST = re.compile(r"^\s*([\w'-]+),\s+([\w'-]+)\s*$")     # "Stevens, Sufjan", as some DJs type it
_EXTRA = re.compile(r"[(\[]([^)\]]*)[)\]]|\s[-–]\s+(.*)$")     # "(...)", "[...]" and a " - ..." tail
_REMIX = re.compile(r"\b(?:remix(?:ed)?|rmx|rework(?:ed)?|refix)\b", re.I)
_MIX = re.compile(r"\bmix\b", re.I)                      # a "Dub Mix" is a remix, a "Radio Mix" is not:
_PLAIN_MIX = re.compile(r"\b(?:original|album|single|radio|mono|monaural|stereo|main|lp|remaster(?:ed)?)\b|\b5\.1\b", re.I)
_NOT_A_NAME = {"remix", "remixed", "rmx", "rework", "reworked", "refix", "mix", "edit", "version", "extended",
               "radio", "a", "s"}                  # what is left of a remix's name says who made it


# A small picture's address, by the host's registered domain: the end of its path, and that end made larger
_LARGER = {
    "mzstatic.com": (re.compile(r"/(\d+)x\1bb\.(jpg|png)$"),                    # Apple: ".../150x150bb.jpg"
                     lambda m: f"/600x600bb.{m[2]}" if int(m[1]) < 600 else m[0]),
    "archive.org": (re.compile(r"_thumb250\.jpg$"), lambda m: "_thumb500.jpg"),    # the archive's sleeves
}


def larger(url) -> str:
    """Where the larger copy of a feed's picture would be, or "" when there is none to work out: another
    host, an address of any other shape, or a picture that is large already."""
    try:
        parts = urllib.parse.urlsplit(url)
        host = parts.hostname or ""
    except (AttributeError, TypeError, ValueError):
        return ""
    if parts.scheme not in ("http", "https") or parts.query or parts.fragment:
        return ""
    for domain, (end, made) in _LARGER.items():
        if host == domain or host.endswith("." + domain):
            path = end.sub(made, parts.path)
            return "" if path == parts.path else urllib.parse.urlunsplit(parts._replace(path=path))
    return ""


class Song(NamedTuple):
    artist: str
    title: str
    album: str

    @property
    def key(self) -> str:
        """Ends in a mark for a remix, so that an answer kept before remixes were told apart is not used."""
        key = "\n".join(part.lower() for part in self)
        return key if remix_of(self.title) is None else f"{key}\nremix"


def _remix_name(extra: str) -> Optional[frozenset]:
    """Who made the remix an extra names (none for a bare "Remix"), or None when it names no remix."""
    extra = _GUEST.split(extra)[0]                  # "feat. Mix Master" is a guest, not a mix
    if not (_REMIX.search(extra) or (_MIX.search(extra) and not _PLAIN_MIX.search(extra))):
        return None
    return frozenset(nowplaying.words(extra)) - _NOT_A_NAME


def remix_of(title: str) -> Optional[frozenset]:
    """`_remix_name` of the first of a title's extras that names a remix, or None."""
    for found in _EXTRA.finditer(title or ""):
        name = _remix_name(found[1] or found[2] or "")
        if name is not None:
            return name
    return None


def subject(st: Station, info: dict) -> Optional[Song]:
    """The song in a card's answer that wants art looked up, or None: it has art already and its
    station's own comes first, or it is a programme, a break or talk, or nothing a catalogue could
    be sure of."""
    if ((info.get("art") and st.trait("art_first") == "station") or info.get("note") or info.get("kind") == nowplaying.PROGRAMME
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
    remix = remix_of(song.title)
    if not want or not title:
        return []
    found: Dict[str, tuple] = {}
    for recording in data.get("recordings") or []:
        performer = _credit(recording.get("artist-credit"))
        if nowplaying._song(recording.get("title") or "") != title or not _same_artist(artist, performer):
            continue
        partly = set(nowplaying.words(performer)) != want
        live_take = re.search(r"\blive\b", recording.get("disambiguation") or "", re.I) is not None
        takes = {remix_of(recording.get("title") or ""), _remix_name(recording.get("disambiguation") or "")}
        for release in recording.get("releases") or []:
            if remix is not None and remix not in takes and remix_of(release.get("title") or "") != remix:
                continue                    # not the remix playing, so not its sleeve
            group = release.get("release-group") or {}
            if not group.get("id") or release.get("status") not in (None, "Official"):
                continue
            named = _same_album(album, release.get("title") or "")
            if not named:
                kinds = {str(k).lower() for k in group.get("secondary-types") or []}
                if live:
                    kinds.discard("live")
                if remix is not None:
                    kinds.discard("remix")
                credit = _credit(release.get("artist-credit"))     # given only where it differs
                if kinds & _NOT_ITS_OWN or (live_take and not live) or (credit and not _same_artist(artist, credit)):
                    continue
            rank = (not named, partly, _TYPES.get(str(group.get("primary-type")).lower(), 3), release.get("date") or "9999")
            if group["id"] not in found or rank < found[group["id"]]:
                found[group["id"]] = rank
    return sorted(found, key=found.get)


def search_url(song: Song, with_album: bool, studio: bool = False) -> str:
    """The search for a recording of the song: with `with_album` only those on the album named, and
    with `studio` none that is on a live release."""
    plain = lambda text: re.sub(r"[(\[].*?[)\]]", " ", text)
    title = _GUEST.split(plain(song.title.split(" - ")[0]))[0]
    said = lambda text: '"' + " ".join(text.replace("\\", " ").replace('"', " ").split()) + '"'
    names = " AND ".join(nowplaying.words(_artist(song.artist)))
    query = f"recording:{said(title)} AND artist:({names})"
    if with_album:
        query += f" AND release:{said(plain(song.album))}"
    if studio:
        query += " AND NOT secondarytype:live"
    return SEARCH + urllib.parse.urlencode({"query": query, "fmt": "json", "limit": 100})


# ---- the catalogues -----------------------------------------------------------
class _NoFollow(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None                 # the archive's redirect is the answer: there is a sleeve


class Busy(Exception):
    """MusicBrainz would not answer just now. It says nothing about the song. `wait` is the seconds
    its `Retry-After` named."""

    def __init__(self, wait: float = 0.0):
        super().__init__(f"MusicBrainz is busy (Retry-After {wait:g} s)")
        self.wait = wait


_turn = threading.Lock()
_asked_at = 0.0
_hold = 0.0                                     # asked nothing before this, after a "busy"
_answered: Dict[tuple, tuple] = {}              # searches that did answer, so none is asked twice


def _retry_after(e: urllib.error.HTTPError) -> float:
    try:
        return max(0.0, float(e.headers.get("Retry-After")))
    except (AttributeError, TypeError, ValueError):
        return 0.0


def _open(url: str, method: str, timeout: float):
    request = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
    opener = urllib.request.build_opener(_NoFollow, urllib.request.HTTPSHandler(context=nowplaying._TLS))
    return opener.open(request, timeout=timeout)


def search(url: str, timeout: float = 6) -> dict:
    """One MusicBrainz search, in turn with every other. Raises `Busy` when it keeps saying so."""
    global _asked_at, _hold
    wait = 0.0
    for _ in range(TRIES):
        with _turn:
            now = time.monotonic()
            pause = max(_asked_at + GAP, _hold) - now
            if pause > PATIENT:
                raise Busy(pause)
            time.sleep(max(0.0, pause))
            _asked_at = time.monotonic()
        try:
            with _open(url, "GET", timeout) as answer:
                return json.loads(answer.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503):
                raise
            wait = _retry_after(e)
            _hold = time.monotonic() + max(BUSY_WAIT, wait)
            if wait > PATIENT:
                break
    raise Busy(wait)


def _groups(song: Song, with_album: bool, studio: bool = False) -> tuple:
    """`candidates` of one search, and whether MusicBrainz held results back (it sends 100 at most).
    An answer is kept, so that a lookup cut short by a busy catalogue takes up where it left off."""
    url = search_url(song, with_album, studio)
    found = _answered.get((url, song.key))
    if found is None:
        data = search(url)
        found = candidates(data, song), (data.get("count") or 0) > len(data.get("recordings") or [])
        if len(_answered) >= KEPT:
            _answered.clear()
        _answered[(url, song.key)] = found
    return found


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
    cut = False
    if nowplaying.words(song.album):
        groups = _groups(song, True)[0]
    if not groups:
        groups, cut = _groups(song, False)
    url = _sleeve(groups[:SLEEVES])
    # A much played song has more recordings than one answer holds, mostly concerts, and which
    # hundred come back changes from one asking to the next: ask again without the live ones.
    if not url and cut:
        studio = _groups(song, False, studio=True)[0]
        url = _sleeve([group for group in studio if group not in groups[:SLEEVES]][:SLEEVES])
    return url


def _sleeve(groups: List[str]) -> str:
    """The first of these release groups' sleeves that the archive has, or ""."""
    for group in groups:
        url = COVER.format(group)
        if has_sleeve(url):
            return url
    return ""


# ---- looked up in the background ------------------------------------------------
class Finder:
    """Cover art for a server that stays up (the Mac dashboard). `want` says what song a station's
    card shows now and returns at once; `known` says what has been found. One thread does the
    looking, so the catalogues are asked one thing at a time, and only about songs that are on a
    card: the one asked about least goes first. Answers, misses among them, are kept in memory."""

    def __init__(self, look: Callable[[Song], str] = find):
        self._look = look
        self._found: Dict[str, str] = {}
        self._failed: Dict[str, int] = {}
        self._busy: Dict[str, int] = {}
        self._after: Dict[str, float] = {}          # key: not asked about before this
        self._on: Dict[str, Song] = {}              # station: the song its card shows
        self._changed = threading.Condition()
        self._working = False

    def known(self, song: Optional[Song]) -> Optional[str]:
        """The sleeve found for the song, "" for none, or None while it is still to be found out."""
        with self._changed:
            return self._found.get(song.key) if song else ""

    def want(self, station: str, song: Optional[Song]) -> None:
        with self._changed:
            if song:
                self._on[station] = song
            else:
                self._on.pop(station, None)
            if not self._working and self._open():
                self._working = True
                threading.Thread(target=self._work, daemon=True).start()
            self._changed.notify_all()

    def _open(self) -> List[Song]:
        """The songs on a card that are still to be found out. Call it with the lock held."""
        return [song for song in self._on.values()
                if song.key not in self._found and self._failed.get(song.key, 0) < LOOKUPS
                and self._busy.get(song.key, 0) < BUSY_LOOKUPS]

    def _next(self) -> Optional[Song]:
        """The next song to ask about, waiting until one is due; None when there is none left."""
        with self._changed:
            while True:
                songs = self._open()
                if not songs:
                    self._working = False
                    return None
                now = time.monotonic()
                due = [s for s in songs if self._after.get(s.key, 0.0) <= now]
                if due:
                    return min(due, key=lambda s: self._busy.get(s.key, 0) + self._failed.get(s.key, 0))
                self._changed.wait(min(self._after[s.key] for s in songs) - now)

    def _work(self) -> None:
        while True:
            song = self._next()
            if not song:
                return
            url, busy = None, None
            try:
                url = self._look(song)
            except Busy as e:
                busy = e
            except Exception:
                pass
            with self._changed:
                if len(self._found) > KEPT or len(self._after) > KEPT:
                    for kept in (self._found, self._failed, self._busy, self._after):
                        kept.clear()
                if url is not None:
                    self._found[song.key] = url
                elif busy:
                    times = self._busy[song.key] = self._busy.get(song.key, 0) + 1
                    self._after[song.key] = time.monotonic() + max(busy.wait, min(BUSY_MOST, BUSY_STEP * times))
                else:
                    times = self._failed[song.key] = self._failed.get(song.key, 0) + 1
                    self._after[song.key] = time.monotonic() + RETRY_AFTER * times
