"""Offline tests for the dashboard's address: the onair.local name and what is printed at startup.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402


class UrlTests(unittest.TestCase):
    def test_web_port_is_left_out(self):
        self.assertEqual(dashboard.url("onair.local", 80), "http://onair.local")
        self.assertEqual(dashboard.url("onair.local", 443, scheme="https"), "https://onair.local")

    def test_other_ports_are_shown(self):
        self.assertEqual(dashboard.url("192.168.86.61", 8377), "http://192.168.86.61:8377")
        self.assertEqual(dashboard.url("onair.local", 8443, scheme="https"), "https://onair.local:8443")


class StartupLinesTests(unittest.TestCase):
    def test_name_and_web_port(self):
        lines = dashboard.startup_lines("BeatBaton", "192.168.86.61", 80, "onair.local")
        self.assertEqual(lines[0], "Streamers: BeatBaton")
        self.assertIn("http://onair.local ", lines[1])
        self.assertEqual(lines[2].split("also at:")[1].split(), ["http://192.168.86.61", "or", "http://192.168.86.61:8377"])

    def test_name_without_web_port(self):
        lines = dashboard.startup_lines("BeatBaton", "192.168.86.61", 8377, "onair.local")
        self.assertIn("http://onair.local:8377", lines[1])
        self.assertEqual(lines[2].split("also at:")[1].strip(), "http://192.168.86.61:8377")

    def test_no_name_and_no_web_port_is_the_old_single_address(self):
        lines = dashboard.startup_lines("BeatBaton", "192.168.86.61", 8377, None)
        self.assertEqual(len(lines), 2)
        self.assertIn("http://192.168.86.61:8377", lines[1])

    def test_no_em_dash_in_output(self):
        self.assertNotIn("\u2014", "".join(dashboard.startup_lines("x", "192.168.86.61", 80, "onair.local", https_port=443)))

    def test_https_line_shown_when_enabled(self):
        lines = dashboard.startup_lines("BeatBaton", "192.168.86.61", 80, "onair.local", https_port=443)
        self.assertTrue(any("https://onair.local" in line and "/https" in line for line in lines), lines)


class LocalNameTests(unittest.TestCase):
    def setUp(self):
        self.address = "192.168.86.61"
        self.started = []

        def popen(command, **kwargs):
            process = mock.Mock()
            process.poll.return_value = None       # still running
            process.command = command
            self.started.append(process)
            return process

        for patcher in (mock.patch.object(dashboard.subprocess, "Popen", popen),
                        mock.patch.object(dashboard, "_lan_address", lambda: self.address)):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.name = dashboard.LocalName("onair.local", 80)

    def test_announces_name_at_this_address(self):
        self.assertTrue(self.name._announce(self.address))
        self.assertEqual(self.started[0].command,
                         [dashboard.DNS_SD, "-P", "On Air", "_http._tcp", "local", "80", "onair.local", "192.168.86.61"])

    def test_no_network_means_no_announcement(self):
        self.assertFalse(self.name._announce("localhost"))
        self.assertEqual(self.started, [])

    def test_new_address_replaces_the_old_announcement(self):
        self.name._announce(self.address)
        self.name._announce("192.168.86.99")
        self.started[0].terminate.assert_called_once()
        self.assertEqual(self.started[1].command[-1], "192.168.86.99")
        self.assertEqual(self.name.address, "192.168.86.99")

    def test_stop_withdraws_the_name(self):
        self.name._announce(self.address)
        self.name.stop()
        self.started[0].terminate.assert_called_once()

    def test_missing_tool_is_not_an_error(self):
        with mock.patch.object(dashboard.subprocess, "Popen", side_effect=OSError("no such file")):
            self.assertFalse(self.name._announce(self.address))

    def test_stop_prevents_late_announcement(self):
        self.name.stop()
        self.assertFalse(self.name._announce(self.address))
        self.assertEqual(self.started, [])

    def test_losing_network_withdraws_the_old_announcement(self):
        self.name._announce(self.address)
        self.assertFalse(self.name._announce("localhost"))
        self.started[0].terminate.assert_called_once()
        self.assertEqual(self.name.address, "")

    def test_start_watches_when_network_is_not_up_yet(self):
        self.address = "localhost"
        started_threads = []
        with mock.patch.object(dashboard.Path, "exists", return_value=True), \
                mock.patch.object(dashboard.threading, "Thread", side_effect=lambda **kw: started_threads.append(kw) or mock.Mock()):
            self.assertFalse(self.name.start())
        self.assertEqual(len(started_threads), 1)


class ClosePortsTests(unittest.TestCase):
    """On the way out the web port is given back before the main one. A copy started the moment
    the main port is free (a reload of the menu bar item does that) must find both free, or
    http://onair.local stops answering until the next restart (seen on 19 Dec 2026)."""

    class Port:
        def __init__(self, name, did):
            self.name, self.did = name, did

        def shutdown(self):
            self.did.append(self.name + " loop ended")

        def server_close(self):
            self.did.append(self.name + " closed")

    def test_the_web_port_goes_first(self):
        did = []
        dashboard._close_ports(self.Port("main", did), self.Port("web", did), True)
        self.assertEqual(did, ["web loop ended", "web closed", "main closed"])

    def test_a_web_port_that_never_served_is_closed_without_waiting_on_its_loop(self):
        # shutdown() waits for a loop to end; with no loop started it would wait for ever.
        did = []
        dashboard._close_ports(self.Port("main", did), self.Port("web", did), False)
        self.assertEqual(did, ["web closed", "main closed"])

    def test_no_web_port_at_all(self):
        did = []
        dashboard._close_ports(self.Port("main", did), None, False)
        self.assertEqual(did, ["main closed"])

    def test_real_ports_stop_listening_at_once(self):
        import socket
        import threading
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

        def listening(port):
            with socket.socket() as probe:
                probe.settimeout(1)
                return probe.connect_ex(("127.0.0.1", port)) == 0
        main = ThreadingHTTPServer(("127.0.0.1", 0), BaseHTTPRequestHandler)
        web = ThreadingHTTPServer(("127.0.0.1", 0), BaseHTTPRequestHandler)
        loop = threading.Thread(target=web.serve_forever, daemon=True)
        loop.start()
        ports = (main.server_address[1], web.server_address[1])
        self.assertEqual([listening(p) for p in ports], [True, True])
        dashboard._close_ports(main, web, True)
        self.assertEqual([listening(p) for p in ports], [False, False])
        loop.join(2)
        self.assertFalse(loop.is_alive())

    def test_the_extra_ports_close_at_once(self):
        # Python's own serving loop looks every half second for a request to stop, so a restart
        # waited up to that long for each of the web and HTTPS ports (0.66 s seen, 21 Dec 2026).
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
        main, web, https = (ThreadingHTTPServer(("127.0.0.1", 0), BaseHTTPRequestHandler) for _ in range(3))
        dashboard._serve(web)
        dashboard._serve(https)
        time.sleep(0.2)                       # both loops are in their wait
        began = time.monotonic()
        dashboard._close_ports(main, web, True, https, True)
        self.assertLess(time.monotonic() - began, 0.4)
        source = dashboard.Path(dashboard.__file__).read_text(encoding="utf-8")
        self.assertIn("_serve(https)", source)
        self.assertIn("_serve(web)", source)
        for plain in ("target=https.serve_forever", "target=web.serve_forever"):
            self.assertNotIn(plain, source, "started without _serve, an extra port is slow to close again")

    def test_https_and_web_ports_both_close_before_main(self):
        did = []
        dashboard._close_ports(self.Port("main", did), self.Port("web", did), True, self.Port("https", did), True)
        self.assertEqual(did, ["https loop ended", "https closed", "web loop ended", "web closed", "main closed"])

    def test_main_closes_them_before_anything_else_on_the_way_out(self):
        source = (dashboard.HERE / "house" / "dashboard.py").read_text(encoding="utf-8")
        self.assertRegex(source, r"finally:\n\s+try:\n\s+_close_ports\(server, web, web_serving, https, https_serving\)\n\s+finally:")


if __name__ == "__main__":
    unittest.main()
