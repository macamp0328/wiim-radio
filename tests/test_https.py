"""Offline tests for L13: TLS certificates (tls.py), HTTPS server, reverse-proxy R8 mode,
PWA service worker, /https setup page, and native Share sheet integration.
Run from the project folder:  python3 -m unittest discover tests
"""
import io
import json
import os
import re
import shutil
import socket
import ssl
import stat
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard  # noqa: E402
from house import tls        # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


class CertGenerationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            tls.find_openssl()
        except tls.TLSError as e:
            raise unittest.SkipTest(f"openssl not available: {e}") from e
        cls._tmp = tempfile.TemporaryDirectory(prefix="onair-tls-test-")
        cls.cert_dir = Path(cls._tmp.name) / "certs"
        cls.bundle = tls.ensure_server_cert(
            cls.cert_dir,
            hosts=("onair.local", "localhost"),
            ips=("127.0.0.1", "192.168.86.61"),
        )

    @classmethod
    def tearDownClass(cls):
        cls._tmp.cleanup()

    def test_generates_ca_and_leaf_with_strict_key_permissions(self):
        self.assertEqual(self.bundle["mode"], "local_ca")
        self.assertEqual(stat.S_IMODE((self.cert_dir / "ca.key").stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE((self.cert_dir / "server.key").stat().st_mode), 0o600)
        self.assertTrue((self.cert_dir / "ca.crt").is_file())
        self.assertTrue((self.cert_dir / "server.crt").is_file())

    def test_leaf_cert_has_required_sans_short_lifetime_and_verifies_against_ca(self):
        info = self.bundle["info"]
        ca_info = self.bundle["ca_info"]
        self.assertIn("onair.local", info["dns_names"])
        self.assertIn("localhost", info["dns_names"])
        self.assertIn("127.0.0.1", info["ip_addresses"])
        self.assertIn("192.168.86.61", info["ip_addresses"])
        # Chrome and Apple reject leaf certs longer than 398 days.
        self.assertIsNotNone(info["days_left"])
        self.assertGreater(info["days_left"], 350)
        self.assertLessEqual(info["days_left"], 366)
        self.assertGreater(ca_info["days_left"], 3600)
        self.assertRegex(ca_info["fingerprint"], r"^([0-9A-F]{2}:){31}[0-9A-F]{2}$")
        self.assertTrue(tls._verify_signed_by(self.bundle["cert"], self.bundle["ca_cert"]))

    def test_reuses_valid_cert_without_regenerating(self):
        first_fp = self.bundle["info"]["fingerprint"]
        again = tls.ensure_server_cert(
            self.cert_dir,
            hosts=("onair.local", "localhost"),
            ips=("127.0.0.1", "192.168.86.61"),
        )
        self.assertEqual(again["info"]["fingerprint"], first_fp)

    def test_reissues_leaf_when_lan_ip_changes_but_keeps_same_ca(self):
        with tempfile.TemporaryDirectory(prefix="onair-tls-renew-") as td:
            cdir = Path(td) / "certs"
            shutil.copytree(self.cert_dir, cdir)
            ca_fp = tls.cert_fingerprint_sha256(cdir / "ca.crt")
            old_leaf_fp = tls.cert_fingerprint_sha256(cdir / "server.crt")
            renewed = tls.ensure_server_cert(
                cdir,
                hosts=("onair.local", "localhost"),
                ips=("127.0.0.1", "192.168.86.99"),
            )
            self.assertEqual(renewed["ca_info"]["fingerprint"], ca_fp)
            self.assertNotEqual(renewed["info"]["fingerprint"], old_leaf_fp)
            self.assertIn("192.168.86.99", renewed["info"]["ip_addresses"])
            self.assertTrue(tls._verify_signed_by(renewed["cert"], renewed["ca_cert"]))

    def test_cli_renew_includes_lan_address_san(self):
        with tempfile.TemporaryDirectory(prefix="onair-tls-cli-") as td:
            cdir = Path(td) / "certs"
            shutil.copytree(self.cert_dir, cdir)
            with mock.patch.object(tls, "_lan_address", lambda: "192.168.86.77"), \
                    mock.patch("sys.stdout", io.StringIO()):
                rc = tls.main(["renew", "--data-dir", td])
            self.assertEqual(rc, 0)
            info = tls.inspect_cert(cdir / "server.crt")
            self.assertIn("192.168.86.77", info["ip_addresses"])
            self.assertIn("127.0.0.1", info["ip_addresses"])

    def test_ca_carries_name_constraints_and_rejects_public_domains(self):
        out = tls._run_openssl(["x509", "-in", str(self.bundle["ca_cert"]), "-noout", "-text"]).stdout
        self.assertIn("X509v3 Name Constraints", out)
        self.assertIn("DNS:onair.local", out)
        self.assertIn("DNS:localhost", out)
        with tempfile.TemporaryDirectory(prefix="onair-nc-test-") as td:
            d = Path(td)
            bad_cfg = d / "bad.cnf"
            bad_cfg.write_text(
                "[req]\ndistinguished_name = dn\nprompt = no\n[dn]\nCN = example.com\n"
                "[v3]\nbasicConstraints = critical, CA:FALSE\nsubjectAltName = DNS:example.com\n",
                encoding="utf-8",
            )
            tls._run_openssl([
                "req", "-new", "-newkey", "rsa:2048", "-nodes",
                "-keyout", str(d / "bad.key"), "-out", str(d / "bad.csr"), "-config", str(bad_cfg),
            ])
            tls._run_openssl([
                "x509", "-req", "-in", str(d / "bad.csr"),
                "-CA", str(self.bundle["ca_cert"]), "-CAkey", str(self.cert_dir / "ca.key"),
                "-CAcreateserial", "-CAserial", str(d / "ca.srl"),
                "-out", str(d / "bad.crt"), "-days", "30", "-sha256",
                "-extfile", str(bad_cfg), "-extensions", "v3",
            ])
            self.assertFalse(tls._verify_signed_by(d / "bad.crt", self.bundle["ca_cert"]))

    def test_resolve_tls_handles_disabled_custom_and_error_cases(self):
        with tempfile.TemporaryDirectory(prefix="onair-tls-res-") as td:
            data_dir = Path(td)
            self.assertIsNone(tls.resolve_tls(data_dir, {}, disabled=True))
            self.assertIsNone(tls.resolve_tls(data_dir, {"https": False}))
            with self.assertRaises(tls.TLSError):
                tls.resolve_tls(data_dir, {}, cert_arg=str(self.bundle["cert"]))
            custom = tls.resolve_tls(
                data_dir,
                {"tls": {"cert": str(self.bundle["cert"]), "key": str(self.bundle["key"])}},
            )
            self.assertEqual(custom["mode"], "custom")
            self.assertIsNone(custom["ca_cert"])


class HTTPSServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            tls.find_openssl()
        except tls.TLSError as e:
            raise unittest.SkipTest(f"openssl not available: {e}") from e
        cls._tmp = tempfile.TemporaryDirectory(prefix="onair-https-srv-")
        cls.cert_dir = Path(cls._tmp.name) / "certs"
        cls.bundle = tls.ensure_server_cert(cls.cert_dir, hosts=("onair.local", "localhost"), ips=("127.0.0.1",))
        cls.ssl_ctx = tls.build_ssl_context(cls.bundle["cert"], cls.bundle["key"])
        cls.server = dashboard.ThreadingHTTPSServer(("127.0.0.1", 0), dashboard.Handler, cls.ssl_ctx)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.client_ctx = ssl.create_default_context(cafile=str(cls.bundle["ca_cert"]))

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls._tmp.cleanup()

    def setUp(self):
        patcher = mock.patch.dict(
            dashboard.TLS_STATE,
            {
                "enabled": True,
                "mode": "local_ca",
                "port": self.port,
                "url": f"https://onair.local:{self.port}",
                "expires": self.bundle["info"]["not_after"],
                "ca_cert": str(self.bundle["ca_cert"]),
                "ca_fingerprint": self.bundle["ca_info"]["fingerprint"],
                "leaf_fingerprint": self.bundle["info"]["fingerprint"],
                "error": "",
            },
            clear=True,
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def get(self, path):
        url = f"https://127.0.0.1:{self.port}{path}"
        with urllib.request.urlopen(url, timeout=5, context=self.client_ctx) as r:
            return r.status, r.headers, r.read()

    def test_serves_page_manifest_and_service_worker_over_verified_https(self):
        code, headers, body = self.get("/")
        self.assertEqual(code, 200)
        self.assertIn(b"On Air", body)

        code, headers, body = self.get("/manifest.webmanifest")
        self.assertEqual(code, 200)
        m = json.loads(body)
        self.assertEqual((m["id"], m["display"], m["start_url"]), ("/", "standalone", "/"))

        code, headers, body = self.get("/sw.js")
        self.assertEqual(code, 200)
        self.assertEqual(headers["Content-Type"], "application/javascript; charset=utf-8")
        self.assertEqual(headers["Cache-Control"], "no-cache")
        self.assertEqual(headers["Service-Worker-Allowed"], "/")
        js = body.decode("utf-8")
        self.assertIn('event.request.mode !== "navigate"', js)
        self.assertNotIn("\u2014", js)

    def test_https_setup_page_and_public_ca_download(self):
        code, headers, body = self.get("/https")
        self.assertEqual(code, 200)
        text = body.decode("utf-8")
        self.assertIn("Using HTTPS now", text)
        self.assertIn("/https/ca.crt", text)
        # Both mentions (the fingerprint line and step 2) name the command that exists: since the
        # v26 package layout there is no tls.py in the project folder to run.
        self.assertEqual(text.count("<code>python3 -m house.tls status</code>"), 2)
        self.assertNotIn("python3 tls.py", text)
        for module in re.findall(r"python3 -m ([\w.]+)", text):
            self.assertTrue((ROOT / (module.replace(".", "/") + ".py")).is_file(), module)
        for script in re.findall(r"python3 ([\w./]+\.py)", text):
            self.assertTrue((ROOT / script).is_file(), script)
        self.assertIn(self.bundle["ca_info"]["fingerprint"], text)
        self.assertNotIn("\u2014", text)

        code, headers, ca_bytes = self.get("/https/ca.crt")
        self.assertEqual(code, 200)
        self.assertEqual(headers["Content-Type"], "application/x-x509-ca-cert")
        self.assertIn("onair-local-ca.crt", headers["Content-Disposition"])
        self.assertEqual(ca_bytes, self.bundle["ca_cert"].read_bytes())
        self.assertNotIn(b"PRIVATE KEY", ca_bytes)

    def test_status_api_includes_https_without_paths_or_keys(self):
        with mock.patch.object(dashboard.DEVICES, "states", lambda: []):
            code, _, body = self.get("/api/status")
        self.assertEqual(code, 200)
        raw = body.decode("utf-8")
        data = json.loads(raw)
        self.assertEqual(data["https"]["enabled"], True)
        self.assertEqual(data["https"]["mode"], "local_ca")
        self.assertEqual(data["https"]["port"], self.port)
        self.assertNotIn(str(self.cert_dir), raw)
        self.assertNotIn("ca.key", raw)
        self.assertNotIn("server.key", raw)

    def test_plain_http_probe_against_https_port_does_not_wedge_server(self):
        with socket.create_connection(("127.0.0.1", self.port), timeout=2) as sock:
            sock.sendall(b"GET / HTTP/1.1\r\nHost: localhost\r\n\r\n")
            sock.settimeout(1)
            try:
                sock.recv(64)
            except OSError:
                pass
        code, _, _ = self.get("/api/version")
        self.assertEqual(code, 200)

    def test_maybe_renew_tls_hot_reloads_ssl_context_in_place(self):
        old_fp = dashboard.TLS_STATE["leaf_fingerprint"]
        self.assertFalse(dashboard.maybe_renew_tls(self.server, Path(self._tmp.name), "onair.local"))
        self.assertTrue(dashboard.maybe_renew_tls(self.server, Path(self._tmp.name), "onair.local", force=True))
        self.assertNotEqual(dashboard.TLS_STATE["leaf_fingerprint"], old_fp)
        code, _, _ = self.get("/api/version")
        self.assertEqual(code, 200)


class ProxyAndR8ModeTests(unittest.TestCase):
    def _run_handler(self, method, path, headers, body=b""):
        handler = object.__new__(dashboard.Handler)
        handler.path = path
        handler.command = method
        handler.request_version = "HTTP/1.1"
        handler.headers = headers
        handler.rfile = io.BytesIO(body)
        handler.wfile = io.BytesIO()
        status = {}
        resp_headers = {}
        handler.send_response = lambda code, msg=None: status.setdefault("code", code)
        handler.send_header = lambda k, v: resp_headers.__setitem__(k, v)
        handler.end_headers = lambda: None
        if method == "GET":
            handler.do_GET()
        else:
            handler.do_POST()
        return status["code"], resp_headers, handler.wfile.getvalue().decode("utf-8")

    def test_forwarded_headers_are_ignored_unless_trust_proxy_is_enabled(self):
        with mock.patch.object(dashboard, "TRUST_PROXY", False):
            h = object.__new__(dashboard.Handler)
            h.headers = {"Host": "onair.local", "X-Forwarded-Proto": "https", "X-Forwarded-Host": "radio.example.com"}
            self.assertEqual(h._request_scheme(), "http")
            self.assertEqual(h._request_host(), "onair.local")
            self.assertEqual(h._oauth_redirect_uri(), f"http://localhost:{dashboard.PORT}/oauth/callback")

    def test_trust_proxy_supports_hosted_r8_https_origin_and_oauth(self):
        with mock.patch.object(dashboard, "TRUST_PROXY", True), \
                mock.patch.dict(dashboard.TLS_STATE, {"enabled": False, "mode": "off", "ca_cert": None}, clear=True):
            h = object.__new__(dashboard.Handler)
            h.headers = {
                "Host": "internal:8080",
                "X-Forwarded-Proto": "https",
                "X-Forwarded-Host": "radio.example.com",
                "Origin": "https://radio.example.com",
            }
            self.assertEqual(h._request_scheme(), "https")
            self.assertEqual(h._request_host(), "radio.example.com")
            self.assertTrue(h._is_same_origin())
            self.assertEqual(h._oauth_redirect_uri(), "https://radio.example.com/oauth/callback")

            h.headers["Origin"] = "http://radio.example.com"
            self.assertFalse(h._is_same_origin())

            code, _, body = self._run_handler("GET", "/youtube/setup", {
                "Host": "internal:8080",
                "X-Forwarded-Proto": "https",
                "X-Forwarded-Host": "radio.example.com",
            })
            self.assertEqual(code, 200)
            self.assertIn("https://radio.example.com/oauth/callback", body)
            self.assertNotIn("Open on your Mac", body)

            # In proxy mode there is no local CA to download, and /https explains standard HTTPS.
            code, _, _ = self._run_handler("GET", "/https/ca.crt", {"Host": "radio.example.com"})
            self.assertEqual(code, 404)
            code, _, https_page = self._run_handler("GET", "/https", {
                "Host": "internal:8080",
                "X-Forwarded-Proto": "https",
                "X-Forwarded-Host": "radio.example.com",
            })
            self.assertEqual(code, 200)
            self.assertIn("Using HTTPS now", https_page)
            self.assertNotIn("Download CA certificate", https_page)
            self.assertEqual(dashboard.https_status()["mode"], "proxy")


class FrontendPWAShareTests(unittest.TestCase):
    def test_service_worker_passes_node_syntax_check(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as tmp:
            tmp.write(dashboard.service_worker_js())
            tmp_path = tmp.name
        try:
            proc = subprocess.run([node, "--check", tmp_path], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stderr)
        finally:
            os.unlink(tmp_path)

    def test_dashboard_html_registers_sw_and_wires_native_share_with_fallback(self):
        page = (dashboard.STATIC / "dashboard.html").read_text(encoding="utf-8")
        self.assertIn('navigator.serviceWorker.register("/sw.js")', page)
        self.assertIn('window.isSecureContext', page)
        self.assertIn('navigator.share(payload)', page)
        self.assertIn('e.name === "AbortError"', page)
        self.assertIn('mobile-web-app-capable', page)
        self.assertNotIn("\u2014", page)

    def test_build_share_payload_avoids_duplicating_url_in_native_share(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        page = (dashboard.STATIC / "dashboard.html").read_text(encoding="utf-8")
        start = page.index("function buildSharePayload(")
        end = page.index("\nasync function nativeShare(")
        fn_src = page[start:end]
        script = (
            fn_src + "\n"
            "const link = 'https://www.youtube.com/watch?v=abc';\n"
            "const msg = 'I just heard \"Song\" by Artist on the radio (KEXP 90.3), and you should give it a listen:  ' + link;\n"
            "const p = buildSharePayload('Song', 'Artist', msg, link);\n"
            "if (p.url !== link || p.text.includes(link) || !p.text.includes('KEXP 90.3')) process.exit(1);\n"
            "if (p.title !== 'Song - Artist') process.exit(2);\n"
        )
        proc = subprocess.run([node, "-e", script], capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)


if __name__ == "__main__":
    unittest.main()
