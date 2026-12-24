"""Offline tests for the app's icons (web/public/) and the manifest and addresses that serve them.
Run from the project folder:  python3 -m unittest discover tests
"""
import json
import os
import re
import struct
import sys
import threading
import unittest
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402


class PackTests(unittest.TestCase):
    """The new page's icon pack: drawn from web/icons/ by `npm run icons`, and committed."""
    PUBLIC = Path(__file__).resolve().parent.parent / "web" / "public"

    def shape(self, path):
        """(width, height, has see-through parts) of a PNG, from its header."""
        data = path.read_bytes()
        self.assertEqual(data[:8], b"\x89PNG\r\n\x1a\n", path.name)
        width, height, _, colour = struct.unpack(">IIBB", data[16:26])
        return width, height, colour in (4, 6)

    def test_every_icon_the_manifest_names_is_there_at_its_size(self):
        manifest = json.loads((self.PUBLIC / "manifest.webmanifest").read_text())
        self.assertEqual({i["purpose"] for i in manifest["icons"]}, {"any", "maskable"})
        for entry in manifest["icons"]:
            width, height, _ = self.shape(self.PUBLIC / entry["src"].split("?")[0])   # ?v= tells Chrome it changed
            self.assertEqual(f"{width}x{height}", entry["sizes"], entry["src"])

    def test_the_manifest_works_at_any_address(self):
        """One build, served at / on the Mac and on a hosted site: no address in it is from the root."""
        manifest = json.loads((self.PUBLIC / "manifest.webmanifest").read_text())
        for address in [manifest["start_url"], manifest["scope"], *(i["src"] for i in manifest["icons"])]:
            self.assertFalse(address.startswith("/"), address)

    def test_every_picture_the_page_links_to_is_there(self):
        page = (self.PUBLIC.parent / "index.html").read_text()
        named = re.findall(r'(?:href|content)="/([^"/]+\.(?:svg|png|webmanifest))"', page)
        self.assertEqual(sorted(named), ["apple-touch-icon.png", "favicon-32.png", "favicon.svg", "link-card.png",
                                         "manifest.webmanifest"])
        for name in named:
            self.assertTrue((self.PUBLIC / name).is_file(), name)
        self.assertEqual(self.shape(self.PUBLIC / "apple-touch-icon.png")[:2], (180, 180))
        self.assertEqual(self.shape(self.PUBLIC / "link-card.png")[:2], (1200, 630))

    def test_the_tab_icon_is_its_source(self):
        self.assertEqual((self.PUBLIC / "favicon.svg").read_text(),
                         (self.PUBLIC.parent / "icons" / "tab.svg").read_text())

    def test_the_menu_bar_has_a_see_through_picture_for_each_state(self):
        folder = dashboard.STATIC / "menubar"
        self.assertEqual({p.stem for p in folder.glob("*.png")}, {"ok", "look", "down", "busy"})
        for path in folder.glob("*.png"):
            self.assertEqual(self.shape(path), (72, 72, True), path.name)


class ServedTests(unittest.TestCase):
    """What a phone that has On Air on its home screen asks for, through the real handler."""

    def setUp(self):
        self.server = dashboard.ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def get(self, path):
        with urllib.request.urlopen(f"http://127.0.0.1:{self.server.server_address[1]}{path}", timeout=5) as r:
            return r.headers, r.read()

    def test_the_manifest_is_the_builds_own_at_the_address_it_always_had(self):
        headers, body = self.get("/manifest.webmanifest")
        self.assertTrue(headers["Content-Type"].startswith("application/manifest+json"))
        self.assertEqual(body, (dashboard.NEXT / dashboard.MANIFEST).read_bytes())

    def test_the_installed_app_is_still_the_same_app(self):
        # Chrome knows an installed app by its id and keeps to its start_url and scope. All three were "/"
        # before the new page, and still are, read the way Chrome reads them: from the manifest's address.
        source = json.loads((PackTests.PUBLIC / dashboard.MANIFEST).read_text(encoding="utf-8"))
        here = "http://onair.local/"
        at = urljoin(here, "manifest.webmanifest")
        self.assertEqual((source["name"], source["short_name"], source["display"]), ("On Air", "On Air", "standalone"))
        self.assertEqual([urljoin(at, source[key]) for key in ("id", "start_url", "scope")], [here] * 3)
        built = json.loads(self.get("/manifest.webmanifest")[1])      # the committed one may be one release behind
        self.assertEqual([urljoin(at, built.get(key, built["start_url"])) for key in ("id", "start_url", "scope")], [here] * 3)

    def test_every_icon_the_manifest_names_is_served_at_its_size(self):
        for entry in json.loads(self.get("/manifest.webmanifest")[1])["icons"]:
            headers, body = self.get(urljoin("/manifest.webmanifest", entry["src"]))
            self.assertEqual(headers["Content-Type"], "image/png")       # no charset on an image
            self.assertEqual("x".join(str(n) for n in struct.unpack(">II", body[16:24])), entry["sizes"], entry["src"])

    def test_the_icon_addresses_of_the_old_page_still_answer(self):
        for path, size in (("/icon-192.png", 192), ("/icon-512.png", 512), ("/apple-touch-icon.png", 180)):
            _, body = self.get(path)
            self.assertEqual(struct.unpack(">II", body[16:24]), (size, size), path)

    def test_page_links_to_the_manifest_and_icons_and_says_it_is_an_app(self):
        page = (PackTests.PUBLIC.parent / "index.html").read_text(encoding="utf-8")
        for words in ('href="/manifest.webmanifest"', 'href="/apple-touch-icon.png"', 'name="mobile-web-app-capable"'):
            self.assertIn(words, page)

    def test_page_is_still_text_that_is_never_cached(self):
        headers, body = self.get("/")
        self.assertEqual(headers["Content-Type"], "text/html; charset=utf-8")
        self.assertEqual(headers["Cache-Control"], "no-store")


if __name__ == "__main__":
    unittest.main()
