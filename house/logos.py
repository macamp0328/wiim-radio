"""Are the station logos still pictures that will do? Part of `dashboard.py --check`.

A logo is shown on the page, on the lock screen and in the WiiM app, so it should load, be a PNG or
JPEG, be square and be `SMALLEST` px or more. What is wrong is only noted: a station may have nothing
better, and the daily feed check must not open an issue over it.

Standard library only: the kind and the size are read from the picture's own header.
"""
import struct
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from typing import List, Optional, Tuple

from onair import guest, nowplaying
from onair.stations import Station

SMALLEST = 150                  # px a side
MOST_BYTES = 8 * 1024 * 1024    # no logo is near this: a longer answer is cut here
PNG = b"\x89PNG\r\n\x1a\n"
JPEG = b"\xff\xd8"


def size(data: bytes) -> Optional[Tuple[int, int]]:
    """The width and height a PNG or JPEG says it has. None for anything else, or one cut short."""
    if data.startswith(PNG):
        if data[12:16] != b"IHDR" or len(data) < 24:
            return None
        return struct.unpack(">II", data[16:24])
    if not data.startswith(JPEG):
        return None
    at = 2
    while at + 4 <= len(data) and data[at] == 0xFF:
        marker = data[at + 1]
        if marker == 0xFF:                              # a fill byte before the marker
            at += 1
        elif marker == 0x01 or 0xD0 <= marker <= 0xD8:  # a marker that stands alone
            at += 2
        elif 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):   # start of frame
            if len(data) < at + 9:
                return None
            height, width = struct.unpack(">HH", data[at + 5:at + 9])
            return width, height
        else:
            at += 2 + struct.unpack(">H", data[at + 2:at + 4])[0]
    return None


def fetch(url: str, timeout: float = 10) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": nowplaying.USER_AGENT})
    with guest.visit(urllib.parse.urlsplit(url).hostname or ""):
        with urllib.request.urlopen(request, timeout=timeout, context=nowplaying._TLS) as answer:
            return answer.read(MOST_BYTES)


def fault(url: str) -> str:
    """What is wrong with the logo at `url`, in a few words. "" when nothing is."""
    if not url:
        return "there is none"
    try:
        data = fetch(url)
    except guest.Refused as e:  # the site refused an earlier one, so this one was never asked for
        return f"not checked ({e})"
    except Exception as e:      # whatever it is, it is a note and the check goes on
        return f"does not load ({e})"
    found = size(data)
    if not found:
        return "not a PNG or JPEG"
    width, height = found
    wrong = []
    if width != height:
        wrong.append("not square")
    if min(width, height) < SMALLEST:
        wrong.append(f"under {SMALLEST} px")
    return f"{width} x {height}, {' and '.join(wrong)}" if wrong else ""


def notes(stations: List[Station]) -> List[str]:
    """One line for each station whose logo will not do. A line never starts "ERR ", which is what
    the daily feed check looks for."""
    with ThreadPoolExecutor(max_workers=8) as pool:
        faults = list(pool.map(lambda st: fault(st.logo), stations))
    return [f"note {st.slot:>2} {st.name:<16} logo: {wrong}" for st, wrong in zip(stations, faults) if wrong]
