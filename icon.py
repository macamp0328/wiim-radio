"""The On Air icon for a phone's home screen, drawn here so the project holds no image files.

An amber dot with two broadcast rings on the page's dark background. Everything sits inside the
middle 60% of the square, because Android cuts icons to a circle or a rounded shape and would
otherwise clip the outer ring.

Standard library only: a PNG is a few fixed chunks around zlib-compressed rows of pixels.
"""
import struct
import zlib
from functools import lru_cache
from math import hypot

BACKGROUND = (0x14, 0x11, 0x0F)      # --bg on the page
AMBER = (0xFF, 0xB3, 0x47)           # --acc on the page
DOT = 0.095                          # radius, as a share of the icon's width
RINGS = ((0.185, 0.036, 0.8), (0.275, 0.036, 0.45))   # radius, thickness, strength: the outer one fades
SIZES = (16, 1024)                   # smallest and largest worth drawing


def _amber(distance: float, size: int) -> float:
    """How amber a pixel is (0 to 1) at this distance from the centre. Edges are one pixel soft."""
    cover = lambda overlap: min(1.0, max(0.0, overlap + 0.5))
    shade = cover(DOT * size - distance)
    for radius, thickness, strength in RINGS:
        shade = max(shade, strength * cover(thickness * size / 2 - abs(distance - radius * size)))
    return shade


def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


@lru_cache(maxsize=8)
def png(size: int) -> bytes:
    """The icon as a square PNG `size` pixels wide."""
    if not SIZES[0] <= size <= SIZES[1]:
        raise ValueError(f"icon size must be between {SIZES[0]} and {SIZES[1]}")
    middle = size / 2
    reach = (RINGS[-1][0] + RINGS[-1][1]) * size + 1       # nothing is drawn further out than this
    plain = bytes(BACKGROUND) * size
    rows = []
    for y in range(size):
        dy = y + 0.5 - middle
        if abs(dy) > reach:
            rows.append(b"\x00" + plain)                   # each row starts with its filter type: none
            continue
        row = bytearray(plain)
        for x in range(max(0, int(middle - reach)), min(size, int(middle + reach) + 1)):
            shade = _amber(hypot(x + 0.5 - middle, dy), size)
            if shade:
                row[3 * x:3 * x + 3] = bytes(round(b + (a - b) * shade) for a, b in zip(AMBER, BACKGROUND))
        rows.append(b"\x00" + bytes(row))
    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)   # 8 bits a channel, RGB, no alpha
    return (b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", header)
            + _chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + _chunk(b"IEND", b""))
