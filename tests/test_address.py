"""Offline tests for the dashboard's address: the onair.local name and what is printed at startup.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import dashboard                 # noqa: E402


class UrlTests(unittest.TestCase):
    def test_web_port_is_left_out(self):
        self.assertEqual(dashboard.url("onair.local", 80), "http://onair.local")

    def test_other_ports_are_shown(self):
        self.assertEqual(dashboard.url("192.168.86.61", 8377), "http://192.168.86.61:8377")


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
        self.assertNotIn("\u2014", "".join(dashboard.startup_lines("x", "192.168.86.61", 80, "onair.local")))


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


if __name__ == "__main__":
    unittest.main()
