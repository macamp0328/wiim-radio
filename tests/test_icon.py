"""Offline tests for the home screen icon (icon.py) and the manifest and addresses that serve it.
Run from the project folder:  python3 -m unittest discover tests
"""
import json
import os
import struct
import sys
import threading
import unittest
import urllib.request
import zlib

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from onair import icon                      # noqa: E402


def pixels(data: bytes):
    """Decode a PNG made by icon.png into (size, rows of (r, g, b))."""
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    chunks, at = {}, 8
    while at < len(data):
        length, kind = struct.unpack(">I4s", data[at:at + 8])
        body = data[at + 8:at + 8 + length]
        assert struct.unpack(">I", data[at + 8 + length:at + 12 + length])[0] == zlib.crc32(kind + body), kind
        chunks[kind] = body
        at += 12 + length
    width, height, depth, colour = struct.unpack(">IIBB", chunks[b"IHDR"][:10])
    assert (width, depth, colour) == (height, 8, 2)
    raw = zlib.decompress(chunks[b"IDAT"])
    assert len(raw) == height * (1 + 3 * width)
    rows = []
    for y in range(height):
        line = raw[y * (1 + 3 * width):(y + 1) * (1 + 3 * width)]
        assert line[0] == 0                          # filter type: none
        rows.append([tuple(line[1 + 3 * x:4 + 3 * x]) for x in range(width)])
    return width, rows


class IconTests(unittest.TestCase):
    def test_is_a_png_of_the_size_asked_for(self):
        for size in (180, 192, 512):
            self.assertEqual(pixels(icon.png(size))[0], size)

    def test_amber_dot_on_the_dark_background(self):
        size, rows = pixels(icon.png(192))
        self.assertEqual(rows[size // 2][size // 2], icon.AMBER)
        self.assertEqual(rows[0][0], icon.BACKGROUND)
        self.assertEqual(rows[size // 2][0], icon.BACKGROUND)

    def test_two_rings_with_dark_between_them(self):
        size, rows = pixels(icon.png(512))
        across = rows[size // 2][size // 2:]                         # from the centre out to the right edge
        lit = [colour != icon.BACKGROUND for colour in across]
        runs = sum(1 for n, on in enumerate(lit) if on and (n == 0 or not lit[n - 1]))
        self.assertEqual(runs, 3)                                    # the dot, then two rings

    def test_stays_inside_the_part_android_never_cuts_off(self):
        size, rows = pixels(icon.png(512))
        edge = int(size * 0.2)                                       # the middle 60% is the safe part
        for y, row in enumerate(rows):
            for x, colour in enumerate(row):
                if colour != icon.BACKGROUND:
                    self.assertTrue(edge <= x < size - edge and edge <= y < size - edge, (x, y))

    def test_is_the_same_left_to_right_and_top_to_bottom(self):
        size, rows = pixels(icon.png(180))
        self.assertEqual(rows, rows[::-1])
        self.assertEqual(rows, [row[::-1] for row in rows])

    def test_silly_sizes_are_refused(self):
        for size in (0, 8, 5000):
            with self.assertRaises(ValueError):
                icon.png(size)


class ManifestTests(unittest.TestCase):
    def test_name_and_icons(self):
        m = dashboard.manifest()
        self.assertEqual((m["name"], m["short_name"], m["start_url"]), ("On Air", "On Air", "/"))
        self.assertEqual({(i["src"], i["sizes"]) for i in m["icons"]},
                         {("/icon-192.png", "192x192"), ("/icon-512.png", "512x512")})
        self.assertEqual({i["purpose"] for i in m["icons"]}, {"any", "maskable"})

    def test_every_icon_it_names_is_served(self):
        for entry in dashboard.manifest()["icons"]:
            self.assertEqual(f"{dashboard.ICONS[entry['src']]}x{dashboard.ICONS[entry['src']]}", entry["sizes"])

    def test_page_links_to_the_manifest_and_icons(self):
        page = (dashboard.STATIC / "dashboard.html").read_text()
        for address in ('href="/manifest.webmanifest"', 'href="/icon-192.png"', 'href="/apple-touch-icon.png"'):
            self.assertIn(address, page)


class ServedTests(unittest.TestCase):
    def setUp(self):
        self.server = dashboard.ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def get(self, path):
        with urllib.request.urlopen(f"http://127.0.0.1:{self.server.server_address[1]}{path}", timeout=5) as r:
            return r.headers, r.read()

    def test_icons(self):
        for path, size in dashboard.ICONS.items():
            headers, body = self.get(path)
            self.assertEqual(headers["Content-Type"], "image/png")       # no charset on an image
            self.assertEqual(pixels(body)[0], size)
            self.assertIn("max-age", headers["Cache-Control"])

    def test_manifest(self):
        headers, body = self.get("/manifest.webmanifest")
        self.assertTrue(headers["Content-Type"].startswith("application/manifest+json"))
        self.assertEqual(json.loads(body), dashboard.manifest())

    def test_page_is_still_text_that_is_never_cached(self):
        headers, body = self.get("/")
        self.assertEqual(headers["Content-Type"], "text/html; charset=utf-8")
        self.assertEqual(headers["Cache-Control"], "no-store")


if __name__ == "__main__":
    unittest.main()
