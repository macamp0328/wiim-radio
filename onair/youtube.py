"""YouTube Data API v3 client for song lookup, OAuth, and YouTube Music playlist saving.

Works with OAuth 2.0 (for adding tracks to a personal playlist and searching) or an API key
(for search-only lookup). Credentials and tokens live under the "youtube" key in config.json
and are never returned by status(). Search results are cached in youtube_cache.json.

YouTube lets what its API gave be kept for 30 days, then it is asked again or deleted. So of its
answer only the video's id is kept (no title, no channel), and an id older than that is asked about
again before it is used.

Those two files are only the defaults. `YouTubeClient` takes any `Credentials` (one user's
tokens from a database) and any `VideoCache` (one shared by every user) in their place.

Standard library only.
"""
import html
import http.client
import http.server
import json
import os
import re
import secrets
import sys
import tempfile
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Protocol, Tuple

from onair import config, nowplaying
from onair.saved import SavedSongs, normalize_song_key

DEFAULT_PLAYLIST_NAME = "On Air"
DEFAULT_PLAYLIST_PRIVACY = "private"
SCOPES = "https://www.googleapis.com/auth/youtube"
AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
API_BASE = "https://www.googleapis.com/youtube/v3"

MISS_CACHE_TTL = 6 * 3600
FAILED_CACHE_TTL = 5 * 60         # a song whose search failed, where searches are rationed
KEPT_SECONDS = 30 * 24 * 3600     # YouTube's developer policies, III.E.4
IDS_A_CALL = 50                   # as many as one videos.list takes
FOUND_GONE = 1                    # a saved song's `matched_at` once its video is gone: always due
MAX_CACHE_ENTRIES = 2000
MAX_PLAYLIST_PAGES = 10
HTTP_TIMEOUT = 10
MIN_SAVE_SCORE = 1.0

_STRONG_PENALTIES = (
    ("karaoke", re.compile(r"\bkaraoke\b")),
    ("piano cover", re.compile(r"\bpiano\s+cover\b")),
    ("guitar lesson", re.compile(r"\bguitar\s+(?:lesson|tutorial)\b")),
    ("piano tutorial", re.compile(r"\bpiano\s+(?:lesson|tutorial)\b")),
    ("cover", re.compile(r"\bcover\b")),
    ("tutorial", re.compile(r"\btutorial\b")),
    ("how to play", re.compile(r"\bhow\s+to\s+play\b")),
    ("lesson", re.compile(r"\blesson\b")),
    ("reaction", re.compile(r"\breaction\b")),
    ("1 hour", re.compile(r"\b(?:1|10)\s*hours?\b")),
    ("slowed", re.compile(r"\bslowed\b")),
    ("reverb", re.compile(r"\breverb\b")),
    ("nightcore", re.compile(r"\bnightcore\b")),
    ("sped up", re.compile(r"\bsped\s+up\b")),
    ("medley", re.compile(r"\bmedley\b")),
    ("mashup", re.compile(r"\bmashup\b")),
    ("parody", re.compile(r"\bparody\b")),
    ("instrumental", re.compile(r"\binstrumental\b")),
    ("backing track", re.compile(r"\bbacking\s+track\b")),
    ("tribute", re.compile(r"\btribute\b")),
    ("8d audio", re.compile(r"\b8d\s+audio\b")),
)
_LYRICS_RE = re.compile(r"\blyrics?\b")
_OFFICIAL_AUDIO_RE = re.compile(r"\bofficial\s+audio\b")
_OFFICIAL_VIDEO_RE = re.compile(r"\bofficial\s+(?:music\s+)?video\b")
_AUDIO_RE = re.compile(r"\baudio\b")
_HARMLESS_EXTRAS = {
    "official", "audio", "video", "music", "hd", "hq", "4k", "remastered",
    "remaster", "version", "radio", "edit", "single", "visualizer", "explicit",
}


class YouTubeError(Exception):
    """`sent` is False when the request certainly never reached Google, and `kept` True when nothing was asked
    because the same thing failed a moment ago."""

    def __init__(self, message: str, code: str = "api_error", sent: bool = True, kept: bool = False):
        super().__init__(message)
        self.code, self.sent, self.kept = code, sent, kept


def format_share_message(station: str, title: str, artist: str, link: str) -> str:
    station = (station or "").strip()
    title = (title or "").strip()
    artist = (artist or "").strip()
    link = (link or "").strip()
    if artist:
        return f'I just heard "{title}" by {artist} on the radio ({station}), and you should give it a listen:  {link}'
    return f'I just heard "{title}" on the radio ({station}), and you should give it a listen:  {link}'


def share_answer(yt: "YouTubeClient", station: str, title: str, artist: str, search: bool = True) -> dict:
    """What /api/share says about one song: its link and a message to send, or that no confident
    match was found. Raises YouTubeError when YouTube has to be asked and cannot be. With `search`
    False only a kept match can give the link."""
    match = yt.find_video(artist, title, search=search)
    if not match or not match.get("confident"):
        return {"ok": False, "uncertain": True, "error": "Could not find a confident YouTube match for that song"}
    link = match.get("url") or match.get("music_url") or ""
    return {"ok": True, "link": link, "music_link": match.get("music_url") or "",
            "message": format_share_message(station, title, artist, link)}


def playlist_url(playlist_id: str) -> str:
    return f"https://music.youtube.com/playlist?list={urllib.parse.quote(playlist_id, safe='')}" if playlist_id else ""


