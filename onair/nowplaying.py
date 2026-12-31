"""Now-playing lookups, one small fetcher per kind of source.

Each feed is split into a pure `parse_*` function (unit tested in tests/) and a thin
fetcher that does the network call. A fetcher returns a dict with any of:
title, artist, album, show, art, note, started, duration, kind, genre. Fetchers may raise; the cache handles that.

`show` is the programme on air where the feed itself names it. For the feeds that do not, the
dashboard adds it from the programme guide (schedule.py) with `with_show`.

`kind` is "programme" when the title is a show, a DJ or a talk segment and not a song. The card
looks the same either way; the song log (history.py) uses it to keep such entries out of a
station's list of songs.

`started` (epoch seconds) and `duration` (seconds) feed the "how far through the song" pie on the
page. They are rough by nature: DJs log late, and the stream reaches the house well behind the
feed (a minute or more on some stations). A station's `delay` trait corrects the part that is steady.

Where stations differ, the code here asks about a trait (`st.trait(...)`, see traits.py) and never
about a station's name.
"""
import difflib
import html
import http.client
import json
import re
import ssl
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, Iterable, Optional, Tuple

from onair import guest, picking
from onair.stations import Station
from onair.traits import SOMETIMES, YES

Info = Dict[str, Any]
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) wiim-dashboard/1.0"
_TLS = ssl.create_default_context()


def _stream_tls() -> ssl.SSLContext:
    """For the titles in a stream alone. WMSE's stream server (24 Dec 2026) offers only AES-GCM with an RSA key
    exchange, which Python leaves out for its lack of forward secrecy: no matter for a public broadcast.
    Certificates are checked as everywhere else."""
    context = ssl.create_default_context()
    usual = [c["name"] for c in context.get_ciphers() if not c["name"].startswith("TLS_")]      # 1.3's are always on
    context.set_ciphers(":".join([*usual, "AES256-GCM-SHA384", "AES128-GCM-SHA256"]))
    return context


_STREAM_TLS = _stream_tls()


def check_tls() -> None:
    """Some Python installs on macOS ship without root certificates. The feeds are public,
    read-only track listings, so rather than show an empty dashboard, warn and carry on unverified."""
    global _TLS, _STREAM_TLS
    try:
        urllib.request.urlopen("https://api.kexp.org/v2/", timeout=6, context=_TLS).close()
    except urllib.error.URLError as e:
        if isinstance(e.reason, ssl.SSLCertVerificationError):
            print("Warning: this Python has no root certificates; station feeds will be fetched without "
                  "certificate checks. Fix: run 'Install Certificates.command' from your Python folder.")
            _TLS = _STREAM_TLS = ssl._create_unverified_context()
    except Exception:
        pass
BREAK_MARKER = "WILL CONTINUE AFTER"   # ad-insertion placeholder some streams send as the title
NOT_A_SONG = "RETURN_TO_PROGRAM"       # and one that only says the programme is back on
ADVERT = "advert"                      # "Advert - Advert": the stream is in an advert (WQXR, 22 Dec 2026)
PROGRAMME = "programme"                # the `kind` of an answer that names a show, not a song
NOTHING = "Nothing reported right now"  # the note when a feed answers and names neither a song nor a show


def http_get(url: str, timeout: float = 6, headers: Optional[Dict[str, str]] = None) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout, context=_TLS) as r:
        return r.read().decode("utf-8", "replace")


def http_json(url: str, timeout: float = 6):
    return json.loads(http_get(url, timeout))


# ---- Track timing ------------------------------------------------------------
def to_epoch(text, tz: str = "") -> Optional[float]:
    """A feed's timestamp as seconds since 1970, or None if it cannot be read.
    `tz` is the station's zone, for the feeds that give local time with no UTC offset."""
    text = str(text or "").strip()
    text = re.sub(r"Z$", "+00:00", text)
    text = re.sub(r"([+-]\d\d)(\d\d)$", r"\1:\2", text)             # -0600 -> -06:00
    text = re.sub(r"^(\d\d)-(\d\d)-(\d{4}) ", r"\3-\1-\2 ", text)    # Composer writes month-day-year
    try:
        when = datetime.fromisoformat(text)
        if when.tzinfo is None:
            from zoneinfo import ZoneInfo
            when = when.replace(tzinfo=ZoneInfo(tz))   # no zone given: raises, and the time is unusable
        return when.timestamp()
    except Exception:
        return None


def clock_seconds(text) -> Optional[int]:
    """ "4:26" or "1:02:03" as seconds, or None."""
    if not re.fullmatch(r"\d+(:\d\d){1,2}", str(text or "")):
        return None
    total = 0
    for part in str(text).split(":"):
        total = total * 60 + int(part)
    return total


def _timing(started, seconds=None, per_second: float = 1) -> Info:
    """Only the parts a feed really gave, so a card without timing stays exactly as it was."""
    out: Info = {}
    if started:
        out["started"] = round(started)
    try:
        if seconds and float(seconds) > 0:
            out["duration"] = round(float(seconds) / per_second)
    except (TypeError, ValueError):
        pass
    return out


# ---- ICY (metadata embedded in the audio stream) ---------------------------
OPENING_ADVERT = "adw_ad='true'"      # beside an empty title while a new listener is played an advert
READ_ON = 2                           # seconds for which a look reads on past a line that names no song. The Drop's server sent
                                      # its 14 in half a second (31 Dec 2026); a second look may take 4 in all (hosted/poller.py)
ADVERT_PATIENCE = 20                  # seconds; WNXP's took 13 to 18 (23 Dec 2026)
ADVERT_EVERY = 1800                   # each advert is a play the station is credited with and nobody heard: one
                                      # in half an hour at most (Miles, 23 Dec 2026), and none is set off knowingly


class AdvertAgain(Exception):
    """The stream opens with an advert, and it is not time for another. Often it was not even asked."""

    def __init__(self):
        super().__init__("the stream opens with an advert, and there was one in the last half hour")


def read_icy_title(url: str, timeout: float = 6, sit_through: bool = False) -> str:
    """The title alone, as `read_icy` finds it."""
    return read_icy(url, timeout, sit_through)[0]


def _next_text(r, interval: int) -> Optional[bytes]:
    """The text a stream lays in after its next piece of sound, b"" where there is none, None where the stream ends."""
    if len(r.read(interval)) < interval:
        return None
    size = r.read(1)
    return r.read(size[0] * 16) if size else None


def _title_and_url(said: bytes) -> Tuple[str, str]:
    title, beside = (re.search(rb"%b='(.*?)';" % key, said) for key in (b"StreamTitle", b"StreamUrl"))
    return _stream_text(title), _stream_text(beside)


def _wait_at_most(r, seconds: float) -> None:
    """Let an open answer keep silent for so long and no longer. Python has no open way to its socket."""
    sock = getattr(getattr(getattr(r, "fp", None), "raw", None), "_sock", None)
    if sock is not None:
        sock.settimeout(seconds)


def _read_on(r, interval: int, no_song: Callable[[str], bool]) -> Optional[Tuple[str, str]]:
    """The next title in an open stream that names a song, if one comes within READ_ON seconds. A server that stalls
    is not waited for longer: the poller's second look has 4 seconds for all of it, and would lose what it has."""
    end = time.monotonic() + READ_ON
    try:
        while (left := end - time.monotonic()) > 0:
            _wait_at_most(r, left)
            said = _next_text(r, interval)
            if said is None:
                break
            if said and not no_song(_title_and_url(said)[0]):
                return _title_and_url(said)
    except (OSError, http.client.HTTPException):
        pass                    # the look has its answer already
    return None


