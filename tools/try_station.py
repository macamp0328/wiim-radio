"""Try out a station before it joins the lineup, and print what is needed to build it.

    python3 -m tools.try_station <stream-url>             about a minute; reads only
    python3 -m tools.try_station <stream-url> --slot 8    the hues for taking over slot 8
    python3 -m tools.try_station <stream-url> --wiim      and play it on the leader, muted, for a few seconds

It looks at several things at once: whether the address stays on https for Chrome on Android and Safari on
iPhone (hosted/check_site.py's check), the codec and bitrate counted from the audio's own frames (never from
what the server says about itself), the text inside the stream, whether two fresh connections open with the
same clip (#250), its loudness, and which hues the lineup leaves free. Where Python itself cannot make a
secure connection, the system's `curl` is used and that is reported as a finding of its own. Loudness needs
the Mac's `afconvert`; without it, it is left unmeasured.

`--wiim` touches the streamers in the house. It refuses when one is playing or in use, mutes before it plays,
checks the mute again after, and puts volume and mute back however it ends. The address last loaded on the
leader is not put back: the streamer then holds the one just tried. Addresses of streamers are never printed.

Standard library only.
"""
import argparse
import array
import email.message
import http.client
import math
import shutil
import signal
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable, Dict, List, NamedTuple, Optional, Sequence, Tuple
from urllib.parse import urlsplit

from hosted import check_site
from house import wiim
from onair import config, nowplaying
from onair.stations import STATIONS

ROOT = Path(__file__).resolve().parent.parent
AGENT = check_site.AGENT["User-Agent"]           # listened to as the page would be
LISTEN = 30.0              # seconds of the first, long listen
SECOND_AFTER = 10.0        # when the second connection opens, as in #250
SECOND = 15.0
LAST_LOOK_AFTER = 40.0     # one more look at the stream's text
MOST_BYTES = 6_000_000     # FLAC is about 55 kB a second
SAME_CLIP_SECONDS = 2.0    # two openings alike for this long are a clip, not chance
HUE_APART, HUE_NEIGHBOUR = 15, 20      # tests/test_traits.py
NEIGHBOURS = (-3, -1, 1, 3)            # beside it on the tray's three columns, and above and below
BUSY = ("play", "load", "loading", "pause")
STANDARD_KBPS = (32, 48, 56, 64, 96, 112, 128, 160, 192, 224, 256, 320)


# ---- opening a stream --------------------------------------------------------------
class Opened(NamedTuple):
    status: int
    headers: email.message.Message
    read: Callable[[int], bytes]          # whatever has arrived, up to that many bytes; b"" at the end
    close: Callable[[], None]


def open_python(url: str, headers: Dict[str, str], seconds: float) -> Opened:
    try:
        answer = urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=10)
    except urllib.error.HTTPError as e:
        answer = e
    return Opened(answer.status if hasattr(answer, "status") else answer.code, answer.headers,
                  getattr(answer, "read1", answer.read), answer.close)


def open_curl(url: str, headers: Dict[str, str], seconds: float, follow: bool = True) -> Opened:
    """The same through the system's curl, for a server Python cannot shake hands with."""
    command = ["curl", "-sS", "-i", "-N", "--max-time", str(int(seconds) + 5), "--proto", "=https"]
    command += ["-L", "--proto-redir", "=https", "--max-redirs", "6"] if follow else []
    for name, value in headers.items():
        command += ["-H", f"{name}: {value}"]
    process = subprocess.Popen(command + ["--url", url], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=0)

    def close() -> None:
        process.kill()
        process.wait()
        process.stdout.close()

    held = b""
    while True:
        end = held.find(b"\r\n\r\n")
        if end >= 0:
            lines = held[:end].decode("latin-1").split("\r\n")
            status = int(lines[0].split()[1])
            if follow and 300 <= status < 400:
                held = held[end + 4:]
                continue
            break
        more = process.stdout.read(4096)
        if not more:
            close()
            raise OSError("curl could not connect either")
        held += more
    found, rest = email.message.Message(), [held[end + 4:]]
    for line in lines[1:]:
        name, colon, value = line.partition(":")
        if colon:
            found[name.strip()] = value.strip()

    def read(most: int) -> bytes:
        if rest[0]:
            piece, rest[0] = rest[0][:most], rest[0][most:]
            return piece
        return process.stdout.read(most)

    return Opened(status, found, read, close)


