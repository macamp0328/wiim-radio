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
from onair.stations import SHELF, STATIONS, Station   # noqa: E402
from onair.traits import NOT_SEEN, SOMETIMES, UNKNOWN, YES, Seen  # noqa: E402
from lineup import named                        # noqa: E402

EVERY = STATIONS + SHELF


def station(**kwargs):
    return Station(99, "T", "C", "tag", "q", "http://x", "_test", **kwargs)


# What was measured or read for each station, on the air or on the shelf, so that a slip of the keyboard in
# stations.py shows. A station that is not here yet breaks nothing: add its line once its facts are known.
FACTS = ("frequency", "delay", "timing", "opens_with_advert", "stream_text_order", "artist_is", "scraped", "platform", "guide", "marks_breaks")
KNOWN = {
    "KUTX 98.9": (98.9, 63, "start_and_length", "not_seen", "title-artist", "performer", "no", "NPR Composer", "composer", "yes"),
    "WFMU 91.1": (91.1, "n/a", "none", "not_seen", "title-by-artist", "performer", "no", "", "wfmu", "unknown"),
    "KEXP 90.3": (90.3, 40, "start_only", "sometimes", "artist-title", "performer", "no", "", "kexp", "unknown"),
    "WWOZ 90.7": (90.7, "unknown", "start_and_length", "not_seen", "artist-title", "performer", "no", "", "wwoz", "unknown"),
    "WFMT 98.7": (98.7, "n/a", "none", "not_seen", "composer-work", "composer", "no", "", "one_programme", "unknown"),
    "WXYC 89.3": (89.3, "unknown", "start_only", "not_seen", "artist-title", "performer", "no", "", "wxyc", "unknown"),
    "The Current": (89.3, 70, "start_and_length", "not_seen", "title-hyphen-artist", "performer", "yes", "", "current", "unknown"),
    "WKCR 89.9": (89.9, "n/a", "none", "not_seen", "title-by-artist", "performer", "no", "", "spinitron", "unknown"),
    "WUNC 91.5": (91.5, "n/a", "none", "sometimes", "artist-title", "performer", "no", "NPR Cadence", "cadence", "unknown"),
    "KXLU 88.9": (88.9, "unknown", "start_only", "not_seen", "artist-title", "performer", "yes", "Spinitron", "kxlu", "unknown"),
    "WYEP 91.3": (91.3, 88, "start_and_length", "not_seen", "artist-title", "performer", "no", "NPR Cadence", "cadence", "unknown"),
    "WNCU 90.7": (90.7, "n/a", "length_only", "not_seen", "title-artist", "performer", "no", "", "wncu", "unknown"),
    "104.5 Dave FM": (104.5, "unknown", "start_only", "not_seen", "artist-title", "performer", "no", "SecureNet Systems", "one_programme", "unknown"),
    "WMSE 91.7": (91.7, "unknown", "start_only", "not_seen", "title-by-artist-alone", "performer", "yes", "Spinitron", "wmse", "unknown"),
    "WXPN 88.5": (88.5, 40, "start_only", "sometimes", "artist-title", "performer", "no", "", "wxpn", "unknown"),
    "KALX 90.7": (90.7, "unknown", "start_only", "not_seen", "artist-title", "performer", "yes", "Spinitron", "spinitron", "unknown"),
    "WNXP 91.1": (91.1, "n/a", "none", "sometimes", "artist-title", "performer", "no", "", "wnxp", "unknown"),
    "The Drop 104.7": (104.7, "n/a", "none", "not_seen", "title-hyphen-artist", "performer", "no", "", "one_programme", "unknown"),
    "KCRW Eclectic24": (89.9, "unknown", "start_only", "not_seen", "artist-title", "performer", "no", "", "one_programme", "unknown"),
    "WFUV 90.7": (90.7, 60, "start_only", "sometimes", "artist-title", "performer", "yes", "", "wfuv", "unknown"),
    "WBGO 88.3": (88.3, 50, "start_and_length", "not_seen", "title-artist", "performer", "no", "NPR Cadence", "cadence", "unknown"),
    "WQXR 105.9": (105.9, 50, "start_and_length", "not_seen", "artist-title", "composer", "no", "", "wqxr", "unknown"),
}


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

    def test_a_loudness_is_a_number_of_lufs_below_zero(self):
        for good in (-9.9, -21, UNKNOWN):
            self.assertEqual(traits.problems({"loudness": Seen(good, "2026-12-29")}), [], good)
        for bad in (True, 0, 12.5, -80, "-14", None):
            self.assertIn("loudness cannot be", traits.problems({"loudness": Seen(bad, "2026-12-29")})[0], bad)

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
        st = named("WXPN")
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
        for st in EVERY:
            self.assertEqual(traits.problems(st.traits, st.bundles), [], st.name)

    def test_observations_carry_a_real_date(self):
        for st in EVERY:
            for name in st.traits:
                seen = st.observation(name)
                if seen:
                    self.assertRegex(seen.on, r"^\d{4}-\d\d-\d\d$", f"{st.name} {name}")

    def test_the_known_facts_are_the_ones_stated(self):
        for name, expected in KNOWN.items():
            st = named(name)
            self.assertEqual({fact: st.trait(fact) for fact in FACTS}, dict(zip(FACTS, expected)), name)

    def test_a_station_read_from_its_stream_says_so(self):
        for st in EVERY:
            if st.feed == "icy":
                self.assertEqual(st.observation("stream_text").value, "song", st.name)
                self.assertIn(st.trait("timing"), ("none", "length_only"), st.name)
                self.assertEqual((st.trait("delay"), st.trait("scraped")), (traits.NOT_APPLICABLE, traits.NO), st.name)

    def test_long_pieces_are_given_in_minutes(self):
        self.assertEqual([st.name for st in EVERY if st.trait("longest_piece")], [named(name).name for name in ("WFMU", "WFMT", "WKCR")])
        for wrong in (0, -5, "long", True):
            self.assertIn("longest_piece cannot be", traits.problems({"longest_piece": wrong})[0])

    def test_a_starting_distance_is_a_number_of_seconds(self):
        for wrong in (-1, 61, "ten", True):
            self.assertIn("starts_behind", " ".join(traits.problems({"starts_behind": Seen(wrong, "2026-12-24")})))
        self.assertEqual(traits.problems({"starts_behind": Seen(32, "2026-12-24")}), [])

    def test_a_call_sign_on_spinitron_is_the_same_for_the_songs_and_the_guide(self):
        for st in EVERY:
            if st.feed == "spinitron":
                self.assertRegex(st.feed_arg, r"^[KW][A-Z]{2,3}$", st.name)
                self.assertIn(st.trait("spinitron"), ("", st.feed_arg), st.name)

    def test_a_station_that_states_no_zone_needs_none(self):
        for st in EVERY:
            if not st.trait("feed_zone"):
                self.assertEqual(st.trait("guide"), "one_programme", st.name)

    def test_every_station_names_its_programme_guide(self):
        self.assertEqual([st.name for st in EVERY if not st.trait("guide")], [])

    def test_adverts_say_what_they_rest_on(self):
        for st in EVERY:
            seen = st.observation("opens_with_advert")
            if seen is not None:
                self.assertTrue(seen.looks or seen.how, st.name)
                if seen.looks:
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
        with mock.patch.object(np, "read_icy", return_value=(text, "")):
            self.assertEqual(np.fetch_icy(station(traits={"stream_text_order": "title-artist"}))["artist"], "Pat Metheny Trio")
            self.assertEqual(np.fetch_icy(station())["artist"], "Giant Steps")

    def test_a_feed_with_no_song_falls_back_on_the_stream_in_its_own_order(self):
        with mock.patch.object(np, "http_json", return_value={"onNow": {"programName": "Jazz Overnight"}}), \
             mock.patch.object(np, "read_icy_title", return_value="Thedia - Thad Jones"):
            info = np.now_playing(dataclasses.replace(named("WYEP"), traits={"stream_text_order": "title-artist"}))
        self.assertEqual((info["title"], info["artist"]), ("Thedia", "Thad Jones"))

    def test_an_advert_in_the_stream_shows_the_programme_and_logs_no_song(self):
        answer = {"onNow": {"programName": "Exploring Music"}}
        with mock.patch.object(np, "http_json", return_value=answer), \
             mock.patch.object(np, "read_icy_title", return_value="Advert - Advert"):
            info = np.now_playing(named("WYEP"))
        self.assertEqual(info["title"], "Exploring Music")
        self.assertEqual(history.entry_for("WYEP", info, 1000)["kind"], np.PROGRAMME)

    def test_wxpn_times_are_read_in_the_station_s_zone(self):
        rows = [{"artist": "Blondie", "song": "Call Me", "timeslice": "2026-12-18 12:45:54"}]
        with mock.patch.object(np, "http_json", return_value=rows):
            self.assertEqual(np.fetch_wxpn(named("WXPN"))["started"], 1797615954)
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

    def test_every_station_is_on_the_air_itself(self):
        # Miles's rule since 22 Dec 2026: a US station with an FM signal. Web-only channels do not count.
        self.assertEqual([st.name for st in STATIONS if st.look()["signal"] is not True], [])

    def test_every_station_states_its_place_on_the_fm_dial(self):
        for st in EVERY:
            self.assertIsInstance(st.look()["frequency"], float, st.name)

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
        steady = [st for st in EVERY if st.trait("pulse") == "steady"]
        self.assertIn(named("WUNC"), steady)
        for st in EVERY:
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
        for st in EVERY:
            self.assertTrue(24 <= st.trait("latitude") <= 50, st.name)
            self.assertTrue(-125 <= st.trait("longitude") <= -66, st.name)

    def test_two_stations_in_one_city_share_a_place_and_a_nudge_is_not_a_trait(self):
        # Close cities are spread by the page by rule (issue #77), so no station carries a nudge or picture coordinates.
        self.assertEqual({n for n in traits.TRAITS} & {"nudge", "map_x", "map_y", "pin_x", "pin_y"}, set())
        one, other = ([named(name).trait(part) for part in ("latitude", "longitude")] for name in ("WUNC", "WXYC"))
        self.assertEqual(one, other)

    def test_the_time_zone_agrees_with_the_feed_zone_where_both_are_stated(self):
        for st in EVERY:
            if st.trait("feed_zone"):
                self.assertEqual(st.trait("time_zone"), st.trait("feed_zone"), st.name)

    def test_every_time_zone_exists(self):
        from zoneinfo import ZoneInfo
        for st in EVERY:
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
