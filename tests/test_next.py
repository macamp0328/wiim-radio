"""Offline tests for the built new page: serving it at /next/ (dashboard), and the check that the committed
build is whole (house/webbuild.py), which service.preflight runs before the Mac takes an update.
Run from the project folder:  python3 -m unittest discover tests
"""
import gzip
import hashlib
import http.client
import json
import os
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from house import dashboard, webbuild       # noqa: E402

PAGE = ('<!doctype html><html><head><link rel="modulepreload" href="./assets/index-AbCd1234.js">'
        '<link rel="stylesheet" href="./assets/index-AbCd1234.css"></head><body><script type="module" '
        'src="./assets/index-AbCd1234.js"></script></body></html>')
FILES = {
    "index.html": PAGE,
    "assets/index-AbCd1234.js": 'console.log("on air");',
    "assets/index-AbCd1234.css": "@font-face{font-family:F;src:url(./font-Zy9x8w7v.woff2)}body{margin:0}",
    "assets/font-Zy9x8w7v.woff2": "wOF2 not really a font",
    "favicon.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
}


def write(folder: Path, files=FILES):
    for rel, text in files.items():
        path = folder / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")


class TheCommittedBuildTests(unittest.TestCase):
    """Whatever is committed in house/static/next/ right now. Passes for an empty folder (not built yet)."""

    def test_the_folder_exists_so_a_fresh_clone_and_a_bare_copy_have_it(self):
        self.assertTrue(dashboard.NEXT.is_dir(), "house/static/next/ is missing (its .gitkeep holds it in git)")

    def test_it_is_whole(self):
        self.assertEqual(webbuild.problems(dashboard.NEXT), [])


class WholenessTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name) / "next"

    def built(self):
        write(self.folder)
        files = webbuild.built_files(self.folder)
        (self.folder / webbuild.STAMP).write_text(json.dumps({"source": "src123", "files": files}), encoding="utf-8")

    def test_missing_empty_and_only_a_keep_file_are_not_built_yet_and_valid(self):
        self.assertEqual(webbuild.problems(self.folder), [])
        self.folder.mkdir()
        self.assertEqual(webbuild.problems(self.folder), [])
        (self.folder / ".gitkeep").write_text("")
        self.assertEqual(webbuild.problems(self.folder), [])

    def test_a_whole_build_is_fine_with_or_without_its_stamp(self):
        write(self.folder)
        self.assertEqual(webbuild.problems(self.folder), [], "a build copied there by hand has no stamp")
        self.built()
        self.assertEqual(webbuild.problems(self.folder), [])

    def test_files_without_an_entry_page(self):
        write(self.folder, {"assets/a-12345678.js": "x"})
        self.assertEqual(len(webbuild.problems(self.folder)), 1)
        self.assertIn("index.html is missing", webbuild.problems(self.folder)[0])

    def test_a_file_the_page_names_is_missing(self):
        write(self.folder)
        (self.folder / "assets/index-AbCd1234.js").unlink()
        found = webbuild.problems(self.folder)
        self.assertEqual(len(found), 2, found)           # named twice: preload and script
        self.assertTrue(all("index-AbCd1234.js" in line and "missing" in line for line in found))

    def test_a_file_a_style_sheet_names_is_missing(self):
        write(self.folder)
        (self.folder / "assets/font-Zy9x8w7v.woff2").unlink()
        found = webbuild.problems(self.folder)
        self.assertEqual(len(found), 1)
        self.assertIn("index-AbCd1234.css names ./font-Zy9x8w7v.woff2", found[0])

    def test_absolute_outside_and_foreign_links(self):
        write(self.folder, {"index.html": '<script src="/assets/x.js"></script><link href="../../etc/passwd">'
                                          '<a href="https://example.com/x">y</a><img src="data:image/png;base64,AAAA">'
                                          '<a href="#top">z</a><a href="//cdn.example/x.js">w</a>'})
        found = webbuild.problems(self.folder)
        self.assertEqual(len(found), 2, found)
        self.assertIn("absolute path", found[0])
        self.assertIn("outside the folder", found[1])

    def test_a_link_with_a_query_or_anchor_still_finds_its_file(self):
        write(self.folder, {"index.html": '<link href="./a.css?v=3#x">', "a.css": "body{}"})
        self.assertEqual(webbuild.problems(self.folder), [])

    def test_the_stamp_catches_a_half_copied_or_hand_edited_build(self):
        self.built()
        (self.folder / "favicon.svg").unlink()
        (self.folder / "assets/index-AbCd1234.js").write_text("changed by hand", encoding="utf-8")
        found = webbuild.problems(self.folder)
        self.assertIn("favicon.svg, which is missing", " ".join(found))
        self.assertIn("is not what the release built", " ".join(found))

    def test_an_unreadable_stamp(self):
        write(self.folder)
        (self.folder / webbuild.STAMP).write_text("{not json", encoding="utf-8")
        self.assertEqual(webbuild.problems(self.folder), [f"{webbuild.FOLDER}/{webbuild.STAMP} cannot be read"])

    def test_a_stamp_cannot_name_a_file_outside_the_folder(self):
        write(self.folder)
        (self.folder / webbuild.STAMP).write_text(json.dumps({"source": "s", "files": {"../x": "0" * 64}}), encoding="utf-8")
        self.assertIn("which is missing", " ".join(webbuild.problems(self.folder)))


