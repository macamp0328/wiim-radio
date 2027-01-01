"""Offline tests for the programme guide (schedule.py): each source's parser, the helpers that
turn a station's clock times into moments, and the store that keeps the schedules.
Run from the project folder:  python3 -m unittest discover tests

The samples are cut down from what each station really sent on 20 Dec 2026.
"""
import contextlib
import io
import json
import os
import random
import socket
import sys
import unittest
import urllib.error
from datetime import date, datetime, timezone
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import guest, schedule, traits              # noqa: E402
from onair.stations import STATIONS, Station    # noqa: E402

HOUR = 3600


def utc(text: str) -> int:
    """ "2026-12-20 20:00" in UTC, as seconds since 1970."""
    return int(datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())


NOW = utc("2026-12-20 20:00")        # a Sunday: 3 PM in New York, 2 PM in Chicago, noon in Seattle


def station(guide: str = "", zone: str = "America/New_York", slot: int = 99, name: str = "Test FM", feed_arg: str = "") -> Station:
    return Station(slot, name, "City", "tag", "128k MP3", f"https://example.org/{slot}", "icy", feed_arg,
                   traits={"guide": guide, "feed_zone": zone})


def brief(shows):
    """(start, end, title) of each show, with the times as UTC clock text."""
    text = lambda when: datetime.fromtimestamp(when, timezone.utc).strftime("%d %H:%M")
    return [(text(s["start"]), text(s["end"]), s["title"]) for s in shows]


class ClockTests(unittest.TestCase):
    def test_the_ways_stations_write_a_time(self):
        for text, minutes in (("07:00", 420), ("07:00:00", 420), ("0700", 420), ("7:00 PM", 1140), ("04:00 PM", 960),
                              ("12:00am", 0), ("12:30pm", 750), ("12:00 AM", 0), ("2400", 1440), ("00:00", 0)):
            self.assertEqual(schedule.clock_minutes(text), minutes, text)

    def test_an_end_written_a_minute_short_means_the_hour(self):
        self.assertEqual(schedule.clock_minutes("23:59", end=True), 1440)
        self.assertEqual(schedule.clock_minutes("00:59", end=True), 60)
        self.assertEqual(schedule.clock_minutes("23:59"), 1439)          # a start is taken as written

    def test_what_is_not_a_time(self):
        for text in ("", None, "noon", "25:00", "7:75", "13:00 PM", "7 PM", "700"):
            self.assertIsNone(schedule.clock_minutes(text), text)


class SpanTests(unittest.TestCase):
    def test_a_schedule_is_read_past_the_guide_s_edge_by_the_wait_until_the_next_read(self):
        # Otherwise the last hours of tomorrow evening would be blank just before a weekly
        # pattern is read again.
        self.assertEqual(schedule.span(NOW), (NOW - schedule.BACK, NOW + schedule.AHEAD + schedule.GUIDE_SECONDS))
        self.assertEqual(schedule.span(NOW, schedule.GUIDE_SLOW_SECONDS)[1], NOW + schedule.AHEAD + schedule.GUIDE_SLOW_SECONDS)

    def test_a_weekly_reader_still_covers_the_guide_just_before_its_next_read(self):
        every_day = [{"day": d, "start": 0, "end": 1440, "title": f"Day {d}"} for d in range(7)]
        seen = {}

        def fetch(st, now):
            return schedule.weekly(every_day, "America/New_York", *schedule.span(now, schedule.GUIDE_SLOW_SECONDS))

        with mock.patch.dict(schedule.GUIDES, {"week": schedule.Reader(fetch, "A week", every=schedule.GUIDE_SLOW_SECONDS)}):
            clock = [NOW]
            guide = schedule.Guide([station("week")], clock=lambda: clock[0])
            guide.refresh()
            clock[0] = NOW + schedule.GUIDE_SLOW_SECONDS - 60          # a minute before it is read again
            seen = guide.window(clock[0] - schedule.BACK, clock[0] + schedule.AHEAD)[0]["shows"]
        self.assertGreaterEqual(max(s["end"] for s in seen), clock[0] + schedule.AHEAD)


class ClockChangeTests(unittest.TestCase):
    """The night the clocks go forward, 14 Mar 2027: 2 AM to 3 AM never happens in New York."""

    DAY, ZONE = date(2027, 3, 14), "America/New_York"

    def test_a_time_the_clocks_jump_over_is_the_moment_of_the_jump(self):
        jump = utc("2027-03-14 07:00")                      # 2 AM standard time, which is 3 AM daylight time
        self.assertEqual([schedule.at(self.DAY, m, self.ZONE) for m in (120, 150, 179, 180)], [jump] * 4)
        self.assertEqual(schedule.at(self.DAY, 119, self.ZONE), jump - 60)
        self.assertEqual(schedule.at(self.DAY, 240, self.ZONE), jump + HOUR)

    def test_a_show_listed_in_the_missing_hour_does_not_eat_the_one_after_it(self):
        slots = [{"day": 6, "start": 0, "end": 120, "title": "Overnight"}, {"day": 6, "start": 180, "end": 360, "title": "Sleepy Hollow"},
                 {"day": 6, "start": 120, "end": 180, "title": "Night Hour"}, {"day": 6, "start": 360, "end": 600, "title": "Morning"}]
        start = utc("2027-03-14 05:00")
        shows = schedule.tidy(schedule.weekly(slots, self.ZONE, start, start + 12 * HOUR))
        self.assertEqual(brief(shows), [("14 05:00", "14 07:00", "Overnight"), ("14 07:00", "14 10:00", "Sleepy Hollow"),
                                        ("14 10:00", "14 14:00", "Morning")])

    def test_half_hour_rows_through_the_missing_hour(self):
        slots = [{"day": 6, "start": a, "end": b, "title": t} for a, b, t in
                 ((0, 120, "One"), (120, 150, "Two"), (150, 180, "Two and a half"), (180, 300, "Three"), (300, 420, "Five"))]
        start = utc("2027-03-14 05:00")
        shows = schedule.tidy(schedule.weekly(slots, self.ZONE, start, start + 12 * HOUR))
        self.assertEqual([s["title"] for s in shows], ["One", "Three", "Five"])
        self.assertEqual(brief(shows)[1], ("14 07:00", "14 09:00", "Three"))

    def test_the_night_the_clocks_go_back_has_no_holes(self):
        slots = [{"day": 6, "start": 0, "end": 120, "title": "One"}, {"day": 6, "start": 120, "end": 300, "title": "Two"}]
        start = utc("2026-11-01 03:00")
        shows = schedule.tidy(schedule.weekly(slots, self.ZONE, start, start + 12 * HOUR))
        self.assertEqual(shows[0]["end"], shows[1]["start"])
        self.assertEqual(brief(shows)[1][1], "01 10:00")                # 5 AM standard time


    def test_a_weekly_show_keeps_its_time_on_the_station_s_clock_across_both_changes(self):
        # A regular week is read on the station's wall clock, so a 9 AM show stays at 9 AM there
        # and moves an hour in UTC. Each of the three time zones the weekly readers use, on the
        # Saturday before, the Sunday of, and the Monday after each change.
        for zone, winter, summer in (("America/New_York", 14, 13), ("America/Chicago", 15, 14), ("America/Los_Angeles", 17, 16)):
            for day, march, november in ((5, "13", "31"), (6, "14", "01"), (0, "15", "02")):
                slots = [{"day": day, "start": 540, "end": 660, "title": "Nine"}]
                spring = brief(schedule.weekly(slots, zone, utc("2027-03-13 00:00"), utc("2027-03-16 00:00")))
                autumn = brief(schedule.weekly(slots, zone, utc("2026-10-31 00:00"), utc("2026-11-03 00:00")))
                hour = winter if day == 5 else summer           # in March only the Saturday is still on winter time
                self.assertEqual(spring, [("%s %02d:00" % (march, hour), "%s %02d:00" % (march, hour + 2), "Nine")], zone)
                hour = summer if day == 5 else winter           # in November only the Saturday is still on summer time
                self.assertEqual(autumn, [("%s %02d:00" % (november, hour), "%s %02d:00" % (november, hour + 2), "Nine")], zone)

    def test_a_show_across_midnight_on_the_night_the_clocks_go_forward_ends_at_the_right_time(self):
        slots = [{"day": 5, "start": 22 * 60, "end": 4 * 60, "title": "Late"}, {"day": 6, "start": 4 * 60, "end": 6 * 60, "title": "Early"}]
        shows = schedule.tidy(schedule.weekly(slots, self.ZONE, utc("2027-03-14 00:00"), utc("2027-03-14 12:00")))
        # 10 PM standard time is 03:00 UTC; 4 AM daylight time is 08:00 UTC: five hours on air, not six.
        self.assertEqual(brief(shows), [("14 03:00", "14 08:00", "Late"), ("14 08:00", "14 10:00", "Early")])


class WeeklyTests(unittest.TestCase):
    def test_a_slot_becomes_a_moment_in_the_station_s_zone(self):
        # Noon on Sunday in Seattle is 20:00 UTC in winter.
        slots = [{"day": 6, "start": 720, "end": 900, "title": "Variety Mix", "host": "DJ Miss Ashley"}]
        shows = schedule.weekly(slots, "America/Los_Angeles", NOW - HOUR, NOW + 2 * HOUR)
        self.assertEqual(shows, [{"start": NOW, "end": NOW + 3 * HOUR, "title": "Variety Mix", "host": "DJ Miss Ashley"}])

    def test_a_show_that_ends_at_or_before_its_start_runs_past_midnight(self):
        slots = [{"day": 6, "start": 22 * 60, "end": 60, "title": "Late"}]            # Sunday 10 PM to 1 AM
        shows = schedule.weekly(slots, "America/New_York", NOW, NOW + 24 * HOUR)
        self.assertEqual(brief(shows), [("21 03:00", "21 06:00", "Late")])

    def test_a_show_that_began_yesterday_and_is_still_on_is_kept(self):
        slots = [{"day": 5, "start": 23 * 60, "end": 23 * 60, "title": "All night and all day"}]   # Saturday 11 PM, for 24 hours
        shows = schedule.weekly(slots, "America/New_York", NOW, NOW + HOUR)
        self.assertEqual(brief(shows), [("20 04:00", "21 04:00", "All night and all day")])

    def test_the_week_wraps_from_sunday_to_monday(self):
        slots = [{"day": 6, "start": 0, "end": 1440, "title": "Sunday"}, {"day": 0, "start": 0, "end": 1440, "title": "Monday"}]
        shows = schedule.weekly(slots, "America/New_York", NOW, NOW + 24 * HOUR)
        self.assertEqual([s["title"] for s in sorted(shows, key=lambda s: s["start"])], ["Sunday", "Monday"])

    def test_only_shows_that_touch_the_stretch(self):
        slots = [{"day": 6, "start": 6 * 60, "end": 7 * 60, "title": "Over already"}]
        self.assertEqual(schedule.weekly(slots, "America/New_York", NOW, NOW + HOUR), [])

    def test_the_days_a_stretch_touches_are_the_station_s_own(self):
        # 20:00 UTC on the 20th plus 48 hours touches three days in New York.
        days = schedule.local_days("America/New_York", *schedule.span(NOW))
        self.assertEqual([d.isoformat() for d in days], ["2026-12-20", "2026-12-21", "2026-12-22"])


