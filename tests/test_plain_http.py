"""Offline tests for the dashboard over plain http, the only way it answers since #390: whose request
it takes, where the YouTube sign-in comes back to, and its service worker.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402


def handler(**headers: str) -> dashboard.Handler:
    h = object.__new__(dashboard.Handler)
    h.headers = {name.replace("_", "-"): value for name, value in headers.items()}
    return h


class WhoAsksTests(unittest.TestCase):
    def test_only_the_page_itself_may_change_anything(self):
        for origin, ok in (("http://onair.local", True), ("http://onair.local:80", True), ("https://onair.local", False),
                           ("http://onair.local:8377", False), ("http://evil.example", False), ("null", False)):
            self.assertEqual(handler(Host="onair.local", Origin=origin)._is_same_origin(), ok, origin)
        self.assertTrue(handler(Host="onair.local")._is_same_origin())        # not a browser: service.py, curl
        self.assertFalse(handler(Origin="http://onair.local")._is_same_origin())

    def test_a_forwarded_name_is_never_believed(self):
        h = handler(Host="onair.local", Origin="https://radio.example.com", X_Forwarded_Proto="https",
                    X_Forwarded_Host="radio.example.com")
        self.assertFalse(h._is_same_origin())
        self.assertEqual(h._oauth_redirect_uri(), f"http://localhost:{dashboard.PORT}/oauth/callback")


class SignInTests(unittest.TestCase):
    def test_it_comes_back_to_this_computer_over_plain_http(self):
        port = dashboard.PORT
        for host, back in ((f"localhost:{port}", f"localhost:{port}"), (f"127.0.0.1:{port}", f"127.0.0.1:{port}"),
                           ("localhost", "localhost"), ("onair.local", f"localhost:{port}"), ("", f"localhost:{port}"),
                           ("localhost:443", f"localhost:{port}"), ("localhost.evil.example", f"localhost:{port}")):
            self.assertEqual(handler(Host=host)._oauth_redirect_uri(), f"http://{back}/oauth/callback", host)


class ServedTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        cls.at = f"http://127.0.0.1:{cls.server.server_address[1]}"
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def test_the_service_worker_is_sent_as_one_for_the_whole_site(self):
        with urllib.request.urlopen(f"{self.at}/sw.js", timeout=5) as r:
            self.assertEqual(r.headers["Content-Type"], "application/javascript; charset=utf-8")
            self.assertEqual(r.headers["Cache-Control"], "no-cache")
            self.assertEqual(r.headers["Service-Worker-Allowed"], "/")
            js = r.read().decode()
        self.assertIn('event.request.mode !== "navigate"', js)
        self.assertNotIn("\u2014", js)

    def test_the_https_pages_are_gone(self):
        for path in ("/https", "/https/ca.crt"):
            with self.assertRaises(urllib.error.HTTPError) as caught:
                urllib.request.urlopen(self.at + path, timeout=5)
            self.assertEqual(caught.exception.code, 404)
            caught.exception.close()

    def test_the_sign_in_page_sends_a_phone_to_the_mac(self):
        request = urllib.request.Request(f"{self.at}/youtube/setup", headers={"Host": "onair.local"})
        with urllib.request.urlopen(request, timeout=5) as r:
            self.assertIn(f"http://localhost:{dashboard.PORT}/oauth/callback", r.read().decode())


class ServiceWorkerTests(unittest.TestCase):
    def test_it_passes_nodes_syntax_check(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "sw.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(dashboard.service_worker_js())
            done = subprocess.run([node, "--check", path], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr)


if __name__ == "__main__":
    unittest.main()