class SourceTests(unittest.TestCase):
    LISTING = "040000 tree aaaa\tweb\n100644 blob bbbb\t.node-version\n"

    def test_the_source_changes_with_web_and_with_the_node_pin(self):
        base = webbuild.source_id(self.LISTING)
        self.assertEqual(len(base), 16)
        self.assertEqual(webbuild.source_id(self.LISTING), base)
        self.assertNotEqual(webbuild.source_id(self.LISTING.replace("aaaa", "cccc")), base)
        self.assertNotEqual(webbuild.source_id(self.LISTING.replace("bbbb", "cccc")), base)

    def test_a_commit_with_no_web_has_nothing_to_build(self):
        self.assertEqual(webbuild.source_id("100644 blob bbbb\t.node-version\n"), "")
        self.assertEqual(webbuild.source_id(""), "")
        self.assertFalse(webbuild.is_stale("", ""))

    def test_stale_until_the_stamp_names_this_source(self):
        stamp = json.dumps({"source": webbuild.source_id(self.LISTING)})
        self.assertTrue(webbuild.is_stale(self.LISTING, ""))
        self.assertTrue(webbuild.is_stale(self.LISTING, "garbage"))
        self.assertTrue(webbuild.is_stale(self.LISTING, json.dumps({"source": 5})))
        self.assertTrue(webbuild.is_stale(self.LISTING, json.dumps({"source": "old"})))
        self.assertFalse(webbuild.is_stale(self.LISTING, stamp))


class InstallTests(unittest.TestCase):
    def test_it_replaces_the_folder_keeps_the_keep_file_and_writes_a_stamp_that_checks_out(self):
        with tempfile.TemporaryDirectory() as tmp:
            dist, folder = Path(tmp) / "dist", Path(tmp) / "next"
            write(dist)
            write(folder, {"old.html": "old", "assets/gone-00000000.js": "old"})
            (folder / ".gitkeep").write_text("")
            count = webbuild.install(dist, folder, "src123", "abc1234")
            self.assertEqual(count, len(FILES))
            self.assertEqual(sorted(p.name for p in folder.iterdir()), [".gitkeep", "assets", "build.json", "favicon.svg", "index.html"])
            stamp = json.loads((folder / webbuild.STAMP).read_text(encoding="utf-8"))
            self.assertEqual((stamp["source"], stamp["commit"]), ("src123", "abc1234"))
            self.assertEqual(stamp["files"]["favicon.svg"], hashlib.sha256(FILES["favicon.svg"].encode()).hexdigest())
            self.assertEqual(webbuild.problems(folder), [])

    def test_a_build_with_no_page_is_refused_before_anything_is_removed(self):
        with tempfile.TemporaryDirectory() as tmp:
            dist, folder = Path(tmp) / "dist", Path(tmp) / "next"
            write(dist, {"assets/a.js": "x"})
            write(folder, {"index.html": "the old build"})
            with self.assertRaises(ValueError):
                webbuild.install(dist, folder, "s")
            self.assertEqual((folder / "index.html").read_text(encoding="utf-8"), "the old build")