def _handshake(error: BaseException) -> bool:
    return isinstance(error, ssl.SSLError) or isinstance(getattr(error, "reason", None), ssl.SSLError)


class Web:
    """Python's own connection first; curl where Python cannot make a secure one, remembered."""

    def __init__(self, python=open_python, curl=open_curl, get=check_site.fetch):
        self._python, self._curl, self._get = python, curl, get
        self.python_fails = ""          # what Python said, when it could not connect
        self.curl_worked = False        # and whether curl then could: a bad certificate stops both

    def open(self, url: str, headers: Dict[str, str], seconds: float) -> Opened:
        if not self.python_fails:
            try:
                return self._python(url, headers, seconds)
            except (OSError, http.client.HTTPException) as e:
                if not _handshake(e):
                    raise
                self.python_fails = " ".join(str(getattr(e, "reason", e)).split())[:120]
        opened = self._curl(url, headers, seconds)
        self.curl_worked = True
        return opened

    def get(self, url: str, headers=None, most: int = 2048, **_) -> check_site.Reply:
        """`check_site.fetch`, for a server of either kind: one request, following nothing."""
        try:
            return self._get(url, headers=headers, most=most)
        except ssl.SSLError as e:
            self.python_fails = self.python_fails or " ".join(str(e).split())[:120]
        opened = self._curl(url, dict(headers or {}), 15, False)
        self.curl_worked = True
        try:
            return check_site.Reply(opened.status, opened.headers, opened.read(most), 0.0)
        finally:
            opened.close()


# ---- listening ---------------------------------------------------------------------
class Heard(NamedTuple):
    audio: bytes
    titles: List[str]          # the stream's text, each new one once, in order
    carries_text: bool         # the server offers text inside the stream at all
    advert: bool = False       # that text marked an advert, as an inserted preroll does


def listen(web: Web, url: str, seconds: float, clock=time.monotonic, most: int = MOST_BYTES) -> Heard:
    """What one connection sends for that long, the audio apart from the text laid into it."""
    opened = web.open(url, {"User-Agent": AGENT, "Icy-MetaData": "1"}, seconds)
    try:
        if opened.status not in (200, 206):
            raise OSError(f"answered {opened.status}")
        step = int(opened.headers.get("icy-metaint") or 0)
        end, pending, audio, titles, advert = clock() + seconds, b"", bytearray(), [], False
        left = step
        while clock() < end and len(audio) < most:
            more = opened.read(65536)
            if not more:
                break
            pending += more
            if not step:
                audio += pending
                pending = b""
                continue
            while pending:
                if left:
                    piece, pending = pending[:left], pending[left:]
                    audio += piece
                    left -= len(piece)
                    continue
                size = pending[0] * 16
                if len(pending) < 1 + size:
                    break
                text = pending[1:1 + size].decode("utf-8", "replace")
                pending, left = pending[1 + size:], step
                advert = advert or "adw_ad='true'" in text
                start = text.find("StreamTitle='")
                stop = text.find("';", start + 13)
                if start >= 0 and stop >= 0:
                    title = text[start + 13:stop].strip()
                    if title and title not in titles:
                        titles.append(title)
        return Heard(bytes(audio), titles, bool(step), advert)
    finally:
        opened.close()


# ---- what the audio is, from its own frames ----------------------------------------
class Audio(NamedTuple):
    codec: str                 # "MP3", "AAC", "HE-AAC", "FLAC"
    rate: int                  # samples a second, as it plays
    channels: int
    kbps: float
    seconds: float             # of whole frames heard
    start: int                 # where the first whole frame begins
    header: bytes = b""        # what a player needs before it (native FLAC)
    bits: int = 0


_MP3_KBPS = {True: (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320),
             False: (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160)}
