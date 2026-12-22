"""The Christmas tree badge (issue #34), on made-up song logs."""
import os
import sys
import unittest
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import badges                             # noqa: E402

NOW = datetime(2026, 12, 22, 12, 0).timestamp()      # local time, as the season is read
CAROL = "Silent Night"
PLAIN = "Blue Monk"


def log(titles, at=NOW, gap=240):
    """A made-up song log, newest first, one song every `gap` seconds."""
    return [{"seen": round(at - i * gap), "station": "Test FM", "title": t, "artist": "Somebody"}
            for i, t in enumerate(titles)]


def mix(merry, plain):
    return log([CAROL] * merry + [PLAIN] * plain)


class WordTests(unittest.TestCase):
    def merry(self, **entry):
        return badges.is_christmas(entry)

    def test_titles_and_albums_that_say_it(self):
        for title in ("All I Want for Christmas Is You", "Feliz Navidad", "Jingle Bell Rock",
                      "Santa Claus Is Comin' to Town", "The First Noël", "Last Christmas (Remastered)",
                      "Sleigh Ride", "Rudolph the Red-Nosed Reindeer", "Santa\u2019s Coming for Us"):
            self.assertTrue(self.merry(title=title), title)
        self.assertTrue(self.merry(title="Skating", album="A Charlie Brown Christmas"))

    def test_near_words_that_are_not(self):
        for title in ("Holiday", "Santa Monica", "Santa Fe", "Silent Lucidity", "Noelle's Song",
                      "Jingle Jangle", "Winter", "Snow (Hey Oh)", "Roman Holiday"):
            self.assertFalse(self.merry(title=title), title)
        self.assertFalse(self.merry(title=PLAIN, artist="Christmas and the Carols"))

    def test_apples_genre(self):
        for genre in ("Holiday", "Christmas", "Christmas: Pop"):
            self.assertTrue(self.merry(title=PLAIN, genre=genre), genre)
        for genre in ("Jazz", "Holiday: Hanukkah", ""):
            self.assertFalse(self.merry(title=PLAIN, genre=genre), genre)


class RuleTests(unittest.TestCase):
    def test_six_of_ten_puts_it_up_and_five_does_not(self):
        self.assertEqual(badges.station_badges(mix(6, 4), NOW),
                         [{"id": "christmas", "name": "Christmas music",
                           "reason": "6 of the last 10 songs were Christmas music"}])
        self.assertEqual(badges.station_badges(mix(5, 5), NOW), [])

    def test_it_stays_until_well_below(self):
        had = badges.station_badges(mix(6, 4), NOW)
        for merry in (5, 4):
            self.assertTrue(badges.station_badges(mix(merry, 10 - merry), NOW, had), merry)
        self.assertEqual(badges.station_badges(mix(3, 7), NOW, had), [])

    def test_too_few_songs_say_nothing(self):
        self.assertEqual(badges.station_badges(mix(4, 0), NOW), [])
        self.assertTrue(badges.station_badges(mix(5, 0), NOW))
        self.assertEqual(badges.station_badges([], NOW), [])

    def test_last_nights_songs_do_not_count(self):
        old = log([CAROL] * 10, at=NOW - badges.RECENT - 1)
        self.assertEqual(badges.station_badges(old, NOW, [{"id": "christmas"}]), [])
        self.assertEqual(badges.station_badges(log([PLAIN] * 2) + old, NOW), [])

    def test_the_stations_start_time_counts_before_when_it_was_seen(self):
        stuck = [dict(e, started=NOW - 8 * 3600) for e in mix(10, 0)]
        self.assertEqual(badges.station_badges(stuck, NOW), [])

    def test_programmes_are_not_songs(self):
        shows = [dict(e, kind="programme") for e in log(["The Christmas Show"] * 10)]
        self.assertEqual(badges.station_badges(shows, NOW), [])
        self.assertEqual(badges.station_badges(shows[:5] + mix(4, 0), NOW), [])

    def test_only_the_last_ten_count(self):
        self.assertEqual(badges.station_badges(log([PLAIN] * 10 + [CAROL] * 10, gap=60), NOW), [])

    def test_only_in_season(self):
        for day, up in ((datetime(2026, 11, 19, 12), False), (datetime(2026, 11, 20, 12), True),
                        (datetime(2027, 1, 6, 12), True), (datetime(2027, 1, 7, 12), False),
                        (datetime(2026, 7, 25, 12), False)):
            at = day.timestamp()
            self.assertEqual(bool(badges.station_badges(log([CAROL] * 8, at=at), at)), up, day)


if __name__ == "__main__":
    unittest.main()
