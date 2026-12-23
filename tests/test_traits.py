"""Offline checks on station traits (traits.py) and on what the lineup says about itself.
Run from the project folder:  python3 -m unittest discover tests
"""
import dataclasses
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import history                                             # noqa: E402
from onair import nowplaying as np                                    # noqa: E402
from onair import traits                                              # noqa: E402
from onair.stations import BY_SLOT, PRESETS, STATIONS, Station   # noqa: E402
from onair.traits import NOT_SEEN, SOMETIMES, UNKNOWN, YES, Seen  # noqa: E402


def station(**kwargs):
    return Station(99, "T", "C", "tag", "q", "http://x", "_test", **kwargs)


def names(trait, value):
    """The short names of the stations that give this answer, in slot order."""
    return [st.name.split()[0] for st in STATIONS if st.trait(trait) == value]


class ModelTests(unittest.TestCase):
    def test_a_station_that_says_nothing_gets_the_default(self):
        st = station()
        for name, trait in traits.TRAITS.items():
            self.assertEqual(st.trait(name), trait.default, name)

    def test_a_misspelt_trait_is_an_error_not_the_default(self):
        with self.assertRaises(KeyError):
            station().trait("opens_with_advrt")
        self.assertEqual(traits.problems({"opens_with_advrt": YES}), ["no such trait: opens_with_advrt"])

    def test_unknown_is_not_no(self):
        # A station nobody has checked must not be treated as free of adverts.
        self.assertEqual(station().trait("opens_with_advert"), UNKNOWN)
        self.assertNotIn("no", traits.TRAITS["opens_with_advert"].values)
        self.assertEqual(station().trait("delay"), UNKNOWN)

    def test_an_observation_gives_its_value_and_keeps_its_date(self):
        st = station(traits={"opens_with_advert": Seen(SOMETIMES, "2026-12-18", 2, 3)})
        self.assertEqual(st.trait("opens_with_advert"), SOMETIMES)
        self.assertEqual(st.observation("opens_with_advert").on, "2026-12-18")
        self.assertIsNone(st.observation("scraped"))
        self.assertIsNone(station().observation("opens_with_advert"))

    def test_a_bundle_supplies_traits_and_the_station_can_override_one(self):
        shared = station(bundles=("npr_cadence",))
        self.assertEqual(shared.trait("platform"), "NPR Cadence")
        self.assertEqual(shared.trait("timing"), "start_and_length")
        own = station(bundles=("npr_cadence",), traits={"timing": "none"})
        self.assertEqual((own.trait("platform"), own.trait("timing")), ("NPR Cadence", "none"))

    def test_every_bundle_is_itself_sound(self):
        for name, shared in traits.BUNDLES.items():
            self.assertEqual(traits.problems(shared), [], name)

    def test_a_delay_is_a_number_of_seconds_or_says_why_not(self):
        for good in (70, 62.5, UNKNOWN, traits.NOT_APPLICABLE):
            self.assertEqual(traits.problems({"delay": Seen(good, "2026-12-18")}), [], good)
        for bad in (True, False, "70", None):
            self.assertIn("delay cannot be", traits.problems({"delay": Seen(bad, "2026-12-18")})[0], bad)

    def test_no_bundle_for_a_group_of_one(self):
        for bundle in traits.BUNDLES:
            self.assertGreater(len([st for st in STATIONS if bundle in st.bundles]), 1, bundle)

    def test_problems_are_named(self):
        self.assertEqual(traits.problems({"scraped": "maybe"}), ["scraped cannot be 'maybe'; it is one of yes, no"])
        self.assertIn("needs a Seen", traits.problems({"opens_with_advert": SOMETIMES})[0])
        self.assertIn("not observed", traits.problems({"scraped": Seen(YES, "2026-12-18")})[0])
        self.assertIn("seen 4 times in 3 looks", traits.problems({"opens_with_advert": Seen(SOMETIMES, "2026-12-18", 4, 3)})[0])
        self.assertEqual(traits.problems({}, ("nope",)), ["no such bundle: nope"])
        self.assertEqual(traits.problems({"scraped": YES, "delay": Seen(70, "2026-12-18")}, ("npr_cadence",)), [])

    def test_a_station_still_works_as_a_dictionary_key_and_can_be_copied(self):
        st = BY_SLOT[5]
        self.assertEqual({st: 1}[st], 1)
        self.assertEqual(dataclasses.replace(st, url="https://example.org/x").trait("feed_zone"), "America/New_York")

    def test_every_trait_says_what_it_means(self):
        for name, trait in traits.TRAITS.items():
            self.assertTrue(trait.meaning.endswith("."), name)
            self.assertTrue(trait.heading, name)
            if trait.values is not None:
                self.assertIn(trait.default, trait.values, name)