_MP3_RATES = {3: (44100, 48000, 32000), 2: (22050, 24000, 16000), 0: (11025, 12000, 8000)}
_ADTS_RATES = (96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350)


def _mp3_frame(data: bytes, at: int) -> Optional[Tuple[int, int, int, int]]:
    """(length, samples, rate, channels) of the MP3 frame at `at`, or None."""
    if len(data) < at + 4 or data[at] != 0xFF or data[at + 1] & 0xE0 != 0xE0:
        return None
    version, layer = data[at + 1] >> 3 & 3, data[at + 1] >> 1 & 3
    index, rate_index = data[at + 2] >> 4, data[at + 2] >> 2 & 3
    if version == 1 or layer != 1 or not 0 < index < 15 or rate_index == 3:
        return None
    first, rate = version == 3, _MP3_RATES[version][rate_index]
    length = (144 if first else 72) * _MP3_KBPS[first][index] * 1000 // rate + (data[at + 2] >> 1 & 1)
    return length, 1152 if first else 576, rate, 1 if data[at + 3] >> 6 == 3 else 2


def _adts_frame(data: bytes, at: int) -> Optional[Tuple[int, int, int, int]]:
    """The same for an AAC frame in ADTS, which is what `audio/aac` and `audio/aacp` streams send."""
    if len(data) < at + 7 or data[at] != 0xFF or data[at + 1] & 0xF6 != 0xF0:
        return None
    rate_index = data[at + 2] >> 2 & 15
    length = (data[at + 3] & 3) << 11 | data[at + 4] << 3 | data[at + 5] >> 5
    if rate_index >= len(_ADTS_RATES) or length < 7:
        return None
    channels = (data[at + 2] & 1) << 2 | data[at + 3] >> 6
    return length, 1024 * ((data[at + 6] & 3) + 1), _ADTS_RATES[rate_index], channels or 2


def _frames(data: bytes, frame) -> Tuple[int, int, float, int, int, int]:
    """(frames, bytes, seconds, first frame's place, rate, channels). A frame counts when another, or
    the end of what was heard, follows it, so a chance pattern is not one."""
    count = size = 0
    seconds, first, rate, channels, at = 0.0, -1, 0, 0, 0
    while at < len(data) - 3:
        found = frame(data, at)
        after = at + found[0] if found else 0
        if not found or (after + 7 <= len(data) and not frame(data, after)) or after > len(data):
            at = data.find(b"\xff", at + 1)
            if at < 0:
                break
            continue
        length, samples, this_rate, this_channels = found
        if first < 0:
            first, rate, channels = at, this_rate, this_channels
        count, size, seconds, at = count + 1, size + length, seconds + samples / this_rate, after
    return count, size, seconds, first, rate, channels


def _crc8(data: bytes) -> int:
    crc = 0
    for byte in data:
        crc ^= byte
        for _ in range(8):
            crc = (crc << 1 ^ 0x07 if crc & 0x80 else crc << 1) & 0xFF
    return crc


def _flac_frame(data: bytes, at: int) -> int:
    """How many samples the native FLAC frame starting at `at` holds, or 0 if none starts there.
    The header carries its own check byte."""
    head = data[at:at + 16]
    if len(head) < 6 or head[0] != 0xFF or head[1] & 0xFE != 0xF8 or head[3] & 1:
        return 0
    block, rate, first = head[2] >> 4, head[2] & 15, head[4]
    if not block or rate == 15 or head[3] >> 4 > 10 or 0x80 <= first < 0xC0 or first == 0xFF:
        return 0
    ones = 0
    while first & 0x80 >> ones:
        ones += 1
    end = 4 + max(1, ones)                        # the frame's number, written as UTF-8 writes one
    extra = {6: 1, 7: 2}.get(block, 0)
    size_at, end = end, end + extra + {12: 1, 13: 2, 14: 2}.get(rate, 0)
    if len(head) <= end or _crc8(head[:end]) != head[end]:
        return 0
    if extra:
        return int.from_bytes(head[size_at:size_at + extra], "big") + 1
    return 192 if block == 1 else 576 << block - 2 if block <= 5 else 256 << block - 8


