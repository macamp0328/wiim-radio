"""WNXP's kind of stream on the hosted site: every listener it does not know is played an advert, and it
names its songs only once that is over (#340). A fake stream and a clock of its own: nothing is contacted.
Run from the project folder:  python3 -m unittest hosted.tests.test_adverts
"""
import contextlib
import io
import unittest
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
    """Plays an advert to a listener who has not connected in the last five minutes. A new instance of
    the function is a listener it has never met."""
    KNOWN = 300

    def __init__(self, clock):
        self.clock, self.listener = clock, 0
        self.last = {}              # listener -> when it last connected
        self.connected = []         # every connection
        self.adverts = []           # and those that set off an advert

    def open(self, request, **_):
        now = self.clock.now
        known = now - self.last.get(self.listener, -1e9) < self.KNOWN
        self.last[self.listener] = now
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
        self.stream.listener += 1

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

    def test_the_evening_it_fell_silent(self):
        # 23 Dec 2026, in minutes from 16:13, when WNXP came on the site: when the poller was replaced (from the
        # deploys' logs, and once more a minute after 17:38, when its one song came and no other). Measured from
        # 17:36 to 18:16, the right song was up for 4% of the time, and for 8% here before this was put right. Now it is 60%:
        # an instance that is replaced within the half hour after an advert leaves the next to wait it out.
        replaced = (0, 9, 30, 36, 43, 61, 85, 86, 111)
        self.minutes(0, 83, replaced)
        self.assertGreater(self.minutes(83, 123, replaced), 0.55)

    def test_no_two_adverts_are_set_off_within_half_an_hour_however_often_instances_change(self):
        self.minutes(0, 300, deploys=range(0, 300, 7))
        gaps = [b - a for a, b in zip(self.stream.adverts, self.stream.adverts[1:])]
        self.assertGreaterEqual(min(gaps), HALF_HOUR)
        self.assertGreaterEqual(len(self.stream.adverts), 9)            # and it does not give up either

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