def read_icy(url: str, timeout: float = 6, sit_through: bool = False,
             no_song: Optional[Callable[[str], bool]] = None) -> Tuple[str, str]:
    """Return the StreamTitle from a Shoutcast/Icecast stream and the StreamUrl beside it, "" for either
    it does not send.

    A server sends a new listener its last seconds of sound at once, each with the title of its time, so what comes
    first may be 14 seconds old (The Drop). `no_song` says of a title that it names no song: then the rest of those
    seconds is read too, since the next song may be named in them already (#568).

    `sit_through` is for a stream that names its songs only once its opening advert is over: it is
    listened to until then, and a TimeoutError says that the advert went on for too long. That is done
    once in ADVERT_EVERY seconds at most. An advert met sooner raises AdvertAgain at once, and the
    stream is left alone for ADVERT_EVERY seconds from then, since the next connection would only set
    off another.

    Such a stream knows a listener by address and User-Agent, or by a `listenerId` in the address it is asked at. The
    hosted functions, which are given a new address again and again, all send the same one (`guest.listener`), so that a
    new one of them is no new listener. One that finds no advert sat through under that name leaves the stream alone
    until the last advert is ADVERT_EVERY seconds ago (`guest.resting`)."""
    job = f"advert at {urllib.parse.urlsplit(url).netloc}"
    if sit_through and guest.resting(job):
        raise AdvertAgain()
    if sit_through and guest.listener():
        url += ("&" if "?" in url else "?") + urllib.parse.urlencode({"listenerId": guest.listener()})
    req = urllib.request.Request(url, headers={"Icy-MetaData": "1", "User-Agent": USER_AGENT})
    end = time.monotonic() + ADVERT_PATIENCE
    with urllib.request.urlopen(req, timeout=timeout, context=_STREAM_TLS) as r:
        interval = int(r.headers.get("icy-metaint") or 0)
        if not interval:
            return "", ""
        blocks, in_advert = 0, False
        while blocks < 2 or in_advert:
            if in_advert and time.monotonic() > end:
                raise TimeoutError("the stream was still in its opening advert")
            blocks += 1
            said = _next_text(r, interval)
            if said is None:
                break
            if said:
                if sit_through and OPENING_ADVERT.encode() in said:
                    if not in_advert and not guest.once(job, ADVERT_EVERY):
                        guest.rest(job, ADVERT_EVERY, everyone=True)
                        raise AdvertAgain()
                    in_advert = True
                    continue
                if in_advert:
                    guest.now_known(job, ADVERT_EVERY)
                if sit_through:
                    guest.answered(job)
                title, beside = _title_and_url(said)
                newer = _read_on(r, interval, no_song) if no_song and no_song(title) else None
                return newer or (title, beside)
    return "", ""


def _stream_text(found: Optional["re.Match[bytes]"]) -> str:
    """What a stream says in one field. UTF-8, and where it cannot be that, the older spelling of Windows. One that
    only breaks off in the middle of a letter, with others in UTF-8 before it, was cut short: it loses that letter."""
    said = found.group(1) if found else b""
    try:
        return said.decode("utf-8").strip()
    except UnicodeDecodeError as e:
        cut = e.reason == "unexpected end of data" and not said[:e.start].isascii()
        return (said.decode("utf-8", "ignore") if cut else said.decode("cp1252", "replace")).strip()


def parse_icy_length(beside: str) -> Info:
    """The song's length out of a StreamUrl such as 'isrc=USEE10607346&label=Strut&duration=00:07:18' (WNCU)."""
    m = re.search(r"(?:^|&)duration=(\d+(?::\d\d){1,2})(?:&|$)", beside)
    return _timing(None, clock_seconds(m.group(1)) if m else None)


def parse_icy_picture(beside: str) -> Info:
    """The picture out of a StreamUrl such as 'picture=https://example.org/m/29619a35.jpg' (The Drop)."""
    m = re.search(r"(?:^|&)picture=(https://[^\s&]+)", beside)
    return _cover(m.group(1)) if m else {}


def _between_quotes(text: str) -> str:
    return text[1:-1].strip() if len(text) > 2 and text[0] == text[-1] == '"' else text


def parse_title_by_artist(text: str) -> Info:
    """'"Song" by Artist on Show on WFMU', and the same without the quotes and the call sign (WKCR).
    The joining words are always in small letters and no show there has them in its name (120 shows
    looked at, 23 Dec 2026), so it is cut at the last of each. Anything else is not a song, and nor is
    'Your DJ speaks over "Song" by Artist on Show on WFMU': a station that signs its text with its call
    sign has every song wholly in quotes."""
    text, signed = re.subn(r"\s+on [WK][A-Z]{2,3}$", "", text.strip())
    song, on, show = text.rpartition(" on ")
    title, by, artist = (song if on else text).rpartition(" by ")
    whole, artist = title.strip(), artist.strip()
    title = _between_quotes(whole)
    if by and title and artist and not (signed and title == whole):
        return {"title": title, "artist": artist, "show": show.strip()}
    return {"show": show.strip()} if on else {}


# Performers as WFMT writes them: "Royal Phil Orch/Andre Previn", "Anthony McGill, cl; Yo-Yo Ma, vc". The words
# are its short forms, since a work's own name may have the whole ones ("Concerto for Orchestra").
_PERFORMERS = re.compile(r"\b(?:Orch|Cho|Sym|Phil|Ens|Qt)\b|, (?:p|v|va|vc|db|cl|fl|ob|bn|hn|tr|g|gtr|hp|hpd|org|s|ms|t|br|b)(?=;|/|,|$)")


def parse_composer_work(text: str) -> Info:
    """'Composer - work - performers - album - label' (WFMT). As WQXR's feed is read, the performers go
    where a song's album would: they are what tells one recording from another. A work may have " - " in
    its own name, so the last three are counted from the end, unless an earlier part reads as performers: an
    album or a label may have a " - " too. Fewer parts than five are not a piece. A programme comes with every other part empty:
    ' - Live from London -  -  - '."""
    parts = [p.strip() for p in f" {text} ".split(" - ")]
    if len(parts) > 1 and parts[1] and not any(parts[:1] + parts[2:]):
        return {"show": parts[1]}
    if len(parts) < 5 or not parts[0] or not parts[1]:
        return {}
    by = next((i for i in range(2, len(parts) - 3) if _PERFORMERS.search(parts[i])), len(parts) - 3)
    return {"artist": parts[0], "title": " - ".join(parts[1:by]), "album": parts[by]}


# What stands between two names, and is none itself. Any other sign may be one: "!!!", "?" and "@" are bands.
_NO_NAME = re.compile("[\\s\\-\u2010-\u2015_|/.,:;~]*")


