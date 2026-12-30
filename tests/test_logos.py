"""Offline tests for the logo notes of `dashboard.py --check`.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import re
import struct
import sys
import unittest
import urllib.error
import urllib.parse
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard, logos, wiim              # noqa: E402
from onair import guest, live                           # noqa: E402
from onair.stations import SHELF, STATIONS, Station  # noqa: E402
from tests.lineup import named                      # noqa: E402


def png(width, height):
    return logos.PNG + struct.pack(">I4sII", 13, b"IHDR", width, height) + b"\x08\x06\0\0\0"


def jpeg(width, height, frame=0xC0):
    app0 = b"\xff\xe0" + struct.pack(">H", 16) + b"JFIF\0" + bytes(9)
    tables = b"\xff\xc4" + struct.pack(">H", 4) + bytes(2)          # not a frame, for all its C
    start = b"\xff" + bytes([frame]) + struct.pack(">HBHHB", 17, 8, height, width, 3) + bytes(9)
    return logos.JPEG + app0 + tables + b"\xff" + start


class SizeTests(unittest.TestCase):
    def test_a_png_and_a_jpeg_say_their_size(self):
        self.assertEqual(logos.size(png(612, 248)), (612, 248))
        self.assertEqual(logos.size(jpeg(300, 200)), (300, 200))
        self.assertEqual(logos.size(jpeg(192, 192, frame=0xC2)), (192, 192))     # progressive

    def test_anything_else_and_a_picture_cut_short_say_nothing(self):
        for data in (b"", b"GIF89a" + bytes(20), b"<!doctype html>", png(200, 200)[:20],
                     jpeg(200, 200)[:30], logos.JPEG + b"\xff\xe0"):
            self.assertIsNone(logos.size(data), data[:12])


class NoteTests(unittest.TestCase):
    def fault(self, answer):
        with mock.patch.object(logos, "fetch", side_effect=[answer]):
            return logos.fault("https://example.org/logo")

    def test_what_is_wrong_is_said(self):
        self.assertEqual(self.fault(png(150, 150)), "")
        self.assertEqual(self.fault(jpeg(512, 512)), "")
        self.assertEqual(self.fault(png(612, 248)), "612 x 248, not square")
        self.assertEqual(self.fault(png(128, 128)), "128 x 128, under 150 px")
        self.assertEqual(self.fault(png(200, 100)), "200 x 100, not square and under 150 px")
        self.assertEqual(self.fault(b"<html>"), "not a PNG or JPEG")
        self.assertIn("does not load", self.fault(urllib.error.URLError("no such host")))
        self.assertEqual(logos.fault(""), "there is none")
        refused = guest.Refused("example.org", {"until": 0, "code": 403})
        self.assertTrue(self.fault(refused).startswith("not checked (example.org refused us (403)"))

    def test_a_note_names_the_station_and_is_never_read_as_an_error(self):
        stations = [Station(1, "One", "", "", "", "", "", logo="good"),
                    Station(2, "Two", "", "", "", "", "", logo="wide")]
        with mock.patch.object(logos, "fetch", lambda url: png(300, 150 if url == "wide" else 300)):
            self.assertEqual(logos.notes(stations), ["note  2 Two              logo: 300 x 150, not square"])

    def test_a_note_does_not_fail_the_check(self):
        cache = mock.Mock(stations=[Station(1, "One", "", "", "", "", "")])
        cache.snapshot.return_value = {"stations": []}
        cache.health.return_value = []
        with mock.patch.object(dashboard, "CACHE", cache), mock.patch.object(dashboard, "GUIDE"), \
                mock.patch.object(dashboard, "schedule_lines", return_value=[]), \
                mock.patch("builtins.print") as said:
            self.assertEqual(dashboard.check(), 0)
        printed = "\n".join(str(call.args[0]) for call in said.call_args_list if call.args)
        self.assertIn("note  1 One              logo: there is none", printed)


PUBLIC = Path(__file__).resolve().parent.parent / "web" / "public"
OUTSIDE = ("tunein.com", "mzstatic.com", "securenetsystems.net")     # none may see a visitor for a logo (#556)


def webp_size(data):
    """The width and height a WebP file says it has, or None. Its three kinds keep them in three places."""
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP" or len(data) < 30:
        return None
    kind = data[12:16]
    if kind == b"VP8 ":
        return tuple(side & 0x3FFF for side in struct.unpack("<HH", data[26:30]))
    if kind == b"VP8L":
        bits = struct.unpack("<I", data[21:25])[0]
        return (bits & 0x3FFF) + 1, (bits >> 14 & 0x3FFF) + 1
    if kind == b"VP8X":
        return tuple(int.from_bytes(data[at:at + 3], "little") + 1 for at in (24, 27))
    return None


class OwnCopyTests(unittest.TestCase):
    """The page draws our own copy where a logo is on an outside company's server; the presets keep theirs."""

    def test_no_row_sends_a_listener_to_an_outside_company_for_a_logo(self):
        for st in STATIONS:
            host = urllib.parse.urlsplit(live.station_row(st, None, {}, 0)["logo"]).hostname or ""
            self.assertFalse(host.endswith(OUTSIDE), f"{st.name}: give it a web_logo (onair/stations.py); {host}")

    def test_each_copy_is_a_small_square_picture_the_page_holds(self):
        for st in STATIONS + SHELF:
            if not st.web_logo:
                continue
            # The one shape of a relative address the page takes (`safeHref` in web/src/api/helpers.ts).
            self.assertTrue(re.fullmatch(r"logos/[a-z0-9-]+\.webp", st.web_logo), f"{st.name}: {st.web_logo}")
            data = (PUBLIC / st.web_logo).read_bytes()
            found = webp_size(data)
            self.assertIsNotNone(found, st.web_logo)
            self.assertEqual(found[0], found[1], f"{st.web_logo} is not square")
            self.assertTrue(192 <= found[0] <= 512, f"{st.web_logo} is {found[0]} px")
            self.assertLess(len(data), 16_000, f"{st.web_logo} is heavy for a first load")

    def test_no_copy_is_left_over(self):
        held = {f"logos/{p.name}" for p in (PUBLIC / "logos").iterdir() if not p.name.startswith(".")}
        self.assertEqual(held, {st.web_logo for st in STATIONS + SHELF if st.web_logo})

    def test_the_presets_keep_the_artwork_they_hold(self):
        # A streamer holds these: another address would mark its presets as out of date, which only Miles may bring about.
        apple = "https://is1-ssl.mzstatic.com/image/thumb/"
        held = {
            "KUTX": "https://cdn-profiles.tunein.com/s32961/images/logod.png",
            "WFMU": "https://cdn-profiles.tunein.com/s28808/images/logod.jpg",
            "WKCR": "https://cdn-profiles.tunein.com/s30119/images/logod.jpg",
            "104.5 Dave FM": "https://cdnrf.securenetsystems.net/file_radio/stations_large/KIMOHD2/v5/favicon.png",
            "WMSE": apple + "Purple221/v4/6a/a8/3e/6aa83e66-0c42-e78e-0f04-1871c67a3555/"
                    "AppIcon-0-0-1x_U007epad-0-1-85-220.png/512x512bb.jpg",
            "KALX": apple + "Purple211/v4/27/27/5c/27275cdf-2886-cd42-659b-31b494e268a2/"
                    "AppIcon-0-0-1x_U007emarketing-0-5-85-220.png/512x512bb.jpg",
            "The Drop": apple + "Purple211/v4/69/02/1c/69021cc4-822c-afd1-82f5-4af26fc1fe44/"
                        "AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png/512x512bb.jpg",
        }
        for name, artwork in held.items():
            st = named(name)
            self.assertEqual(st.logo, artwork, name)
            if st.is_preset:
                written = wiim._key_xml(st)
                self.assertIn(f"<PicUrl>{artwork}</PicUrl>", written, name)
                self.assertNotIn(st.web_logo, written, name)


if __name__ == "__main__":
    unittest.main()
