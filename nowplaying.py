"""Now-playing lookups, one small fetcher per kind of source.

Each feed is split into a pure `parse_*` function (unit tested in tests/) and a thin
fetcher that does the network call. A fetcher returns a dict with any of:
title, artist, album, show, art, note. Fetchers may raise; the cache handles that.
"""
import html
import json
import re
import ssl
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from typing import Callable, Dict, Optional

from stations import Station

Info = Dict[str, Optional[str]]
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) wiim-dashboard/1.0"
_TLS = ssl.create_default_context()


def check_tls() -> None:
    """Some Python installs on macOS ship without root certificates. The feeds are public,
    read-only track listings, so rather than show an empty dashboard, warn and carry on unverified."""
    global _TLS
    try:
        urllib.request.urlopen("https://api.kexp.org/v2/", timeout=6, context=_TLS).close()
    except urllib.error.URLError as e:
        if isinstance(e.reason, ssl.SSLCertVerificationError):
            print("Warning: this Python has no root certificates; station feeds will be fetched without "
                  "certificate checks. Fix: run 'Install Certificates.command' from your Python folder.")
            _TLS = ssl._create_unverified_context()
    except Exception:
        pass
BREAK_MARKER = "WILL CONTINUE AFTER"   # ad-insertion placeholder some streams send as the title


def http_get(url: str, timeout: float = 6, headers: Optional[Dict[str, str]] = None) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout, context=_TLS) as r:
        return r.read().decode("utf-8", "replace")


def http_json(url: str, timeout: float = 6):
    return json.loads(http_get(url, timeout))


# ---- ICY (metadata embedded in the audio stream) ---------------------------
def read_icy_title(url: str, timeout: float = 6) -> str:
    """Return the StreamTitle from a Shoutcast/Icecast stream, or "" if it sends none."""
    req = urllib.request.Request(url, headers={"Icy-MetaData": "1", "User-Agent": "VLC/3.0"})
    with urllib.request.urlopen(req, timeout=timeout, context=_TLS) as r:
        interval = int(r.headers.get("icy-metaint") or 0)
        if not interval:
            return ""
        for _ in range(2):
            r.read(interval)
            length = r.read(1)[0] * 16
            if length:
                m = re.search(r"StreamTitle='(.*?)';", r.read(length).decode("utf-8", "replace"))
                return m.group(1).strip() if m else ""
    return ""


def parse_icy(text: str, order: str = "artist-title") -> Info:
    if not text:
        return {}
    if BREAK_MARKER in text.upper():
        return {"note": "Station break"}
    parts = [p.strip() for p in text.split(" - ")]
    if len(parts) < 2:
        return {"title": text}
    if order == "title-artist":
        return {"title": parts[0], "artist": parts[1], "album": parts[2] if len(parts) > 2 else None}
    return {"artist": parts[0], "title": " - ".join(parts[1:])}


def fetch_icy(st: Station) -> Info:
    return parse_icy(read_icy_title(st.url), st.feed_arg or "artist-title")


# ---- TuneIn (show names only; used to enrich feeds that lack them) ---------
def tunein_show(guide_id: str) -> Optional[str]:
    if not guide_id:
        return None
    try:
        data = http_json(f"https://feed.tunein.com/profiles/{guide_id}/nowPlaying", timeout=4)
        return (data.get("Header") or {}).get("Subtitle")
    except Exception:
        return None


# ---- NPR station sites: Cadence (current) and Composer (older) -------------
def _cadence_show(data: dict) -> str:
    on = data.get("onNow") or {}
    hosts = ", ".join(on.get("hosts") or [])
    return (on.get("programName") or "") + (f" with {hosts}" if hosts else "")


def parse_cadence_song(data: dict) -> Info:
    """The track on air, or {} when the station is not reporting one."""
    song = data.get("currentlyPlayingSong") or {}
    if not song.get("title"):
        return {}
    return {"title": song["title"], "artist": ", ".join(song.get("artist") or []), "album": song.get("album"),
            "show": _cadence_show(data)}


def parse_cadence_program(data: dict) -> Info:
    """The programme on air and what follows it: the best available for talk stations."""
    on, nxt = data.get("onNow") or {}, data.get("upNext") or {}
    if not on.get("programName"):
        return {}
    upcoming = f"Until {on.get('endTime', '')}" + (f", then {nxt['programName']}" if nxt.get("programName") else "")
    return {"title": on["programName"], "artist": ", ".join(on.get("hosts") or []) or None, "show": upcoming}


def fetch_cadence(st: Station) -> Info:
    data = http_json(f"https://cadence.nprstations.org/api/cadence/widget/{st.feed_arg}?show_song=true")
    info = parse_cadence_song(data)
    if not info:   # some stations only put the track in the stream itself
        try:
            from_stream = parse_icy(read_icy_title(st.url))
        except Exception:
            from_stream = {}
        if from_stream.get("title"):
            info = {**from_stream, "show": _cadence_show(data)}
    return info or parse_cadence_program(data)


def parse_composer(data: dict) -> Info:
    on = data.get("onNow") or {}
    song = on.get("song") or {}
    return {"title": song.get("trackName"), "artist": song.get("artistName"), "album": song.get("collectionName"),
            "show": (on.get("program") or {}).get("name")}


