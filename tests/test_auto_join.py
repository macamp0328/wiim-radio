"""Offline tests for auto-join: a streamer switched on while the house is playing joins the group.
Run from the project folder:  python3 -m unittest discover tests
"""
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import dashboard                 # noqa: E402
from house import wiim                      # noqa: E402

PRO, MINI = "10.0.0.1", "10.0.0.2"


class Fake(wiim.WiiM):
    """A streamer whose power, playback and grouping are set by the test."""

    def __init__(self, ip, name, model):
        super().__init__(ip, name, model)
        self.on, self.state, self.following, self.followers, self.joins = True, "stop", None, [], []
        self.starting_up = False

    def _check(self):
        if not self.on:
            raise wiim.WiiMError(f"{self.name} did not answer")

    def status(self):
        self._check()
        return {"state": self.state, "title": "", "artist": "", "volume": "50", "muted": False,
                "grouped": bool(self.following)}

    def leader_ip(self):
        self._check()
        return self.following

    def follower_ips(self):
        self._check()
        return self.followers

    def follow(self, leader_ip):
        self._check()
        if self.starting_up:
            raise wiim.WiiMError(f"{self.name} rejected the request")
        self.joins.append(leader_ip)
        self.following = leader_ip


class AutoJoinTests(unittest.TestCase):
    def setUp(self):
        self.pro = Fake(PRO, "BeatBaton", "WiiM_Pro")
        self.mini = Fake(MINI, "old funk", "Muzo_Mini")
        self.pro.state = "play"
        self.config = {}
        self.devices = dashboard.Devices()
        self.devices.items = {PRO: self.pro, MINI: self.mini}
        for patcher in (
                mock.patch.object(wiim, "read_config", lambda path: self.config),
                mock.patch.object(wiim, "probe_known",
                                  lambda ips, **kw: [d for d in (self.pro, self.mini) if d.ip in set(ips) and d.on])):
            patcher.start()
            self.addCleanup(patcher.stop)

    def switched_off_at_first(self):
        self.mini.on = False
        self.assertEqual(self.devices.auto_join(), [])

    def test_switched_on_while_the_house_is_playing(self):
        self.switched_off_at_first()
        self.mini.on = True
        self.assertEqual(self.devices.auto_join(), ["old funk"])
        self.assertEqual(self.mini.joins, [PRO])

    def test_joined_only_once(self):
        self.switched_off_at_first()
        self.mini.on = True
        self.devices.auto_join()
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [PRO])

    def test_ungrouped_by_hand_afterwards_is_left_alone(self):
        self.switched_off_at_first()
        self.mini.on = True
        self.devices.auto_join()
        self.mini.following = None          # someone took this room out of the group in the WiiM app
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [PRO])

    def test_switched_off_and_on_again_joins_again(self):
        self.switched_off_at_first()
        self.mini.on = True
        self.devices.auto_join()
        self.mini.on, self.mini.following = False, None
        self.devices.auto_join()
        self.mini.on = True
        self.assertEqual(self.devices.auto_join(), ["old funk"])
        self.assertEqual(self.mini.joins, [PRO, PRO])

    def test_switched_on_while_nothing_plays_joins_when_music_starts(self):
        self.pro.state = "stop"
        self.switched_off_at_first()
        self.mini.on = True
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.devices.auto_join(), [])
        self.pro.state = "play"             # front button on the Pro, the app, or the dashboard
        self.assertEqual(self.devices.auto_join(), ["old funk"])

    def test_already_on_when_the_dashboard_starts_counts_as_just_switched_on(self):
        self.assertEqual(self.devices.auto_join(), ["old funk"])

    def test_already_following_the_leader_is_not_touched(self):
        self.mini.following = PRO
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [])

    def test_playing_something_of_its_own_is_left_alone_even_after_it_stops(self):
        self.switched_off_at_first()
        self.mini.on, self.mini.state = True, "play"
        self.assertEqual(self.devices.auto_join(), [])
        self.mini.state = "stop"
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [])

    def test_used_on_its_own_before_the_house_plays_is_left_alone(self):
        self.pro.state = "stop"
        self.switched_off_at_first()
        self.mini.on, self.mini.state = True, "play"
        self.devices.auto_join()
        self.mini.state, self.pro.state = "stop", "play"
        self.assertEqual(self.devices.auto_join(), [])

    def test_in_another_group_is_left_alone(self):
        self.switched_off_at_first()
        self.mini.on, self.mini.following = True, "10.0.0.3"
        self.assertEqual(self.devices.auto_join(), [])
        self.mini.following, self.mini.followers = None, ["10.0.0.3"]   # or leading one
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [])

    def test_still_starting_up_is_tried_again(self):
        self.switched_off_at_first()
        self.mini.on, self.mini.starting_up = True, True
        self.assertEqual(self.devices.auto_join(), [])
        self.mini.starting_up = False
        self.assertEqual(self.devices.auto_join(), ["old funk"])

    def test_leader_following_someone_else_joins_nobody(self):
        self.pro.following = "10.0.0.9"
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [])

    def test_leader_switched_off_joins_nobody(self):
        self.pro.on = False
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [])

    def test_can_be_turned_off_in_config(self):
        self.config = {"auto_join": False}
        self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [])

    def test_stands_aside_while_play_is_regrouping(self):
        with self.devices._grouping:
            self.assertEqual(self.devices.auto_join(), [])
        self.assertEqual(self.mini.joins, [])


if __name__ == "__main__":
    unittest.main()