def parse_icy(text: str, order: str = "artist-title") -> Info:
    if not text or NOT_A_SONG in text.upper() or _NO_NAME.fullmatch(text):
        return {}
    if BREAK_MARKER in text.upper():
        return {"note": "Station break"}
    parts = [p.strip() for p in f" {text} ".split(" - ")]       # an empty one keeps its place: "Aretha Franklin - "
    if all(p.casefold() == ADVERT for p in parts):    # every part, so a song with the word in its title stays
        return {}
    if order == "title-by-artist":
        return parse_title_by_artist(text)
    if order == "composer-work":
        return parse_composer_work(text)
    if order == "title-by-artist-alone":
        title, by, artist = text.rpartition(" by ")
        return {"title": title.strip(), "artist": artist.strip()} if by and title.strip() and artist.strip() else {}
    if order == "title-hyphen-artist":
        return parse_current_stream(text)
    if len([p for p in parts if p]) < 2:
        return {"title": "".join(parts)}
    if order == "title-artist" and len(parts) > 3:
        # the title has the separator in it ('Haven't You Heard - 12" Version'), so count from the end (#320)
        return {"title": " - ".join(parts[:-2]), "artist": parts[-2], "album": parts[-1]}
    if order == "title-artist":
        return {"title": parts[0], "artist": parts[1], "album": parts[2] if len(parts) > 2 else None}
    return {"artist": parts[0], "title": " - ".join(p for p in parts[1:] if p)}


def show_by_host(st: Station, text: str) -> str:
    """The show, where a "Title-Artist" line is by one of the station's `show_hosts`; else ""."""
    if st.trait("stream_text_order") != "title-hyphen-artist":
        return ""
    line, _, by = text.rpartition("-")
    for host, show in st.trait("show_hosts"):
        if line.strip() and by.strip().casefold() == host.casefold():
            return f"{show} with {host}"
    return ""


_CALL_SIGN = re.compile(r"\b[WK][A-Z]{2,3}\b")


def _names_station(st: Station, name: str) -> bool:
    """Is `name` only the station's own, or a part of it? It needs a word to go by: "!!!" and "The The" have none
    that `words` keeps, and are bands. So may "1" be, and only the whole frequency is the station's."""
    said, own = set(words(name)), set(words(st.name))
    figures = {word for word in own if word.isdigit()}
    return bool(said) and said <= own and (not said <= figures or said == figures)


def _stream_line(st: Station, text: str) -> Info:
    """What a stream's title says, as `parse_icy` reads it. A line by one of the station's `show_hosts` is
    that host's show. A line with more than one hyphen and none to tell title from artist is cut where Apple
    knows the song. A line by the station itself ("Jazz 90.7 - WNCU") is no song: only its show is kept. So is one
    with the station's name for its title, where that has the call sign in it: "The Drop" may be a song."""
    order, text = st.trait("stream_text_order"), in_letters(text)
    info = parse_icy(text, order)
    if order == "title-hyphen-artist":
        show = show_by_host(st, text) if "title" in info else ""
        info = {"show": show} if show else cut_where_known(info)
    title = info.get("title") or ""
    if _names_station(st, info.get("artist") or "") or _CALL_SIGN.search(title) and _names_station(st, title):
        return {"show": info["show"]} if info.get("show") else {}
    return info


def fetch_icy(st: Station) -> Info:
    lag, passed = st.trait("look_lag"), []
    far_back = isinstance(lag, (int, float)) and lag > READ_ON      # else what a look is told first is new enough

    def no_song(said: str) -> bool:
        if _stream_line(st, said).get("artist"):
            return False
        passed.append(said)
        return True
    with guest.visit(urllib.parse.urlsplit(st.url).netloc):
        text, beside = read_icy(st.url, sit_through=waits_for_advert(st), no_song=no_song if far_back else None)
    info = _stream_line(st, text)
    if not info.get("artist"):      # a show or a break: what stands beside it is not a song's
        return info
    length = parse_icy_length(beside) if st.trait("timing") == "length_only" else {}
    # A picture nobody has set beside the real sleeves must not beat our own lookup, so only where that comes first.
    picture = parse_icy_picture(beside) if st.trait("art_first") == "lookup" else {}
    return {**info, **picture, **length, **({"just_in": True} if passed else {})}      # for `live.with_timing`


# ---- NPR station sites: Cadence (current) and Composer (older) -------------
def cadence_hosts(hosts, show: str) -> str:
    """Cadence's `hosts`, a list of names, as one line. "" where it is missing or odd. A name the
    show's title already says ("The Dave Koz Radio Show") is left out."""
    listed = hosts if isinstance(hosts, list) else []
    title = (show or "").lower()
    names = (h.strip() for h in listed if isinstance(h, str))
    return ", ".join(n for n in names if n and n.lower() not in title)


def _cadence_show(data: dict) -> str:
    on = data.get("onNow") or {}
    name = on.get("programName") or ""
    hosts = cadence_hosts(on.get("hosts"), name)
    return name + (f" with {hosts}" if hosts else "")


def parse_cadence_song(data: dict) -> Info:
    """The track on air, or {} when the station is not reporting one."""
    song = data.get("currentlyPlayingSong") or {}
    if not song.get("title"):
        return {}
    started = to_epoch((song.get("start") or {}).get("utc"))
    ended = to_epoch((song.get("end") or {}).get("utc"))
    length = song.get("duration") or ((ended - started) * 1000 if started and ended else None)
    return {"title": song["title"], "artist": ", ".join(song.get("artist") or []), "album": song.get("album"),
            "show": _cadence_show(data), **_timing(started, length, 1000)}


def parse_cadence_program(data: dict) -> Info:
    """The programme on air: the best available for talk stations. When it ends and what follows
    come from the programme guide (schedule.py), which gives them in the phone's own time."""
    on = data.get("onNow") or {}
    if not on.get("programName"):
        return {}
    return {"title": on["programName"], "artist": cadence_hosts(on.get("hosts"), on["programName"]) or None,
            "kind": PROGRAMME}


def fetch_cadence(st: Station) -> Info:
    data = http_json(f"https://cadence.nprstations.org/api/cadence/widget/{st.feed_arg}?show_song=true")
    info = parse_cadence_song(data)
    if not info and not reads_both(st):   # some stations only put the track in the stream itself
        try:
            from_stream = _stream_line(st, read_icy_title(st.url))
        except Exception:
            from_stream = {}
        if from_stream.get("title"):
            info = {**from_stream, "show": _cadence_show(data)}
    return info or parse_cadence_program(data)


def _cover(url) -> Info:
    """A feed's picture of the sleeve, if it really is an address a secure page may load."""
    return {"art": url} if isinstance(url, str) and url.startswith("https://") else {}


def parse_composer(data: dict, tz: str = "") -> Info:
    """Song start times here are the station's local time, hence `tz`."""
    on = data.get("onNow") or {}
    song = on.get("song") or {}
    return {"title": song.get("trackName"), "artist": song.get("artistName"), "album": song.get("collectionName"),
            "show": (on.get("program") or {}).get("name"), **_cover(song.get("AlbumArt")),
            **_timing(to_epoch(song.get("_start_time"), tz), song.get("_duration"), 1000)}


def fetch_composer(st: Station) -> Info:
    return parse_composer(http_json(f"https://api.composer.nprstations.org/v1/widget/{st.feed_arg}/now?format=json"), st.trait("feed_zone"))


# ---- Station-specific APIs --------------------------------------------------
def parse_kexp(data: dict) -> Info:
    plays = data.get("results") or []
    if not plays:
        return {}
    p = plays[0]
    if p.get("play_type") != "trackplay":
        return {"note": "Air break"}
    return {"title": p.get("song"), "artist": p.get("artist"), "album": p.get("album"), "art": p.get("thumbnail_uri"),
            **_timing(to_epoch(p.get("airdate")))}


