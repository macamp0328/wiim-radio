import random
import unittest

from tests.lineup import named
from tools import accuracy
from tools import grade_now_playing as g
from tools import sound_check as s


def card(at, title, artist="Ann"):
    return {"type": "card", "station": "WWOZ 90.7", "at": at, "title": title, "artist": artist, "show": "Jazz"}


def noise(seed, count):
    pick = random.Random(seed)
    return [pick.getrandbits(32) for _ in range(count)]


class Finding(unittest.TestCase):
    def test_a_preview_is_found_where_it_lies(self):
        sound = noise(1, 600)
        self.assertEqual(s.find(sound, sound[200:440]), (0.0, 200))

    def test_one_that_began_before_the_listening_is_found_too(self):
        whole = noise(1, 600)
        self.assertEqual(s.find(whole[60:], whole[:240]), (0.0, -60))

    def test_unrelated_sound_is_not_found(self):
        self.assertGreater(s.find(noise(1, 600), noise(2, 240))[0], s.FOUND)
        self.assertIsNone(s.find(noise(1, 50), noise(2, 240)))


class Judging(unittest.TestCase):
    def test_a_page_that_showed_it_all_along_is_right_and_a_late_one_is_not(self):
        song = {"title": "One", "artist": "Ann"}
        self.assertEqual(s.judge(g.Cards([card(0, "One")]), song, 100, 130)["right"], 30)
        self.assertEqual(s.judge(g.Cards([card(0, "Zero"), card(200, "One")]), song, 100, 130)["right"], 0)

    def test_a_look_from_before_the_first_poll_is_not_a_wrong_card(self):
        song = {"title": "One", "artist": "Ann"}
        self.assertEqual(s.judge(g.Cards([card(101, "One")]), song, 100, 130)["right"], 30)
        none = s.judge(g.Cards([card(200, "One")]), song, 100, 130)
        self.assertEqual((none["seconds"], none["right"]), (0, 0))
        line = {"station": "WWOZ 90.7", "kind": "sound", **none, "at": 1_798_000_000}
        self.assertIn("WWOZ 90.7", accuracy.sheet([line], 1_798_000_100, [named("WWOZ")]))

    def test_found_songs_are_scored_and_the_rest_are_only_counted(self):
        sound = noise(1, 900)
        prints = {b"sound": sound, b"One": sound[300:540], b"Two": noise(9, 240), b"": []}
        def fetch(artist, title):
            if title == "Three":
                raise OSError("no answer")
            return title.encode()
        rows = [card(1000, "One"), card(1100, "Two"), card(1150, "Three"), card(1160, "One")]
        lines = s.check(named("WWOZ"), [{"from": 1000, "audio": bytearray(b"sound"), "waited": 0.0}], rows,
                        fetch, prints.get, lambda _: None)
        self.assertEqual([(x["kind"], x.get("songs")) for x in lines], [("sound", None), ("untold", 2)])
        self.assertEqual(lines[0]["at"], round(1000 + 300 * s.STEP))

    def test_a_connection_that_stalled_has_lost_its_clock(self):
        sound = noise(1, 900)
        lines = s.check(named("WWOZ"), [{"from": 0, "audio": bytearray(b"sound"), "waited": 9.0}], [card(0, "One")],
                        lambda *_: b"One", {b"sound": sound, b"One": sound[300:540]}.get, lambda _: None)
        self.assertEqual([x["kind"] for x in lines], ["untold"])


if __name__ == "__main__":
    unittest.main()