class LineupTraitTests(unittest.TestCase):
    def test_every_station_states_only_sound_traits(self):
        for st in STATIONS:
            self.assertEqual(traits.problems(st.traits, st.bundles), [], st.name)

    def test_observations_carry_a_real_date(self):
        for st in STATIONS:
            for name in st.traits:
                seen = st.observation(name)
                if seen:
                    self.assertRegex(seen.on, r"^\d{4}-\d\d-\d\d$", f"{st.name} {name}")

    def test_the_grid_matches_expected_traits(self):
        # The twelve presets (looked at on 18 Dec 2026) plus extra stations (104.5 Dave FM).
        self.assertEqual(names("opens_with_advert", SOMETIMES), ["KEXP", "WXPN", "WFUV", "WUNC"])
        self.assertEqual(names("opens_with_advert", NOT_SEEN), ["KUTX", "KCRW", "The", "WYEP", "WWOZ", "WBGO", "WNCU", "WQXR"])
        self.assertEqual(names("opens_with_advert", UNKNOWN), ["104.5"])
        self.assertEqual(names("marks_breaks", YES), ["KUTX"])
        self.assertEqual(names("stream_text", "song"), ["KUTX", "KEXP", "The", "WFUV", "WYEP", "WBGO", "WNCU", "WQXR"])
        self.assertEqual(names("stream_text", "empty"), ["KCRW", "WWOZ", "104.5"])
        self.assertEqual(names("stream_text_order", "title-artist"), ["KUTX", "The", "WBGO", "WNCU"])
        self.assertEqual(names("timing", "start_and_length"), ["KUTX", "The", "WYEP", "WWOZ", "WBGO", "WQXR"])
        self.assertEqual(names("timing", "start_only"), ["KEXP", "KCRW", "WXPN", "WFUV", "104.5"])
        self.assertEqual(names("timing", "none"), ["WNCU", "WUNC"])
        self.assertEqual(names("scraped", YES), ["The", "WFUV"])
        self.assertEqual(names("platform", "NPR Cadence"), ["WYEP", "WBGO", "WUNC"])
        self.assertEqual(names("platform", "SecureNet Systems"), ["104.5"])
        self.assertEqual(names("delay", UNKNOWN), ["KCRW", "WWOZ", "104.5"])
        self.assertEqual(names("delay", traits.NOT_APPLICABLE), ["WNCU", "WUNC"])

    def test_the_delays_are_the_measured_ones(self):
        delays = {st.name.split()[0]: st.trait("delay") for st in STATIONS if isinstance(st.trait("delay"), int)}
        self.assertEqual(delays, {"KUTX": 63, "KEXP": 40, "The": 70, "WXPN": 40, "WFUV": 60, "WYEP": 75, "WBGO": 50, "WQXR": 50})

    def test_a_zone_is_stated_where_a_feed_or_a_schedule_gives_local_time(self):
        # KUTX and WXPN need it for their song start times. The rest need it for their schedules.
        # KCRW Eclectic24 has no schedule and its feed gives an offset, so it states none.
        zones = {st.name.split()[0]: st.trait("feed_zone").split("/")[1] for st in STATIONS if st.trait("feed_zone")}
        self.assertEqual(zones, {"KUTX": "Chicago", "KEXP": "Los_Angeles", "The": "Chicago", "WXPN": "New_York",
                                 "WFUV": "New_York", "WYEP": "New_York", "WWOZ": "Chicago", "WBGO": "New_York",
                                 "WNCU": "New_York", "WQXR": "New_York", "WUNC": "New_York"})

    def test_every_station_names_its_programme_guide(self):
        self.assertEqual(names("guide", "cadence"), ["WYEP", "WBGO", "WUNC"])       # from their bundle
        self.assertEqual(names("guide", "one_programme"), ["KCRW", "104.5"])
        self.assertEqual(names("guide", ""), [])

    def test_adverts_rest_on_three_looks(self):
        for st in PRESETS:
            seen = st.observation("opens_with_advert")
            self.assertEqual(seen.looks, 3, st.name)
            self.assertEqual(seen.value, SOMETIMES if seen.seen else NOT_SEEN, st.name)
        for st in STATIONS:
            seen = st.observation("opens_with_advert")
            if seen is not None:
                self.assertGreater(seen.looks, 0, st.name)
                self.assertEqual(seen.value, SOMETIMES if seen.seen else NOT_SEEN, st.name)


