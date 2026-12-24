"""Who picks the music now (onair/picking.py): never a guess."""
import unittest
from datetime import date, timedelta

from onair import picking
from onair.stations import STATIONS

TODAY = date(2026, 12, 24)


def said(name, title="", host="", today=TODAY):
    show = {"title": title, "host": host} if title else None
    return picking.now(name, show, today)


class Picking(unittest.TestCase):
    def test_every_station_on_the_air_has_a_record(self):
        self.assertEqual([st.name for st in STATIONS if st.name not in picking.RECORDS], [])

    def test_a_station_that_says_all_hours_needs_no_schedule(self):
        self.assertEqual(said("KEXP 90.3"), picking.PERSON)
        self.assertEqual(said("WFMU 91.1", "Wake", "Clay Pigeon"), picking.PERSON)
        self.assertEqual(said("WFMU 91.1", "Techtonic"), picking.TALK)

    def test_hours_with_nobody_named_are_unknown(self):
        for name, title, host in (("KUTX 98.9", "KUTX Music Mix", ""),
                                  ("WWOZ 90.7", "Overnight Music - Friday", ""),
                                  ("KXLU 88.9", "In a Dream with Mystic Pete Replay", ""),
                                  ("KXLU 88.9", "KXLU Archives", ""),
                                  ("KALX 90.7", "OVERNIGHTS", "KALX Overnights"),
                                  ("The Current", "The Current's Holiday Music Mixer", "Festive Music"),
                                  ("The Current", "Uncharted Emerging Country", ""),
                                  ("WXYC 89.3", "Freeform", "")):
            self.assertEqual(said(name, title, host), picking.UNKNOWN, (name, title))

    def test_a_named_hour_is_a_persons_where_the_station_says_so(self):
        for name, title, host in (("KUTX 98.9", "Susan Castle", ""),
                                  ("WWOZ 90.7", "Over Night Music with D Rootzmaster, 3am - 6am", ""),
                                  ("KXLU 88.9", "Stray Pop", ""),
                                  ("KALX 90.7", "FREEFORM", "Swallow"),
                                  ("WXYC 89.3", "Freeform", "DJ Moo"),
                                  ("The Current", "The Current Music", "Gannon"),
                                  ("WNCU 90.7", "Jazz Network Overnight", "")):
            self.assertEqual(said(name, title, host), picking.PERSON, (name, title))

    def test_with_no_schedule_only_the_all_hours_stations_say_a_person(self):
        self.assertEqual({st.name for st in STATIONS if said(st.name) == picking.PERSON},
                         {"WFMU 91.1", "KEXP 90.3", "WMSE 91.7"})
        always = {"title": "WFMT 98.7", "always": True}
        self.assertEqual(picking.now("WFMT 98.7", always, TODAY), picking.UNKNOWN)

    def test_a_guessed_show_is_no_grounds(self):
        guess = {"title": "The Current Music", "host": "Gannon", "usual": True}
        self.assertEqual(picking.now("The Current", guess, TODAY), picking.UNKNOWN)
        self.assertEqual(picking.now("WUNC 91.5", {"title": "Morning Edition", "usual": True}, TODAY), picking.UNKNOWN)

    def test_talk_is_only_what_is_listed(self):
        self.assertEqual(said("WUNC 91.5", "Morning Edition"), picking.TALK)
        self.assertEqual(said("WUNC 91.5", "Back Porch Music Friday"), picking.UNKNOWN)
        self.assertEqual(said("WUNC 91.5", "A new programme"), picking.UNKNOWN)
        self.assertEqual(said("KALX 90.7", "Berkeley Brainwaves", "Campus Podcasts"), picking.TALK)
        self.assertEqual(said("WNCU 90.7", "Democracy Now!"), picking.TALK)

    def test_an_old_record_or_no_record_is_unknown(self):
        last = date.fromisoformat(picking.RECORDS["KEXP 90.3"].checked) + timedelta(days=picking.GOOD_FOR_DAYS)
        self.assertEqual(said("KEXP 90.3", today=last), picking.PERSON)
        self.assertEqual(said("KEXP 90.3", today=last + timedelta(days=1)), picking.UNKNOWN)
        self.assertEqual(said("A station nobody has read about", "Wake", "Somebody"), picking.UNKNOWN)


if __name__ == "__main__":
    unittest.main()