def video_url(video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={urllib.parse.quote(video_id, safe='')}" if video_id else ""


def music_video_url(video_id: str) -> str:
    return f"https://music.youtube.com/watch?v={urllib.parse.quote(video_id, safe='')}" if video_id else ""


def _fold(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "").lower()
    return "".join(c for c in text if not unicodedata.combining(c))


def _raw_words(text: str) -> List[str]:
    return re.findall(r"\w+", _fold(text))


def _core_words(text: str) -> set:
    found = set(nowplaying.words(text or ""))
    return found if found else set(_raw_words(text or ""))


def score_candidate(artist: str, title: str, item: dict) -> Tuple[float, bool]:
    """Score a YouTube search item for (artist, title). Returns (score, confident)."""
    snippet = (item or {}).get("snippet") or {}
    raw_vtitle = html.unescape(snippet.get("title") or "")
    raw_channel = html.unescape(snippet.get("channelTitle") or "")

    vtitle_folded = _fold(raw_vtitle)
    channel_folded = _fold(raw_channel)
    req_folded = _fold(f"{title or ''} {artist or ''}")

    want_title = _core_words(title)
    want_artist = _core_words(artist) if (artist or "").strip() else set()

    vtitle_core = _core_words(raw_vtitle)
    vtitle_all = set(_raw_words(raw_vtitle))

    is_topic = channel_folded.endswith(" - topic")
    channel_base = raw_channel[:-8].strip() if is_topic else raw_channel
    is_vevo = bool(re.search(r"vevo$", channel_base, re.I))
    channel_clean = re.sub(r"vevo$", "", channel_base, flags=re.I).strip() if is_vevo else channel_base
    channel_words = set(_raw_words(channel_clean)) | _core_words(channel_clean)

    if want_title:
        title_hits = len(want_title & vtitle_all)
        title_ratio = title_hits / len(want_title)
        core_title_hits = len(want_title & vtitle_core)
        core_ratio = core_title_hits / len(want_title)
    else:
        title_ratio = 0.0
        core_ratio = 0.0

    score = title_ratio * 5.0 + core_ratio * 0.5
    if title_ratio == 1.0 and want_title:
        score += 2.0

    artist_compact = re.sub(r"\W+", "", _fold(artist or ""))
    channel_compact = re.sub(r"\W+", "", _fold(channel_clean))
    artist_in_channel_compact = len(artist_compact) >= 3 and artist_compact in channel_compact

    artist_ratio = 0.0
    if want_artist:
        combined = vtitle_all | channel_words
        artist_hits = len(want_artist & combined)
        artist_ratio = 1.0 if artist_in_channel_compact else (artist_hits / len(want_artist))
        score += artist_ratio * 4.0
        if artist_ratio == 1.0:
            score += 1.5
        elif artist_ratio == 0.0:
            score -= 3.0

    # Official / Topic bonuses
    channel_matches_artist = bool(want_artist) and (
        artist_in_channel_compact or (len(want_artist & channel_words) / len(want_artist)) >= 0.5
    )
    if title_ratio >= 0.5:
        if is_topic and (not want_artist or artist_ratio >= 0.5):
            score += 3.0
        elif is_vevo and (not want_artist or artist_ratio >= 0.5):
            score += 1.5
        elif channel_matches_artist:
            score += 1.0
        elif "official" in channel_folded and (not want_artist or artist_ratio >= 0.5):
            score += 0.8

        if _OFFICIAL_AUDIO_RE.search(vtitle_folded):
            score += 2.0
        elif _OFFICIAL_VIDEO_RE.search(vtitle_folded):
            score += 1.2
        elif _AUDIO_RE.search(vtitle_folded):
            score += 0.5

    # Slight penalty for unrelated extra words in candidate title
    extra_words = vtitle_core - want_title - want_artist - _HARMLESS_EXTRAS
    if extra_words:
        score -= min(len(extra_words) * 0.25, 2.5)

    # Strong penalties for covers, karaoke, tutorials, slowed/reverb, etc.
    penalized = False
    penalty_count = 0
    candidate_text = f"{vtitle_folded} {channel_folded}"
    for _label, pattern in _STRONG_PENALTIES:
        if pattern.search(candidate_text) and not pattern.search(req_folded):
            penalized = True
            penalty_count += 1
    if penalty_count:
        score -= 6.0 + (penalty_count - 1) * 2.0

    # Slight penalty for lyrics videos when official uploads may exist
    if _LYRICS_RE.search(vtitle_folded) and not _LYRICS_RE.search(req_folded) and not _OFFICIAL_AUDIO_RE.search(vtitle_folded):
        score -= 0.6

    if penalized:
        confident = False
    elif want_artist:
        confident = title_ratio >= 0.8 and artist_ratio >= 0.5 and score >= 6.0
    else:
        distinctive = len(want_title) >= 2 or (len(want_title) == 1 and len(next(iter(want_title))) >= 5)
        confident = distinctive and title_ratio >= 0.8 and score >= 5.0

    return round(score, 3), confident


def _older_than_kept(checked_at) -> bool:
    """Has it been too long since YouTube answered for a video (seconds since 1970, or nothing)?"""
    return time.time() - float(checked_at or 0) >= KEPT_SECONDS


def _without_youtube_words(result: dict) -> dict:
    """A kept match without the title and channel that lookups before #529 kept with it."""
    return {key: value for key, value in result.items() if key not in ("title", "channel")}


def _atomic_write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(
        dir=str(path.parent),
        prefix=path.name + ".",
        suffix=".tmp",
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, str(path))
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def _parse_api_error(status: int, body: bytes) -> Tuple[str, str]:
    """Return (code, message) for an HTTP error response from Google/YouTube APIs."""
    text = body.decode("utf-8", "replace").strip()
    message = f"HTTP {status}"
    reasons: List[str] = []
    try:
        parsed = json.loads(text)
    except ValueError:
        parsed = None

    if isinstance(parsed, dict):
        err = parsed.get("error")
        if isinstance(err, dict):
            message = err.get("message") or message
            for item in err.get("errors") or []:
                if isinstance(item, dict) and item.get("reason"):
                    reasons.append(str(item["reason"]))
        elif isinstance(err, str):
            desc = parsed.get("error_description") or ""
            message = f"{err}: {desc}".strip(": ")
            reasons.append(err)
    elif text:
        message = f"HTTP {status}: {text[:200]}"

    lower_reasons = {r.lower() for r in reasons}
    if status == 403 and (
        "quotaexceeded" in lower_reasons
        or "dailylimitexceeded" in lower_reasons
        or "quota" in message.lower()
    ):
        return "quota_exceeded", message
    if status == 401 or "invalid_grant" in lower_reasons:
        return "auth_expired", message
    if status == 404:
        if "videonotfound" in lower_reasons or ("video" in message.lower() and "playlist" not in message.lower()):
            return "video_not_found", message
        return "not_found", message
    return "api_error", message


class Credentials(Protocol):
    """Where one YouTube account's settings live, as one flat dict. All keys are optional:
    client_id, client_secret, api_key, access_token, refresh_token, expires_at (seconds since
    1970), auth_expired, playlist_id, playlist_name."""

    def read(self) -> dict:
        """A copy of the settings as they are now, {} when there are none."""

    def update(self, change: Callable[[dict], None]) -> None:
        """Read the settings, let `change` edit the dict in place, and save it, as one step that no
        other update can come between."""


class VideoCache(Protocol):
    """Song-to-video lookups already made. Entries are {"found": True, "cached_at": int,
    "result": {...}} or {"found": False, "cached_at": int}, where `cached_at` is when YouTube last
    answered for it. One with "failed", a YouTubeError's code, is of a search that came to nothing then.
    The client decides how old an entry may be; a cache may drop any entry at any time."""

    def get(self, key: str) -> Optional[dict]:
        """The entry kept under `key`, or None."""

    def put(self, key: str, entry: dict) -> None:
        """Keep `entry` under `key`, replacing what was there."""


class ConfigCredentials:
    """The "youtube" key of config.json. Every other key in the file is left as it is."""

    def __init__(self, config_path):
        self.path = Path(config_path)

    def read(self) -> dict:
        yt = config.read_config(self.path).get("youtube")
        return dict(yt) if isinstance(yt, dict) else {}

    def update(self, change: Callable[[dict], None]) -> None:
        def _apply(cfg: dict) -> None:
            yt = dict(cfg.get("youtube")) if isinstance(cfg.get("youtube"), dict) else {}
            change(yt)
            cfg["youtube"] = yt

        config.update_config(self.path, _apply)


class FileVideoCache:
    """youtube_cache.json: read once, held in memory, and written whole after every new lookup."""

    def __init__(self, path):
        self.path = Path(path)
        self._lock = threading.Lock()
        self._entries: Optional[Dict[str, dict]] = None

    def get(self, key: str) -> Optional[dict]:
        with self._lock:
            return self._load_unlocked().get(key)

    def put(self, key: str, entry: dict) -> None:
        with self._lock:
            self._load_unlocked()[key] = entry
            self._save_unlocked()

    def _load_unlocked(self) -> Dict[str, dict]:
        if self._entries is not None:
            return self._entries
        loaded: Dict[str, dict] = {}
        if self.path.exists():
            try:
                raw = json.loads(self.path.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    loaded = raw
            except (OSError, ValueError):
                loaded = {}
        self._entries = loaded
        return self._entries

    def _save_unlocked(self) -> None:
        if self._entries is not None:
            if len(self._entries) > MAX_CACHE_ENTRIES:
                keep = sorted(
                    self._entries.items(),
                    key=lambda kv: float((kv[1] or {}).get("cached_at") or 0) if isinstance(kv[1], dict) else 0.0,
                    reverse=True,
                )[:MAX_CACHE_ENTRIES]
                self._entries = dict(keep)
            for entry in self._entries.values():
                if isinstance(entry, dict) and isinstance(entry.get("result"), dict):
                    entry["result"] = _without_youtube_words(entry["result"])
            _atomic_write_json(self.path, self._entries)


class YouTubeClient:
    """`YouTubeClient(config_path, cache_path)` keeps everything in those two files.
    `YouTubeClient(credentials=..., cache=...)` touches no file at all.

    `may_search`, when given, is asked before each search that really goes to YouTube (never for a
    song already in the cache), for a server that has to ration its quota. `not_searched` is then told
    of one that never reached YouTube after all, and a song whose search failed is left alone for
    FAILED_CACHE_TTL. Without `may_search` a failed search may be tried again at once."""

    def __init__(
        self,
        config_path=None,
        cache_path=None,
        opener: Optional[Callable[[urllib.request.Request, float], Tuple[int, bytes]]] = None,
        *,
        credentials: Optional[Credentials] = None,
        cache: Optional[VideoCache] = None,
        may_search: Optional[Callable[[], bool]] = None,
        not_searched: Optional[Callable[[], None]] = None,
    ):
        if config_path is None and (credentials is None or (cache is None and cache_path is None)):
            raise TypeError("YouTubeClient needs a config_path, or both credentials and a cache")
        self.credentials: Credentials = credentials if credentials is not None else ConfigCredentials(config_path)
        if cache is None:
            cache = FileVideoCache(cache_path if cache_path is not None else Path(config_path).parent / "youtube_cache.json")
        self.cache: VideoCache = cache
        self._opener = opener
        self._may_search, self._not_searched = may_search, not_searched
        self._refresh_lock = threading.Lock()
        self._playlist_lock = threading.Lock()

    def _yt_config(self) -> dict:
        return self.credentials.read()

    def _update_yt_config(self, updates: dict) -> None:
        self.credentials.update(lambda yt: yt.update(updates))

    # ---- HTTP transport -----------------------------------------------------
    def _http(
        self,
        method: str,
        url: str,
        headers: Optional[Dict[str, str]] = None,
        data: Optional[bytes] = None,
        timeout: float = HTTP_TIMEOUT,
    ) -> Tuple[int, bytes]:
        req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
        try:
            if self._opener is not None:
                return self._opener(req, timeout)
            with urllib.request.urlopen(req, timeout=timeout, context=nowplaying._TLS) as resp:
                return resp.status, resp.read()
        except urllib.error.HTTPError as e:
            try:
                body = e.read()
            except Exception:
                body = b""
            return e.code, body
        except urllib.error.URLError as e:      # urllib's word for not getting as far as sending it
            raise YouTubeError(f"Network error: {e}", code="network_error", sent=False) from e
        except (OSError, http.client.HTTPException) as e:
            raise YouTubeError(f"Network error: {e}", code="network_error") from e

    def _api_json(
        self,
        method: str,
        url: str,
        body: Optional[dict] = None,
        use_auth: bool = True,
        retry_auth: bool = True,
    ) -> dict:
        headers: Dict[str, str] = {"Accept": "application/json"}
        raw_body: Optional[bytes] = None
        if body is not None:
            raw_body = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        token_used = ""
        if use_auth:
            token_used = self._access_token()
            headers["Authorization"] = f"Bearer {token_used}"

        status, resp_body = self._http(method, url, headers=headers, data=raw_body)
        if status == 401 and use_auth and retry_auth:
            yt = self._yt_config()
            if yt.get("refresh_token") and yt.get("client_id") and yt.get("client_secret"):
                token = self._refresh_token(expected_token=token_used)
                headers["Authorization"] = f"Bearer {token}"
                status, resp_body = self._http(method, url, headers=headers, data=raw_body)
            if status == 401:
                self._update_yt_config({"auth_expired": True, "access_token": ""})
        elif status == 401 and use_auth:
            self._update_yt_config({"auth_expired": True, "access_token": ""})

        if status >= 400:
            code, msg = _parse_api_error(status, resp_body)
            raise YouTubeError(msg, code=code)

        if not resp_body:
            return {}
        try:
            return json.loads(resp_body.decode("utf-8", "replace"))
        except ValueError as e:
            raise YouTubeError("Invalid JSON response from YouTube API", code="api_error") from e

    # ---- status & credentials -----------------------------------------------
    def status(self) -> dict:
        yt = self._yt_config()
        pid = yt.get("playlist_id") or ""
        pname = yt.get("playlist_name") or DEFAULT_PLAYLIST_NAME
        auth_expired = bool(yt.get("auth_expired"))
        connected = bool((yt.get("refresh_token") or yt.get("access_token")) and not auth_expired)
        has_search = bool(connected or yt.get("api_key"))
        has_client = bool(yt.get("client_id") and yt.get("client_secret"))
        return {
            "connected": connected,
            "auth_expired": auth_expired,
            "has_search": has_search,
            "has_client": has_client,
            "playlist_id": pid,
            "playlist_name": pname,
            "playlist_url": playlist_url(pid),
        }

    def save_credentials(
        self,
        client_id: str = "",
        client_secret: str = "",
        api_key: str = "",
        playlist_name: str = "",
    ) -> dict:
        cid = (client_id or "").strip()
        csec = (client_secret or "").strip()
        akey = (api_key or "").strip()
        pname = (playlist_name or "").strip()
        if any((cid, csec, akey, pname)):
            def _apply(yt: dict) -> None:
                if cid:
                    yt["client_id"] = cid
                if csec:
                    yt["client_secret"] = csec
                if akey:
                    yt["api_key"] = akey
                if pname:
                    old_name = yt.get("playlist_name") or DEFAULT_PLAYLIST_NAME
                    yt["playlist_name"] = pname
                    if pname.lower() != old_name.lower():
                        yt["playlist_id"] = ""

            self.credentials.update(_apply)
        return self.status()

    # ---- OAuth 2.0 ----------------------------------------------------------
    def authorize_url(self, redirect_uri: str, state: str = "") -> str:
        yt = self._yt_config()
        client_id = yt.get("client_id") or ""
        if not client_id:
            raise YouTubeError("OAuth client_id is not configured", code="not_configured")
        params = {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": SCOPES,
            "access_type": "offline",
            "prompt": "consent",
        }
        if state:
            params["state"] = state
        return f"{AUTH_URL}?{urllib.parse.urlencode(params)}"

    def exchange_code(self, code: str, redirect_uri: str) -> dict:
        yt = self._yt_config()
        client_id = yt.get("client_id") or ""
        client_secret = yt.get("client_secret") or ""
        if not client_id or not client_secret:
            raise YouTubeError("OAuth client credentials are not configured", code="not_configured")

        form = urllib.parse.urlencode({
            "grant_type": "authorization_code",
            "code": code,
            "client_id": client_id,
            "client_secret": client_secret,
            "redirect_uri": redirect_uri,
        }).encode("utf-8")
        status, body = self._http(
            "POST",
            TOKEN_URL,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            data=form,
        )
        if status >= 400:
            code_str, msg = _parse_api_error(status, body)
            raise YouTubeError(msg, code="auth_expired" if code_str == "auth_expired" else "api_error")
        try:
            data = json.loads(body.decode("utf-8", "replace"))
        except ValueError as e:
            raise YouTubeError("Invalid token response from Google", code="api_error") from e

        access_token = data.get("access_token") or ""
        if not access_token:
            raise YouTubeError("Token response did not contain an access_token", code="api_error")

        try:
            expires_in = int(data.get("expires_in") or 3600)
        except (TypeError, ValueError):
            expires_in = 3600
        updates = {
            "access_token": access_token,
            "refresh_token": data.get("refresh_token") or yt.get("refresh_token") or "",
            "expires_at": time.time() + expires_in - 60,
            "auth_expired": False,
        }
        self._update_yt_config(updates)
        return self.status()

    def _refresh_token(self, expected_token: Optional[str] = None) -> str:
        with self._refresh_lock:
            yt = self._yt_config()
            current_token = yt.get("access_token") or ""
            expires_at = float(yt.get("expires_at") or 0)
            if (
                current_token
                and not yt.get("auth_expired")
                and expires_at > time.time()
                and (expected_token is None or current_token != expected_token)
            ):
                return current_token

            refresh_token = yt.get("refresh_token") or ""
            client_id = yt.get("client_id") or ""
            client_secret = yt.get("client_secret") or ""
            if not (refresh_token and client_id and client_secret):
                self._update_yt_config({"auth_expired": True, "access_token": ""})
                raise YouTubeError("YouTube token expired and cannot be refreshed", code="auth_expired")

            form = urllib.parse.urlencode({
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
                "client_id": client_id,
                "client_secret": client_secret,
            }).encode("utf-8")
            status, body = self._http(
                "POST",
                TOKEN_URL,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                data=form,
            )

            if status >= 400:
                err_code, msg = _parse_api_error(status, body)
                if status in (400, 401) or err_code == "auth_expired":
                    self._update_yt_config({"auth_expired": True, "access_token": ""})
                    raise YouTubeError(f"Failed to refresh YouTube token: {msg}", code="auth_expired")
                raise YouTubeError(f"Failed to refresh YouTube token: {msg}", code=err_code)
            try:
                data = json.loads(body.decode("utf-8", "replace"))
            except ValueError as e:
                raise YouTubeError("Invalid refresh response from Google", code="api_error") from e

            access_token = data.get("access_token") or ""
            if not access_token:
                raise YouTubeError("Refresh response did not contain an access_token", code="api_error")

            try:
                expires_in = int(data.get("expires_in") or 3600)
            except (TypeError, ValueError):
                expires_in = 3600
            updates: Dict[str, Any] = {
                "access_token": access_token,
                "expires_at": time.time() + expires_in - 60,
                "auth_expired": False,
            }
            if data.get("refresh_token"):
                updates["refresh_token"] = data["refresh_token"]
            self._update_yt_config(updates)
            return access_token

    def _access_token(self) -> str:
        yt = self._yt_config()
        if yt.get("auth_expired"):
            raise YouTubeError("YouTube authorization expired; please reconnect.", code="auth_expired")
        token = yt.get("access_token") or ""
        expires_at = float(yt.get("expires_at") or 0)
        refresh_token = yt.get("refresh_token") or ""

        if token and (expires_at == 0 or time.time() < expires_at):
            return token
        if not token and not refresh_token:
            raise YouTubeError("YouTube account is not connected", code="not_configured")
        return self._refresh_token(expected_token=token)

    # ---- search & playlists -------------------------------------------------
    def _signed_in_or_key(self) -> Tuple[bool, str]:
        """(connected, api_key): how YouTube can be asked. Raises when it cannot be."""
        yt = self._yt_config()
        auth_expired = bool(yt.get("auth_expired"))
        connected = bool((yt.get("refresh_token") or yt.get("access_token")) and not auth_expired)
        api_key = yt.get("api_key") or ""
        if not connected and not api_key:
            if auth_expired:
                raise YouTubeError("YouTube authorization expired; please reconnect.", code="auth_expired")
            raise YouTubeError("YouTube search is not configured", code="not_configured")
        return connected, api_key

    def still_there(self, video_ids: List[str]) -> set:
        """Which of these videos YouTube still has. Asking by id (`videos.list`) costs 1 unit for up
        to IDS_A_CALL of them and none of the day's searches. Raises YouTubeError."""
        ids = sorted({video_id for video_id in video_ids if video_id})
        found: set = set()
        if not ids:
            return found
        connected, api_key = self._signed_in_or_key()
        for start in range(0, len(ids), IDS_A_CALL):
            params = {"part": "id", "id": ",".join(ids[start:start + IDS_A_CALL])}
            if not connected:
                params["key"] = api_key
            data = self._api_json("GET", f"{API_BASE}/videos?{urllib.parse.urlencode(params)}", use_auth=connected)
            items = data.get("items") if isinstance(data, dict) else None
            if not isinstance(items, list):       # an answer that says nothing is not "all gone"
                raise YouTubeError("Invalid video list from YouTube API", code="api_error")
            found.update(item.get("id") for item in items if isinstance(item, dict))
        return found

    def _forget(self, key: str) -> None:
        """A video YouTube no longer has: nothing of it is kept, and the song may be searched for again."""
        self.cache.put(key, {"found": False, "cached_at": 0})

    def find_video(self, artist: str, title: str, search: bool = True) -> Optional[dict]:
        """The video for a song, from the cache or a search, or None when YouTube has nothing like it.
        `checked_at` says when YouTube last answered for it, never as long as KEPT_SECONDS ago: an
        older sure match is asked about by its id first, and searched for again only if the video is
        gone. With `search` False no search is made, and None is the answer where one would be.
        Raises YouTubeError when YouTube has to be asked and cannot be."""
        key = normalize_song_key(title, artist)
        now = time.time()
        cached = self.cache.get(key)
        if isinstance(cached, dict):
            cached_at = float(cached.get("cached_at") or 0)
            if cached.get("found") and isinstance(cached.get("result"), dict):
                res = _without_youtube_words(cached["result"])
                if res.get("confident"):
                    if not _older_than_kept(cached_at):
                        return {**res, "checked_at": int(cached_at)}
                    if res.get("video_id") in self.still_there([res.get("video_id")]):
                        self.cache.put(key, {"found": True, "cached_at": int(now), "result": res})
                        return {**res, "checked_at": int(now)}
                    self._forget(key)
                elif (now - cached_at) < MISS_CACHE_TTL:
                    return {**res, "checked_at": int(cached_at)}
            elif cached.get("failed"):
                if search and (now - cached_at) < FAILED_CACHE_TTL:
                    raise YouTubeError("YouTube could not be searched for this a moment ago", code=cached["failed"],
                                       kept=True)
            elif not cached.get("found") and (now - cached_at) < MISS_CACHE_TTL:
                return None

        if not search:
            return None
        connected, api_key = self._signed_in_or_key()

        if self._may_search and not self._may_search():
            raise YouTubeError("No more YouTube searches today", code="quota_exceeded")

        query = f"{artist} {title}".strip() if (artist or "").strip() else (title or "").strip()
        params = {
            "part": "snippet",
            "type": "video",
            "videoCategoryId": "10",
            "maxResults": "5",
            "q": query,
        }
        if not connected:
            params["key"] = api_key

        url = f"{API_BASE}/search?{urllib.parse.urlencode(params)}"
        try:
            data = self._api_json("GET", url, use_auth=connected)
        except YouTubeError as e:
            if self._may_search:
                # Google's quota pages: "including invalid requests", so one that was sent stays counted.
                if not e.sent and self._not_searched:
                    self._not_searched()
                self.cache.put(key, {"found": False, "failed": e.code, "cached_at": int(time.time())})
            raise
        items = data.get("items") or []

        best_item: Optional[dict] = None
        best_vid = ""
        best_score = float("-inf")
        best_confident = False

        for item in items:
            if not isinstance(item, dict):
                continue
            item_id = item.get("id")
            vid = item_id.get("videoId") if isinstance(item_id, dict) else (item_id if isinstance(item_id, str) else "")
            if not vid:
                continue
            score, confident = score_candidate(artist, title, item)
            if score > best_score:
                best_score = score
                best_confident = confident
                best_item = item
                best_vid = vid

        if best_item is None or best_score < MIN_SAVE_SCORE:
            self.cache.put(key, {"found": False, "cached_at": int(time.time())})
            return None

        result = {
            "video_id": best_vid,
            "url": video_url(best_vid),
            "music_url": music_video_url(best_vid),
            "confident": bool(best_confident),
            "score": round(float(best_score), 3),
        }
        checked_at = int(time.time())
        self.cache.put(key, {"found": True, "cached_at": checked_at, "result": dict(result)})
        return {**result, "checked_at": checked_at}

    def _ensure_playlist_unlocked(self) -> Tuple[str, str]:
        self._access_token()  # ensure connected & valid token before checking config
        yt = self._yt_config()
        pid = yt.get("playlist_id") or ""
        if pid:
            return pid, playlist_url(pid)

        name = yt.get("playlist_name") or DEFAULT_PLAYLIST_NAME
        target = name.strip().lower()
        page_token = ""
        for _ in range(MAX_PLAYLIST_PAGES):
            q: Dict[str, str] = {"part": "snippet", "mine": "true", "maxResults": "50"}
            if page_token:
                q["pageToken"] = page_token
            list_url = f"{API_BASE}/playlists?{urllib.parse.urlencode(q)}"
            data = self._api_json("GET", list_url, use_auth=True)
            for item in data.get("items") or []:
                snippet = (item or {}).get("snippet") or {}
                title = html.unescape(snippet.get("title") or "").strip().lower()
                if title == target and item.get("id"):
                    pid = str(item["id"])
                    break
            if pid:
                break
            page_token = str(data.get("nextPageToken") or "")
            if not page_token:
                break

        if not pid:
            create_url = f"{API_BASE}/playlists?{urllib.parse.urlencode({'part': 'snippet,status'})}"
            payload = {
                "snippet": {
                    "title": name,
                    "description": "Songs saved from On Air radio dashboard",
                },
                "status": {
                    "privacyStatus": DEFAULT_PLAYLIST_PRIVACY,
                },
            }
            created = self._api_json("POST", create_url, body=payload, use_auth=True)
            pid = str(created.get("id") or "")
            if not pid:
                raise YouTubeError("YouTube did not return a playlist id", code="api_error")

        self._update_yt_config({"playlist_id": pid, "playlist_name": name})
        return pid, playlist_url(pid)

    def ensure_playlist(self) -> Tuple[str, str]:
        with self._playlist_lock:
            return self._ensure_playlist_unlocked()

    def _add_to_playlist_unlocked(self, video_id: str) -> dict:
        pid, purl = self._ensure_playlist_unlocked()
        url = f"{API_BASE}/playlistItems?{urllib.parse.urlencode({'part': 'snippet'})}"

        def _insert(playlist_id: str) -> dict:
            payload = {
                "snippet": {
                    "playlistId": playlist_id,
                    "resourceId": {
                        "kind": "youtube#video",
                        "videoId": video_id,
                    },
                },
            }
            return self._api_json("POST", url, body=payload, use_auth=True)

        try:
            resp = _insert(pid)
        except YouTubeError as e:
            if e.code != "not_found":
                raise
            # Playlist was deleted externally: clear saved id, find or recreate once, and retry.
            self._update_yt_config({"playlist_id": ""})
            pid, purl = self._ensure_playlist_unlocked()
            resp = _insert(pid)

        return {
            "playlist_id": pid,
            "playlist_url": purl,
            "playlist_item_id": str(resp.get("id") or ""),
        }

    def add_to_playlist(self, video_id: str) -> dict:
        with self._playlist_lock:
            return self._add_to_playlist_unlocked(video_id)

    # ---- high-level save & backfill -----------------------------------------
    def save_song(
        self,
        station: str,
        title: str,
        artist: str = "",
        album: str = "",
        store: Optional[SavedSongs] = None,
    ) -> dict:
        st = self.status()
        playlist_name = st["playlist_name"]

        def _already_saved_resp(existing: dict) -> dict:
            return {
                "ok": True,
                "status": "already_saved",
                "entry": existing,
                "playlist_url": self.status()["playlist_url"],
                "needs_setup": False,
                "message": f'Already in "{playlist_name}"',
            }

        if store is not None:
            existing = store.find(title, artist)
            if existing is not None and existing.get("playlist_status") == "added":
                return _already_saved_resp(existing)

        def _record_entry(**kwargs) -> dict:
            if store is not None:
                entry, _ = store.record(station, title, artist, album, **kwargs)
                return entry
            return {
                "id": "",
                "saved_at": int(time.time()),
                "station": (station or "").strip(),
                "title": (title or "").strip(),
                "artist": (artist or "").strip(),
                "album": (album or "").strip(),
                "video_id": kwargs.get("video_id", ""),
                "url": kwargs.get("url", ""),
                "music_url": kwargs.get("music_url", ""),
                "matched_at": kwargs.get("matched_at", 0),
                "playlist_status": kwargs.get("playlist_status", "pending"),
                "playlist_item_id": kwargs.get("playlist_item_id", ""),
                "error": kwargs.get("error", ""),
            }

        if not st["connected"]:
            with self._playlist_lock:
                if store is not None:
                    existing = store.find(title, artist)
                    if existing is not None and existing.get("playlist_status") == "added":
                        return _already_saved_resp(existing)
                entry = _record_entry(playlist_status="pending")
            return {
                "ok": True,
                "status": "saved_locally",
                "entry": entry,
                "playlist_url": "",
                "needs_setup": True,
                "message": "Saved locally. Connect YouTube Music once to add it to your playlist.",
            }

        match: Optional[dict] = None
        try:
            match = self.find_video(artist, title)
        except YouTubeError as e:
            with self._playlist_lock:
                if store is not None:
                    existing = store.find(title, artist)
                    if existing is not None and existing.get("playlist_status") == "added":
                        return _already_saved_resp(existing)
                entry = _record_entry(
                    playlist_status="error",
                    error=str(e),
                )
            return {
                "ok": True,
                "status": "saved_locally",
                "entry": entry,
                "playlist_url": self.status()["playlist_url"],
                "needs_setup": e.code in ("not_configured", "auth_expired"),
                "warning": str(e),
                "message": f"Saved locally (YouTube error: {e})",
            }

        with self._playlist_lock:
            if store is not None:
                existing = store.find(title, artist)
                if existing is not None and existing.get("playlist_status") == "added":
                    return _already_saved_resp(existing)

            if not match:
                entry = _record_entry(playlist_status="no_match")
                return {
                    "ok": True,
                    "status": "no_match",
                    "entry": entry,
                    "playlist_url": self.status()["playlist_url"],
                    "needs_setup": False,
                    "message": "Saved locally, but no YouTube match was found.",
                }

            try:
                res = self._add_to_playlist_unlocked(match["video_id"])
                entry = _record_entry(
                    video_id=match["video_id"],
                    url=match["url"],
                    music_url=match["music_url"],
                    matched_at=match.get("checked_at", 0),
                    playlist_status="added",
                    playlist_item_id=res["playlist_item_id"],
                    error="",
                )
                return {
                    "ok": True,
                    "status": "added",
                    "entry": entry,
                    "playlist_url": res["playlist_url"],
                    "needs_setup": False,
                    "message": f'Added to "{playlist_name}" on YouTube Music',
                }
            except YouTubeError as e:
                entry = _record_entry(
                    video_id=match["video_id"],
                    url=match["url"],
                    music_url=match["music_url"],
                    matched_at=match.get("checked_at", 0),
                    playlist_status="error",
                    error=str(e),
                )
                return {
                    "ok": True,
                    "status": "saved_locally",
                    "entry": entry,
                    "playlist_url": self.status()["playlist_url"],
                    "needs_setup": e.code in ("not_configured", "auth_expired"),
                    "warning": str(e),
                    "message": f"Saved locally (YouTube error: {e})",
                }

    def _forget_video(self, key: str, video_id: str) -> None:
        """A kept video is gone: drop it from the lookups too, if they still name it."""
        cached = self.cache.get(key)
        if isinstance(cached, dict) and (cached.get("result") or {}).get("video_id") == video_id:
            self._forget(key)

    def _saved_checked_at(self, entry: dict) -> float:
        """When YouTube last answered for a saved song's video. A song saved before #529 has no
        `matched_at`: the kept lookup says when, if it is of that same video (it may be older than
        the save), and otherwise the save does."""
        if entry.get("matched_at"):
            return float(entry["matched_at"])
        cached = self.cache.get(normalize_song_key(entry.get("title", ""), entry.get("artist", "")))
        if isinstance(cached, dict) and cached.get("cached_at"):
            if (cached.get("result") or {}).get("video_id") == entry.get("video_id"):
                return float(cached["cached_at"])
        return float(entry.get("saved_at") or 0)

    def saved_entries(self, store: SavedSongs) -> List[dict]:
        """The saved songs, newest first, with no link older than KEPT_SECONDS. The old ids are asked
        about together. A video that is gone is searched for again, and its song is no longer said to
        be in the playlist: it waits to be added with the new one. A link that cannot be asked about is
        left out of this answer (its id stays on file, to be asked another time), and its song is
        marked `link_hidden` there. Never raises YouTubeError."""
        entries = store.entries()
        due = [e for e in entries if e.get("video_id") and _older_than_kept(self._saved_checked_at(e))]
        if not due:
            return entries
        unchecked: Dict[str, str] = {}      # entry id to the video that could not be asked about
        try:
            there = self.still_there([e["video_id"] for e in due])
        except YouTubeError:
            unchecked = {e["id"]: e["video_id"] for e in due}
            due = []
        # YouTube takes a while, and another request or a sync may get to a song first. So each write
        # is made only while the song still holds the video that was asked about.
        for entry in due:
            entry_id, asked = entry["id"], entry["video_id"]
            if asked in there:
                store.update(entry_id, if_video_id=asked, matched_at=int(time.time()))
                continue
            # The video in the playlist went with it. Said before searching, so that it is said even
            # when no search can be made.
            waiting = {"playlist_item_id": "", "matched_at": FOUND_GONE}
            if entry.get("playlist_status") == "added":
                waiting["playlist_status"] = "pending"
            if store.update(entry_id, if_video_id=asked, **waiting) is None:
                continue
            artist, title = entry.get("artist", ""), entry.get("title", "")
            self._forget_video(normalize_song_key(title, artist), asked)
            try:
                match = self.find_video(artist, title)
            except YouTubeError:
                unchecked[entry_id] = asked
                continue
            found = {"video_id": match["video_id"], "url": match["url"], "music_url": match["music_url"],
                     "matched_at": match.get("checked_at", 0)} if match else {
                         "video_id": "", "url": "", "music_url": "", "matched_at": 0,
                         "playlist_status": "no_match", "error": ""}
            store.update(entry_id, if_video_id=asked, **found)
        listed = store.entries()
        for entry in listed:
            if entry["id"] in unchecked and entry.get("video_id") == unchecked[entry["id"]]:
                entry.update(video_id="", url="", music_url="", link_hidden=True)
        return listed

    def sync_pending(self, store: SavedSongs) -> dict:
        synced = 0
        failed = 0
        no_match = 0
        with self._playlist_lock:
            for entry in store.pending():
                video_id = entry.get("video_id") or ""
                url = entry.get("url") or ""
                music_url = entry.get("music_url") or ""
                matched_at = int(self._saved_checked_at(entry))
                try:
                    if video_id and _older_than_kept(matched_at):
                        if video_id in self.still_there([video_id]):
                            matched_at = int(time.time())
                        else:
                            key = normalize_song_key(entry.get("title", ""), entry.get("artist", ""))
                            self._forget_video(key, video_id)
                            store.update(entry["id"], if_video_id=video_id, matched_at=FOUND_GONE)
                            video_id = url = music_url = ""
                    if not video_id:
                        match = self.find_video(entry.get("artist", ""), entry.get("title", ""))
                        if not match:
                            store.update(entry["id"], video_id="", url="", music_url="",
                                         playlist_status="no_match", error="")
                            no_match += 1
                            continue
                        video_id = match["video_id"]
                        url = match["url"]
                        music_url = match["music_url"]
                        matched_at = match.get("checked_at", 0)

                    res = self._add_to_playlist_unlocked(video_id)
                    store.update(
                        entry["id"],
                        video_id=video_id,
                        url=url,
                        music_url=music_url,
                        matched_at=matched_at,
                        playlist_status="added",
                        playlist_item_id=res["playlist_item_id"],
                        error="",
                    )
                    synced += 1
                except YouTubeError as e:
                    updates: Dict[str, Any] = {"playlist_status": "error", "error": str(e)}
                    if video_id:
                        updates.update(video_id=video_id, url=url, music_url=music_url, matched_at=matched_at)
                    store.update(entry["id"], **updates)
                    failed += 1
                    if e.code in ("quota_exceeded", "auth_expired", "not_configured"):
                        break

        return {
            "synced": synced,
            "failed": failed,
            "no_match": no_match,
            "remaining": len(store.pending()),
            "playlist_url": self.status()["playlist_url"],
        }


# ---- CLI --------------------------------------------------------------------
def _cli_status(client: YouTubeClient, store: SavedSongs) -> int:
    st = client.status()
    conn_label = "yes" if st["connected"] else ("no (authorization expired)" if st["auth_expired"] else "no")
    print(f"Connected:    {conn_label}")
    print(f"Search ready: {'yes' if st['has_search'] else 'no'}")
    print(f"OAuth client: {'configured' if st['has_client'] else 'missing'}")
    print(f"Playlist:     {st['playlist_name']}" + (f" ({st['playlist_url']})" if st["playlist_url"] else " (not created yet)"))
    print(f"Saved songs:  {store.count()} total, {len(store.pending())} pending sync")
    return 0


def _cli_sync(client: YouTubeClient, store: SavedSongs) -> int:
    if not store.pending():
        print("No pending songs to sync.")
        return 0
    res = client.sync_pending(store)
    print(
        f"Sync complete: {res['synced']} added, {res['no_match']} no match, "
        f"{res['failed']} failed, {res['remaining']} remaining."
    )
    if res["playlist_url"]:
        print(f"Playlist: {res['playlist_url']}")
    return 0 if res["failed"] == 0 else 1


def _cli_setup(client: YouTubeClient, store: SavedSongs, port: int = 0) -> int:
    print("OAuth redirect URI note:")
    print("  - Desktop app client: works with an ephemeral localhost loopback port (default --port 0).")
    print("  - Web application client: add http://localhost:8377/oauth/callback as an authorized")
    print("    redirect URI, then either visit http://localhost:8377/youtube/setup while the")
    print("    dashboard is running, or run: python3 -m onair.youtube setup --port 8377")
    print()

    st = client.status()
    if not st["has_client"]:
        print("Enter your Google OAuth 2.0 Desktop/Web client credentials:")
        client_id = input("Client ID: ").strip()
        client_secret = input("Client Secret: ").strip()
        if not client_id or not client_secret:
            print("Both Client ID and Client Secret are required.", file=sys.stderr)
            return 1
        client.save_credentials(client_id=client_id, client_secret=client_secret)
    else:
        print("Using saved OAuth client credentials from config.json.")

    name = input(f"Playlist name [{st['playlist_name']}]: ").strip()
    if name:
        client.save_credentials(playlist_name=name)

    state = secrets.token_urlsafe(16)
    received: Dict[str, str] = {}
    done = threading.Event()

    class CallbackHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            qs = urllib.parse.parse_qs(parsed.query)
            if qs.get("state", [""])[0] != state:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"Invalid OAuth state parameter.")
                return
            if "error" in qs:
                received["error"] = qs["error"][0]
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"Authorization denied. You may close this tab.")
                done.set()
                return
            code = qs.get("code", [""])[0]
            if code:
                received["code"] = code
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(b"<html><body><h2>YouTube Music connected.</h2><p>You may close this tab.</p></body></html>")
                done.set()
            else:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"Missing authorization code.")

        def log_message(self, format, *args):
            pass

    try:
        server = http.server.HTTPServer(("127.0.0.1", port), CallbackHandler)
    except OSError as e:
        print(f"Could not bind local callback server on port {port}: {e}", file=sys.stderr)
        if port:
            print(
                f"If the dashboard is already running on port {port}, visit "
                f"http://localhost:{port}/youtube/setup instead.",
                file=sys.stderr,
            )
        return 1

    bound_port = server.server_address[1]
    if port:
        redirect_uri = f"http://localhost:{bound_port}/oauth/callback"
    else:
        redirect_uri = f"http://127.0.0.1:{bound_port}/callback"
    url = client.authorize_url(redirect_uri=redirect_uri, state=state)

    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        print(f"\nRedirect URI: {redirect_uri}")
        print("Open this URL to authorize On Air with YouTube Music:\n")
        print(f"  {url}\n")
        try:
            webbrowser.open(url)
        except Exception:
            pass
        print("Waiting for browser callback (or press Ctrl-C to paste a code manually)...")
        try:
            done.wait(timeout=300)
        except KeyboardInterrupt:
            pasted = input("\nPaste authorization code (or full redirect URL): ").strip()
            if "code=" in pasted:
                qs = urllib.parse.parse_qs(urllib.parse.urlparse(pasted).query)
                received["code"] = qs.get("code", [""])[0]
            elif pasted:
                received["code"] = pasted
    finally:
        server.shutdown()
        server.server_close()

    if received.get("error"):
        print(f"Authorization failed: {received['error']}", file=sys.stderr)
        return 1
    code = received.get("code", "")
    if not code:
        print("No authorization code received.", file=sys.stderr)
        return 1

    client.exchange_code(code, redirect_uri)
    pid, purl = client.ensure_playlist()
    print(f"Connected! Playlist ready: {purl} ({pid})")

    if store.pending():
        print(f"Syncing {len(store.pending())} pending saved song(s)...")
        return _cli_sync(client, store)
    return 0