def _streaminfo(body: bytes) -> Tuple[int, int, int]:
    """(rate, channels, bits) from a FLAC STREAMINFO block."""
    packed = int.from_bytes(body[10:18], "big")
    return packed >> 44, (packed >> 41 & 7) + 1, (packed >> 36 & 31) + 1


def _flac(data: bytes) -> Optional[Audio]:
    at, info = 4, b""
    while at + 4 <= len(data):
        last, kind, length = data[at] & 0x80, data[at] & 0x7F, int.from_bytes(data[at + 1:at + 4], "big")
        if kind == 0:
            info = data[at + 4:at + 4 + length]
        at += 4 + length
        if last:
            break
    if len(info) < 18:
        return None
    rate, channels, bits = _streaminfo(info)
    found = []
    place = data.find(b"\xff", at)
    while place >= 0:
        samples = _flac_frame(data, place)
        if samples:
            found.append((place, samples))
        place = data.find(b"\xff", place + 1)
    if len(found) < 2 or not rate:
        return None
    seconds = sum(samples for _, samples in found[:-1]) / rate
    header = b"fLaC" + bytes([0x80, 0, 0, len(info)]) + info
    return Audio("FLAC", rate, channels, (found[-1][0] - found[0][0]) * 8 / seconds / 1000, seconds,
                 found[0][0], header, bits)


def _ogg_flac(data: bytes) -> Optional[Audio]:
    pages, at = [], 0                             # (where it ends, samples heard by then)
    info = b""
    while 0 <= at and at + 27 <= len(data):
        count = data[at + 26]
        body = at + 27 + count
        end = body + sum(data[at + 27:body])
        if data[at:at + 4] != b"OggS" or end > len(data):
            break
        if data[body:body + 5] == b"\x7fFLAC":
            info = data[body + 17:body + 51]
        samples = int.from_bytes(data[at + 6:at + 14], "little", signed=True)
        if samples > 0:
            pages.append((end, samples, at))
        at = end
    if len(info) < 18 or len(pages) < 2:
        return None
    rate, channels, bits = _streaminfo(info)
    seconds = (pages[-1][1] - pages[0][1]) / rate if rate else 0
    if seconds <= 0:
        return None
    return Audio("FLAC", rate, channels, (pages[-1][0] - pages[0][0]) * 8 / seconds / 1000, seconds,
                 pages[0][2], b"", bits)


def measure(data: bytes) -> Optional[Audio]:
    """What the audio is, or None where no run of frames is recognised."""
    if data[:4] == b"fLaC":
        return _flac(data)
    if data[:4] == b"OggS":
        return _ogg_flac(data)
    best = None
    for name, frame in (("MP3", _mp3_frame), ("AAC", _adts_frame)):
        count, size, seconds, first, rate, channels = _frames(data, frame)
        if count >= 8 and (best is None or size > best[0]):
            if name == "AAC" and rate <= 24000:          # a core this low is HE-AAC, which plays at twice it
                name, rate = "HE-AAC", rate * 2
            best = (size, Audio(name, rate, channels, size * 8 / seconds / 1000, seconds, first))
    return best[1] if best else None


def quality(found: Audio) -> str:
    """The lineup's short words for it: "128k MP3"."""
    if found.codec == "FLAC":
        return f"FLAC {found.bits}-bit"
    near = min(STANDARD_KBPS, key=lambda k: abs(k - found.kbps))
    return f"{near if abs(near - found.kbps) <= near * 0.05 else round(found.kbps)}k {found.codec}"


def same_opening(one: Heard, two: Heard, found: Audio) -> Tuple[float, bool]:
    """How many seconds two connections open alike, and whether they were still alike where the
    shorter one ended. A header every connection gets is stepped over first."""
    skip = found.start if found.header else 0
    a, b = one.audio[skip:], two.audio[skip:]
    short, low, high = min(len(a), len(b)), 0, min(len(a), len(b))
    while low < high:
        middle = (low + high + 1) // 2
        if a[:middle] == b[:middle]:
            low = middle
        else:
            high = middle - 1
    return low * 8 / (found.kbps * 1000), short > 0 and low == short