class RulesAskAboutTraitsTests(unittest.TestCase):
    def _now(self, st, answer):
        np.FEEDS["_test"] = lambda _st: dict(answer)
        self.addCleanup(np.FEEDS.pop, "_test", None)
        return np.now_playing(st)

    def test_an_unknown_or_absent_delay_shifts_nothing(self):
        answer = {"title": "A", "started": 1000, "duration": 200}
        # True is a number to Python (1), so a slip in stations.py must not shift a pie by a second.
        for stated in ({}, {"delay": Seen(UNKNOWN, "2026-12-18")}, {"delay": Seen(traits.NOT_APPLICABLE, "2026-12-18")},
                       {"delay": Seen(True, "2026-12-18")}):
            self.assertEqual(self._now(station(traits=stated), answer)["started"], 1000, stated)

    def test_an_observed_delay_shifts_the_start(self):
        st = station(traits={"delay": Seen(70, "2026-12-18", how="12 songs")})
        self.assertEqual(self._now(st, {"title": "A", "started": 1000, "duration": 200})["started"], 1070)

    def test_stream_text_is_read_in_the_station_s_order(self):
        text = "Giant Steps - Pat Metheny Trio"
        with mock.patch.object(np, "read_icy_title", return_value=text):
            self.assertEqual(np.fetch_icy(station(traits={"stream_text_order": "title-artist"}))["artist"], "Pat Metheny Trio")
            self.assertEqual(np.fetch_icy(station())["artist"], "Giant Steps")

    def test_wbgo_s_stream_names_the_title_first(self):
        with mock.patch.object(np, "http_json", return_value={"onNow": {"programName": "Jazz Overnight"}}), \
             mock.patch.object(np, "read_icy_title", return_value="Thedia - Thad Jones"):
            info = np.now_playing(BY_SLOT[9])
        self.assertEqual((info["title"], info["artist"]), ("Thedia", "Thad Jones"))

    def test_an_advert_in_the_stream_shows_the_programme_and_logs_no_song(self):
        answer = {"current_show": {"title": "Exploring Music"}}
        with mock.patch.object(np, "http_json", return_value=answer), \
             mock.patch.object(np, "read_icy_title", return_value="Advert - Advert"):
            info = np.now_playing(BY_SLOT[11])
        self.assertEqual(info["title"], "Exploring Music")
        self.assertEqual(history.entry_for("WQXR", info, 1000)["kind"], np.PROGRAMME)

    def test_wxpn_times_are_read_in_the_station_s_zone(self):
        rows = [{"artist": "Blondie", "song": "Call Me", "timeslice": "2026-12-18 12:45:54"}]
        with mock.patch.object(np, "http_json", return_value=rows):
            self.assertEqual(np.fetch_wxpn(BY_SLOT[5])["started"], 1797615954)
            self.assertNotIn("started", np.fetch_wxpn(station()))      # zone unknown: no guessing