def fetch_kexp(st: Station) -> Info:
    return parse_kexp(http_json("https://api.kexp.org/v2/plays/?limit=1"))


def fetch_kcrw(st: Station) -> Info:
    j = http_json(f"https://tracklist-api.kcrw.com/{st.feed_arg}/")
    return {"title": j.get("title"), "artist": j.get("artist"), "album": j.get("album"),
            "art": j.get("albumImage"), "show": j.get("program_title"), **_timing(to_epoch(j.get("datetime")))}


def parse_wwoz(j: dict) -> Info:
    return {"title": j.get("song"), "artist": j.get("artist"), "album": j.get("release"),
            **_cover(j.get("image")), **_timing(to_epoch(j.get("start")), j.get("duration"))}


def fetch_wwoz(st: Station) -> Info:
    """WWOZ's site keeps each answer for 30 minutes and hands that copy to everyone who asks for the
    same address, so the plain address named one song for half an hour. The minute in the address
    gets the song on now, and asks the station for a new answer once a minute at most."""
    return parse_wwoz(http_json(f"https://www.wwoz.org/api/tracks/current?_={int(time.time() // 60)}"))


def parse_wqxr(data: dict) -> Info:
    item = data.get("current_playlist_item") or {}
    entry = item.get("catalog_entry") or {}
    info: Info = {"show": (data.get("current_show") or {}).get("title")}
    if entry:
        info.update(title=entry.get("title"), artist=(entry.get("composer") or {}).get("name"),
                    album=(entry.get("ensemble") or {}).get("name"),
                    **_timing(to_epoch(item.get("iso_start_time")), entry.get("length")))
    return info


def fetch_wqxr(st: Station) -> Info:
    info = parse_wqxr(http_json("https://api.wnyc.org/api/v1/whats_on/wqxr/"))
    if not info.get("title"):
        info.update(_stream_line(st, read_icy_title(st.url)))
    return info


def page_data(page: str) -> str:
    """The Current puts its data in the page as JSON inside a script's string. This takes that string's own level of
    escaping off, so that what is left can be read as JSON."""
    return re.sub(r'\\(["\\])', r"\1", page)


def parse_current(page: str) -> Info:
    """The newest play in the data inside The Current's playlist page. Only that one is read, and as JSON: a
    pattern for the whole of it took half a minute, and every other station's look with it, once a key was gone."""
    data = page_data(page)
    plays = re.search(r'"plays":\s*\[\s*(?=\{)', data)
    try:
        play = json.JSONDecoder().raw_decode(data, plays.end())[0] if plays else {}
    except (ValueError, RecursionError):
        return {}
    song = play.get("song")
    if not isinstance(song, dict):
        return {}
    said = lambda key: song[key] if isinstance(song.get(key), str) else None
    if not said("title") or not said("artist"):
        return {}
    return {"title": said("title"), "artist": said("artist"), "art": said("art_url"), "album": said("album"),
            **_timing(to_epoch(play.get("played_at")), clock_seconds(song.get("duration")))}


# The Drop between songs: "@THEDROP303-@SugaBearOnAir", the station's and a DJ's social media names. Both sides,
# each one word: a band or a song may have an @ of its own.
_SOCIAL_NAMES = re.compile(r"@[\w.]+\s*-\s*@[\w.]+")

# The Drop between songs: "The Afternoon Reverie With Mang-Yee-Mang-Yee Reverie", a show and then its host again,
# with a surname at most: "Being With You-You Me At Six" is a song.
_SHOW_WITH_HOST = re.compile(r"(.+ with (.+))-\2(?: \S+)?", re.IGNORECASE)
# And overnight: "Urban Alternative Overnights-Get ready to dive into ... Urban Alternative Overnights. Stay up ...",
# a show and then a blurb that says its name again. Long, and a name of two words or more: a list of artists can be
# long too, and can hold a title of one word ("Future").
_SHOW_WITH_BLURB = re.compile(r"(\S+ .+?)-(?=.{100})(?:.*\W)?\1(?:\W.*)?", re.IGNORECASE)

# And by day: "Radiant Soul Express-DJ Bella Scratch", which has the very shape of a song and may come with a picture as
# songs do. Only the host's name tells it, so each host The Drop's stream has named is listed: add one when a "song"
# keeps coming back between others.
_SHOW_BY_HOST = re.compile(r"(.+)-(DJ Bella Scratch|Indigo Jones|Mang-Yee Reverie)", re.IGNORECASE)
# A recorded show says which one it is: "Lake Knight Radio EPISODE 10-Denver DJ School" (26 Dec 2026). Both a word for
# a show and its number, straight before the hyphen: a song may have either alone. No list of hosts is needed.
_SHOW_EPISODE = re.compile(r"(.*\b(?:radio|show|podcast)\b.*\bepisode\s*#?\s*\d+)\s*-\s*(.+)", re.IGNORECASE)


def parse_current_stream(text: str) -> Info:
    """The Current's MP3 mount says "Title-Artist", with no spaces round the hyphen. With more than one
    hyphen ("Anti-Hero-Taylor Swift") nothing in the text says where to cut, so it stays whole here
    (`cut_where_known` asks Apple). With nothing on
    one side ("The Current-") it is the station naming itself, not a song. A show named with its host,
    with a blurb about it or with its episode's number, is a show."""
    info = parse_icy(text)
    if not info or "note" in info:       # empty, an advert or a break; its song and artist cuts are not ours
        return info
    show = _SHOW_WITH_HOST.fullmatch(text) or _SHOW_WITH_BLURB.fullmatch(text)
    if show:
        return {"show": show.group(1).strip()}
    by_host = _SHOW_BY_HOST.fullmatch(text.strip()) or _SHOW_EPISODE.fullmatch(text.strip())
    if by_host:
        return {"show": f"{by_host[1].strip()} with {by_host[2]}"}
    if _SOCIAL_NAMES.fullmatch(text.strip()):
        return {}
    if text.count("-") != 1:
        return {"title": text}
    title, artist = (p.strip() for p in text.split("-"))
    return {"title": title, "artist": artist} if title and artist else {}


def fetch_current(st: Station) -> Info:
    return parse_current(http_get("https://www.thecurrent.org/playlist/the-current", timeout=8))


def parse_wxpn(rows: list, tz: str = "") -> Info:
    """Song start times here are the station's local time, hence `tz`."""
    if not rows:
        return {}
    r = rows[0]
    info = {"title": r.get("song"), "artist": r.get("artist"), "album": r.get("album"), "art": r.get("image"),
            **_timing(to_epoch(r.get("timeslice"), tz))}
    segment = re.fullmatch(r"\|(.+)\|", (r.get("artist") or "").strip())
    if segment:    # a talk segment, logged in the playlist with the show's name between bars: |World Cafe|
        info.update(artist=segment.group(1).strip(), kind=PROGRAMME)
    return info


def fetch_wxpn(st: Station) -> Info:
    """WXPN publishes one JSON playlist per day, named by the date in Philadelphia (its `feed_zone`)."""
    try:
        from zoneinfo import ZoneInfo
        now = datetime.now(ZoneInfo(st.trait("feed_zone")))
    except Exception:
        now = datetime.now()
    info: Info = {}
    fetched, last_error = False, None
    for day in (now, now - timedelta(days=1)):   # just after midnight today's file can be empty
        try:
            info = parse_wxpn(http_json(f"https://origin.xpn.org/utils/playlist/json/{day:%Y-%m-%d}.json"),
                              st.trait("feed_zone"))
            fetched = True
        except Exception as e:
            last_error = e
            continue
        if info:
            break
    if not fetched and last_error is not None:
        raise last_error
    return info


