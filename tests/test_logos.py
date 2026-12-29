"""Offline tests for the logo notes of `dashboard.py --check`.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import struct
import sys
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard, logos     # noqa: E402
from onair import guest                # noqa: E402
from onair.stations import Station     # noqa: E402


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


if __name__ == "__main__":
    unittest.main()
