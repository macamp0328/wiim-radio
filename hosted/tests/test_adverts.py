"""WNXP's kind of stream on the hosted site: every listener it does not know is played an advert, and it
names its songs only once that is over (#340, #273). A fake stream and a clock of its own: nothing is contacted.
Run from the project folder:  python3 -m unittest hosted.tests.test_adverts
"""
import contextlib
import io
import unittest
import urllib.parse
from unittest import mock

from hosted import poller, store
from onair import guest, live, nowplaying as np
from onair.stations import Station
from onair.traits import SOMETIMES, Seen

NOW = 1_798_063_200.0
HALF_HOUR = 1800
ST = Station(1, "One FM", "City", "tag", "q", "https://stream.example.org/one", "icy",
             traits={"opens_with_advert": Seen(SOMETIMES, "2026-12-23")})


class Stream:
    """Plays an advert to a listener who has not connected in the last five minutes. It knows one by the `listenerId`
    sent, or else by address, and a new instance of the function has an address it has never met. `by_name` is off
    for a server that takes no notice of the name."""
    KNOWN = 300

    def __init__(self, clock, by_name=True):
        self.clock, self.address, self.by_name = clock, 0, by_name
        self.last = {}              # listener -> when it last connected
        self.connected = []         # every connection
        self.adverts = []           # and those that set off an advert

    def open(self, request, **_):
        now = self.clock.now
        name = urllib.parse.parse_qs(urllib.parse.urlsplit(request.full_url).query).get("listenerId")
        listener = name[0] if name and self.by_name else self.address
        known = now - self.last.get(listener, -1e9) < self.KNOWN
        self.last[listener] = now
        self.connected.append(now)
        said = [f"StreamTitle='Someone - Song {int(now // 240)}';".encode()]
        if not known:
            self.adverts.append(now)
            said.insert(0, b"StreamTitle='';StreamUrl='';adw_ad='true';")
        body = b""
        for text in said:
            size = -(-len(text) // 16)
            body += b"audio..." + bytes([size]) + text.ljust(size * 16, b"\0")
        answer = io.BytesIO(body)
        answer.headers = {"icy-metaint": "8"}
        return answer


class Clock:
    now = NOW
    lag = 0.0

    def time(self):
        return self.now

    monotonic = time

    def sleep(self, seconds):
        self.now += seconds


class Evening(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.stream = Stream(self.clock)
        self.store = store.Store(store.MemoryTable(), clock=self.clock.time)
        poller._asking.clear()
        for patch in (mock.patch.object(guest, "time", self.clock),
                      mock.patch.object(np.urllib.request, "urlopen", self.stream.open)):
            patch.start()
            self.addCleanup(patch.stop)
        self.new_instance()
        self.addCleanup(self.new_instance)
        self.out = io.StringIO()
        quiet = contextlib.redirect_stdout(self.out)
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)

    def new_instance(self):
        """What a deploy does, or AWS by itself: the memory is empty and the address is another."""
        for kept in (guest._spent, guest._resting, guest._refused, guest._asked):
            kept.clear()
        guest._on_trust.clear()
        self.stream.address += 1

    def minutes(self, first, last, deploys=()):
        """A round each minute. Returns the share of them that ended with a song on the card."""
        right = 0
        for minute in range(first, last):
            self.clock.now = NOW + minute * 60 + self.clock.lag
            if minute in deploys:
                self.new_instance()
            poller.poll(self.store, [ST], clock=self.clock.time)
            entry = self.store.station(ST.name)["entry"]
            row = live.station_row(ST, entry, {}, self.clock.now)
            right += row.get("title") == f"Song {int(self.clock.now // 240)}"
        return right / (last - first)

    def test_an_instance_that_lives_hears_every_song(self):
        self.assertEqual(self.minutes(0, 120), 1)
        self.assertEqual(len(self.stream.adverts), 1)

    def sat_through(self):
        """The minutes in which an advert was listened to until its end."""
        def once(job, every, really=guest.once):
            if really(job, every):
                minutes.append(round((self.clock.now - NOW) / 60))
                return True
            return False
        minutes = []
        patch = mock.patch.object(guest, "once", once)
        patch.start()
        self.addCleanup(patch.stop)
        return minutes

    # When the poller was replaced, in minutes after an advert was sat through, from the deploys' logs, and the minutes in
    # which the running score (docs/now-playing-accuracy.md) then had WNXP at 0.
    MORNING = (5, 16, 24, 36), (range(13, 30), range(38, 52))       # 24 Dec 2026, from 10:14 Eastern
    AFTERNOON = (6, 8, 10, 21), (range(11, 30),)                    # 25 Dec 2026, from 13:20

    def replay(self, replaced, silent):
        """The share of rounds with the right song, in each of the silent stretches."""
        shares, at = [], 0
        for stretch in silent:
            self.minutes(at, stretch.start, replaced)
            shares.append(self.minutes(stretch.start, stretch.stop, replaced))
            at = stretch.stop
        return shares

    def test_a_replaced_poller_goes_on_naming_songs(self):
        for replaced, silent in (self.MORNING, self.AFTERNOON):
            with self.subTest(replaced=replaced):
                self.setUp()
                self.assertEqual(set(self.replay(replaced, silent)), {1})
                self.assertEqual(len(self.stream.adverts), 1)

    def test_the_two_runs_as_they_were_scored(self):
        # the poller gave no name then, and this is how it is known that the replay is a fair one
        for replaced, silent in (self.MORNING, self.AFTERNOON):
            with self.subTest(replaced=replaced), mock.patch.object(poller, "LISTENER", ""):
                self.setUp()
                self.assertEqual(set(self.replay(replaced, silent)), {0})

    def test_aws_replacing_it_every_two_hours_costs_nothing(self):
        self.assertEqual(self.minutes(0, 600, range(0, 600, 125)), 1)
        self.assertEqual(len(self.stream.adverts), 1)

    def test_no_two_adverts_are_sat_through_within_half_an_hour_however_often_instances_change(self):
        for by_name in (True, False):
            with self.subTest(by_name=by_name):
                self.setUp()
                self.stream.by_name = by_name
                sat = self.sat_through()
                self.minutes(0, 300, deploys=range(0, 300, 7))
                gaps = [b - a for a, b in zip(sat, sat[1:])]
                self.assertGreaterEqual(min(gaps, default=30), 30)
                self.assertGreaterEqual(len(sat), 1 if by_name else 5)          # and it does not give up either
                # Where the name means nothing, one new instance finds out, by an advert that it leaves at once.
                self.assertEqual(len(self.stream.adverts), len(sat) + (0 if by_name else 1))

    def test_a_name_that_means_nothing_costs_once_a_day_and_no_more(self):
        replaced = range(20, 1400, 125)
        shares = {}
        for name in ("", "on-air"):
            with mock.patch.object(poller, "LISTENER", name):
                self.setUp()
                self.stream.by_name = False
                self.minutes(0, 60, replaced)               # the first new one, which finds out
                shares[name] = self.minutes(60, 1400, replaced)
        self.assertEqual(shares["on-air"], shares[""])      # from then on as if no name had been given
        self.assertIn("a new copy was not known by its name", self.out.getvalue())

    def test_a_failed_first_look_does_not_hide_that_the_name_means_nothing(self):
        self.stream.by_name = False
        self.minutes(0, 20)
        with mock.patch.object(np.urllib.request, "urlopen", side_effect=TimeoutError("slow")):
            self.minutes(20, 21, deploys=(20,))
        self.assertNotIn("not known by its name", self.out.getvalue())
        self.minutes(21, 22)
        self.assertIn("not known by its name", self.out.getvalue())

    def test_a_stream_that_forgets_us_does_not_put_the_name_in_doubt(self):
        self.minutes(0, 20)
        self.stream.last.clear()
        self.minutes(20, 60)
        self.assertEqual(self.minutes(60, 80, deploys=(65,)), 1)
        self.assertNotIn("not known by its name", self.out.getvalue())

    def test_the_first_poller_with_a_name_waits_like_any_newcomer(self):
        self.store.claim("advert at stream.example.org", HALF_HOUR)     # what one without a name left behind
        self.minutes(0, 40)
        self.assertEqual([round((at - NOW) / 60) for at in self.stream.adverts], [31])     # the table counts whole seconds

    def test_an_advert_nobody_expected_counts_for_the_next_instance_too(self):
        self.minutes(0, 20)
        self.stream.last.clear()                                        # the stream forgets who we are
        self.minutes(20, 60, deploys=(35,))
        self.assertEqual([round((at - NOW) / 60) for at in self.stream.adverts], [0, 20, 51])

    def test_an_advert_nobody_expected_costs_one_half_hour_and_not_the_next_too(self):
        # the wait of an instance that lives on ends after the table's: were it the other way round, the go it then
        # has would be refused, for another half hour, and so on for as long as it lives
        for late in (0, 0.4, 0.9):                                      # rounds do not start on the whole second
            with self.subTest(late=late):
                self.setUp()
                self.clock.lag = late
                self.minutes(0, 20)
                self.stream.last.clear()
                self.minutes(20, 180)
                self.assertEqual(len(self.stream.adverts), 3)
                self.assertEqual(self.minutes(180, 200), 1)


if __name__ == "__main__":
    unittest.main()