def parse_wfuv(page: str) -> Info:
    """WFUV has no feed; read the first row (time, song, artist) of the on-air playlist table."""
    start = page.find("view-on-air-playlist")
    body = page[start:] if start >= 0 else ""
    body = body[body.find("<tbody"):] if "<tbody" in body else ""
    row = re.search(r"<tr[^>]*>(.*?)</tr>", body, re.S)
    if not row:
        return {}
    cells = [html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip())
             for c in re.findall(r"<td[^>]*>(.*?)</td>", row.group(1), re.S)]
    if len(cells) < 3:
        return {}
    logged = re.search(r'<time[^>]*datetime="([^"]*)"', row.group(1))    # to the minute only
    return {"title": cells[1], "artist": cells[2], **_timing(to_epoch(logged.group(1)) if logged else None)}


def fetch_wfuv(st: Station) -> Info:
    return parse_wfuv(http_get("https://wfuv.org/playlist", timeout=8))


def parse_securenetsystems(xml_text: str) -> Info:
    """SecureNet Systems (Cirrus) XML status feed: <playlist><title>, <artist>, <programStartTS> (UTC)."""
    text = (xml_text or "").strip()
    if not text:
        return {}
    try:
        root = ET.fromstring(text)
    except ET.ParseError:
        return {}
    field = lambda tag: (root.findtext(tag) or "").strip()
    ptype = field("programType").upper()
    if ptype in ("ADV", "PRL") or field("adBlockPos") not in ("", "0"):
        return {"note": "Commercial break"}
    title = field("title")
    if not title:
        return {}
    cover = field("cover")
    art = cover if cover.startswith(("https://", "http://")) and "album-art-default" not in cover else None
    ts = field("programStartTS")
    started: Optional[float] = None
    if ts:
        try:
            started = datetime.strptime(ts, "%d %b %Y %H:%M:%S").replace(tzinfo=timezone.utc).timestamp()
        except ValueError:
            started = to_epoch(ts)
    return {"title": title, "artist": field("artist") or None, "album": field("album") or None,
            "art": art, **_timing(started, field("duration"))}


def fetch_securenetsystems(st: Station) -> Info:
    if st.feed_arg.startswith(("https://", "http://")):
        url = st.feed_arg
    else:
        host, callsign = st.feed_arg.split("/", 1)
        url = f"https://{host}.securenetsystems.net/player_status_update/{callsign}.xml"
    return parse_securenetsystems(http_get(url))


# ---- Spinitron: the public playlist page of a station whose DJs log their songs there ----
SPINITRON = "spinitron.com"