def main(argv: Optional[List[str]] = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    cmd = args[0] if args else ""
    folder = config.data_dir(Path(__file__).resolve().parent.parent)
    client = YouTubeClient(folder / "config.json")
    store = SavedSongs(folder / "saved.jsonl")
    store.load()

    if cmd == "status":
        return _cli_status(client, store)
    if cmd == "setup":
        port = 0
        rest = args[1:]
        i = 0
        while i < len(rest):
            arg = rest[i]
            if arg == "--port" and i + 1 < len(rest):
                raw_port = rest[i + 1]
                i += 2
            elif arg.startswith("--port="):
                raw_port = arg.split("=", 1)[1]
                i += 1
            else:
                print(f"Unknown setup argument: {arg}", file=sys.stderr)
                print("Usage: python3 -m onair.youtube setup [--port PORT]", file=sys.stderr)
                return 1
            try:
                port = int(raw_port)
            except ValueError:
                print(f"Invalid --port value: {raw_port}", file=sys.stderr)
                return 1
            if not (0 <= port <= 65535):
                print(f"Port must be between 0 and 65535: {port}", file=sys.stderr)
                return 1
        return _cli_setup(client, store, port=port)
    if cmd == "sync":
        return _cli_sync(client, store)
    print("Usage: python3 -m onair.youtube [status | setup [--port PORT] | sync]", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