# ---- loudness ----------------------------------------------------------------------
def _biquad(samples, b0, b1, b2, a1, a2) -> List[float]:
    x1 = x2 = y1 = y2 = 0.0
    out = []
    for x in samples:
        y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, x, y1, y
        out.append(y)
    return out


def lufs(channels: Sequence[Sequence[float]], rate: int) -> Optional[float]:
    """Integrated loudness by ITU-R BS.1770 for mono or stereo samples from -1 to 1."""
    k = math.tan(math.pi * 1681.974450955533 / rate)
    q, gain = 0.7071752369554196, 10 ** (3.999843853973347 / 20)
    mid, a0 = gain ** 0.4996667741545416, 1 + k / q + k * k
    shelf = ((gain + mid * k / q + k * k) / a0, 2 * (k * k - gain) / a0, (gain - mid * k / q + k * k) / a0,
             2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0)
    k, q = math.tan(math.pi * 38.13547087602444 / rate), 0.5003270373238773
    a0 = 1 + k / q + k * k
    high_pass = (1.0, -2.0, 1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0)
    step = rate // 10                              # 400 ms blocks, a new one every 100 ms
    energy: List[float] = []
    for channel in channels:
        filtered = _biquad(_biquad(channel, *shelf), *high_pass)
        sums = [sum(y * y for y in filtered[i:i + step]) for i in range(0, len(filtered) - step + 1, step)]
        energy = sums if not energy else [x + y for x, y in zip(energy, sums)]
    blocks = [sum(energy[i:i + 4]) / (4 * step) for i in range(len(energy) - 3)]
    loud = lambda power: -0.691 + 10 * math.log10(power)
    heard = [z for z in blocks if z > 0 and loud(z) > -70]
    if not heard:
        return None
    gate = loud(sum(heard) / len(heard)) - 10
    kept = [z for z in heard if loud(z) > gate]
    return loud(sum(kept) / len(kept)) if kept else None


def loudness(audio: bytes, found: Audio) -> Optional[float]:
    """Decoded by the Mac's own `afconvert`, then measured here. None where that cannot be done."""
    if not shutil.which("afconvert"):
        return None
    ogg = audio[:4] == b"OggS"
    ending = {"MP3": "mp3", "FLAC": "oga" if ogg else "flac"}.get(found.codec, "aac")
    with tempfile.TemporaryDirectory() as folder:
        heard, decoded = Path(folder) / f"heard.{ending}", Path(folder) / "heard.wav"
        # from the first whole frame: afconvert, like afinfo, gives up on a capture that starts inside one
        heard.write_bytes(audio if ogg else found.header + audio[found.start:])
        try:
            subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16", str(heard), str(decoded)],
                           check=True, capture_output=True, timeout=30)
            with wave.open(str(decoded), "rb") as reader:
                count, rate = reader.getnchannels(), reader.getframerate()
                samples = array.array("h", reader.readframes(reader.getnframes()))
        except (OSError, subprocess.SubprocessError, wave.Error, EOFError):
            return None
    if sys.byteorder == "big":
        samples.byteswap()
    return lufs([[s / 32768 for s in samples[i::count]] for i in range(min(count, 2))], rate)


# ---- hues --------------------------------------------------------------------------
def _apart(a: float, b: float) -> float:
    return min(abs(a - b) % 360, 360 - abs(a - b) % 360)


def free_hues(taken: Dict[int, float], slot: Optional[int] = None) -> List[Tuple[int, int]]:
    """The ranges of whole degrees a new station's hue may take. With a slot, as the station there
    (whoever holds it now gives up its hue) and so also far enough from its neighbours on the tray."""
    others = {s: h for s, h in taken.items() if s != slot}
    near = [others[slot + n] for n in NEIGHBOURS if slot is not None and slot + n in others]
    free = [all(_apart(hue, h) >= HUE_APART for h in others.values()) and all(_apart(hue, h) >= HUE_NEIGHBOUR for h in near)
            for hue in range(360)]
    ranges: List[Tuple[int, int]] = []
    for hue, ok in enumerate(free):
        if ok:
            if ranges and ranges[-1][1] == hue - 1:
                ranges[-1] = (ranges[-1][0], hue)
            else:
                ranges.append((hue, hue))
    if len(ranges) > 1 and ranges[0][0] == 0 and ranges[-1][1] == 359:      # one range, round the top
        ranges[0] = (ranges.pop()[0], ranges[0][1])
    return ranges