def _plain(markup: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", markup)).split())


def _clock_to_epoch(text: str, tz: str, at: float) -> Optional[float]:
    """ "10:42 AM" in `tz` as the last such moment before `at`, a few minutes' grace given."""
    m = re.fullmatch(r"(\d{1,2}):(\d\d) ([AP])M", text)
    if not m or not 1 <= int(m.group(1)) <= 12 or int(m.group(2)) > 59:
        return None
    try:
        from zoneinfo import ZoneInfo
        now = datetime.fromtimestamp(at, ZoneInfo(tz))
    except Exception:
        return None
    hour = int(m.group(1)) % 12 + (12 if m.group(3) == "P" else 0)
    then = now.replace(hour=hour, minute=int(m.group(2)), second=0, microsecond=0)
    if then.timestamp() > at + 300:
        then -= timedelta(days=1)
    return then.timestamp()


def parse_spinitron(page: str, tz: str, at: float) -> Info:
    """The newest song under "On air" on a station's page, and the show with its DJ. The page has times
    to the minute, in the station's own clock (`tz`). A show with no songs logged yet gives only its
    name, and a page with nothing on air, or one that has changed, gives nothing."""
    _, found, block = page.partition('class="playlist-block onair"')
    if not found:
        return {}
    block = block.split('class="playlist-block')[0]
    name = re.search(r'(?s)class="show-title">(.*?)</h3>', block)
    dj = re.search(r'(?s)class="dj-name">(.*?)</p>', block)
    show = _plain(name.group(1)) if name else ""
    host = re.sub(r"^With ", "", _plain(dj.group(1))) if dj else ""
    info: Info = {"show": f"{show} with {host}" if show and host and host.lower() not in show.lower() else show or host}
    row = re.search(r'(?s)<tr[^>]*\bdata-spin="([^"]*)"[^>]*>(.*?)</tr>', block)
    try:
        spin = json.loads(html.unescape(row.group(1))) if row else {}
    except ValueError:
        spin = {}
    said = {key: " ".join(spin[key].split()) for key in ("s", "a", "r")
            if isinstance(spin, dict) and isinstance(spin.get(key), str)}
    if not said.get("s") or not said.get("a"):
        return info
    logged = re.search(r'(?s)class="spin-time">(.*?)</td>', row.group(2))
    cover = re.search(r'(?s)class="spin-art">.*?<img[^>]*\bsrc="([^"]*)"', row.group(2))
    return {"title": said["s"], "artist": said["a"], "album": said.get("r"), **info,
            **_cover(html.unescape(cover.group(1)) if cover and "/placeholders/" not in cover.group(1) else None),
            **_timing(_clock_to_epoch(_plain(logged.group(1)), tz, at) if logged else None)}


def fetch_spinitron(st: Station) -> Info:
    """`feed_arg` is the call sign the station has there."""
    with guest.visit(SPINITRON, st.feed_arg):
        page = http_get(f"https://{SPINITRON}/{st.feed_arg}/", timeout=10)     # without the slash: a redirect first
    return parse_spinitron(page, st.trait("feed_zone"), time.time())


# ---- KALX: the small "now playing" piece its own front page asks for -------------
KALX_SITE = "www.kalx.berkeley.edu"
KALX_NOW = f"https://{KALX_SITE}/wp-content/plugins/kalx-spinitron/now-playing.php"


def parse_kalx(page: str) -> Info:
    """The song on air, from the piece of HTML KALX's front page asks for. It gives no start time and no name of a
    show, only the DJ, whom the programme guide names as the host. A piece with no song, or one that has changed,
    gives nothing."""
    _, found, block = page.partition('class="title"')
    if not found:
        return {}

    def said(pattern: str) -> str:
        m = re.search(pattern, block)
        return _plain(m.group(1)) if m else ""

    title = said(r'(?s)<p class="song\b[^"]*">(.*?)</p>')
    artist = said(r'(?s)<span class="[^"]*\bartist\b[^"]*">(.*?)</span>')
    if not title or not artist:
        return {}
    cover = re.search(r'<img[^>]*\bsrc="([^"]*)"', block)
    return {"title": title, "artist": artist,
            "album": re.sub(r"^from\b\s*", "", said(r'(?s)<p class="release\b[^"]*">(.*?)</p>')),
            **_cover(html.unescape(cover.group(1)) if cover and "/placeholders/" not in cover.group(1) else None)}


def fetch_kalx(st: Station) -> Info:
    with guest.visit(KALX_SITE):
        page = http_get(KALX_NOW, timeout=10)
    if 'class="on-the-air"' not in page and 'class="title"' not in page:
        raise ValueError("KALX's site sent something other than its song")    # a challenge page, say: a failed feed
    return parse_kalx(page)


def _named(value) -> str:
    """A name given as text, or inside a record of its own."""
    value = value.get("name") if isinstance(value, dict) else value
    return " ".join(value.split()) if isinstance(value, str) else ""


def parse_wxyc(data: Any) -> Info:
    """WXYC's playlist as its DJs write it. The newest entry is a song (`track`), or says that the DJ is
    talking, that a new hour or show has begun or that a show has ended: then only the show is given.
    Few shows have a name. The rest are the DJ's own free choice, which is called Freeform here."""
    data = data if isinstance(data, dict) else {}
    on, entries = data.get("on_air"), data.get("entries")
    on = on if isinstance(on, dict) else {}
    newest = entries[0] if isinstance(entries, list) and entries and isinstance(entries[0], dict) else {}
    show, dj = _named(on.get("show_name")) or _named(on.get("specialty")), _named(on.get("dj_name"))
    info: Info = {"show": f"{show or 'Freeform'} with {dj}" if dj else show}
    title, artist = _named(newest.get("track_title")), _named(newest.get("artist_name"))
    if newest.get("entry_type") != "track" or not title or not artist:
        return info
    return {"title": title, "artist": artist, "album": _named(newest.get("album_title")), **info,
            **_cover(newest.get("artwork_url")), **_timing(to_epoch(newest.get("add_time")))}


def fetch_wxyc(st: Station) -> Info:
    with guest.visit("api.wxyc.org"):
        return parse_wxyc(http_json("https://api.wxyc.org/flowsheet?limit=1&page=0"))


# ---- Song length from a public catalogue ------------------------------------
# Four feeds say when a song started but not how long it is. Apple's free search API fills
# that in. Radio edits and DJ talk make it approximate, which is all the pie needs.
_LENGTHS: Dict[tuple, Optional[int]] = {}
_GENRES: Dict[tuple, str] = {}       # from the same search, for the badges (onair/badges.py)
_SPELLINGS: Dict[tuple, Info] = {}   # and from it, for a title typed all in small letters
_LENGTHS_LOCK = threading.Lock()
_MISSING = object()
_FILLER = {"the", "a", "and"}


# Characters that are never drawn: soft hyphens, zero-width spaces, marks of writing direction and Unicode's tags.
# The two joiners stay, which some scripts and emoji are written with.
_NEVER_DRAWN = re.compile("[\u00ad\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\U000e0000-\U000e007f]")


def visible(text: str) -> str:
    """A name without the characters nobody can see. KEXP's feed gave "La\\U000e0031ufey", which looks right and is
    two words to a search (25 Dec 2026, #423)."""
    return _NEVER_DRAWN.sub("", text)


# Some of a feed's names have bytes in them that were read as the wrong alphabet: a run of such characters has one
# at least that no name has.
_WRONG_ALPHABET = re.compile("[\u0080-\u00ff]*[\u0080-\u009f][\u0080-\u00ff]*")
_WEB_CODE = re.compile(r"&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);", re.IGNORECASE)      # with its ";": "R&B" has no code


def _right_alphabet(found: "re.Match[str]") -> str:
    """UTF-8 where it can be that ("Sin\\xc4\\x93ad"), else Windows' own ("There\\x92s")."""
    said = found.group().encode("latin-1")
    try:
        return said.decode("utf-8")
    except UnicodeDecodeError:
        return said.decode("cp1252", "ignore")


def in_letters(text: str) -> str:
    """A name as it is to be read: "Martha Reeves &amp; The Vandellas" and "There\\x92s No Place Like Home" are what
    some feeds send (Dec 2026). A code may itself be written in codes ("&amp;amp;"), so they are undone twice."""
    for _ in range(2):
        text = _WEB_CODE.sub(lambda code: html.unescape(code.group()), text)
    return visible(_WRONG_ALPHABET.sub(_right_alphabet, text))


def words(text: str, every: bool = False) -> list:
    """Lower-case words with accents, bracketed extras and "feat. X" credits removed.
    Two spellings of one song come out the same, which is also how the song log spots a repeat.
    `every` keeps "the", "a" and "and", and takes "&" for "and"."""
    text = unicodedata.normalize("NFKD", text or "").lower()
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[(\[].*?[)\]]", " ", text)
    text = re.split(r"\b(?:feat|ft|featuring)\b", text)[0]
    if every:
        return re.findall(r"\w+", text.replace("&", " and "))
    return [w for w in re.findall(r"\w+", text) if w not in _FILLER]


def _song(title: str, every: bool = False) -> str:
    """A title with its extras gone: brackets, credits and a " - Remastered 2011" tail."""
    return "".join(words((title or "").split(" - ")[0], every))


def _itunes_match(data: dict, artist: str, title: str) -> Optional[dict]:
    """The first search result that is plausibly the same song, else None.

    The whole title has to match: "Brain Damage" is not "Brain Damage/Eclipse". Which result to take
    when the catalogue holds several cuts of a song is deliberately left at "the first". Shortest,
    most common, same album, and refusing live takes and remixes were each scored against 254 real
    plays (README, "Where the now-playing data comes from") and none of them did better."""
    want_artist, want_title = set(words(artist)), _song(title)
    if not want_artist or not want_title:
        return None
    for r in data.get("results") or []:
        same_title = _song(r.get("trackName") or "") == want_title
        if same_title and want_artist & set(words(r.get("artistName") or "")) and r.get("trackTimeMillis"):
            return r
    return None


def parse_itunes_length(data: dict, artist: str, title: str) -> Optional[int]:
    """The matching result's length in seconds (see _itunes_match), else None."""
    found = _itunes_match(data, artist, title)
    return round(found["trackTimeMillis"] / 1000) if found else None


def parse_itunes_genre(data: dict, artist: str, title: str) -> str:
    """The matching result's genre as Apple names it ("Holiday", "Christmas: Pop"), else ""."""
    found = _itunes_match(data, artist, title)
    return str((found or {}).get("primaryGenreName") or "")


def parse_itunes_spelling(data: dict, artist: str, title: str) -> Info:
    """The song as Apple spells it, for a title typed all in small letters ("little sunflower"), else {}. Every
    word has to be the same, so only capitals, accents and signs change; an answer all in capitals is no better."""
    if title != title.lower() or title == title.upper():
        return {}
    for r in data.get("results") or []:
        found = {"title": str(r.get("trackName") or ""), "artist": str(r.get("artistName") or "")}
        if _letters(found["title"]) == _letters(title) and _letters(found["artist"]) == _letters(artist):
            return {} if found["title"] == found["title"].upper() else found
    return {}


def _letters(text: str) -> list:
    """Every word of `text`, those in brackets too, without capitals or accents."""
    text = unicodedata.normalize("NFKD", text).lower()
    return re.findall(r"\w+", "".join(c for c in text if not unicodedata.combining(c)))


# A line such as "Anti-Hero-Taylor Swift" or "You-Lucy Pearl/Q-Tip/Snoop Dogg" (The Drop, 26 Dec 2026) has a hyphen
# in a name, so each way of cutting it is put to Apple (#463).
MOST_HYPHENS = 4        # one lookup each, of 4 s at most: a line with more stays whole, and a round keeps its time
_CUTS: Dict[str, Optional[Tuple[str, str]]] = {}      # each such line: its title and artist, None where Apple knows neither


def names_song(data: dict, artist: str, title: str) -> bool:
    """Does a search result have this whole title, by an artist whose first word is in `artist`? The first
    word, so that the end of a name cut in two ("Ne-Yo") does not pass for the artist. Every word counts,
    "a" and "the" too: a name may begin with one ("a-ha", "The-Dream"), and its cut must not pass."""
    ours, wanted = set(words(artist, every=True)), _song(title, every=True)
    for r in data.get("results") or []:
        theirs = words(r.get("artistName") or "", every=True)
        if wanted and theirs and theirs[0] in ours and _song(r.get("trackName") or "", every=True) == wanted:
            return True
    return False


def cut_where_known(info: Info) -> Info:
    """A title with two hyphens or more, cut into title and artist where one way of cutting it is a song Apple
    knows, the longest title first ("Anti-Hero" before "Anti"). It stays whole where Apple knows neither, or
    cannot be asked just now. A line is asked about once: the answer is remembered."""
    line = str(info.get("title") or "")
    if info.get("artist") or not 2 <= line.count("-") <= MOST_HYPHENS or "://" in line:
        return info
    with _LENGTHS_LOCK:
        cut = _CUTS.get(line, _MISSING)
    if cut is _MISSING:
        cut = None
        for at in [i for i, c in enumerate(line) if c == "-"][::-1]:
            title, artist = line[:at].strip(), line[at + 1:].strip()
            if not title or not artist:
                continue
            query = urllib.parse.urlencode({"term": f"{artist} {title}", "entity": "song", "limit": 5})
            try:
                data = http_json("https://itunes.apple.com/search?" + query, timeout=4)
                known = names_song(data, artist, title)
            except Exception:
                return info     # not an answer, so nothing is remembered: the next look asks again
            if known:
                cut = title, artist
                break
        with _LENGTHS_LOCK:
            if len(_CUTS) > 500:
                _CUTS.clear()
            _CUTS[line] = cut
    return {**info, "title": cut[0], "artist": cut[1]} if cut else info


_HOST_NOTES: Dict[tuple, bool] = {}     # each line by a host's name that Apple was asked about: is it a note?


def is_host_note(artist: str, title: str, hosts: Iterable[str]) -> bool:
    """Is this "song" in a stream a message from one of the station's `hosts`, such as "Celia - Back to encore
    broadcast of TS" (WNXP, 26 Dec 2026, #475)? Its artist is then a host's first name or whole name. Real songs
    are by artists of such names too ("AaRON", "Jude"), so Apple is asked: a song it knows by this title, by an
    artist of just this name, is a song. Where Apple cannot be asked the line is taken for a note, since a note
    once logged stays in the last 10, and a song held back shows at the next look that gets an answer."""
    by = words(artist, every=True)
    if not by or not any(by in (name, name[:1]) for name in (words(host, every=True) for host in hosts)):
        return False
    key = (artist.lower(), title.lower())
    with _LENGTHS_LOCK:
        known = _HOST_NOTES.get(key)
    if known is not None:
        return known
    query = urllib.parse.urlencode({"term": f"{artist} {title}", "entity": "song", "limit": 25})
    try:
        data = http_json("https://itunes.apple.com/search?" + query, timeout=4)
        wanted = _song(title, every=True)
        note = not any(wanted and words(r.get("artistName") or "", every=True) == by
                       and _song(r.get("trackName") or "", every=True) == wanted for r in data.get("results") or [])
    except Exception:
        return True         # not an answer, so nothing is remembered: the next look asks again
    with _LENGTHS_LOCK:
        if len(_HOST_NOTES) > 500:
            _HOST_NOTES.clear()
        _HOST_NOTES[key] = note
    return note


def song_genre(artist: str, title: str) -> str:
    """The genre seen when this song's length was looked up. It never asks Apple by itself."""
    with _LENGTHS_LOCK:
        return _GENRES.get((artist.lower(), title.lower()), "")


def song_length(artist: str, title: str) -> Optional[int]:
    """Looked up once per song; a miss is remembered too. Raises if the catalogue is unreachable."""
    key = (artist.lower(), title.lower())
    with _LENGTHS_LOCK:
        cached = _LENGTHS.get(key, _MISSING)
    if cached is not _MISSING:
        return cached
    query = urllib.parse.urlencode({"term": f"{artist} {title}", "entity": "song", "limit": 5})
    data = http_json("https://itunes.apple.com/search?" + query, timeout=4)
    found, genre = parse_itunes_length(data, artist, title), parse_itunes_genre(data, artist, title)
    spelled = parse_itunes_spelling(data, artist, title)
    with _LENGTHS_LOCK:
        if len(_LENGTHS) > 500:
            _LENGTHS.clear()
            _GENRES.clear()
            _SPELLINGS.clear()
        _LENGTHS[key] = found
        if genre:
            _GENRES[key] = genre
        if spelled:
            _SPELLINGS[key] = spelled
    return found


FEEDS: Dict[str, Callable[[Station], Info]] = {
    "icy": fetch_icy, "cadence": fetch_cadence, "composer": fetch_composer, "kexp": fetch_kexp,
    "kcrw": fetch_kcrw, "wwoz": fetch_wwoz, "wqxr": fetch_wqxr, "current": fetch_current,
    "wxpn": fetch_wxpn, "wfuv": fetch_wfuv, "securenetsystems": fetch_securenetsystems,
    "spinitron": fetch_spinitron, "kalx": fetch_kalx, "wxyc": fetch_wxyc,
}
STREAM_EVERY = 25       # seconds between two looks at a stream whose titles are read beside a feed: twice a minute
SAME_TITLE = 0.85       # how alike two titles by one artist must be to be one song
_LOOKED: Dict[str, Tuple[float, Optional[Info]]] = {}      # each of those streams: when it was last looked at, and what it said
SELDOM = {"icy", "spinitron", "kalx", "wxyc"}   # asked once a minute at most on the Mac, and never a second time at once
ONCE = {"kalx", "wxyc"}  # and the hosted poller, which looks twice in a round, asks these only the first time
SPACED = {"spinitron": SPINITRON}       # feeds whose stations share a site that wants time between requests


def seldom(st: Station) -> bool:
    return st.feed in SELDOM


def spaced(st: Station) -> bool:
    """Must this station wait its turn at a site it shares? Then ask such stations one after another,
    where nobody waits for them."""
    return st.feed in SPACED


def reads_both(st: Station) -> bool:
    """Are the titles in this station's stream read beside its feed? `live.choose` settles which is right."""
    return st.trait("titles_from") == "stream"


def may_look_twice(st: Station) -> bool:
    """May the hosted poller ask this station a second time in its minute? Not at a site that spaces its
    requests, nor where a new listener is played an advert. A stream of its own, read beside a feed at such a
    site, may still be looked at again by itself (`now_playing` with `page` False)."""
    return st.feed not in ONCE and not spaced(st) and not waits_for_advert(st)


def waits_for_advert(st: Station) -> bool:
    """May a look at this station be held for as long as an advert lasts? Then nobody should wait for it."""
    return st.feed == "icy" and st.trait("opens_with_advert") in (YES, SOMETIMES)


def _between_songs(show: str) -> Info:
    return {"title": show, "album": "Between songs", "kind": PROGRAMME}


def with_show(info: Info, show: str) -> Info:
    """An answer from `now_playing` with the programme guide's show on air added, for a feed that
    names none. The feed's own show always stands. A feed with nothing to report becomes the
    programme, as it would had the feed named the show itself."""
    if not show or info.get("show"):
        return info
    if info.get("note") == NOTHING:
        return _between_songs(show)
    if "".join(words(info.get("title") or "")) == "".join(words(show)):
        return info                 # the answer already is the programme: do not say it twice
    return {**info, "show": show}


def with_length(info: Info) -> Info:
    """A song with its length and genre looked up, where the catalogue knows them, and its spelling where
    the title was typed all in small letters."""
    try:
        length = song_length(info["artist"], info["title"])
    except Exception:
        length = None      # a nicety: the card must never fail because the catalogue did
    genre = song_genre(info["artist"], info["title"])
    with _LENGTHS_LOCK:
        spelled = _SPELLINGS.get((info["artist"].lower(), info["title"].lower()), {}) if info["title"].islower() else {}
    return {**info, **spelled, **({"duration": length} if length else {}), **({"genre": genre} if genre else {})}


def same_song(a: Info, b: Info) -> bool:
    """Do two sources mean one song? They may differ in accents, credits, a word of the artist's name or a
    slip of the keys. Both must name an artist."""
    if not set(words(a.get("artist") or "")) & set(words(b.get("artist") or "")):
        return (a.get("title"), a.get("artist")) == (b.get("title"), b.get("artist"))
    one, other = (_song(x.get("title") or "") or (x.get("title") or "").casefold() for x in (a, b))
    if re.findall(r"\d+", one) != re.findall(r"\d+", other):
        return False                    # Part 1 is not Part 2
    return one == other or difflib.SequenceMatcher(None, one, other).ratio() >= SAME_TITLE


def parse_stream_song(st: Station, text: str) -> Info:
    """The song a stream's title names, or {}: a show, a break, a web address or the station naming itself."""
    info = _stream_line(st, text)
    title, artist = info.get("title"), info.get("artist")
    if not title or not artist or "://" in text:
        return {}
    return {"title": title, "artist": artist}


def stream_song(st: Station) -> Optional[Info]:
    """The song in the station's stream now, {} when it names none, and None when nothing was learnt: the look
    failed, or the last one was under STREAM_EVERY seconds ago."""
    now = time.monotonic()
    with _LENGTHS_LOCK:
        if st.url in _LOOKED and now - _LOOKED[st.url][0] < STREAM_EVERY:
            return None
        _LOOKED[st.url] = now, None
    try:
        with guest.visit(urllib.parse.urlsplit(st.url).netloc):
            text = read_icy_title(st.url)
    except Exception:
        return None
    song = parse_stream_song(st, text)
    song = with_length(song) if song else {}
    with _LENGTHS_LOCK:
        _LOOKED[st.url] = now, song
    return song


def _last_in_stream(st: Station) -> Optional[Info]:
    """What the stream said at the last look, for as long as it is too soon for another."""
    with _LENGTHS_LOCK:
        when, song = _LOOKED.get(st.url, (0.0, None))
    return song if time.monotonic() - when < STREAM_EVERY else None


PASSED_UP = (AdvertAgain, guest.NotYet)     # a look that asked nothing, so neither a failure nor news of the station
# Where a stream is read beside a feed: when the feed was last asked, what it said, and how it failed if it did.
_PAGE_SAID: Dict[str, Tuple[float, Info, Optional[Exception]]] = {}
PAGE_KEPT = 240         # seconds that counts for, while the feed's site is asked less often (guest.SLOWER)


def now_playing(st: Station, page: bool = True) -> Info:
    """Look up one station and normalise the result. Raises if the feed is unreachable.

    Where the stream's titles are read too (`reads_both`), both are asked at once and the song in the stream comes
    along under "stream", for `live.choose`: {} when it names none, and missing when nothing was learnt. A feed that
    fails is then no failure, as long as the stream answers: what went wrong comes along under "feed_error". A stream
    that answers and names no song counts too, as when its feed's site refuses us while a DJ talks.
    Where it is not time to ask the feed (`guest.NotYet`), its last answer or failure stands for this look too.

    `page` False is a look at the stream alone, between two looks at a feed whose site may not be asked so often:
    the feed's last answer or failure stands for it, and where the stream says nothing, `guest.NotYet` is raised."""
    if not reads_both(st):
        return ask_feed(st)
    with ThreadPoolExecutor(max_workers=1) as pool:
        look = pool.submit(stream_song, st)
        try:
            if not page:
                raise guest.NotYet(SPACED.get(st.feed, st.feed), st.feed_arg)
            answer, error = ask_feed(st), None
            _PAGE_SAID[st.name] = (time.time(), answer, None)
        except guest.NotYet as e:
            asked, answer, error = _PAGE_SAID.get(st.name, (0, {}, e))
            if time.time() - asked >= PAGE_KEPT:
                answer, error = {}, e
        except Exception as e:
            answer, error = {}, e
            _PAGE_SAID[st.name] = (time.time(), {}, e.with_traceback(None))
        song = look.result()
    if isinstance(error, guest.NotYet):
        raise error                             # nothing of the feed's to set the stream against
    if song is None and not page:
        raise guest.NotYet(SPACED.get(st.feed, st.feed), st.feed_arg)       # nothing was learnt at all
    if error:
        if song is None:
            song = _last_in_stream(st)          # the rounds come faster than looks at the stream do
        if song is None:
            raise error
        answer = {"feed_error": f"{type(error).__name__}: {error}"}
    return answer if song is None else {**answer, "stream": song}


def looks_up_length(st: Station) -> bool:
    """Is Apple asked how long a song without a start time is? Where some run long (`longest_piece`), it tells a long
    take from a title left standing. A classical title with its composer finds any recording or none, so not there."""
    return bool(st.trait("longest_piece")) and st.trait("artist_is") != "composer"


def ask_feed(st: Station) -> Info:
    """What the station's feed says, with its times as the house hears them."""
    info = {k: in_letters(v) if k in ("title", "artist", "album", "show") and isinstance(v, str) else v
            for k, v in (FEEDS[st.feed](st) or {}).items()}
    info = {k: v for k, v in info.items() if v}
    if info.get("show"):        # a feed's DJ may be no one's name, as a guide's host may (picking.py)
        info["show"] = picking.people_show(st.name, info["show"])
        if not info["show"]:
            del info["show"]
    if not info.get("title") and not info.get("note"):
        if info.get("show"):      # between songs: show the programme instead of nothing
            info = _between_songs(info["show"])
        else:
            info = {"note": NOTHING}
    if info.get("artist") and info.get("title") and info.get("kind") != PROGRAMME:
        if not info.get("duration") and (info.get("started") or looks_up_length(st)):
            info = with_length(info)
            if info.get("duration") and st.trait("timing") == "start_and_length":
                info["looked_up"] = True    # not this recording's for certain (for `live.choose`)
        elif info["title"].islower():       # nothing to ask but how it is spelled (WWOZ gives its own lengths)
            looked = with_length(info)
            info = {**info, "title": looked["title"], "artist": looked["artist"]}
    delay = st.trait("delay")           # seconds, or "unknown" or "n/a", which shift nothing
    if info.get("started") and isinstance(delay, (int, float)) and not isinstance(delay, bool) and delay:
        info["started"] += delay        # the feed's clock runs ahead of what the house hears
    return info