def fetch_composer(st: Station) -> Info:
    return parse_composer(http_json(f"https://api.composer.nprstations.org/v1/widget/{st.feed_arg}/now?format=json"))


# ---- Station-specific APIs --------------------------------------------------
def parse_kexp(data: dict) -> Info:
    plays = data.get("results") or []
    if not plays:
        return {}
    p = plays[0]
    if p.get("play_type") != "trackplay":
        return {"note": "Air break"}
    return {"title": p.get("song"), "artist": p.get("artist"), "album": p.get("album"), "art": p.get("thumbnail_uri")}


def fetch_kexp(st: Station) -> Info:
    return parse_kexp(http_json("https://api.kexp.org/v2/plays/?limit=1"))


def fetch_kcrw(st: Station) -> Info:
    j = http_json(f"https://tracklist-api.kcrw.com/{st.feed_arg}/")
    return {"title": j.get("title"), "artist": j.get("artist"), "album": j.get("album"),
            "art": j.get("albumImage"), "show": j.get("program_title")}


def fetch_wwoz(st: Station) -> Info:
    j = http_json("https://www.wwoz.org/api/tracks/current")
    return {"title": j.get("song"), "artist": j.get("artist"), "album": j.get("release")}


def parse_wqxr(data: dict) -> Info:
    entry = (data.get("current_playlist_item") or {}).get("catalog_entry") or {}
    info: Info = {"show": (data.get("current_show") or {}).get("title")}
    if entry:
        info.update(title=entry.get("title"), artist=(entry.get("composer") or {}).get("name"),
                    album=(entry.get("ensemble") or {}).get("name"))
    return info


def fetch_wqxr(st: Station) -> Info:
    info = parse_wqxr(http_json("https://api.wnyc.org/api/v1/whats_on/wqxr/"))
    if not info.get("title"):
        info.update(parse_icy(read_icy_title(st.url)))
    return info


_CURRENT_PLAY = re.compile(
    r'"plays":\[\{.*?"song":\{.*?"title":"([^"]*)".*?"art_url":(null|"[^"]*")'
    r'.*?"artist":"([^"]*)".*?"album":(null|"[^"]*")', re.S)


def parse_current(page: str) -> Info:
    """The Current embeds its playlist as escaped JSON inside the page HTML; take the newest play."""
    m = _CURRENT_PLAY.search(page.replace('\\"', '"'))
    if not m:
        return {}
    unquote = lambda v: None if v == "null" else v.strip('"')
    return {"title": m.group(1), "artist": m.group(3), "art": unquote(m.group(2)), "album": unquote(m.group(4))}


def fetch_current(st: Station) -> Info:
    try:
        info = parse_current(http_get("https://www.thecurrent.org/playlist/the-current", timeout=8))
    except Exception:
        info = {}
    if not info.get("title"):   # fall back to the MP3 mount, which carries a "Title-Artist" string
        text = read_icy_title("https://current.stream.publicradio.org/current.mp3")
        info = {"title": text} if text else {}
    info["show"] = tunein_show(st.feed_arg)
    return info


def parse_wxpn(rows: list) -> Info:
    if not rows:
        return {}
    r = rows[0]
    return {"title": r.get("song"), "artist": r.get("artist"), "album": r.get("album"), "art": r.get("image")}


def fetch_wxpn(st: Station) -> Info:
    """WXPN publishes one JSON playlist per day, named by the date in Philadelphia."""
    try:
        from zoneinfo import ZoneInfo
        now = datetime.now(ZoneInfo("America/New_York"))
    except Exception:
        now = datetime.now()
    info: Info = {}
    for day in (now, now - timedelta(days=1)):   # just after midnight today's file can be empty
        try:
            info = parse_wxpn(http_json(f"https://origin.xpn.org/utils/playlist/json/{day:%Y-%m-%d}.json"))
        except Exception:
            continue
        if info:
            break
    info["show"] = tunein_show(st.feed_arg)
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
    return {"title": cells[1], "artist": cells[2]} if len(cells) >= 3 else {}


def fetch_wfuv(st: Station) -> Info:
    info = parse_wfuv(http_get("https://wfuv.org/playlist", timeout=8))
    info["show"] = tunein_show(st.feed_arg)
    return info


FEEDS: Dict[str, Callable[[Station], Info]] = {
    "icy": fetch_icy, "cadence": fetch_cadence, "composer": fetch_composer, "kexp": fetch_kexp,
    "kcrw": fetch_kcrw, "wwoz": fetch_wwoz, "wqxr": fetch_wqxr, "current": fetch_current,
    "wxpn": fetch_wxpn, "wfuv": fetch_wfuv,
}


def now_playing(st: Station) -> Info:
    """Look up one station and normalise the result. Raises if the feed is unreachable."""
    info = {k: v for k, v in (FEEDS[st.feed](st) or {}).items() if v}
    if not info.get("title") and not info.get("note"):
        if info.get("show"):      # between songs: show the programme instead of nothing
            info = {"title": info["show"], "album": "Between songs"}
        else:
            info = {"note": "Nothing reported right now"}
    return info