# ---- the streamers -----------------------------------------------------------------
class Refused(Exception):
    """The streamers were left alone, or given back early, for the reason given."""


def _called(device) -> str:
    """Its name, never its address."""
    return device.name if device.name != device.ip else "a streamer with no name"


def find_streamers() -> Tuple[object, List[object]]:
    """The leader and every remembered streamer that answers. Reads the config; writes nothing."""
    path = config.data_dir(ROOT) / "config.json"
    remembered = [d.ip for d in wiim.remembered(path)]
    live = wiim.probe_known(remembered)
    wanted = (config.read_config(path).get("leader") or "").lower()
    leader = (next((d for d in live if wanted in (d.name.lower(), d.ip)), None) if wanted
              else next((d for d in live if "pro" in d.model.lower()), None))
    if not leader:
        raise Refused("the leader is not answering (or none is remembered)")
    return leader, live


def _in_use(leader, devices) -> str:
    known = {d.ip for d in devices}
    for d in devices:
        if d.status()["state"] in BUSY:
            return f"{_called(d)} is playing or paused"
        following = d.leader_ip()
        if following and (d.ip == leader.ip or following != leader.ip):
            return f"{_called(d)} is in another group"
    if any(ip not in known for ip in leader.follower_ips()):
        return "the leader has a follower that is not answering here, so it could not be muted"
    return ""


def _hush(devices) -> bool:
    """Mute every one, and turn the volume of all but a Pro down to nothing. True when it held."""
    for d in devices:
        d.set_mute(True)
        if "pro" not in d.model.lower():          # a Pro's volume is fixed at 100 and is left alone
            d.api("setPlayerCmd:vol:0")
    time.sleep(0.3)
    held = True
    for d in devices:
        state = d.status()
        held = held and bool(state["muted"]) and ("pro" in d.model.lower() or str(state["volume"]) == "0")
    return held


def _find(ip: str):
    """The streamer at an address, with its name and model where it will say them."""
    found = wiim.probe_known([ip])
    return found[0] if found else wiim.WiiM(ip)


def _take_in(leader, devices: list, before: dict, followed: set, joined: list, find) -> None:
    """Hush any streamer that has joined the leader since the test began. The running dashboard's
    auto-join pulls in one that is idle or has just been switched on, as soon as the leader plays."""
    for ip in leader.follower_ips():
        if ip in followed or ip in joined:
            continue
        joined.append(ip)                       # released at the end, whether or not it answers here
        device = next((d for d in devices if d.ip == ip), None)
        if device is None:
            device = find(ip)
        if ip not in before:
            before[ip] = device.status()        # as it was, noted before it is muted
            devices.append(device)
        if not _hush([device]):
            raise Refused(f"{_called(device)} joined the leader and would not mute, so it was stopped")


def _give_back(leader, devices, before, followed, joined, find, say) -> None:
    """Stop, let go of any streamer that joined meanwhile, then volume and mute as they were. A leader
    that will not stop keeps everyone muted."""
    try:
        leader.stop()
        time.sleep(1)
        stopped = leader.status()["state"] not in ("play", "load", "loading")
    except wiim.WiiMError:
        stopped = False
    if not stopped:
        say(f"  {_called(leader)} did not stop: everything is left muted. Stop it, then unmute by hand.")
        return
    try:
        _take_in(leader, devices, before, followed, joined, find)    # one that joined just as it stopped
    except (wiim.WiiMError, Refused):
        say("  A streamer that joined the leader could not be reached: check its volume and mute.")
    kept = set()
    for ip in joined:
        try:
            leader.release(ip)
        except wiim.WiiMError:
            kept.add(ip)
            say("  A streamer that joined could not be taken out of the group again: it is left muted.")
    for d in devices:
        if d.ip in kept or d.ip not in before:
            continue
        try:
            if "pro" not in d.model.lower():
                d.api(f"setPlayerCmd:vol:{int(before[d.ip]['volume'])}")
            d.set_mute(before[d.ip]["muted"])
        except (wiim.WiiMError, TypeError, ValueError):
            say(f"  {_called(d)} could not be put back: check its volume and mute.")


