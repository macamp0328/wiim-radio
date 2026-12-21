"""A test that fails on purpose, in one place only, until 22 Dec 2026. Temporary.

Roadmap T1: nobody had seen this Mac refuse an update whose tests fail (R7). This fails only
inside the copy the Mac's update gate tests in, which `service.preflight` puts in a folder
named `onair-preflight-...`. GitHub's checks, `python3 dev.py check` and the bare-copy run in
`tests/test_updater.py` all use other folders, so they pass.

While this is on main the dashboard keeps running the version before, and its status page and
`python3 service.py status` say the newest one was refused and why. The pull request after
this one removes the file. If that never happens, it stops failing by itself on 22 Dec 2026,
and `python3 service.py update` gets past it at any time.
"""
import datetime
import unittest
from pathlib import Path

GATE_FOLDER = "onair-preflight-"                 # service.preflight's prefix for its test copy
UNTIL = datetime.date(2026, 12, 22)              # from this day on it passes everywhere


def in_the_gate(folder: Path, today: datetime.date) -> bool:
    return folder.name.startswith(GATE_FOLDER) and today < UNTIL


class RefusedOnPurposeTests(unittest.TestCase):
    def test_fails_only_in_the_update_gate_and_only_until_22_dec(self):
        folder = Path(__file__).resolve().parent.parent
        if in_the_gate(folder, datetime.date.today()):
            self.fail("on purpose, to see the Mac refuse an update once (roadmap T1). "
                      "The next pull request removes tests/test_refused_on_purpose.py.")

    def test_it_knows_the_gate_from_everywhere_else(self):
        before, after = datetime.date(2026, 12, 21), UNTIL
        self.assertTrue(in_the_gate(Path("/tmp/onair-preflight-abc123"), before))
        self.assertFalse(in_the_gate(Path("/tmp/onair-preflight-abc123"), after), "it heals by itself")
        self.assertFalse(in_the_gate(Path("/tmp/onair-bare-abc123"), before), "the bare-copy rehearsal")
        self.assertFalse(in_the_gate(Path("/home/runner/work/wiim-radio/wiim-radio"), before), "GitHub's checks")
        self.assertFalse(in_the_gate(Path("/Users/someone/dev/wiim-radio"), before), "a checkout")


if __name__ == "__main__":
    unittest.main()