class ServingTests(unittest.TestCase):
    """The real handler on an ephemeral port, serving a throwaway folder in place of house/static/next/."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        base = Path(cls.tmp.name)
        cls.empty, cls.folder, cls.outside = base / "empty", base / "next", base / "outside"
        cls.empty.mkdir()
        cls.outside.mkdir()
        (cls.outside / "secret.txt").write_text("not for /next/", encoding="utf-8")
        write(cls.folder)
        (cls.folder / "build.json").write_text('{"source": "s"}', encoding="utf-8")
        (cls.folder / ".gitkeep").write_text("", encoding="utf-8")
        (cls.folder / "assets/data.map").write_text("{}", encoding="utf-8")
        (cls.folder / "a b.txt").write_text("spaced", encoding="utf-8")
        (cls.folder / "escape").symlink_to(cls.outside)                       # a folder that leads out
        (cls.folder / "leak.txt").symlink_to(cls.outside / "secret.txt")      # a file that leads out
        (cls.folder / "assets/alias.js").symlink_to(cls.folder / "assets/index-AbCd1234.js")   # a link that stays inside
        cls.server = dashboard.ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        cls.thread.start()
        cls.port = cls.server.server_address[1]

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()
        cls.tmp.cleanup()

    def setUp(self):
        patch = mock.patch.object(dashboard, "NEXT", self.folder)
        patch.start()
        self.addCleanup(patch.stop)

    def get(self, path, method="GET", accept=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.putrequest(method, path, skip_accept_encoding=True)   # no Accept-Encoding unless a test gives one
            for value in [accept] if isinstance(accept, str) else accept or []:
                conn.putheader("Accept-Encoding", value)
            conn.endheaders()                    # http.client sends the path as written: no tidying up of ../
            response = conn.getresponse()
            return response.status, {k.lower(): v for k, v in response.getheaders()}, response.read()
        finally:
            conn.close()

    def test_the_entry_page_is_served_at_both_addresses_and_never_cached(self):
        for path in ("/next/", "/next/index.html", "/next/?x=1", "/next/index.html?x=1"):
            status, headers, body = self.get(path)
            self.assertEqual((status, body.decode()), (200, PAGE), path)
            self.assertEqual(headers["content-type"], "text/html; charset=utf-8")
            self.assertEqual(headers["cache-control"], "no-cache")

    def test_next_without_the_slash_redirects(self):
        status, headers, body = self.get("/next")
        self.assertEqual((status, headers["location"], body), (302, "/next/", b""))
        self.assertEqual(self.get("/next?a=b")[1]["location"], "/next/?a=b")

    def test_hashed_files_are_cached_for_a_year_and_have_the_right_type(self):
        for path, kind in (("/next/assets/index-AbCd1234.js", "application/javascript; charset=utf-8"),
                           ("/next/assets/index-AbCd1234.css", "text/css; charset=utf-8"),
                           ("/next/assets/font-Zy9x8w7v.woff2", "font/woff2"),
                           ("/next/assets/data.map", "application/json; charset=utf-8")):
            status, headers, _ = self.get(path)
            self.assertEqual(status, 200, path)
            self.assertEqual(headers["content-type"], kind, path)
            self.assertEqual(headers["x-content-type-options"], "nosniff")
        self.assertEqual(self.get("/next/assets/index-AbCd1234.js")[1]["cache-control"], "public, max-age=31536000, immutable")
        self.assertEqual(self.get("/next/assets/font-Zy9x8w7v.woff2")[1]["cache-control"], "public, max-age=31536000, immutable")
        self.assertEqual(self.get("/next/assets/data.map")[1]["cache-control"], "no-cache", "no hash in its name")

    def test_other_files_are_never_cached_for_long_and_unknown_types_are_plain(self):
        status, headers, body = self.get("/next/favicon.svg")
        self.assertEqual((status, headers["content-type"], headers["cache-control"]), (200, "image/svg+xml", "no-cache"))
        self.assertEqual(self.get("/next/build.json")[0], 200, "the stamp is open: it is how the build is told from outside")
        folder_file = self.folder / "thing.unknown"
        folder_file.write_text("x", encoding="utf-8")
        self.addCleanup(folder_file.unlink)
        self.assertEqual(self.get("/next/thing.unknown")[1]["content-type"], "application/octet-stream")

    def test_an_encoded_name_is_decoded_once(self):
        self.assertEqual(self.get("/next/a%20b.txt")[2], b"spaced")

    def test_path_tricks_get_a_plain_404(self):
        tricks = ["/next/../dashboard.html", "/next/..", "/next/assets/../../dashboard.html", "/next/%2e%2e/dashboard.html",
                  "/next/%2E%2E%2Fdashboard.html", "/next/..%2fdashboard.html", "/next/assets/%2e%2e/%2e%2e/dashboard.html",
                  "/next/%252e%252e/dashboard.html", "/next/..%5cdashboard.html", "/next/assets\\..\\..\\dashboard.html",
                  "/next//etc/passwd", "/next/%2fetc/passwd", "/next/index.html%00.png", "/next/assets/", "/next/assets",
                  "/next/./index.html", "/next/assets/./index-AbCd1234.js", "/next/.gitkeep", "/next/.hidden",
                  "/next/escape/secret.txt", "/next/leak.txt", "/next/escape", "/next/%2e", "/next//"]
        for path in tricks:
            status, _, body = self.get(path)
            self.assertEqual((status, body), (404, b'{"ok": false}'), path)

    def test_a_link_that_stays_inside_the_folder_is_fine(self):
        self.assertEqual(self.get("/next/assets/alias.js")[2], FILES["assets/index-AbCd1234.js"].encode())

    def test_nothing_built_yet_says_so_instead_of_a_404(self):
        with mock.patch.object(dashboard, "NEXT", self.empty):
            for path in ("/next/", "/next/index.html"):
                status, headers, body = self.get(path)
                self.assertEqual((status, headers["cache-control"]), (200, "no-store"))
                self.assertIn(b"not built yet", body)
            self.assertEqual(self.get("/next/assets/x.js")[0], 404)
        with mock.patch.object(dashboard, "NEXT", self.empty / "missing"):
            self.assertIn(b"not built yet", self.get("/next/")[2])

    def add(self, rel, data):
        path = self.folder / rel
        path.write_bytes(data)
        self.addCleanup(path.unlink)

    def test_text_files_go_out_gzipped_to_a_client_that_accepts_it(self):
        data = b"body { margin: 0 }\n" * 200
        for name in ("big.html", "big.js", "big.css", "big.svg", "big.json", "big.webmanifest", "assets/big-AbCd1234.js"):
            self.add(name, data)
            _, plain, body = self.get("/next/" + name)
            self.assertEqual((body, plain["content-length"]), (data, str(len(data))), name)
            self.assertNotIn("content-encoding", plain, name)
            status, packed, body = self.get("/next/" + name, accept="gzip, deflate, br")
            self.assertEqual((status, packed["content-encoding"], gzip.decompress(body)), (200, "gzip", data), name)
            self.assertEqual(packed["content-length"], str(len(body)), name)
            self.assertLess(len(body), len(data), name)
            for header in ("content-type", "cache-control", "x-content-type-options", "vary"):
                self.assertEqual(packed[header], plain[header], f"{name}: {header} is the same either way")
            self.assertEqual(plain["vary"], "Accept-Encoding", name)

    def test_refusing_gzip_gets_the_plain_file(self):
        data = b"on air " * 500
        self.add("plain.js", data)
        for accept in (None, "", "identity", "br", "gzip;q=0", "gzip; q=0.0, *", ["br", "gzip;q=0"]):
            _, headers, body = self.get("/next/plain.js", accept=accept)
            self.assertEqual((body, headers["vary"]), (data, "Accept-Encoding"), accept)
            self.assertNotIn("content-encoding", headers, accept)
        self.assertEqual(self.get("/next/plain.js", accept=["br", "gzip"])[1]["content-encoding"], "gzip", "two header lines")

    def test_packed_kinds_and_files_that_would_not_shrink_go_out_as_they_are(self):
        data = b"a" * 5000
        for name in ("font.woff2", "font.woff", "pic.png", "pic.jpg", "pic.webp", "thing.bin"):
            self.add(name, data)
            _, headers, body = self.get("/next/" + name, accept="gzip")
            self.assertEqual(body, data, name)
            self.assertNotIn("content-encoding", headers, name)
            self.assertNotIn("vary", headers, name)
        _, headers, body = self.get("/next/assets/data.map", accept="gzip")      # two bytes: gzip would make it 22
        self.assertEqual((body, headers["vary"]), (b"{}", "Accept-Encoding"))
        self.assertNotIn("content-encoding", headers)

    def test_a_file_that_changes_is_never_answered_with_its_old_copy(self):
        self.add("same.js", b"old " * 500)
        self.assertEqual(gzip.decompress(self.get("/next/same.js", accept="gzip")[2]), b"old " * 500)
        stat = (self.folder / "same.js").stat()
        (self.folder / "same.js").write_bytes(b"new " * 500)                     # same name, size and time
        os.utime(self.folder / "same.js", ns=(stat.st_atime_ns, stat.st_mtime_ns))
        self.assertEqual(gzip.decompress(self.get("/next/same.js", accept="gzip")[2]), b"new " * 500)

    def test_only_next_is_gzipped(self):
        for path in ("/", "/sw.js", "/api/saved", "/next/nope.js"):
            headers = self.get(path, accept="gzip")[1]
            self.assertNotIn("content-encoding", headers, path)
            self.assertNotIn("vary", headers, path)

    def test_no_hsts_and_nothing_here_sets_a_service_worker(self):
        for path in ("/next/", "/next", "/next/assets/index-AbCd1234.js", "/next/nope"):
            headers = self.get(path)[1]
            self.assertNotIn("strict-transport-security", headers, path)
            self.assertNotIn("service-worker-allowed", headers, path)

    def test_it_only_reads(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request("POST", "/next/new.txt", body="x", headers={"Content-Length": "1"})
            self.assertEqual(conn.getresponse().status, 404)
        finally:
            conn.close()
        self.assertFalse((self.folder / "new.txt").exists())

    def test_todays_page_is_unchanged(self):
        status, headers, body = self.get("/")
        self.assertEqual((status, body), (200, (dashboard.STATIC / "dashboard.html").read_bytes()))
        self.assertNotIn("strict-transport-security", headers)

    def test_the_service_worker_is_what_it_was_network_first_and_caching_nothing(self):
        script = self.get("/sw.js")[2].decode()
        self.assertIn('event.request.mode !== "navigate"', script)
        self.assertNotIn("caches", script)
        self.assertNotIn("cache.put", script)


class GzipTests(unittest.TestCase):
    def test_what_an_accept_encoding_asks_for(self):
        for header in ("gzip", "GZIP", "x-gzip", "deflate, gzip;q=0.5", "br;q=1.0, gzip;q=0.8, *;q=0.1", "*", "gzip ; q=0.001",
                       "gzip, identity", "*;q=0, gzip"):
            self.assertTrue(dashboard._accepts_gzip(header), header)
        for header in ("", " , ", "identity", "br", "gzip;q=0", "gzip;q=0.000", "gzip;Q=0", "*;q=0", "*, gzip;q=0", "gzip;q=x",
                       "gzip;q=nan", "gzip;q=-1", "gzipped", "identity, gzip;q=0.5"):
            self.assertFalse(dashboard._accepts_gzip(header), header)

    def test_each_content_is_compressed_once_even_when_asked_for_all_at_once(self):
        cache, real = dashboard.GzipCache(), gzip.compress
        with mock.patch.object(dashboard.gzip, "compress", side_effect=real) as compress:
            with ThreadPoolExecutor(8) as pool:
                answers = list(pool.map(cache.pack, [b"on air " * 500] * 40))
            self.assertEqual(compress.call_count, 1)
            self.assertEqual({gzip.decompress(a) for a in answers}, {b"on air " * 500})
            self.assertIsNone(cache.pack(b"{}"))
            self.assertIsNone(cache.pack(b"{}"))
            self.assertEqual(compress.call_count, 2, "a file that would not shrink is remembered too")

    def test_it_keeps_only_the_last_few_used(self):
        cache, real = dashboard.GzipCache(limit=2), gzip.compress
        a, b, c = b"a" * 500, b"b" * 500, b"c" * 500
        with mock.patch.object(dashboard.gzip, "compress", side_effect=real) as compress:
            for data in (a, b, a, c, a):          # c pushes out b, the one unused for longest
                cache.pack(data)
            self.assertEqual((len(cache._packed), compress.call_count), (2, 3))
            cache.pack(b)
            self.assertEqual((len(cache._packed), compress.call_count), (2, 4))


class RulesTests(unittest.TestCase):
    def test_the_hash_pattern_is_only_for_the_builds_own_asset_names(self):
        for rel in ("assets/index-DPkWtox9.js", "assets/Bench-BJDSqULE.css", "assets/inter.Zy9x8w7v.woff2"):
            self.assertTrue(dashboard.NEXT_HASHED.match(rel), rel)
        for rel in ("index.html", "favicon.svg", "assets/data.map", "assets/short-1234.js", "other/index-DPkWtox9.js"):
            self.assertFalse(dashboard.NEXT_HASHED.match(rel), rel)


if __name__ == "__main__":
    unittest.main()