class TidyTests(unittest.TestCase):
    def show(self, start, end, title, **extra):
        return {"start": NOW + start * HOUR, "end": None if end is None else NOW + end * HOUR, "title": title, **extra}

    def hours(self, shows):
        return [((s["start"] - NOW) / HOUR, (s["end"] - NOW) / HOUR, s["title"]) for s in shows]

    def test_shows_come_back_in_order(self):
        tidy = schedule.tidy([self.show(2, 3, "B"), self.show(0, 2, "A")])
        self.assertEqual(self.hours(tidy), [(0, 2, "A"), (2, 3, "B")])

    def test_where_two_overlap_the_later_start_wins(self):
        tidy = schedule.tidy([self.show(0, 6, "Overnight"), self.show(2, 3, "Special")])
        self.assertEqual(self.hours(tidy), [(0, 2, "Overnight"), (2, 3, "Special")])

    def test_a_gap_of_a_minute_is_closed_and_a_real_gap_is_left(self):
        a_minute = 1 / 60
        tidy = schedule.tidy([self.show(0, 1 - a_minute, "A"), self.show(1, 2, "B"), self.show(5, 6, "C")])
        self.assertEqual(self.hours(tidy), [(0, 1, "A"), (1, 2, "B"), (5, 6, "C")])

    def test_a_show_with_no_end_runs_to_the_next(self):
        tidy = schedule.tidy([self.show(0, None, "A"), self.show(3, 4, "B")])
        self.assertEqual(self.hours(tidy), [(0, 3, "A"), (3, 4, "B")])
        self.assertNotIn("open", tidy[0])

    def test_the_last_show_with_no_end_gets_an_hour_and_says_so(self):
        tidy = schedule.tidy([self.show(0, None, "A")])
        self.assertEqual(self.hours(tidy), [(0, 1, "A")])
        self.assertTrue(tidy[0]["open"])

    def test_an_open_end_is_an_hour_past_the_last_time_it_was_listed(self):
        # WFUV lists "FUV Music" at midnight and again at 2 AM: it runs until 3 at least.
        tidy = schedule.tidy([self.show(0, None, "FUV Music"), self.show(2, None, "FUV Music")])
        self.assertEqual(self.hours(tidy), [(0, 3, "FUV Music")])

    def test_neighbours_that_are_the_same_show_become_one(self):
        tidy = schedule.tidy([self.show(0, 3, "Music Mix"), self.show(3, 6, "Music Mix"), self.show(6, 7, "News")])
        self.assertEqual(self.hours(tidy), [(0, 6, "Music Mix"), (6, 7, "News")])

    def test_the_same_title_with_another_host_stays_apart(self):
        tidy = schedule.tidy([self.show(0, 3, "Variety Mix", host="Sean"), self.show(3, 6, "Variety Mix", host="Abbie")])
        self.assertEqual(len(tidy), 2)

    def test_a_guess_is_not_joined_to_the_real_thing(self):
        tidy = schedule.tidy([self.show(0, 3, "Music"), self.show(3, 6, "Music", usual=True)])
        self.assertEqual(len(tidy), 2)

    def test_a_host_already_in_the_title_is_not_said_twice(self):
        tidy = schedule.tidy([self.show(0, 1, "Weekend Mornings with Lauren Rico", host="Lauren Rico"),
                              self.show(1, 2, "Performance Today", host="Valerie Kahler")])
        self.assertNotIn("host", tidy[0])
        self.assertEqual(tidy[1]["host"], "Valerie Kahler")

    def test_two_shows_with_one_start_leave_the_later_listed(self):
        tidy = schedule.tidy([self.show(0, 1, "First"), self.show(0, 2, "Second")])
        self.assertEqual(self.hours(tidy), [(0, 2, "Second")])

    def test_a_show_with_no_length_is_dropped_and_harms_nothing(self):
        tidy = schedule.tidy([self.show(3, 5, "Real"), self.show(3, 3, "Ghost"), self.show(5, 4, "Backwards"), self.show(5, 6, "Next")])
        self.assertEqual(self.hours(tidy), [(3, 5, "Real"), (5, 6, "Next")])

    def test_the_same_show_listed_again_inside_itself_keeps_its_end(self):
        tidy = schedule.tidy([self.show(0, 6, "Mix"), self.show(2, 3, "Mix"), self.show(6, 7, "Next")])
        self.assertEqual(self.hours(tidy), [(0, 6, "Mix"), (6, 7, "Next")])

    def test_a_show_that_is_replaced_does_not_split_the_one_around_it(self):
        tidy = schedule.tidy([self.show(0, 1, "X"), self.show(1, 2, "Y"), self.show(1, 3, "X")])
        self.assertEqual(self.hours(tidy), [(0, 3, "X")])

    def test_the_last_show_with_no_end_is_still_on_when_it_is_on_air_now(self):
        # WFUV's page lists only the show on air, which began two and a half hours ago.
        tidy = schedule.tidy([self.show(0, None, "Long Show")], NOW + 2.5 * HOUR)
        self.assertEqual((tidy[0]["end"], tidy[0]["open"]), (NOW + 3.5 * HOUR, True))

    def test_shows_with_no_name_or_no_start_are_dropped(self):
        self.assertEqual(schedule.tidy([{"start": NOW, "end": NOW + 1, "title": ""}, {"start": None, "end": NOW, "title": "A"}]), [])

    def test_the_caller_s_shows_are_left_alone(self):
        given = [self.show(0, None, "A"), self.show(3, 4, "B")]
        schedule.tidy(given)
        self.assertIsNone(given[0]["end"])

    def test_a_label_is_the_show_and_its_host(self):
        self.assertEqual(schedule.label({"title": "The Roadhouse", "host": "Greg Vandy"}), "The Roadhouse with Greg Vandy")
        self.assertEqual(schedule.label({"title": "Mountain Stage"}), "Mountain Stage")
        self.assertEqual(schedule.label(None), "")


class NprTests(unittest.TestCase):
    COMPOSER = {"onToday": [
        {"date": "2026-12-20", "start_utc": "Sun Dec 20 2026 00:00:00 GMT-0500 (EST)", "start_time": "00:00", "end_time": "00:59",
         "program": {"name": "The Breaks with Confucius and Fresh", "hosts": []}},
        {"date": "2026-12-20", "start_time": "14:00", "end_time": "18:00", "program": {"name": "Riley Carrier", "hosts": []}},
        {"date": "2026-12-20", "start_time": "23:00", "end_time": "23:59", "program": {"name": "KUTX Music Mix"}},
        {"date": "2026-12-20", "start_time": "soon", "end_time": "18:00", "program": {"name": "Unreadable"}},
        {"date": "2026-12-20", "start_time": "19:00", "end_time": "20:00", "program": {}},
    ]}

    def test_composer_reads_the_local_clock_times_in_the_station_s_zone(self):
        # Its `start_utc` says GMT-0500 for a station in Chicago, so it is not what it claims.
        shows = schedule.parse_composer_day(self.COMPOSER, "America/Chicago")
        self.assertEqual(brief(shows), [("20 06:00", "20 07:00", "The Breaks with Confucius and Fresh"),
                                        ("20 20:00", "21 00:00", "Riley Carrier"),
                                        ("21 05:00", "21 06:00", "KUTX Music Mix")])

    def test_composer_with_nothing_to_read(self):
        self.assertEqual(schedule.parse_composer_day({}, "America/Chicago"), [])
        self.assertEqual(schedule.parse_composer_day({"onToday": [{"date": "soon"}]}, "America/Chicago"), [])

    def test_composer_asks_for_each_day_of_the_stretch(self):
        asked = []
        with mock.patch.object(schedule.nowplaying, "http_json", side_effect=lambda url, wait: asked.append(url) or self.COMPOSER):
            shows = schedule.fetch_composer(station("composer", "America/Chicago", feed_arg="abc"), NOW)
        self.assertEqual([url.split("date=")[1][:10] for url in asked], ["2026-12-20", "2026-12-21", "2026-12-22"])
        self.assertIn("/widget/abc/day", asked[0])
        self.assertEqual(len(shows), 9)

    CADENCE = {"total": 2, "episodes": [
        {"episode": {"programName": "Barb Steinberg", "songs": [{"title": "I Got You"}],
                     "start": {"utc": "2026-12-20T19:00:00Z", "local": "2026-12-20T14:00:00-05:00"},
                     "end": {"utc": "2026-12-20T22:00:00Z"}}, "programLink": "https://wyep.org/host/barb-steinberg/"},
        {"episode": {"programName": "Roots & Rhythm", "start": {"utc": "2026-12-20T22:00:00Z"}, "end": {"utc": "2026-12-21T01:00:00Z"}}},
        {"episode": {"programName": "No times"}},
        {"episode": {"start": {"utc": "2026-12-21T01:00:00Z"}, "end": {"utc": "2026-12-21T02:00:00Z"}}},
    ]}

    def test_cadence_day(self):
        self.assertEqual(brief(schedule.parse_cadence_day(self.CADENCE)),
                         [("20 19:00", "20 22:00", "Barb Steinberg"), ("20 22:00", "21 01:00", "Roots & Rhythm")])
        self.assertEqual(schedule.parse_cadence_day({}), [])

    def test_cadence_day_names_the_hosts(self):
        times = {"start": {"utc": "2026-12-20T19:00:00Z"}, "end": {"utc": "2026-12-20T22:00:00Z"}}
        def hosts(name, sent):
            data = {"episodes": [{"episode": {"programName": name, **times}, "hosts": sent}]}
            return schedule.parse_cadence_day(data)[0].get("host")
        self.assertEqual(hosts("Singers Unlimited", ["Lezlie Harrison", "Janis Sigel"]), "Lezlie Harrison, Janis Sigel")
        self.assertIsNone(hosts("The Dave Koz Radio Show", ["Dave Koz"]))
        self.assertEqual(hosts("The Dave Koz Radio Show", ["Dave Koz", "Pat Prescott"]), "Pat Prescott")
        for odd in (None, [], "Gary Walker", [None, 3, {"name": "x"}], 7, {}):
            self.assertIsNone(hosts("Daybreak", odd), odd)


class WeeklySourceTests(unittest.TestCase):
    KEXP = {"count": 4, "results": [
        {"program_name": "The Roadhouse", "host_names": ["Greg Vandy"], "weekday": 7, "start_date": "2023-09-13",
         "end_date": None, "start_time": "09:00:00", "end_time": "12:00:00"},
        {"program_name": "Variety Mix", "host_names": ["Sean"], "weekday": 1, "start_date": "2020-08-20",
         "end_date": None, "start_time": "22:00:00", "end_time": "01:00:00"},
        {"program_name": "Gone", "host_names": [], "weekday": 7, "start_date": "2020-08-20", "end_date": "2026-01-01",
         "start_time": "09:00:00", "end_time": "12:00:00"},
        {"program_name": "Not yet", "host_names": [], "weekday": 7, "start_date": "2027-01-01", "end_date": None,
         "start_time": "09:00:00", "end_time": "12:00:00"},
    ]}

    def test_kexp_weekday_one_is_monday(self):
        slots = schedule.parse_kexp_slots(self.KEXP)
        self.assertEqual(slots[:2], [
            {"day": 6, "start": 540, "end": 720, "title": "The Roadhouse", "host": "Greg Vandy", "from": "2023-09-13"},
            {"day": 0, "start": 1320, "end": 60, "title": "Variety Mix", "host": "Sean", "from": "2020-08-20"}])
        self.assertEqual(schedule.parse_kexp_slots({}), [])

    def test_kexp_slots_that_are_over_or_not_begun_are_left_out(self):
        self.assertEqual([(s["title"], s.get("from"), s.get("to")) for s in schedule.parse_kexp_slots(self.KEXP)[2:]],
                         [("Gone", "2020-08-20", "2026-01-01"), ("Not yet", "2027-01-01", None)])
        with mock.patch.object(schedule.nowplaying, "http_json", return_value=self.KEXP):
            shows = schedule.fetch_kexp(station("kexp", "America/Los_Angeles"), utc("2026-12-20 18:00"))
        self.assertEqual({s["title"] for s in shows}, {"The Roadhouse", "Variety Mix"})

    def test_a_slot_changes_hands_on_its_own_day_not_on_the_day_it_is_read(self):
        # Read on Sunday 20 Dec: Monday's show changes on the 21st, and Monday must show the new one.
        slots = [{"day": 0, "start": 360, "end": 600, "title": "Old Monday Show", "to": "2026-12-20"},
                 {"day": 0, "start": 360, "end": 600, "title": "New Monday Show", "from": "2026-12-21"}]
        shows = schedule.weekly(slots, "America/Los_Angeles", NOW, NOW + 48 * HOUR)
        self.assertEqual([s["title"] for s in shows], ["New Monday Show"])

    def test_kexp_on_a_sunday_morning_in_seattle(self):
        with mock.patch.object(schedule.nowplaying, "http_json", return_value=self.KEXP):
            shows = schedule.fetch_kexp(station("kexp", "America/Los_Angeles"), utc("2026-12-20 18:00"))
        self.assertEqual(brief(shows)[0], ("20 17:00", "20 20:00", "The Roadhouse"))

    WXPN = [
        {"title": {"rendered": "Dave&#8217;s World"}, "acf": {"host": [{"ID": 1, "post_title": "David Dye"}],
         "schedule": [{"day_of_the_week": ["Sunday"], "start": "10:00:00", "end": "12:00:00"}]}},
        {"title": {"rendered": "World Cafe"}, "acf": {"host": [{"post_title": "Raina Douris"}, {"post_title": "Stephen Kallao"}],
         "schedule": [{"day_of_the_week": ["Monday", "Tuesday"], "start": "14:00:00", "end": "16:00:00"}]}},
        {"title": {"rendered": "OUTsounds"}, "acf": {"host": False,
         "schedule": [{"day_of_the_week": ["Sunday"], "start": "23:30:00", "end": "23:59:00"}]}},
        {"title": {"rendered": "Latin Roots"}, "acf": {"host": [], "schedule": False}},
        {"title": {"rendered": "No fields"}},
    ]

    def test_wxpn_programmes_with_their_days(self):
        slots = schedule.parse_wxpn_programs(self.WXPN)
        self.assertEqual(slots, [
            {"day": 6, "start": 600, "end": 720, "title": "Dave&#8217;s World", "host": "David Dye"},
            {"day": 0, "start": 840, "end": 960, "title": "World Cafe", "host": "Raina Douris, Stephen Kallao"},
            {"day": 1, "start": 840, "end": 960, "title": "World Cafe", "host": "Raina Douris, Stephen Kallao"},
            {"day": 6, "start": 1410, "end": 1440, "title": "OUTsounds", "host": ""}])
        self.assertEqual(schedule.parse_wxpn_programs({"code": "rest_error"}), [])

    def test_wxpn_titles_lose_their_web_page_spelling(self):
        with mock.patch.object(schedule.nowplaying, "http_json", return_value=self.WXPN):
            shows = schedule.fetch_wxpn(station("wxpn"), utc("2026-12-20 16:00"))
        self.assertEqual(shows[0]["title"], "Dave\u2019s World")
        self.assertNotIn("host", next(s for s in shows if s["title"] == "OUTsounds"))

    WNCU = {"tz": "America/New_York", "fillShow": None, "overrides": [], "shows": [
        {"title": "Reggae Scene", "hidden": False, "slots": [{"day": 0, "start": "1400", "end": "1800"}]},
        {"title": "Morning Jazz", "hidden": False, "slots": [{"day": 1, "start": "0700", "end": "1100"}, {"day": 5, "start": "0700", "end": "1100"}]},
        {"title": "Jazz After Hours", "hidden": False, "slots": [{"day": 0, "start": "2300", "end": "2400"}]},
        {"title": "Hidden", "hidden": True, "slots": [{"day": 0, "start": "0000", "end": "0600"}]},
        {"title": "Odd", "hidden": False, "slots": [{"day": 9, "start": "0000", "end": "0600"}, {"day": 2, "start": "x", "end": "0600"}]},
    ]}

    def test_wncu_day_nought_is_sunday(self):
        slots, zone = schedule.parse_wncu(self.WNCU)
        self.assertEqual(zone, "America/New_York")
        self.assertEqual(slots, [
            {"day": 6, "start": 840, "end": 1080, "title": "Reggae Scene"},
            {"day": 0, "start": 420, "end": 660, "title": "Morning Jazz"},
            {"day": 4, "start": 420, "end": 660, "title": "Morning Jazz"},
            {"day": 6, "start": 1380, "end": 1440, "title": "Jazz After Hours"}])
        self.assertEqual(schedule.parse_wncu({}), ([], ""))

    def test_wncu_uses_the_zone_the_station_gives(self):
        with mock.patch.object(schedule.nowplaying, "http_json", return_value=self.WNCU):
            shows = schedule.fetch_wncu(station("wncu", zone=""), NOW)
        self.assertEqual(brief(shows)[0], ("20 19:00", "20 23:00", "Reggae Scene"))