STOPPERS = (signal.SIGINT, signal.SIGTERM, signal.SIGHUP)     # Ctrl-C, a kill, a closed terminal


def try_on_wiim(url: str, leader, devices, say: Callable[[str], None] = print, clock=time.monotonic,
                find=_find) -> str:
    """Play `url` on the leader, muted, and see its position move. Says what it saw."""
    busy = _in_use(leader, devices)
    if busy:
        raise Refused(busy)
    devices = list(devices)
    before = {d.ip: d.status() for d in devices}
    followed, joined = set(leader.follower_ips()), []
    def interrupted(*_):
        raise KeyboardInterrupt

    def tell(line: str) -> None:
        try:
            say(line)
        except OSError:
            pass                        # the terminal is gone, and the putting back goes on

    # Ctrl-C already raises; a kill and a closed terminal would end without putting anything back.
    handlers = {number: signal.signal(number, interrupted) for number in STOPPERS if number != signal.SIGINT}
    handlers[signal.SIGINT] = signal.getsignal(signal.SIGINT)
    try:
        if not _hush(devices):
            raise Refused("the mute did not hold, so nothing was played")
        began = clock()
        leader.play_url(url, title="Trying a station")
        if not _hush(devices):
            raise Refused("the mute was lost after play, so it was stopped")
        first = None
        while clock() - began < 9:
            _take_in(leader, devices, before, followed, joined, find)
            raw = leader._api_json("getPlayerStatus")
            position = int(raw.get("curpos") or 0)
            if raw.get("status") == "play" and position > 0:
                if first is None:
                    first = (position, clock() - began)
                elif position - first[0] >= 1500:
                    same = "" if leader.current_uri() == url else "; it reports another address"
                    return f"plays on {_called(leader)}, started within {first[1]:.1f} s{same}"
            time.sleep(0.4)
        return f"NOT PLAYING on {_called(leader)} after 9 s (it says {raw.get('status')})"
    finally:
        for number in STOPPERS:
            signal.signal(number, signal.SIG_IGN)       # a second one waits until everything is back
        try:
            _give_back(leader, devices, before, followed, joined, find, tell)
        finally:
            for number, handler in handlers.items():
                signal.signal(number, handler)


# ---- the report --------------------------------------------------------------------
def look(url: str, web: Web, sleep=time.sleep, clock=time.monotonic):
    """Everything heard from the stream, looking at several things at once."""
    def browser(agent) -> str:
        try:
            return check_site.stream(url, web.get, agent)
        except (OSError, http.client.HTTPException, ValueError, IndexError) as e:
            return f"did not answer ({type(e).__name__})"

    def later(after: float, seconds: float):
        sleep(after)
        try:
            return listen(web, url, seconds, clock)
        except (OSError, http.client.HTTPException, ValueError, IndexError) as e:
            return " ".join(f"{type(e).__name__}: {e}".split())[:120]

    with ThreadPoolExecutor(5) as pool:
        browsers = [(name, pool.submit(browser, agent)) for name, agent in check_site.BROWSERS]
        listens = [pool.submit(later, after, seconds)
                   for after, seconds in ((0, LISTEN), (SECOND_AFTER, SECOND), (LAST_LOOK_AFTER, 5))]
        return [(name, job.result()) for name, job in browsers], [job.result() for job in listens]


