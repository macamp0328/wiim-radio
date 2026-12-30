"""Offline tests: a poller run on this computer waits out what the dashboard here has been refused (#539).
Every refusals.json here is made up, in a temporary folder.
Run from the project folder:  python3 -m unittest hosted.tests.test_local_waits
"""
import contextlib
import io
import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from hosted import poller, store as storage      # noqa: E402
from onair import guest                          # noqa: E402

SPINITRON = "spinitron.com"


class CarryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.file = Path(tmp.name) / "refusals.json"
        for name, value in (("_asked", {}), ("_refused", {}), ("_turns", {}), ("_spent", {}), ("_pages", {}),
                            ("_store", None), ("_file", None), ("GAPS", {})):
            patcher = mock.patch.object(guest, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def carried(self, ago: float, pages=None) -> storage.Store:
        """A pretend table that was handed a refusal `ago` seconds old, waited out for ten minutes."""
        at = time.time() - ago
        row = {"at": at, "until": at + 600, "times": 2, "code": 429}
        self.file.write_text(json.dumps({"refused": {SPINITRON: row}, "pages": pages or {}}), encoding="utf-8")
        before, store = self.file.read_bytes(), storage.Store(storage.MemoryTable())
        with contextlib.redirect_stdout(io.StringIO()):
            guest.carry_to(store, self.file)
        self.assertEqual(self.file.read_bytes(), before)        # read, never written
        return store

    def test_a_wait_that_is_not_over_is_waited_out(self):
        store = self.carried(ago=60)
        with guest.kept_in(store), self.assertRaises(guest.Refused):
            with guest.visit(SPINITRON, "KALX"):
                self.fail("asked while refused")
        self.assertEqual(store.refusals()[SPINITRON]["times"], 2)

    def test_a_page_the_dashboard_has_just_asked_is_not_due(self):
        store = self.carried(ago=900, pages={f"page KALX at {SPINITRON}": time.time() - 30})
        with guest.kept_in(store):
            with self.assertRaises(guest.NotYet), guest.visit(SPINITRON, "KALX"):
                self.fail("asked before the page was due")
            with guest.visit(SPINITRON, "KXLU"):        # not asked lately, so it is
                pass

    def test_no_file_says_nothing(self):
        store = storage.Store(storage.MemoryTable())
        guest.carry_to(store, self.file)
        self.assertEqual(store.refusals(), {})

    def test_the_poller_looks_beside_the_project(self):
        with mock.patch.object(guest, "carry_to") as carry:
            poller.wait_with_the_dashboard(storage.Store(storage.MemoryTable()))
        self.assertEqual(carry.call_args.args[1].name, "refusals.json")


if __name__ == "__main__":
    unittest.main()