def wwoz_page(rows: int = 48, short_row: bool = False, days=("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")) -> str:
    """A week shaped like WWOZ's table: every day is two shows, each half the day long."""
    half = rows // 2
    head = "<thead><tr><td> Time </td>" + "".join(f"<td>\n {d} </td>" for d in days) + "</tr></thead>"
    body = []
    for row in range(rows):
        minutes = row * (1440 // rows)
        hour, half_day = minutes // 60 % 12 or 12, "am" if minutes < 720 else "pm"
        cells = f"<td>\n {hour}:{minutes % 60:02d}{half_day} </td>"
        if row in (0, half) and not (short_row and row == half):
            part = "Morning" if row == 0 else "Evening"
            cells += "".join(f'<td rowspan="{half}"><a href="/programs/x">\n {part} with {d} &amp; friends\n</a></td>' for d in days)
        body.append(f"<tr>{cells}</tr>")
    return f'<html><table class="table hidden-xs">{head}<tbody>{"".join(body)}</tbody></table></html>'


class WwozTests(unittest.TestCase):
    def test_the_table_becomes_a_week_of_slots(self):
        slots = schedule.parse_wwoz(wwoz_page())
        self.assertEqual(len(slots), 14)
        self.assertEqual(slots[0], {"day": 0, "start": 0, "end": 720, "title": "Morning with Monday & friends"})
        self.assertEqual(slots[-1], {"day": 6, "start": 720, "end": 1440, "title": "Evening with Sunday & friends"})

    def test_a_page_that_has_changed_gives_nothing(self):
        self.assertEqual(schedule.parse_wwoz("<html><body>We have a new website!</body></html>"), [])
        self.assertEqual(schedule.parse_wwoz(""), [])
        self.assertEqual(schedule.parse_wwoz(wwoz_page(short_row=True)), [])           # a row with too few cells
        self.assertEqual(schedule.parse_wwoz(wwoz_page(rows=47)), [])                  # rows that do not divide a day
        self.assertEqual(schedule.parse_wwoz(wwoz_page(days=("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"))), [])
        self.assertEqual(schedule.parse_wwoz(wwoz_page(days=("Monday", "Tuesday"))), [])   # not a whole week

    def test_new_orleans_time(self):
        with mock.patch.object(schedule.nowplaying, "http_get", return_value=wwoz_page()):
            shows = schedule.fetch_wwoz(station("wwoz", "America/Chicago"), NOW)
        self.assertEqual(brief(shows)[0], ("20 18:00", "21 06:00", "Evening with Sunday & friends"))


class ScrapedDayTests(unittest.TestCase):
    WQXR = """<ul><div class="event" id="event_1200AM">
      <li class="odd head clearfix"><div class="time">12:00 AM</div>
      <div class="program"><a href="https://www.wqxr.org/shows/overnight">New York At Night</a></div></li></div>
    <div class="event" id="event_0800AM">
      <li class="even head clearfix"><div class="time">08:00 AM</div>
      <div class="program"><a href="https://www.wqxr.org/shows/x">Weekend Mornings with Lauren Rico</a></div></li>
      <li class="even details clearfix"><ul class="hosts"><li>Host: </li>

<li><a href="/people/lauren-rico/">Lauren Rico</a></li>

      </ul></li></div>
    <div class="event" id="event_0700AM">
      <li class="odd head clearfix current"><div class="time">07:00 AM</div>
      <div class="program"><a href="https://www.wqxr.org/shows/pt">Performance Today</a></div></li>
      <li><ul class="hosts"><li>Host: </li><li><a href="/people/valerie-kahler/">Valerie Kahler</a></li></ul></li></div>
    <div class="event" id="event_bad"><div class="time">later</div><div class="program">Unreadable</div></div></ul>"""

    def test_wqxr_shows_end_when_the_next_begins_and_the_last_at_midnight(self):
        shows = schedule.parse_wqxr_day(self.WQXR, date(2026, 12, 20), "America/New_York")
        self.assertEqual(brief(shows), [("20 05:00", "20 12:00", "New York At Night"),
                                        ("20 12:00", "20 13:00", "Performance Today"),
                                        ("20 13:00", "21 05:00", "Weekend Mornings with Lauren Rico")])
        self.assertEqual([s.get("host") for s in shows], [None, "Valerie Kahler", "Lauren Rico"])

    def test_wqxr_page_that_has_changed(self):
        self.assertEqual(schedule.parse_wqxr_day("<html>Schedule</html>", date(2026, 12, 20), "America/New_York"), [])

    def test_wqxr_asks_for_each_day_by_its_month_name(self):
        asked = []
        with mock.patch.object(schedule.nowplaying, "http_get", side_effect=lambda url, wait: asked.append(url) or self.WQXR):
            schedule.fetch_wqxr(station("wqxr"), utc("2027-01-01 02:00"))        # still 31 Dec in New York
        self.assertEqual([url.split("/schedule/")[1].split("/?")[0] for url in asked], ["2026/dec/31", "2027/jan/01", "2027/jan/02"])

    WFUV = """<div class="block block-wfuv-npr block-wfuv-block-wfuv-on-air-carousel"><div class="carousel-inner">
      <div class="carousel-item active"><div class="col-4"><button class="date state on-air badge">
        <span class="default"> On air now </span><span class="play" aria-hidden="true">On air now</span></button>
        <img alt="Ceol na nGael"><p class="text">Ceol na nGael</p></div></div>
      <div class="carousel-item"><div class="col-4"><span class="date">
        Starting Dec 20 at 04:00 PM
        </span><p class="text">Cavalcade with Paul Cavalconte</p></div></div>
      <div class="carousel-item"><div class="col-4"><span class="date"> Starting Dec 21 at 12:00 AM </span>
        <p class="text">FUV Music</p></div></div>
      <div class="carousel-item"><div class="col-4"><p class="text"> </p></div></div></div></div>"""

    def test_wfuv_show_on_air_and_those_to_come(self):
        shows = schedule.parse_wfuv(self.WFUV, NOW, "America/New_York")
        self.assertEqual([(s["start"], s["title"]) for s in shows],
                         [(None, "Ceol na nGael"), (utc("2026-12-20 21:00"), "Cavalcade with Paul Cavalconte"),
                          (utc("2026-12-21 05:00"), "FUV Music")])

    def test_wfuv_year_is_the_one_nearest_to_now(self):
        page = self.WFUV.replace("Dec 21 at 12:00 AM", "Jan 1 at 12:00 AM")
        late_december = utc("2026-12-31 20:00")
        self.assertEqual(schedule.parse_wfuv(page, late_december, "America/New_York")[-1]["start"], utc("2027-01-01 05:00"))
        early_january = utc("2027-01-01 01:00")                                   # and a show already begun
        page = self.WFUV.replace("Dec 20 at 04:00 PM", "Dec 31 at 07:00 PM")
        self.assertEqual(schedule.parse_wfuv(page, early_january, "America/New_York")[1]["start"], utc("2027-01-01 00:00"))

    def test_wfuv_dates_are_new_york_s_on_either_side_of_midnight(self):
        page = self.WFUV.replace("Dec 20 at 04:00 PM", "Dec 21 at 12:00 AM").replace("Dec 21 at 12:00 AM </span>", "Dec 21 at 01:00 AM </span>")
        want = [utc("2026-12-21 05:00"), utc("2026-12-21 06:00")]
        for now in (utc("2026-12-20 23:55"),        # five to seven in the evening there: UTC is about to turn
                    utc("2026-12-21 00:05"),        # and has turned
                    utc("2026-12-21 04:55"),        # five to midnight in New York
                    utc("2026-12-21 05:05")):       # five past: the dates on the page are now today's
            self.assertEqual([s["start"] for s in schedule.parse_wfuv(page, now, "America/New_York")[1:]], want, now)

    def test_wfuv_show_on_air_that_is_listed_again_later_keeps_the_start_that_has_passed(self):
        # "FUV Music" is on now and is on again after midnight; the later start is not this one's.
        st = station("wfuv")
        coming = self.WFUV.replace("Cavalcade with Paul Cavalconte", "FUV Music")           # at 4 PM, and again at midnight
        on_air = coming.replace(">Ceol na nGael<", ">FUV Music<").replace("Starting Dec 20 at 04:00 PM", "Starting Dec 20 at 09:00 PM").replace(
            '<p class="text">FUV Music</p></div></div>\n      <div class="carousel-item"><div class="col-4"><span class="date"> Starting Dec 21',
            '<p class="text">The Whole Wide World</p></div></div>\n      <div class="carousel-item"><div class="col-4"><span class="date"> Starting Dec 21')
        with mock.patch.dict(schedule._WFUV_STARTS, clear=True):
            with mock.patch.object(schedule.nowplaying, "http_get", return_value=coming):
                schedule.fetch_wfuv(st, NOW + 20 * 60)
            with mock.patch.object(schedule.nowplaying, "http_get", return_value=on_air):
                shows = schedule.fetch_wfuv(st, NOW + 80 * 60)                  # 4:20 PM
        self.assertEqual([(s["title"], s["start"]) for s in shows],
                         [("FUV Music", utc("2026-12-20 21:00")), ("The Whole Wide World", utc("2026-12-21 02:00")),
                          ("FUV Music", utc("2026-12-21 05:00"))])

    def test_wfuv_start_that_was_never_seen_coming_stays_where_it_was_first_put(self):
        st = station("wfuv")
        with mock.patch.dict(schedule._WFUV_STARTS, clear=True), mock.patch.object(schedule.nowplaying, "http_get", return_value=self.WFUV):
            first = schedule.fetch_wfuv(st, NOW + 50 * 60)[0]["start"]
            second = schedule.fetch_wfuv(st, NOW + 80 * 60)[0]["start"]          # the next hour has begun
        self.assertEqual((first, second), (NOW, NOW))

    def test_wfuv_show_that_began_before_midnight_keeps_its_start_after_it(self):
        st = station("wfuv")
        before = self.WFUV.replace("Dec 20 at 04:00 PM", "Dec 20 at 11:00 PM")
        after = before.replace(">Ceol na nGael<", ">Cavalcade with Paul Cavalconte<").replace(
            "Starting Dec 20 at 11:00 PM", "Starting Dec 21 at 02:00 AM")
        with mock.patch.dict(schedule._WFUV_STARTS, clear=True):
            with mock.patch.object(schedule.nowplaying, "http_get", return_value=before):
                schedule.fetch_wfuv(st, utc("2026-12-21 03:30"))                # 10:30 PM: Cavalcade is still to come
            with mock.patch.object(schedule.nowplaying, "http_get", return_value=after):
                shows = schedule.fetch_wfuv(st, utc("2026-12-21 05:20"))        # 12:20 AM, the next day there
        self.assertEqual((shows[0]["title"], shows[0]["start"]), ("Cavalcade with Paul Cavalconte", utc("2026-12-21 04:00")))

    def test_wfuv_reader_started_afresh_is_told_when_the_show_on_air_began(self):
        st = station("wfuv")
        held = {"shows": [{"start": NOW - HOUR, "end": NOW + HOUR, "title": "Ceol na nGael"}], "tried": NOW, "good": NOW}
        with mock.patch.dict(schedule._WFUV_STARTS, clear=True), mock.patch.object(schedule.nowplaying, "http_get", return_value=self.WFUV):
            schedule.Guide([st]).put_back(st, held)
            self.assertEqual(schedule.fetch_wfuv(st, NOW + 20 * 60)[0]["start"], NOW - HOUR)   # not the top of the hour

    def test_two_stations_on_one_reader_do_not_share_what_they_remember(self):
        one, two = station("wfuv", slot=6), station("wfuv", slot=13)
        with mock.patch.dict(schedule._WFUV_STARTS, clear=True), mock.patch.object(schedule.nowplaying, "http_get", return_value=self.WFUV):
            schedule.fetch_wfuv(one, NOW + 20 * 60)
            self.assertEqual(schedule.fetch_wfuv(two, NOW + 80 * 60)[0]["start"], NOW + HOUR)    # its own top of the hour
            self.assertEqual(schedule.fetch_wfuv(one, NOW + 80 * 60)[0]["start"], NOW)           # and the first keeps its own
            self.assertEqual(sorted(schedule._WFUV_STARTS), [6, 13])

    def test_wfuv_page_that_has_changed(self):
        self.assertEqual(schedule.parse_wfuv("<html>New site</html>", NOW, "America/New_York"), [])
        self.assertEqual(schedule.parse_wfuv("", NOW, "America/New_York"), [])

    def test_wfuv_strip_with_pieces_missing_gives_what_it_can_and_never_raises(self):
        zone = "America/New_York"
        item = '<div class="carousel-item">'
        for page in ("on-air-carousel",                                                     # the strip's name and nothing else
                     "on-air-carousel" + item,                                              # an item cut off at its start
                     "on-air-carousel" + item + '<p class="text">',                         # a name that never closes
                     "on-air-carousel" + item + "On air now",                               # on air, but no name
                     "on-air-carousel" + item + 'Starting Dec 20 at 04:00 PM',              # a time, but no name
                     "on-air-carousel" + item + '<p class="text">A</p> Starting Dec 20',    # a date with no time
                     "on-air-carousel" + item + '<p class="text">A</p> Starting Foo 20 at 04:00 PM',
                     "on-air-carousel" + item + '<p class="text">A</p> Starting Feb 30 at 04:00 PM',
                     "on-air-carousel" + item + '<p class="text">A</p> Starting Dec 20 at 44:00 PM',
                     self.WFUV[:len(self.WFUV) // 2], self.WFUV[:len(self.WFUV) // 3]):     # the real page, cut short
            shows = schedule.parse_wfuv(page, NOW, zone)
            self.assertTrue(all(s["title"] for s in shows), page)
        self.assertEqual(schedule.parse_wfuv("on-air-carousel" + item + '<p class="text">A</p> Starting Feb 30 at 04:00 PM', NOW, zone), [])
        st = station("wfuv")
        with mock.patch.dict(schedule._WFUV_STARTS, clear=True), mock.patch.object(schedule.nowplaying, "http_get", return_value=""):
            self.assertEqual(schedule.fetch_wfuv(st, NOW), [])                             # an empty answer from the site

    def test_wfuv_remembers_when_the_show_on_air_was_due_to_start(self):
        st = station("wfuv")
        later = self.WFUV.replace(">Ceol na nGael<", ">Cavalcade with Paul Cavalconte<").replace(
            "Starting Dec 20 at 04:00 PM", "Starting Dec 20 at 07:00 PM").replace(
            '<p class="text">Cavalcade with Paul Cavalconte</p></div></div>\n      <div class="carousel-item"><div class="col-4"><span class="date"> Starting Dec 21',
            '<p class="text">UKNY with Kara Manning</p></div></div>\n      <div class="carousel-item"><div class="col-4"><span class="date"> Starting Dec 21')
        with mock.patch.dict(schedule._WFUV_STARTS, clear=True):
            with mock.patch.object(schedule.nowplaying, "http_get", return_value=self.WFUV):
                first = schedule.fetch_wfuv(st, NOW + 20 * 60)                  # 3:20 PM: nobody saw this one coming
            self.assertEqual(first[0]["start"], NOW)                            # so, the top of this hour
            with mock.patch.object(schedule.nowplaying, "http_get", return_value=later):
                second = schedule.fetch_wfuv(st, NOW + 80 * 60)                 # 4:20 PM: Cavalcade is on
            self.assertEqual((second[0]["title"], second[0]["start"]), ("Cavalcade with Paul Cavalconte", utc("2026-12-20 21:00")))


def current_page(*shows) -> str:
    """Shows as The Current's schedule page carries them: data inside the page, quotes escaped."""
    items = ",".join('{"hostName":"%s","showName":"%s","id":907907,"startTime":"%s","endTime":"%s","songs":[{"song_id":1,"title":"A \\"Song\\""}]}'
                     % show for show in shows)
    return '<script>self.__next_f.push([1,"20:[\\"$\\",\\"$L2b\\",null,{\\"data\\":{\\"hosts\\":[' + items.replace('"', '\\"') + ']}}]"])</script>'


class CurrentTests(unittest.TestCase):
    TODAY = current_page(("Bill DeVille", "The Current Music", "2026-12-20T10:00:00-06:00", "2026-12-20T15:00:00-06:00"),
                         ("more info on The Current playlist", "Uncharted Emerging Country", "2026-12-20T06:00:00-06:00", "2026-12-20T07:00:00-06:00"),
                         ("", "The Current's In The Studio", "2026-12-20T05:00:00-06:00", "2026-12-20T06:00:00-06:00"))
    LAST_SUNDAY = current_page(("Barb Abney", "The Current Music", "2026-12-13T21:00:00-06:00", "2026-12-14T00:00:00-06:00"),
                               ("Diane", "The Local Show", "2026-12-13T19:00:00-06:00", "2026-12-13T21:00:00-06:00"),
                               ("Gannon", "The Current Music", "2026-12-13T14:00:00-06:00", "2026-12-13T19:00:00-06:00"),
                               ("Bill DeVille", "The Current Music", "2026-12-13T10:00:00-06:00", "2026-12-13T14:00:00-06:00"))

    def test_shows_are_read_out_of_the_page(self):
        shows = schedule.parse_current_schedule(self.TODAY)
        self.assertEqual(brief(shows), [("20 16:00", "20 21:00", "The Current Music"),
                                        ("20 12:00", "20 13:00", "Uncharted Emerging Country"),
                                        ("20 11:00", "20 12:00", "The Current's In The Studio")])
        self.assertEqual([s.get("host") for s in shows], ["Bill DeVille", None, None])     # "more info on ..." is not a host

    def test_names_with_quotes_and_signs_in_them(self):
        coded = lambda name: json.dumps(name, ensure_ascii=False)[1:-1].replace("&", "\\u0026")
        for host, title in (('Mac "Mike" Wilson', "Morning Show"), ("Jill & Brian", 'The "Local" Show & more'), ("AC\\DC", "Jos\u00e9")):
            page = '{"hostName":"%s","showName":"%s","id":5,"startTime":"2026-12-20T10:00:00-06:00","endTime":"2026-12-20T15:00:00-06:00"}' % (
                coded(host), coded(title))
            shows = schedule.parse_current_schedule(page.replace("\\", "\\\\").replace('"', '\\"').replace("\\\\u0026", "\\u0026"))
            self.assertEqual([(s["host"], s["title"]) for s in shows], [(host, title)])

    def test_page_that_has_changed(self):
        self.assertEqual(schedule.parse_current_schedule("<html>Schedule</html>"), [])

    def test_last_week_fills_the_hours_the_station_has_not_published(self):
        real = schedule.parse_current_schedule(self.TODAY)
        guesses = schedule.usual_after(real, schedule.parse_current_schedule(self.LAST_SUNDAY), NOW + 48 * HOUR, "America/Chicago")
        # Today's real show ends at 3 PM in Minneapolis. Last week Gannon began at 2: his guess starts at 3.
        self.assertEqual(brief(sorted(guesses, key=lambda s: s["start"])),
                         [("20 21:00", "21 01:00", "The Current Music"), ("21 01:00", "21 03:00", "The Local Show"),
                          ("21 03:00", "21 06:00", "The Current Music")])
        self.assertTrue(all(s["usual"] for s in guesses))
        self.assertEqual(guesses[-1]["host"], "Gannon")

    def test_a_week_on_is_the_same_time_on_the_station_s_clock_when_the_clocks_change(self):
        # 2 PM to 7 PM on Sunday 25 Oct 2026 in Minneapolis, daylight time. The clocks go back on 1 Nov.
        last_week = [{"start": utc("2026-10-25 19:00"), "end": utc("2026-10-26 00:00"), "title": "The Current Music"}]
        guess = schedule.usual_after([], last_week, utc("2026-11-03 00:00"), "America/Chicago")[0]
        self.assertEqual(brief([guess]), [("01 20:00", "02 01:00", "The Current Music")])     # still 2 PM to 7 PM there
        # And forward on 14 Mar 2027.
        last_week = [{"start": utc("2027-03-07 20:00"), "end": utc("2027-03-08 01:00"), "title": "The Current Music"}]
        guess = schedule.usual_after([], last_week, utc("2027-03-16 00:00"), "America/Chicago")[0]
        self.assertEqual(brief([guess]), [("14 19:00", "15 00:00", "The Current Music")])

    def test_a_past_day_that_gave_nothing_is_asked_for_again_after_an_hour(self):
        answers = {"12-13": ["<html>503 try later</html>", self.LAST_SUNDAY]}
        asked = []

        def page(url, wait):
            asked.append(url.rsplit("/", 1)[1])
            if url.endswith("the-current"):
                return self.TODAY
            waiting = answers.get(url[-5:])
            return waiting.pop(0) if waiting else "<html></html>"

        st = station("current", "America/Chicago")
        with mock.patch.dict(schedule._CURRENT_PAST, clear=True), mock.patch.object(schedule.nowplaying, "http_get", side_effect=page):
            first = schedule.fetch_current(st, NOW)
            soon = schedule.fetch_current(st, NOW + 1800)
            later = schedule.fetch_current(st, NOW + 3700)
        self.assertFalse(any(s.get("usual") for s in first + soon))
        self.assertEqual(asked.count("2026-12-13"), 2)                 # not asked again within the hour
        self.assertTrue(any(s.get("usual") for s in later))

    def test_a_day_that_is_over_is_read_once(self):
        asked = []

        def page(url, wait):
            asked.append(url.rsplit("/", 1)[1])
            return self.TODAY if url.endswith("the-current") else self.LAST_SUNDAY if url.endswith("12-13") else "<html></html>"

        st = station("current", "America/Chicago")
        with mock.patch.dict(schedule._CURRENT_PAST, clear=True), mock.patch.object(schedule.nowplaying, "http_get", side_effect=page):
            shows = schedule.tidy(schedule.fetch_current(st, NOW))
            schedule.fetch_current(st, NOW + 1800)
        self.assertEqual(asked, ["the-current", "2026-12-13", "2026-12-14", "2026-12-15", "the-current"])
        self.assertEqual([(s["title"], s.get("host"), bool(s.get("usual"))) for s in shows if s["end"] > NOW],
                         [("The Current Music", "Bill DeVille", False), ("The Current Music", "Gannon", True),
                          ("The Local Show", "Diane", True), ("The Current Music", "Barb Abney", True)])

    def test_nothing_real_means_nothing_at_all(self):
        # If today's page cannot be read, last week's alone would be a guess passed off as a schedule.
        with mock.patch.dict(schedule._CURRENT_PAST, clear=True), \
                mock.patch.object(schedule.nowplaying, "http_get", return_value="<html></html>"):
            self.assertEqual(schedule.fetch_current(station("current", "America/Chicago"), NOW), [])

    def test_last_week_failing_keeps_today(self):
        def page(url, wait):
            if url.endswith("the-current"):
                return self.TODAY
            raise OSError("down")

        with mock.patch.dict(schedule._CURRENT_PAST, clear=True), mock.patch.object(schedule.nowplaying, "http_get", side_effect=page):
            shows = schedule.fetch_current(station("current", "America/Chicago"), NOW)
        self.assertEqual(len(shows), 3)


# Cut down from what each station's own page held on 23 Dec 2026.
def wfmu_cell(rowspan: int, *shows: str) -> str:
    return f'<td rowspan="{rowspan}" colspan="1" align="center" class="program">' + '<div></div>'.join(shows) + "</td>"


def wfmu_show(title: str, host: str = "", said: str = "", hours: str = "") -> str:
    with_ = f"<br>with\n{host}\n" if host else ""
    return (f'<span class="show-title">\n<a href="/playlists/XX" class="show-title-link" title="{said}">{title}</a>\n</span>\n'
            f'{hours}\n<span class="djs">\n{with_}</span>\n<br>\n<span class="program_time">\nx\n</span>')


def wfmu_page(days=("MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"), rows: int = 48) -> str:
    """WFMU's table: from 6 AM, one show a day until 3 PM, a shared cell until 6 PM, then one show
    until 9 PM, one until 3 AM and one until 6 AM."""
    head = "<TR>\n<TH class=\"day\">&nbsp;</TH>\n" + "".join(f'<th class="day">{d}</th>\n' for d in days) + "</tr>\n"
    cells = {0: [wfmu_cell(18, wfmu_show("Wake", "Clay Pigeon",
                                         "A morning show &amp; more.\nClick here to subscribe.")) for _ in range(7)],
             18: [wfmu_cell(6, wfmu_show("Jim Price", hours="(3 - 3:01)"), wfmu_show("Scott Williams", hours="(3:01 - 6)"))
                  for _ in range(7)],
             24: [wfmu_cell(6, wfmu_show("Three Chord Monte", "Joe")) for _ in range(7)],
             30: [wfmu_cell(12, wfmu_show("Sydney")) for _ in range(7)],
             42: [wfmu_cell(6, wfmu_show("Tastefully Yours")) for _ in range(7)]}
    body = ""
    for row in range(rows):
        hour = '<td align="center" valign="top" class="hour">6am</td>\n' if row == 0 else ""
        body += f"<tr>\n{hour}{''.join(cells.get(row, []))}</tr>\n"
    foot = '<tr><TH class="hour">6am</TH>' + "".join(f'<th class="day">{d}</th>' for d in days) + "</tr>"
    return f'<html><TABLE border=1><CAPTION>Program Schedule</CAPTION>\n{head}{body}{foot}</TABLE></html>'


def kxlu_item(title: str, hours: str) -> str:
    return (f'<div class="day-item start-0-0"><div class="day-item-content" data-tooltip-content="#t">'
            f'<div class="day-item-frame"><span></span></div>\n<h3>{title}</h3>\n<span class="time">{hours}</span>\n</div>'
            f'<div class="day-item-tooltip"><h4>{title}</h4><span class="time">SUN: {hours}</span></div></div>')


def kxlu_page(days=("SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT")) -> str:
    columns = ""
    for day in days:
        items = (kxlu_item("In a Dream with &lt;br&gt;Mystic Pete", "12:00 AM - 2:00 AM")
                 + kxlu_item("Many Voices Replay", "12:28 AM - 12:28 AM")
                 + kxlu_item("Ned&#039;s Mystery Machine", "9:00 PM - 11:00 PM")
                 + kxlu_item(f"Stray Pop {day}", "11:00 PM - 12:00 AM"))
        columns += (f'<div class="swiper-slide"><div class="schedule-days-column">\n<div class="day-header">\n<h2>{day}</h2>\n'
                    f'</div><div class="day-items">{items}</div></div></div>')
    return f'<html><section class="schedule-grid">{columns}</section></html>'


def wmse_show(start: int, end: int, title: str, djs: str = "") -> dict:
    return {"start": start * 3600, "end": end * 3600, "title": title, "djs": djs, "genre": ""}


def wmse_data(tz: str = "America/Chicago") -> dict:
    """A week that is the same every day but for Sunday, listed first and in no order."""
    day = [wmse_show(21, 24, "Into Battle!!", "Jason and Edgar"), wmse_show(0, 3, "Mondo Radio"),
           wmse_show(6, 9, "Dark Entry", "Ann"), wmse_show(6, 9, "Chillosophy", "Bo")]
    return {"tz": tz, "days": [[wmse_show(6, 8, "Sunday Morning Jazz")]] + [day] * 6}


def wmse_page(data) -> str:
    return f'<html><script type="application/json" data-wmse-schedule>{json.dumps(data)}</script></html>'


def wnxp_event(title: str, first: str, last: str, linked: bool = True, href: str = "/x/") -> str:
    name = f'<a title="{title}" href="{href}" class="mptt-event-title">\n{title}\t</a>' if linked else title
    return (f'<li class="mptt-list-event" data-event-id="x"\n>\n{name}\t<p class="timeslot">\n'
            f'<time datetime="{first}" class="timeslot-start">a</time>\n<span class="timeslot-delimiter"> - </span>\n'
            f'<time datetime="{last}" class="timeslot-end">b</time>\n</p>\n</li>')


def wnxp_page(days=("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")) -> str:
    day = (wnxp_event("Music Mix", "00:00", "06:00", linked=False) + wnxp_event("Celia Gregory", "07:00", "11:00")
           + wnxp_event("Music Mix", "22:00", "00:00", linked=False) * 2)
    return "<html>" + "".join(f'<div class="mptt-column">\n<h3 class="mptt-column-title">{d}</h3>\n'
                              f'<ul class="mptt-events-list">{day}</ul></div>' for d in days) + "</html>"


class WfmuTests(unittest.TestCase):
    def test_the_table_becomes_a_week_from_six_in_the_morning(self):
        slots = schedule.parse_wfmu(wfmu_page())
        self.assertEqual(slots[0], {"day": 0, "start": 360, "end": 900, "title": "Wake", "host": "Clay Pigeon",
                                    "about": "A morning show & more."})
        self.assertEqual(len(slots), 42)

    def test_a_cell_two_shows_share_says_when_each_has_it(self):
        monday = [s for s in schedule.parse_wfmu(wfmu_page()) if s["day"] == 0]
        self.assertEqual([(s["start"], s["end"], s["title"]) for s in monday if s["title"] in ("Jim Price", "Scott Williams")],
                         [(900, 901, "Jim Price"), (901, 1080, "Scott Williams")])

    def test_a_shared_cell_that_says_no_hours_names_both(self):
        page = wfmu_page().replace("(3 - 3:01)", "").replace("(3:01 - 6)", "")
        self.assertIn((900, 1080, "Jim Price / Scott Williams"),
                      [(s["start"], s["end"], s["title"]) for s in schedule.parse_wfmu(page)])

    def test_the_hours_after_midnight_belong_to_the_next_day(self):
        slots = schedule.parse_wfmu(wfmu_page())
        self.assertIn((0, 1260, 1620, "Sydney"), [(s["day"], s["start"], s["end"], s["title"]) for s in slots])
        # Sunday night's last show is Monday morning's.
        self.assertIn((0, 180), [(s["day"], s["start"]) for s in slots if s["title"] == "Tastefully Yours"])

    def test_jersey_city_time(self):
        with mock.patch.object(schedule.nowplaying, "http_get", return_value=wfmu_page()):
            shows = schedule.fetch_wfmu(station("wfmu"), NOW)
        self.assertIn(("21 02:00", "21 08:00", "Sydney"), brief(shows))        # Sunday 9 PM to Monday 3 AM

    def test_a_page_that_has_changed_gives_nothing(self):
        for page in ("", "<html>A new site</html>", wfmu_page(days=("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN")),
                     wfmu_page(rows=47), wfmu_page().replace(">6am</td>", ">dawn</td>"),
                     wfmu_page().replace('rowspan="18"', 'rowspan="12"', 1)):
            self.assertEqual(schedule.parse_wfmu(page), [])


class PageWithNoWeekTests(unittest.TestCase):
    """#421: two stations' pages failed at once, and "no shows found" did not say what had come."""
    WEEKS = {"wwoz": schedule.fetch_wwoz, "wfmu": schedule.fetch_wfmu, "kxlu": schedule.fetch_kxlu,
             "wmse": schedule.fetch_wmse, "wnxp": schedule.fetch_wnxp}

    def test_the_error_says_what_came_instead(self):
        for page, said in (("<html><title>Just a\n moment...</title></html>", '(45 characters, titled "Just a moment...")'),
                           ("<title>KXLU \u2014 Home</title>", 'titled "KXLU - Home"'),      # the Status screen shows it
                           ("", "(0 characters, with no title)")):
            for guide, fetch in self.WEEKS.items():
                with self.subTest(guide=guide, page=page), \
                        mock.patch.object(schedule.nowplaying, "http_get", return_value=page), \
                        self.assertRaises(schedule.NoShows) as caught:
                    fetch(station(guide, "America/New_York"), NOW)
                self.assertIn(said, str(caught.exception))

    def test_a_browser_check_is_told_apart_from_a_new_layout(self):
        readers = {**self.WEEKS, "current": schedule.fetch_current, "wqxr": schedule.fetch_wqxr, "wfuv": schedule.fetch_wfuv}
        for title in ("One moment, please...", "Just a moment\u2026", "Checking your browser"):
            page = f"<html><title>{title}</title><p>Please wait</p></html>"
            for guide, fetch in readers.items():
                with self.subTest(guide=guide, title=title), \
                        mock.patch.object(schedule.nowplaying, "http_get", return_value=page), \
                        self.assertRaises(schedule.BotCheck):
                    fetch(station(guide, "America/New_York"), NOW)

    def test_a_new_layout_an_empty_page_and_an_error_are_still_failures(self):
        for page in ("<title>Radio Schedule</title>", "<title>One moment, please: our new schedule</title>", ""):
            for guide, fetch in self.WEEKS.items():
                with self.subTest(guide=guide, page=page), \
                        mock.patch.object(schedule.nowplaying, "http_get", return_value=page), \
                        self.assertRaises(schedule.NoShows) as caught:
                    fetch(station(guide, "America/New_York"), NOW)
                self.assertNotIsInstance(caught.exception, schedule.BotCheck)
        with mock.patch.object(schedule.nowplaying, "http_get", side_effect=OSError("403")), self.assertRaises(OSError):
            schedule.fetch_kxlu(station("kxlu", "America/Los_Angeles"), NOW)

    def test_a_running_guide_counts_a_browser_check_as_a_failed_read(self):
        st = station("kxlu", "America/Los_Angeles")
        guide = schedule.Guide([st], clock=lambda: NOW)
        with mock.patch.object(schedule.nowplaying, "http_get", return_value="<title>One moment, please...</title>"):
            self.assertFalse(guide.read(st))
        row = guide.health()[0]
        self.assertEqual(row["state"], "failing")
        self.assertTrue(schedule.is_bot_check(row["error"]))
        self.assertFalse(schedule.is_bot_check("NoShows: no schedule on the page that came"))


class KxluTests(unittest.TestCase):
    def test_seven_columns_from_sunday(self):
        slots = schedule.parse_kxlu(kxlu_page())
        self.assertEqual(slots[:3], [{"day": 6, "start": 0, "end": 120, "title": "In a Dream with Mystic Pete"},
                                     {"day": 6, "start": 1260, "end": 1380, "title": "Ned's Mystery Machine"},
                                     {"day": 6, "start": 1380, "end": 0, "title": "Stray Pop SUN"}])
        self.assertNotIn("Many Voices Replay", [s["title"] for s in slots])    # it ends as it starts

    def test_los_angeles_time_over_midnight(self):
        with mock.patch.object(schedule.nowplaying, "http_get", return_value=kxlu_page()):
            shows = schedule.fetch_kxlu(station("kxlu", "America/Los_Angeles"), NOW)
        self.assertIn(("21 07:00", "21 08:00", "Stray Pop SUN"), brief(shows))     # 11 PM to midnight on Sunday

    def test_a_page_that_has_changed_gives_nothing(self):
        for page in ("", "<html>A new site</html>", kxlu_page(days=("SUN", "MON")),
                     kxlu_page().replace("day-item-content", "show")):
            self.assertEqual(schedule.parse_kxlu(page), [])


class WmseTests(unittest.TestCase):
    def test_the_data_in_the_page_becomes_a_week_from_sunday(self):
        slots, zone = schedule.parse_wmse(wmse_page(wmse_data()))
        self.assertEqual(zone, "America/Chicago")
        self.assertEqual(slots[0], {"day": 6, "start": 360, "end": 480, "title": "Sunday Morning Jazz", "host": ""})
        self.assertIn({"day": 0, "start": 360, "end": 540, "title": "Dark Entry / Chillosophy", "host": "Ann, Bo"}, slots)

    def test_milwaukee_time_up_to_midnight(self):
        with mock.patch.object(schedule.nowplaying, "http_get", return_value=wmse_page(wmse_data())):
            shows = schedule.fetch_wmse(station("wmse", "America/New_York"), NOW)
        self.assertIn(("22 03:00", "22 06:00", "Into Battle!!"), brief(shows))     # Monday 9 PM to midnight

    def test_a_zone_nobody_knows_falls_back_to_the_station_s(self):
        with mock.patch.object(schedule.nowplaying, "http_get", return_value=wmse_page(wmse_data("Mars/Olympus_Mons"))):
            shows = schedule.fetch_wmse(station("wmse", "America/New_York"), NOW)
        self.assertIn(("22 02:00", "22 05:00", "Into Battle!!"), brief(shows))

    def test_a_page_that_has_changed_gives_nothing(self):
        for page in ("", "<html>A new site</html>", wmse_page({"days": []}), wmse_page([1]),
                     wmse_page(wmse_data()).replace("data-wmse-schedule", "data-week"),
                     '<script data-wmse-schedule>{"days":' + "[" * 100000 + "</script>"):
            self.assertEqual(schedule.parse_wmse(page), ([], ""))


class WnxpTests(unittest.TestCase):
    def test_the_lists_become_a_week(self):
        slots = schedule.parse_wnxp(wnxp_page())
        self.assertEqual(slots[:3], [{"day": 0, "start": 0, "end": 360, "title": "Music Mix"},
                                     {"day": 0, "start": 420, "end": 660, "title": "Celia Gregory"},
                                     {"day": 0, "start": 1320, "end": 0, "title": "Music Mix"}])

    def test_a_show_that_links_to_a_person_s_page_names_a_host_of_the_station(self):
        day = "".join(wnxp_event(title, "07:00", "11:00", href=href) for title, href in
                      (("Celia Gregory", "/people/celia-gregory/"), ("The Brunch", "/people/erica-schultz"),
                       ("Thematic Static", "/thematicstatic/")))
        page = "<html>" + "".join(f'<div class="mptt-column">\n<h3 class="mptt-column-title">{d}</h3>\n'
                                  f'<ul class="mptt-events-list">{day}</ul></div>'
                                  for d in ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")) + "</html>"
        self.assertEqual([slot.get("who") for slot in schedule.parse_wnxp(page)[:3]], ["Celia Gregory", "Erica Schultz", None])
        with mock.patch.object(schedule.nowplaying, "http_get", return_value=page):
            shows = schedule.fetch_wnxp(station("wnxp", "America/Chicago"), NOW)
        self.assertEqual(shows.hosts, ["Celia Gregory", "Erica Schultz"])
        self.assertFalse(any("host" in show or "who" in show for show in shows))     # no card names them by it

    def test_nashville_time_over_midnight_and_a_show_listed_twice(self):
        with mock.patch.object(schedule.nowplaying, "http_get", return_value=wnxp_page()):
            shows = schedule.tidy(schedule.fetch_wnxp(station("wnxp", "America/Chicago"), NOW), NOW)
        # Sunday 10 PM to Monday 6 AM is one show.
        self.assertIn(("21 04:00", "21 12:00", "Music Mix"), brief(shows))

    def test_a_page_that_has_changed_gives_nothing(self):
        for page in ("", "<html>A new site</html>", wnxp_page(days=("Monday",)),
                     wnxp_page().replace("mptt-list-event", "event")):
            self.assertEqual(schedule.parse_wnxp(page), [])


class SpinitronTests(unittest.TestCase):
    # Cut down from KALX's and WKCR's calendars on 23 Dec 2026, moved to the day the other samples use.
    ROWS = [
        {"id": 2, "title": "OVERNIGHTS", "text": "KALX Overnights", "className": "spin-cal-pl automated",
         "start": "2026-12-20T23:00:00-0800", "end": "2026-12-21T03:00:00-0800"},
        {"id": 1, "title": "Take Five", "text": "eggonstilts",
         "start": "2026-12-20T12:00:00-0800", "end": "2026-12-20T13:00:00-0800"},
        {"id": 3, "title": "Dealer&#039;s Choice ", "text": "kalx",
         "start": "2026-12-21T17:00:00-0800", "end": "2026-12-21T18:00:00-0800"},
    ]

    def setUp(self):
        for memory in (guest._asked, guest._refused):
            patcher = mock.patch.dict(memory, {}, clear=True)
            patcher.start()
            self.addCleanup(patcher.stop)

    def kalx(self, call: str = "KALX"):
        st = station("spinitron", "America/Los_Angeles", name="Berkeley college radio")
        st.traits["spinitron"] = call
        return st

    def test_the_calendar_in_the_station_s_time_and_over_midnight(self):
        shows = schedule.tidy(schedule.parse_spinitron(self.ROWS, "KALX"), NOW)
        self.assertEqual(brief(shows), [("20 20:00", "20 21:00", "Take Five"), ("21 07:00", "21 11:00", "OVERNIGHTS"),
                                        ("22 01:00", "22 02:00", "Dealer's Choice")])
        self.assertEqual([s.get("host") for s in shows], ["eggonstilts", "KALX Overnights", None])

    def test_a_date_is_no_name_for_a_show(self):
        row = {**self.ROWS[0], "title": "KXLU 12/24/26, 5:00 AM"}
        for host, titles in (("KXLU Archives", ["KXLU Archives"]), ("KXLU", []), ("", [])):
            shows = schedule.parse_spinitron([{**row, "text": host}], "KXLU")
            self.assertEqual([schedule.label(s) for s in shows], titles)

    def test_the_call_sign_and_the_station_s_clock_go_into_the_address(self):
        with mock.patch.object(schedule.nowplaying, "http_json", return_value=self.ROWS) as asked:
            self.assertEqual(len(schedule.fetch_spinitron(self.kalx(), NOW)), 3)
        self.assertEqual(asked.call_args[0][0], "https://spinitron.com/KALX/calendar-feed"
                                                "?start=2026-12-20T10:00:00&end=2026-12-22T18:00:00")

    def test_a_station_with_no_call_sign_asks_nothing(self):
        with mock.patch.object(schedule.nowplaying, "http_json") as asked:
            self.assertEqual(schedule.fetch_spinitron(station("spinitron", name="KALX 90.7"), NOW), [])
        asked.assert_not_called()

    def test_a_station_using_this_guide_has_to_state_its_call_sign(self):
        self.assertTrue(traits.problems({"guide": "spinitron"}))
        self.assertEqual(traits.problems({"guide": "spinitron", "spinitron": "KALX"}), [])
        for st in STATIONS:
            if st.trait("guide") == "spinitron":
                self.assertTrue(st.trait("spinitron"), st.name)

    def test_it_waits_its_turn_with_the_song_readers(self):
        with mock.patch.object(schedule.nowplaying, "http_json", return_value=[]), mock.patch.object(guest.time, "sleep") as waited:
            with guest.visit("spinitron.com"):          # a song reader, just before
                pass
            schedule.fetch_spinitron(self.kalx("WKCR"), NOW)
        self.assertGreater(waited.call_args[0][0], 9)

    def test_after_a_refusal_nothing_is_asked(self):
        refusal = urllib.error.HTTPError("https://spinitron.com", 429, "Too Many Requests", {}, io.BytesIO())
        with mock.patch.object(schedule.nowplaying, "http_json", side_effect=refusal) as asked, \
                contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaises(urllib.error.HTTPError):
                schedule.fetch_spinitron(self.kalx(), NOW)
            with self.assertRaises(guest.Refused):
                schedule.fetch_spinitron(self.kalx(), NOW)
        self.assertEqual(asked.call_count, 1)

    def test_another_fault_is_tried_again(self):
        with mock.patch.object(schedule.nowplaying, "http_json", side_effect=OSError("down")) as asked, \
                mock.patch.object(schedule.time, "sleep"):
            for _ in range(2):
                with self.assertRaises(OSError):
                    schedule.fetch_spinitron(self.kalx(), NOW)
        self.assertEqual(asked.call_count, 2)

    def test_an_answer_that_has_changed_gives_nothing(self):
        for answer in (None, {}, {"events": self.ROWS}, "<html>", [{"name": "A show", "from": "noon"}]):
            self.assertEqual(schedule.parse_spinitron(answer, "KALX"), [])


class WxycTests(unittest.TestCase):
    # Cut down from WXYC's playlist feed on 23 Dec 2026, moved to the day the other samples use.
    FEED = {"on_air": {"dj_name": "DJ Moo", "show_id": 3},
            "shows": [{"id": 1, "show_name": None, "dj_name": "bill b", "specialty": None,
                       "start_time": "2026-12-20T01:58:50.819Z", "end_time": "2026-12-20T05:00:55.884Z"},
                      {"id": 2, "show_name": "Orange County Special", "dj_name": "Gayle", "specialty": None,
                       "start_time": "2026-12-20T17:00:00.000Z", "end_time": "2026-12-20T19:00:00.000Z"},
                      {"id": 3, "show_name": None, "dj_name": "DJ Moo", "specialty": None,
                       "start_time": "2026-12-20T19:01:00.000Z", "end_time": None}]}

    def test_the_show_on_air_is_open(self):
        shows = schedule.tidy(schedule.parse_wxyc(self.FEED), NOW)
        self.assertEqual([(s["title"], s["host"]) for s in shows],
                         [("Freeform", "bill b"), ("Orange County Special", "Gayle"), ("Freeform", "DJ Moo")])
        self.assertEqual((shows[-1]["end"], shows[-1]["open"]), (NOW + HOUR, True))
        self.assertEqual(brief(shows)[0], ("20 01:58", "20 05:00", "Freeform"))       # over midnight in Chapel Hill

    def test_a_show_nobody_ended_is_not_on_air_unless_the_station_says_so(self):
        quiet = dict(self.FEED, on_air=None)
        self.assertEqual([s["host"] for s in schedule.parse_wxyc(quiet)], ["bill b", "Gayle"])

    def test_the_guide_has_the_show_on_air(self):
        with mock.patch.object(schedule.nowplaying, "http_json", return_value=self.FEED), \
                mock.patch.dict(guest._asked, {}, clear=True), mock.patch.dict(guest._refused, {}, clear=True):
            guide = schedule.Guide([station("wxyc")], clock=lambda: NOW)
            guide.refresh()
        self.assertEqual(guide.on_now(guide.stations[0])["host"], "DJ Moo")

    def read(self, answer, when):
        """One read of the guide at `when`, with `answer` as the feed: (did well, health, shows)."""
        with mock.patch.object(schedule.nowplaying, "http_json", **answer), \
                mock.patch.dict(guest._asked, {}, clear=True), mock.patch.dict(guest._refused, {}, clear=True), \
                mock.patch.object(schedule.time, "sleep"):
            guide = schedule.Guide([station("wxyc")], clock=lambda: when)
            did_well = guide.read(guide.stations[0])
        return did_well, guide.health()[0], guide.shows(guide.stations[0])

    def test_when_every_show_read_is_over_nobody_is_on_air_and_that_is_an_answer(self):
        quiet = dict(self.FEED, on_air=None, shows=self.FEED["shows"][:2])
        did_well, health, shows = self.read({"return_value": quiet}, NOW + 24 * HOUR)
        self.assertEqual((did_well, health["state"], health["error"], health["good"], shows),
                         (True, "ok", "", NOW + 24 * HOUR, []))

    def test_a_feed_that_fails_or_has_no_readable_show_is_still_a_failure(self):
        for answer in ({"side_effect": OSError("down")}, {"return_value": {"entries": []}},
                       {"return_value": {"shows": [{"start": "noon"}]}}):
            did_well, health, _ = self.read(answer, NOW)
            self.assertEqual((did_well, health["state"]), (False, "failing"), answer)

    def test_shows_that_are_all_far_ahead_are_not_taken_for_nobody_on_air(self):
        did_well, health, _ = self.read({"return_value": dict(self.FEED, on_air=None)}, NOW - 30 * 24 * HOUR)
        self.assertEqual((did_well, health["error"]), (False, "no shows found"))

    def test_an_answer_that_has_changed_gives_nothing(self):
        for answer in (None, [], {}, {"entries": []}, {"shows": [{"start": "noon"}]}):
            self.assertEqual(schedule.parse_wxyc(answer), [])


class DamagedAnswerTests(unittest.TestCase):
    """Whatever a station's site sends, a parser gives back what it can and never raises. Each
    sample is damaged thousands of ways: every piece of a JSON answer swapped for something of
    the wrong kind or taken out, and every page cut short and scribbled on."""

    JUNK = (None, "", "x", 0, -1, 99, 1e99, [], {}, [None], {"a": 1}, "25:99", "9999", True,
            "2026-13-45T99:99:99Z", ["x", None, 3])
    SCRIBBLES = ("99", ":", "<td", "</tr>", "PM", "25:61", '"', "{", "}", "null", "-", "T", "Z",
                 'rowspan="0"', 'rowspan="999"', 'rowspan="x"')

    def damaged_answers(self, answer):
        yield from self.JUNK
        places = []

        def walk(thing, place):
            if place:
                places.append(place)
            for key in (thing if isinstance(thing, dict) else range(len(thing)) if isinstance(thing, list) else ()):
                walk(thing[key], place + [key])

        walk(answer, [])
        for place in places:
            for junk in self.JUNK + (KeyError,):            # KeyError stands for "taken out"
                copy = json.loads(json.dumps(answer))
                inside = copy
                for key in place[:-1]:
                    inside = inside[key]
                if junk is not KeyError:
                    inside[place[-1]] = junk
                elif isinstance(inside, dict):
                    del inside[place[-1]]
                yield copy

    def damaged_pages(self, page, scribbled=250):
        chance = random.Random(len(page))                   # the same damage every run
        yield from (page[:cut] for cut in range(0, len(page), max(1, len(page) // 120)))
        for _ in range(scribbled):
            letters = list(page)
            for _ in range(chance.randint(1, 6)):
                spot, kind = chance.randrange(len(letters)), chance.random()
                if kind < 0.3:
                    letters[spot] = chance.choice("0123456789:<>\"'/ apmAPM-")
                elif kind < 0.6:
                    del letters[spot:spot + chance.randint(1, 40)]
                else:
                    letters.insert(spot, chance.choice(self.SCRIBBLES))
                if not letters:
                    break
            yield "".join(letters)

    def survives(self, parse, damaged, zone="America/New_York"):
        tried = 0
        for sample in damaged:
            tried += 1
            try:
                found = parse(sample)
                found = found[0] if isinstance(found, tuple) else found
                if found and "day" in found[0]:             # a weekly pattern: lay it out too
                    found = schedule.weekly(found, zone, NOW - 24 * HOUR, NOW + 72 * HOUR)
                for show in schedule.tidy(found, NOW):
                    self.assertTrue(show["title"] and isinstance(show["title"], str) and show["end"] > show["start"])
            except Exception as wrong:
                self.fail(f"{type(wrong).__name__}: {wrong} on {sample!r:.300}")
        self.assertGreater(tried, 100)

    def test_json_answers(self):
        self.survives(lambda d: schedule.parse_composer_day(d, "America/Chicago"), self.damaged_answers(NprTests.COMPOSER))
        self.survives(schedule.parse_cadence_day, self.damaged_answers(NprTests.CADENCE))
        self.survives(schedule.parse_kexp_slots, self.damaged_answers(WeeklySourceTests.KEXP))
        self.survives(schedule.parse_wxpn_programs, self.damaged_answers(WeeklySourceTests.WXPN))
        self.survives(schedule.parse_wncu, self.damaged_answers(WeeklySourceTests.WNCU))

        self.survives(lambda d: schedule.parse_spinitron(d, "KALX"), self.damaged_answers(SpinitronTests.ROWS))
        self.survives(schedule.parse_wxyc, self.damaged_answers(WxycTests.FEED))

    def test_web_pages(self):
        day = date(2026, 12, 20)
        self.survives(schedule.parse_wwoz, self.damaged_pages(wwoz_page(rows=8), scribbled=400))
        self.survives(schedule.parse_wwoz, self.damaged_pages(wwoz_page(), scribbled=60))
        self.survives(lambda p: schedule.parse_wqxr_day(p, day, "America/New_York"), self.damaged_pages(ScrapedDayTests.WQXR))
        self.survives(lambda p: schedule.parse_wfuv(p, NOW, "America/New_York"), self.damaged_pages(ScrapedDayTests.WFUV))
        self.survives(schedule.parse_current_schedule, self.damaged_pages(CurrentTests.TODAY))
        self.survives(schedule.parse_current_schedule, self.damaged_pages(CurrentTests.LAST_SUNDAY))

    def test_the_new_stations_pages(self):
        self.survives(schedule.parse_wfmu, self.damaged_pages(wfmu_page(), scribbled=150))
        self.survives(schedule.parse_kxlu, self.damaged_pages(kxlu_page()))
        self.survives(schedule.parse_wmse, self.damaged_pages(wmse_page(wmse_data())), "America/Chicago")
        self.survives(lambda d: schedule.parse_wmse(wmse_page(d)), self.damaged_answers(wmse_data()), "America/Chicago")
        self.survives(schedule.parse_wnxp, self.damaged_pages(wnxp_page()))

    def test_wncu_naming_a_zone_nobody_knows_falls_back_to_the_station_s(self):
        answer = dict(WeeklySourceTests.WNCU, tz="Mars/Olympus_Mons")
        with mock.patch.object(schedule.nowplaying, "http_json", return_value=answer):
            shows = schedule.fetch_wncu(station("wncu"), NOW)
        self.assertTrue(shows)


class OneProgrammeTests(unittest.TestCase):
    def test_one_block_for_the_whole_stretch(self):
        shows = schedule.fetch_one_programme(station("one_programme", name="KCRW Eclectic24"), NOW + 600)
        self.assertEqual(len(shows), 1)
        self.assertEqual((shows[0]["title"], shows[0]["always"]), ("KCRW Eclectic24", True))
        self.assertLessEqual(shows[0]["start"], NOW + 600 - schedule.BACK)
        self.assertEqual(shows[0]["end"], NOW + 600 + schedule.AHEAD + schedule.GUIDE_SLOW_SECONDS)


class GuideTests(unittest.TestCase):
    """The store, with stand-in readers so nothing touches the network."""

    def setUp(self):
        self.now = NOW
        self.answers = {}            # station slot -> shows, or an exception to raise
        self.asked = []

        def fetch(st, now):
            self.asked.append(st.slot)
            answer = self.answers.get(st.slot, [])
            if isinstance(answer, Exception):
                raise answer
            return answer

        readers = {"quick": schedule.Reader(fetch, "A stand-in"),
                   "slow": schedule.Reader(fetch, "A weekly stand-in", scraped=True, every=schedule.GUIDE_SLOW_SECONDS)}
        patcher = mock.patch.dict(schedule.GUIDES, readers)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.a, self.b, self.none = station("quick", slot=1, name="A"), station("slow", slot=2, name="B"), station("", slot=3, name="C")
        self.guide = schedule.Guide([self.a, self.b, self.none], clock=lambda: self.now)

    def shows(self, *spans):
        return [{"start": NOW + start * HOUR, "end": None if end is None else NOW + end * HOUR, "title": title}
                for start, end, title in spans]

    def test_a_read_that_is_given_up_on_counts_as_a_failed_one(self):
        self.answers[1] = self.shows((-1, 1, "Morning"))
        self.guide.read(self.a)
        self.now += schedule.GUIDE_SECONDS
        self.assertEqual(self.guide.due(), [self.a, self.b])
        self.guide.give_up(self.a, "no answer in time")
        held = self.guide.held(self.a)
        self.assertEqual((held["error"], held["good"], held["shows"]),
                         ("no answer in time", NOW, self.shows((-1, 1, "Morning"))))
        self.assertEqual(self.guide.due(), [self.b])
        self.now += schedule.RETRY_SECONDS
        self.assertEqual(self.guide.due(), [self.a, self.b])
        self.assertEqual(self.guide.due(everything=True), [self.a, self.b])        # "C" has no schedule
        self.now -= 30
        self.assertEqual((self.guide.due(), self.guide.due(early=60)), ([self.b], [self.a, self.b]))

    def test_nothing_is_asked_until_told_to(self):
        self.assertEqual(self.asked, [])
        self.assertFalse(self.guide.ready)
        self.assertEqual([row["state"] for row in self.guide.health()], ["waiting", "waiting", "none"])
        self.assertIsNone(self.guide.on_now(self.a))

    def test_a_round_reads_every_station_that_has_a_schedule(self):
        self.answers = {1: self.shows((-1, 1, "Now"), (1, 2, "Next")), 2: self.shows((0, 5, "Long"))}
        self.guide.refresh()
        self.assertEqual(sorted(self.asked), [1, 2])
        self.assertTrue(self.guide.ready)
        self.assertEqual([row["state"] for row in self.guide.health()], ["ok", "ok", "none"])
        self.assertEqual([row["shows"] for row in self.guide.health()], [2, 1, 0])
        self.assertEqual([row["scraped"] for row in self.guide.health()], [False, True, False])

    def test_now_and_next_come_from_one_look(self):
        self.answers = {1: self.shows((-1, 1, "Now"), (1, 2, "Next"), (2, 3, "Later"))}
        self.guide.refresh()
        with mock.patch.object(self.guide, "shows", wraps=self.guide.shows) as looked:
            on, coming = self.guide.now_and_next(self.a)
        self.assertEqual((on["title"], coming["title"], looked.call_count), ("Now", "Next", 1))
        self.assertEqual(self.guide.now_and_next(self.none), (None, None))

    def test_on_now_and_up_next(self):
        self.answers = {1: self.shows((-1, 1, "Now"), (1, 2, "Next"), (2, 3, "Later"))}
        self.guide.refresh()
        self.assertEqual(self.guide.on_now(self.a)["title"], "Now")
        self.assertEqual(self.guide.up_next(self.a)["title"], "Next")
        self.assertEqual(self.guide.on_now(self.a, NOW + HOUR)["title"], "Next")        # a show starts on its minute
        self.assertEqual(self.guide.up_next(self.a, NOW + HOUR)["title"], "Later")
        self.assertIsNone(self.guide.up_next(self.a, NOW + 2 * HOUR))                   # nothing after the last
        self.assertIsNone(self.guide.on_now(self.a, NOW + 3 * HOUR))                    # and it ends on its minute

    def test_nothing_is_called_next_across_hours_nobody_listed(self):
        # WNCU lists nothing from midnight to 3 AM on a Monday. The show at 3 is not "next" at 11 PM.
        self.answers = {1: self.shows((-1, 1, "Jazz After Hours"), (4, 8, "Jazz Network Overnight"))}
        self.guide.refresh()
        self.assertIsNone(self.guide.up_next(self.a))
        self.assertEqual(self.guide.up_next(self.a, NOW + 2 * HOUR)["title"], "Jazz Network Overnight")   # with nothing on, it is what comes

    def test_a_failed_read_keeps_the_last_good_schedule(self):
        self.answers = {1: self.shows((-1, 1, "Now"), (1, 2, "Next"))}
        self.guide.refresh()
        self.now += schedule.GUIDE_SECONDS
        self.answers = {1: OSError("the site is down")}
        self.guide.refresh()
        row = self.guide.health()[0]
        self.assertEqual((row["state"], row["shows"], row["good"]), ("failing", 2, NOW))
        self.assertIn("the site is down", row["error"])
        self.assertEqual(self.guide.on_now(self.a)["title"], "Now")

    def test_one_round_survives_a_time_out_and_a_reader_gone_wrong(self):
        # Whatever a reader does, the round ends, the other stations are read, and nothing
        # reaches the thread that keeps the guide fresh.
        self.answers = {1: socket.timeout("timed out"), 2: [{"title": "No times at all"}, "not a show", None]}
        self.guide.refresh(everything=True)
        self.assertEqual([row["state"] for row in self.guide.health()], ["failing", "failing", "none"])
        self.assertIn("timed out", self.guide.health()[0]["error"])
        self.assertTrue(self.guide.health()[1]["error"])
        self.assertTrue(self.guide.ready)
        self.answers = {1: self.shows((-1, 1, "Now")), 2: RecursionError("a pattern ran away")}
        self.guide.refresh(everything=True)
        self.assertEqual([row["state"] for row in self.guide.health()], ["ok", "failing", "none"])

    def test_every_request_a_reader_makes_has_a_time_limit(self):
        # A request with no limit could hold one of the guide's four readers for ever.
        from onair import stations
        asked = []

        def refuse(request, timeout=None, **more):
            asked.append((request.full_url, timeout))
            raise OSError("no network in tests")

        with mock.patch.object(schedule.nowplaying.urllib.request, "urlopen", refuse), \
                mock.patch.dict(schedule._WFUV_STARTS, clear=True), mock.patch.dict(schedule._CURRENT_PAST, clear=True):
            for st in stations.STATIONS:
                reader = schedule.Guide.reader(st)
                try:
                    reader.fetch(st, NOW)
                except OSError:
                    pass
        self.assertGreaterEqual(len({address.split("/")[2] for address, _ in asked}), 8)     # every source that is asked
        for address, limit in asked:
            self.assertTrue(limit and 0 < limit <= 30, address)

    def test_a_page_that_gives_no_shows_counts_as_a_failure(self):
        self.answers = {1: self.shows((-1, 1, "Now"))}
        self.guide.refresh()
        self.now += schedule.GUIDE_SECONDS
        self.answers = {1: []}
        self.assertFalse(self.guide.read(self.a))
        row = self.guide.health()[0]
        self.assertEqual((row["state"], row["error"], row["shows"]), ("failing", "no shows found", 1))

    def test_each_reader_is_read_again_on_its_own_interval_and_sooner_after_a_failure(self):
        self.answers = {1: self.shows((0, 99, "A")), 2: OSError("down")}
        self.guide.refresh()
        self.asked.clear()
        self.now += schedule.RETRY_SECONDS - 1
        self.guide.refresh()
        self.assertEqual(self.asked, [])
        self.now += 1
        self.guide.refresh()
        self.assertEqual(self.asked, [2])                   # the one that failed, already
        self.answers[2] = self.shows((0, 99, "B"))
        self.now += schedule.GUIDE_SECONDS
        self.asked.clear()
        self.guide.refresh()
        self.assertEqual(sorted(self.asked), [1, 2])        # the quick one is due; the slow one failed last time
        self.now += schedule.GUIDE_SECONDS
        self.asked.clear()
        self.guide.refresh()
        self.assertEqual(self.asked, [1])                   # the slow one read well, so it waits its six hours

    def test_everything_reads_them_all_whatever_is_due(self):
        self.answers = {1: self.shows((0, 1, "A")), 2: self.shows((0, 1, "B"))}
        self.guide.refresh()
        self.asked.clear()
        self.guide.refresh(everything=True)
        self.assertEqual(sorted(self.asked), [1, 2])

    def test_shows_outside_the_stretch_are_dropped_and_the_rest_tidied(self):
        self.answers = {1: self.shows((-9, -2, "Long over"), (-2, 1, "On"), (1, None, "Open"), (60, 61, "Too far ahead"))}
        self.guide.refresh()
        self.assertEqual([(s["title"], s.get("open", False)) for s in self.guide.shows(self.a)], [("On", False), ("Open", False)])

    def test_the_grid_gets_a_row_per_station(self):
        self.answers = {1: self.shows((-1, 1, "Now"), (1, 2, "Next"), (30, 31, "Tomorrow"))}
        self.guide.refresh()
        rows = self.guide.window(NOW, NOW + 3 * HOUR)
        self.assertEqual([(row["slot"], row["name"], row["state"]) for row in rows], [(1, "A", "ok"), (2, "B", "failing"), (3, "C", "none")])
        self.assertEqual([s["title"] for s in rows[0]["shows"]], ["Now", "Next"])
        self.assertEqual(rows[1]["shows"], [])

    def test_what_it_hands_out_cannot_change_what_it_holds(self):
        self.answers = {1: self.shows((-1, 1, "Now"))}
        self.guide.refresh()
        self.guide.on_now(self.a)["title"] = "Scribbled on"
        self.assertEqual(self.guide.on_now(self.a)["title"], "Now")



class AboutTests(unittest.TestCase):
    """`about`: a station's own few words about a programme, shown in the guide."""

    KEXP_SLOTS = {"results": [
        {"program_name": "The Roadhouse", "program_tags": "Blues,Country,Roots", "weekday": 7,
         "start_time": "09:00:00", "end_time": "12:00:00"},
        {"program_name": "Drive Time", "program_tags": "Rock,Eclectic", "weekday": 7,
         "start_time": "12:00:00", "end_time": "15:00:00"},
        {"program_name": "Pacific Notions", "program_tags": "KEXP", "weekday": 7,
         "start_time": "15:00:00", "end_time": "18:00:00"},
    ]}
    KEXP_PROGRAMS = {"results": [
        {"name": "The Roadhouse", "tags": "Blues,Country,Roots",
         "description": "A roots programme.<br /><br />\r\nThe blues &amp; more."},
        {"name": "Drive Time", "tags": "Rock,Eclectic", "description": ""},
        {"name": "Pacific Notions", "tags": "KEXP", "description": "KEXP"},
    ]}
    WNCU_SHOWS = [
        {"title": {"rendered": "Wink Moody&#8217;s Party"}, "content": {"rendered": "<p>Newest.</p>\n"}},
        {"title": {"rendered": "Wink Moody\u2019s Party"}, "content": {"rendered": "<p>Older.</p>"}},
        {"title": {"rendered": "Blank"}, "content": {"rendered": "<p>&nbsp;</p>"}},
    ]

    def test_markup_entities_comments_and_scripts_go(self):
        said = schedule.about_text('<p>Music &amp; <em>news</em>.</p>\n<!--<p>old</p>--><script>alert(1)</script>'
                                   '<div>More&nbsp;\u2014 daily</div><!-- never closed')
        self.assertEqual(said, "Music & news . More \u2013 daily")

    def test_what_is_not_words_is_nothing(self):
        for given in (None, False, 0, [], {}, "", "  ", "<p>&nbsp;</p>", "\u2014", "<!-- x -->"):
            self.assertEqual(schedule.about_text(given), "", repr(given))

    def test_it_is_cut_at_a_sentence_or_else_a_word(self):
        sentences = "A first sentence that goes on for a while and then stops. " * 6
        cut = schedule.about_text(sentences)
        self.assertLessEqual(len(cut), schedule.ABOUT_MAX)
        self.assertTrue(cut.endswith("stops."), cut)
        words = schedule.about_text("lovely records " * 40)
        self.assertLessEqual(len(words), schedule.ABOUT_MAX)
        self.assertRegex(words, r"(lovely|records)\u2026$")
        self.assertLessEqual(len(schedule.about_text("a" * 500)), schedule.ABOUT_MAX)
        self.assertEqual(schedule.ABOUT_MAX, 300)       # the hosted site's sizes are worked out from it

    def test_composer_and_cadence_keep_what_the_station_filled_in(self):
        composer = {"onToday": [
            {"date": "2026-12-20", "start_time": "10:00", "end_time": "11:00",
             "program": {"name": "With", "program_desc": "<p>Deep cuts.</p>"}},
            {"date": "2026-12-20", "start_time": "11:00", "end_time": "12:00",
             "program": {"name": "Without", "program_desc": ""}}]}
        shows = schedule.parse_composer_day(composer, "America/Chicago")
        self.assertEqual([s.get("about") for s in shows], ["Deep cuts.", None])
        times = {"start": {"utc": "2026-12-20T19:00:00Z"}, "end": {"utc": "2026-12-20T22:00:00Z"}}
        cadence = {"episodes": [{"episode": {"programName": "With", **times}, "programDescription": "Stay up late."},
                                {"episode": {"programName": "Without", **times}}]}
        self.assertEqual([s.get("about") for s in schedule.parse_cadence_day(cadence)], ["Stay up late.", None])

    def test_wxpn_gives_its_short_line_and_else_its_description(self):
        day = {"schedule": [{"day_of_the_week": ["Sunday"], "start": "10:00:00", "end": "12:00:00"}]}
        rows = [{"title": {"rendered": "Both"}, "acf": {**day, "header_paragraph": "Short.", "description": "<p>Long.</p>"}},
                {"title": {"rendered": "One"}, "acf": {**day, "header_paragraph": "", "description": "<p>Long.</p>"}},
                {"title": {"rendered": "None"}, "acf": {**day, "header_paragraph": False}}]
        self.assertEqual([s.get("about") for s in schedule.parse_wxpn_programs(rows)], ["Short.", "Long.", None])

    def test_wqxr_reads_the_teaser_without_what_is_commented_out(self):
        page = ('<div class="event"><div class="time">10:00 AM</div><div class="program">Exploring Music</div>'
                '<div class="tease"><div class="no-object"><p>Topics in classical music.</p>\n'
                '<!--<p><a href="x">Playlist</a></p>--></div></div></div>')
        shows = schedule.parse_wqxr_day(page, date(2026, 12, 20), "America/New_York")
        self.assertEqual(shows[0]["about"], "Topics in classical music.")

    def test_kexp_describes_a_programme_and_else_tags_it(self):
        notes = schedule.parse_kexp_programs(self.KEXP_PROGRAMS)
        self.assertEqual(notes, {"the roadhouse": "A roots programme. The blues & more.",
                                 "drive time": "Rock \u00b7 Eclectic"})

    def fetch(self, reader, st, answers, now=NOW):
        """Read a schedule with `answers`, by a word in the address: what was asked for."""
        asked = []

        def answer(url, wait):
            asked.append(url)
            found = next(value for word, value in answers.items() if word in url)
            if isinstance(found, Exception):
                raise found
            return found

        with mock.patch.object(schedule.nowplaying, "http_json", side_effect=answer):
            shows = reader(st, now)
        return shows, asked

    def test_the_second_list_is_asked_for_once_a_day(self):
        kexp = station("kexp", "America/Los_Angeles")
        answers = {"timeslots": self.KEXP_SLOTS, "programs": self.KEXP_PROGRAMS}
        now = utc("2026-12-20 17:00")
        with mock.patch.dict(schedule._ABOUT, clear=True):
            shows, asked = self.fetch(schedule.fetch_kexp, kexp, answers, now)
            self.assertEqual(len(asked), 2)
            about = {s["title"]: s.get("about") for s in shows}
            self.assertEqual(about, {"The Roadhouse": "A roots programme. The blues & more.",
                                     "Drive Time": "Rock \u00b7 Eclectic", "Pacific Notions": None})
            self.assertEqual(len(self.fetch(schedule.fetch_kexp, kexp, answers, now + 6 * HOUR)[1]), 1)
            self.assertEqual(len(self.fetch(schedule.fetch_kexp, kexp, answers, now + 24 * HOUR)[1]), 2)

    def test_a_second_list_that_fails_costs_no_show_and_is_left_for_the_day(self):
        kexp = station("kexp", "America/Los_Angeles")
        answers = {"timeslots": self.KEXP_SLOTS, "programs": OSError("down")}
        now = utc("2026-12-20 17:00")
        with mock.patch.dict(schedule._ABOUT, clear=True):
            shows, asked = self.fetch(schedule.fetch_kexp, kexp, answers, now)
            self.assertEqual((len(shows) > 0, len(asked)), (True, 2))
            self.assertEqual(shows[0]["about"], "Blues \u00b7 Country \u00b7 Roots")      # the slot's own tags
            self.assertEqual(len(self.fetch(schedule.fetch_kexp, kexp, answers, now + HOUR)[1]), 1)

    def test_a_reader_started_afresh_takes_today_s_descriptions_from_the_schedule_it_held(self):
        kexp = station("kexp", "America/Los_Angeles")
        answers = {"timeslots": self.KEXP_SLOTS, "programs": self.KEXP_PROGRAMS}
        now = utc("2026-12-20 17:00")
        held = {"shows": [{"start": now, "end": now + HOUR, "title": "Drive Time", "about": "Kept from before."}],
                "tried": now, "good": now, "error": ""}
        with mock.patch.dict(schedule._ABOUT, clear=True):
            schedule.Guide([kexp], clock=lambda: now).put_back(kexp, held)
            shows, asked = self.fetch(schedule.fetch_kexp, kexp, answers, now + HOUR)
            self.assertEqual(len(asked), 1)
            self.assertIn("Kept from before.", [s.get("about") for s in shows])
        with mock.patch.dict(schedule._ABOUT, clear=True):              # and yesterday's are asked for again
            schedule.Guide([kexp], clock=lambda: now).put_back(kexp, {**held, "good": now - 24 * HOUR})
            self.assertEqual(len(self.fetch(schedule.fetch_kexp, kexp, answers, now)[1]), 2)

    def test_wncu_describes_a_show_by_its_name(self):
        self.assertEqual(schedule.parse_wncu_shows(self.WNCU_SHOWS), {"wink moody\u2019s party": "Newest."})
        week = {"tz": "America/New_York", "shows": [
            {"title": "Wink Moody\u2019s Party", "slots": [{"day": 0, "start": "1400", "end": "1800"}]}]}
        with mock.patch.dict(schedule._ABOUT, clear=True):
            shows, asked = self.fetch(schedule.fetch_wncu, station("wncu"),
                                      {"schedule": week, "wp/v2/onair": self.WNCU_SHOWS})
        self.assertEqual((shows[0]["about"], len(asked)), ("Newest.", 2))

    def test_the_grid_is_told_and_the_cards_are_not(self):
        def fetch(st, now):
            return [{"start": NOW, "end": NOW + HOUR, "title": "Now", "about": "What it is."},
                    {"start": NOW + HOUR, "end": NOW + 2 * HOUR, "title": "Next", "about": "And then."}]

        with mock.patch.dict(schedule.GUIDES, {"said": schedule.Reader(fetch, "Somewhere with words")}):
            st = station("said")
            guide = schedule.Guide([st], clock=lambda: NOW)
            guide.refresh()
            on, coming = guide.now_and_next(st)
            self.assertNotIn("about", on)
            self.assertNotIn("about", coming)
            rows = guide.window(NOW, NOW + 3 * HOUR)
        self.assertEqual([s["about"] for s in rows[0]["shows"]], ["What it is.", "And then."])
        self.assertEqual(guide.held(st)["shows"][0]["about"], "What it is.")

    def test_a_second_list_with_anything_in_it_never_raises(self):
        damage = DamagedAnswerTests()
        for parse, sample in ((schedule.parse_kexp_programs, self.KEXP_PROGRAMS),
                              (schedule.parse_wncu_shows, self.WNCU_SHOWS)):
            for answer in damage.damaged_answers(sample):
                for name, said in parse(answer).items():
                    self.assertTrue(name and said and len(said) <= schedule.ABOUT_MAX)


class ReaderListTests(unittest.TestCase):
    def test_every_reader_says_where_its_schedule_comes_from(self):
        for name, reader in schedule.GUIDES.items():
            self.assertGreater(len(reader.source), 10, name)
            self.assertNotIn("\u2014", reader.source, name)
            self.assertIn(reader.every, (schedule.GUIDE_SECONDS, schedule.GUIDE_SLOW_SECONDS), name)

    def test_the_readers_that_scrape_are_the_ones_that_read_web_pages(self):
        self.assertEqual(sorted(name for name, reader in schedule.GUIDES.items() if reader.scraped),
                         ["current", "kxlu", "wfmu", "wfuv", "wmse", "wnxp", "wqxr", "wwoz"])


if __name__ == "__main__":
    unittest.main()
