"""Who picks the music now (onair/picking.py): never a guess."""
import unittest
from datetime import date, datetime, timedelta, timezone
from unittest import mock

from onair import live, nowplaying, picking
from onair.stations import STATIONS
from lineup import named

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


class CardHosts(unittest.TestCase):
    """What a station's card says of the show on air (live.on_and_next), for the screensaver (#373)."""

    AT = datetime(2026, 12, 24, 18, tzinfo=timezone.utc).timestamp()

    def card(self, name, **show):
        show = {"title": "A Show", "start": self.AT - 60, "end": self.AT + 60, **show}
        guide = mock.Mock(now_and_next=lambda *_: (show, None))
        return live.on_and_next(guide, named(name), self.AT)["on_now"]

    def test_a_person_picking_is_marked(self):
        self.assertEqual(self.card("KEXP", host="Cheryl Waters")["picks"], True)

    def test_a_host_the_record_cannot_vouch_for_is_only_named(self):
        card = self.card("WXPN", host="Mike Vasilikos")
        self.assertEqual((card["host"], "picks" in card), ("Mike Vasilikos", False))

    def test_a_name_that_is_no_persons_is_left_out(self):
        for name, host in (("The Current", "Festive Music"), ("KALX", "Rotating DJ"), ("KEXP", "Youth DJ")):
            card = self.card(name, host=host)
            self.assertFalse({"host", "picks"} & set(card), host)
        self.assertEqual(self.card("KEXP", host="Youth DJ, Morgan")["host"], "Morgan")
        self.assertEqual(self.card("KEXP", host="Larry Mizell, Jr.")["host"], "Larry Mizell, Jr.")

    def test_a_guess_from_last_week_is_no_grounds(self):
        self.assertNotIn("picks", self.card("KEXP", host="DJ Riz", usual=True))

    def test_a_feed_s_own_show_loses_the_name_too(self):
        page = ('<div class="playlist-block onair"><h3 class="show-title">Freeform</h3>'
                '<p class="dj-name">With {}</p></div>')
        station = named("KALX")
        for dj, show in (("Rotating DJ", "Freeform"), ("Sunspot", "Freeform with Sunspot")):
            answer = lambda _, dj=dj: nowplaying.parse_spinitron(page.format(dj), "America/Los_Angeles", self.AT)
            with mock.patch.dict(nowplaying.FEEDS, {station.feed: answer}):
                told = nowplaying.ask_feed(station)
            self.assertEqual(told["title"], show)     # between songs, this is the big line
        self.assertEqual(picking.people_show("KALX 90.7", "Rotating DJ"), "")
        self.assertEqual(picking.people_show("KALX 90.7", "Campus Podcasts"), "Campus Podcasts")

    def test_a_date_is_no_show_and_the_station_is_no_host(self):
        """Lines from Spinitron's pages, 24 Dec 2026."""
        for name, said_, show in (("KXLU 88.9", "KXLU 12/24/26, 5:00 AM with KXLU Archives", "KXLU Archives"),
                                  ("KXLU 88.9", "KXLU 12/24/26, 5:00 AM", ""),
                                  ("KALX 90.7", "OVERNIGHTS with KALX Overnights", "OVERNIGHTS"),
                                  ("KALX 90.7", "Sonic Sounds with Berkestir", "Sonic Sounds with Berkestir"),
                                  ("WMSE 91.7", "Von Munz Vinyl Variety Show with Paul Host", "Von Munz Vinyl Variety Show with Paul Host"),
                                  ("WXPN 88.5", "World Cafe with Raina Douris, Stephen Kallao", "World Cafe with Raina Douris, Stephen Kallao"),
                                  ("The Current", "The Current Music with Chaz Kangas", "The Current Music with Chaz Kangas"),
                                  ("KXLU 88.9", "12/24/26, 5:00 AM Club with Ann", "12/24/26, 5:00 AM Club with Ann")):
            self.assertEqual(picking.people_show(name, said_), show)
        show = picking.people_only("WXYZ 90.0", {"title": "Overnights", "host": "WXYZ Overnights, WXYZ Ann"}, {})
        self.assertEqual(show["host"], "WXYZ Ann")      # known by its words, with no record

    def test_festive_music_is_no_host_but_a_trainee_is_a_person(self):
        self.assertEqual(said("The Current", "Morning Show", "Festive Music"), picking.UNKNOWN)
        self.assertEqual(said("KALX 90.7", "FREEFORM", "DJ Trainee"), picking.PERSON)
        self.assertEqual(said("KALX 90.7", "FREEFORM", "Rotating DJ"), picking.PERSON)

    def test_the_guides_own_show_is_not_changed(self):
        show = {"title": "Holiday Music Mixer", "host": "Festive Music", "start": self.AT - 60, "end": self.AT + 60}
        live.on_and_next(mock.Mock(now_and_next=lambda *_: (show, None)), named("The Current"), self.AT)
        self.assertEqual(show["host"], "Festive Music")


if __name__ == "__main__":
    unittest.main()