class GridTests(unittest.TestCase):
    def test_the_grid_has_a_row_per_station_and_a_column_per_trait(self):
        lines = traits.grid(STATIONS).splitlines()
        self.assertEqual(len(lines), len(STATIONS) + 1)
        for trait in traits.TRAITS.values():
            self.assertIn(trait.heading, lines[0])
        for st, line in zip(STATIONS, lines[1:]):
            self.assertIn(st.name, line)
            if not st.is_preset:
                self.assertTrue(line.lstrip().startswith("- "), line)

    def test_cells_read_plainly(self):
        self.assertEqual(traits.cell(Seen(SOMETIMES, "2026-12-18", 2, 3)), "sometimes 2/3")
        self.assertEqual(traits.cell(UNKNOWN), "?")
        self.assertEqual(traits.cell("no"), ".")
        self.assertEqual(traits.cell(Seen(63, "2026-12-18", how="5 songs")), "63")
        self.assertEqual(traits.cell("America/Chicago"), "Chicago")

    def test_the_command_prints_the_grid(self):
        import subprocess
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        out = subprocess.run([sys.executable, "-m", "onair.traits"], cwd=root, capture_output=True, text=True, timeout=30)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("sometimes 2/3", out.stdout)
        self.assertNotIn("Seen(", out.stdout)

    def test_the_legend_says_what_reads_each_trait_and_what_observations_rest_on(self):
        text = traits.legend(STATIONS)
        self.assertIn("read by nothing yet", text)
        self.assertIn("12 songs, 64 to 74 s", text)
        self.assertNotIn("\u2014", text)