def report(url: str, web: Web, slot: Optional[int] = None, say: Callable[[str], None] = print, **timing) -> bool:
    """Print what was found. True when both browsers can play it."""
    browsers, (first, second, third) = look(url, web, **timing)
    say(f"Station stream: {url}\n")
    for name, wrong in browsers:
        say(f"  {name + ':':20}{wrong or 'https all the way, sends audio'}")
    if web.python_fails and not web.curl_worked:
        say(f"  {'Python itself:':20}cannot make a secure connection ({web.python_fails}),\n"
            f"  {'':20}and curl could not either. Check the certificate and the address.")
    elif web.python_fails:
        say(f"  {'Python itself:':20}cannot make a secure connection ({web.python_fails}). The stream is not\n"
            f"  {'':20}broken: curl was used instead. The hosted checks and the song readers would need the same.")
    else:
        say(f"  {'Python itself:':20}connects")

    found = measure(first.audio) if isinstance(first, Heard) else None
    say("")
    if not isinstance(first, Heard):
        say(f"Audio: not heard ({first})")
    elif not found:
        say(f"Audio: {len(first.audio)} bytes, in no MP3, AAC or FLAC frames this can read")
    else:
        say(f"Audio: {quality(found)}  ({found.codec}, {found.kbps:.0f} kbps over {found.seconds:.0f} s of frames, "
            f"{found.rate} Hz, {'mono' if found.channels == 1 else f'{found.channels} channels'})")
        if found.codec == "HE-AAC":
            say("  taken to be HE-AAC from its low core rate"
                + ("; its one channel may play as stereo" if found.channels == 1 else ""))
        level = loudness(first.audio, found)
        say(f"Loudness: {level:.1f} LUFS, one short sample" if level is not None else "Loudness: not measured")

    say("")
    looks = [h for h in (first, second, third) if isinstance(h, Heard)]
    titles = list(dict.fromkeys(t for h in looks for t in h.titles))
    if not looks:
        say("Stream text: not read")
    elif not titles:
        say(f"Stream text: none in {len(looks)} looks" + ("" if any(h.carries_text for h in looks) else " (the server offers none)"))
    else:
        say(f"Stream text, {len(looks)} looks:")
        for title in titles:
            parsed = nowplaying.parse_icy(title)
            say(f"  {title!r}" + ("" if parsed else "  (the reader treats this as no song)"))

    marked = sum(h.advert for h in looks)
    if marked:
        say(f"Advert: the stream's text marks one (adw_ad) on {marked} of {len(looks)} looks")

    if found and isinstance(second, Heard):
        alike, to_the_end = same_opening(first, second, found)
        if alike < SAME_CLIP_SECONDS:
            say(f"Opening clip (#250): none seen; two connections {SECOND_AFTER:.0f} s apart opened differently")
        elif to_the_end:
            say("Opening clip (#250): YES, the same opening twice, for longer than was heard")
        else:
            say(f"Opening clip (#250): YES, about {alike:.0f} s the same on both connections")
    else:
        say("Opening clip (#250): not checked")

    taken = {st.slot: st.trait("hue") for st in STATIONS}
    ranges = ", ".join(f"{a}" if a == b else f"{a}-{b}" for a, b in free_hues(taken, slot))
    where = f"for slot {slot}" if slot is not None else "for one more station (--slot N adds the tray's neighbour rule)"
    say(f"\nFree hues {where}: {ranges or 'none'}")
    return all(not wrong for _, wrong in browsers)


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.try_station", description="Try out a station's stream.")
    parser.add_argument("url", help="the stream's https address")
    parser.add_argument("--slot", type=int, help="the slot it would take, for the free hues")
    parser.add_argument("--wiim", action="store_true", help="also play it on the leader, muted, for a few seconds")
    args = parser.parse_args(argv)
    if urlsplit(args.url).scheme not in ("http", "https") or not urlsplit(args.url).netloc:
        parser.error("give the stream's whole address, starting https://")
    good = report(args.url, Web(), args.slot)
    if not args.wiim:
        print("WiiM: not tried (--wiim plays it on the leader, muted)")
        return 0 if good else 1
    print("")
    try:
        said = try_on_wiim(args.url, *find_streamers())
        print(f"WiiM: {said}")
        good = good and said.startswith("plays")
    except Refused as e:
        print(f"WiiM: not tried, {e}")
        good = False
    except wiim.WiiMError:
        print("WiiM: a streamer stopped answering part way")
        good = False
    return 0 if good else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