class LookTests(unittest.TestCase):
    """Every station has its colour, pulse and place as traits, for the page's keys, light and map."""

    def test_every_station_has_a_complete_look(self):
        for st in STATIONS:
            for name in traits.LOOK:
                self.assertNotEqual(st.trait(name), UNKNOWN, f"{st.name} has no {name}")
            self.assertEqual(traits.problems(st.traits, st.bundles), [], st.name)
            look = st.look()
            self.assertEqual(sorted(look), ["frequency", "hue", "lat", "lightness", "lon", "pulse", "signal", "zone"], st.name)
            self.assertEqual(sorted(look["pulse"]), ["kind", "period"], st.name)

    def test_a_station_without_its_look_has_none_and_is_not_guessed_at(self):
        self.assertIsNone(station().look())
        partial = station(traits={"hue": 40, "lightness": 0.7, "pulse": "beat", "pulse_period": 1.5, "latitude": 40.0})
        self.assertIsNone(partial.look())

    def test_the_look_is_the_traits_as_the_page_reads_them(self):
        st = station(traits={"hue": 40, "lightness": 0.7, "pulse": "beat", "pulse_period": 1.5,
                             "latitude": 40.5, "longitude": -74.25, "time_zone": "America/New_York"})
        self.assertEqual(st.look(), {"hue": 40, "lightness": 0.7, "pulse": {"kind": "beat", "period": 1.5},
                                     "lat": 40.5, "lon": -74.25, "zone": "America/New_York",
                                     "frequency": None, "signal": None})

    def test_only_the_web_only_channel_has_no_signal_of_its_own(self):
        said = {st.slot: st.look()["signal"] for st in STATIONS}
        self.assertEqual([slot for slot, signal in said.items() if signal is not True], [3])    # KCRW Eclectic24
        self.assertIs(said[3], False)

    def test_every_station_states_its_place_on_the_fm_dial(self):
        said = {st.slot: st.look()["frequency"] for st in STATIONS}
        self.assertEqual(said, {1: 98.9, 2: 90.3, 3: 89.9, 4: 89.3, 5: 88.5, 6: 90.7, 7: 91.3, 8: 90.7, 9: 88.3,
                                10: 90.7, 11: 105.9, 12: 91.5, 13: 104.5})

    def test_a_station_with_no_frequency_keeps_its_look(self):
        base = {"hue": 40, "lightness": 0.7, "pulse": "beat", "pulse_period": 1.5,
                "latitude": 40.5, "longitude": -74.25, "time_zone": "America/New_York"}
        for extra in ({}, {"frequency": traits.NOT_APPLICABLE}):
            look = station(traits={**base, **extra}).look()
            self.assertIsNone(look["frequency"])
            self.assertEqual(look["hue"], 40)
        self.assertEqual(station(traits={**base, "frequency": 101.1}).look()["frequency"], 101.1)

    def test_a_frequency_off_the_fm_band_is_named(self):
        for given in (87.0, 108.1, 1010, "90.7", True):
            found = traits.problems({"frequency": given})
            self.assertEqual(len(found), 1, given)
            self.assertIn("frequency cannot be", found[0])
        self.assertEqual(traits.problems({"frequency": traits.NOT_APPLICABLE}), [])

    def test_a_steady_light_has_no_period(self):
        steady = [st for st in STATIONS if st.trait("pulse") == "steady"]
        self.assertEqual([st.name.split()[0] for st in steady], ["WUNC"])
        for st in STATIONS:
            has_period = st.trait("pulse_period") != traits.NOT_APPLICABLE
            self.assertEqual(has_period, st.trait("pulse") != "steady", st.name)
            self.assertIs(st.look()["pulse"]["period"] is not None, has_period, st.name)

    def test_hues_are_far_enough_apart_to_tell_stations_apart(self):
        # A hue is an angle, so 350 and 12 are 22 apart. Twenty stations still fit at 15 degrees.
        hues = sorted((st.trait("hue"), st.name) for st in STATIONS)
        gaps = [(b[0] - a[0], a[1], b[1]) for a, b in zip(hues, hues[1:])] + [(360 - hues[-1][0] + hues[0][0], hues[-1][1], hues[0][1])]
        for gap, one, other in gaps:
            self.assertGreaterEqual(gap, 15, f"{one} and {other} are only {gap} degrees apart")

    def test_neighbours_on_the_tray_are_further_apart_still(self):
        # The tray has three columns, so a key sits beside the next slot and above the one three on.
        by_slot = {st.slot: st.trait("hue") for st in STATIONS}
        for slot, hue in by_slot.items():
            for near in (slot + 1, slot + 3):
                if near in by_slot:
                    gap = abs(hue - by_slot[near])
                    self.assertGreaterEqual(min(gap, 360 - gap), 20, f"slots {slot} and {near}")

    def test_places_are_real_latitudes_and_longitudes_in_the_united_states(self):
        for st in STATIONS:
            self.assertTrue(24 <= st.trait("latitude") <= 50, st.name)
            self.assertTrue(-125 <= st.trait("longitude") <= -66, st.name)

    def test_two_stations_in_one_city_share_a_place_and_a_nudge_is_not_a_trait(self):
        # Close cities are spread by the page by rule (issue #77), so no station carries a nudge or picture coordinates.
        self.assertEqual({n for n in traits.TRAITS} & {"nudge", "map_x", "map_y", "pin_x", "pin_y"}, set())
        new_york = [st for st in STATIONS if st.city == "New York"]
        self.assertEqual(len(new_york), 2)

    def test_the_time_zone_agrees_with_the_feed_zone_where_both_are_stated(self):
        for st in STATIONS:
            if st.trait("feed_zone"):
                self.assertEqual(st.trait("time_zone"), st.trait("feed_zone"), st.name)

    def test_every_time_zone_exists(self):
        from zoneinfo import ZoneInfo
        for st in STATIONS:
            self.assertTrue(ZoneInfo(st.trait("time_zone")), st.name)

    def test_the_grid_has_a_column_for_every_part_of_the_look(self):
        head = traits.grid(STATIONS).splitlines()[0].split()
        for name in traits.LOOK:
            self.assertIn(traits.TRAITS[name].heading, head, name)

    def test_nonsense_values_are_named(self):
        for given, expected in [({"hue": 360}, "hue cannot be 360"), ({"hue": "red"}, "hue cannot be 'red'"),
                                ({"lightness": 1.5}, "lightness cannot be 1.5"), ({"latitude": 95}, "latitude cannot be 95"),
                                ({"longitude": -200}, "longitude cannot be -200"), ({"pulse": "wobble"}, "pulse cannot be 'wobble'"),
                                ({"pulse_period": 0}, "pulse_period cannot be 0"), ({"time_zone": "Mars/Olympus"}, "time_zone cannot be 'Mars/Olympus'")]:
            wrong = traits.problems(given)
            self.assertEqual(len(wrong), 1, given)
            self.assertIn(expected, wrong[0])
        self.assertEqual(traits.problems({"pulse": "steady", "pulse_period": traits.NOT_APPLICABLE, "hue": 0, "lightness": 1,
                                          "latitude": -90, "longitude": 180, "time_zone": "America/Denver"}), [])


if __name__ == "__main__":
    unittest.main()
