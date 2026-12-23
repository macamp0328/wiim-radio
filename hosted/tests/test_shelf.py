"""The songs of a station that leaves the lineup and comes back, on both tables, through the guide
refresher and the poller as they run on AWS."""
import contextlib
import io
import unittest
from unittest import mock

from hosted import poller, shelf, store
from hosted.tests.test_store import DAY, NOW, FakeClient, play
from onair import history, schedule
from onair.nowplaying import PROGRAMME
from onair.stations import Station

STAYS, LEAVES = (Station(n, name, "City", "tag", "128k MP3", f"https://example.org/{n}", "icy", traits={"guide": ""})
                 for n, name in ((1, "Stays FM"), (2, "Leaves FM")))
BOTH = [STAYS, LEAVES]


class Contract:
    def make_table(self):
        raise NotImplementedError

    def setUp(self):
        self.now = NOW
        self.store = store.Store(self.make_table(), clock=lambda: self.now)
        self.out = io.StringIO()
        quiet = contextlib.redirect_stdout(self.out)
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)
        self.paused = []
        for patch in (mock.patch.object(shelf.time, "sleep", self.paused.append),
                      mock.patch.object(schedule.Guide, "due", lambda self, early=0: [])):
            patch.start()
            self.addCleanup(patch.stop)
        for n in range(20):                                     # a play every day and a half, 30 days in all
            for st in BOTH:
                self.store.add_play(play(f"Song {n}", NOW - int((20 - n) * 1.5 * DAY), st.name))
                self.store.add_play(play(f"Show {n}", NOW - int((20 - n) * 1.5 * DAY), st.name, kind=PROGRAMME))
        self.says = "Song 19"
        self.round(BOTH)

    def round(self, stations):
        return poller.poll(self.store, stations, clock=lambda: self.now,
                           ask=lambda st: {"title": self.says, "artist": "Someone"})

    def refresh(self, stations, minutes=5):
        self.now += minutes * 60
        return poller.refresh(self.store, stations, clock=lambda: self.now)

    def ttl(self):
        """What DynamoDB does: delete all that has run out."""
        table = self.store.table
        if isinstance(table, store.DynamoTable):
            items = table.client.items
            for key in [k for k, item in items.items() if int(item.get("expires", {"N": 10 ** 12})["N"]) <= self.now]:
                del items[key]
        else:
            for rows in table._items.values():
                for sk in [sk for sk, item in rows.items() if (item["expires"] or 10 ** 12) <= self.now]:
                    del rows[sk]

    def titles(self, st, kind=history.SONG):
        return [entry["title"] for entry in self.store.recent_plays(st.name, kind, limit=100)]

    def ends(self, st):
        return [row["expires"] for kind in shelf.KINDS for row in self.store.table.query(f"HISTORY#{st.name}#{kind}")]

    SONGS = [f"Song {n}" for n in range(20)]

    def test_its_songs_are_there_when_it_is_back_months_later(self):
        self.assertEqual(self.refresh([STAYS])["kept"], 40)
        self.assertEqual(self.refresh([STAYS]), {"read": 0, "failed": []})
        self.now += 90 * DAY
        self.ttl()
        self.assertEqual(self.titles(STAYS), [])                # on the air: a month, no more
        self.assertEqual(self.titles(LEAVES), self.SONGS)
        self.assertEqual(self.titles(LEAVES, PROGRAMME), [f"Show {n}" for n in range(20)])
        self.says = "Back again"
        self.round(BOTH)
        self.refresh(BOTH)
        self.ttl()
        self.assertEqual(self.titles(LEAVES), [*self.SONGS, "Back again"])
        self.assertEqual([end for end in self.ends(LEAVES) if end], [self.now - 300 + 31 * DAY])

    def test_when_it_leaves_again_the_new_songs_are_kept_as_well(self):
        self.refresh([STAYS])
        self.says = "Back again"
        self.round(BOTH)
        self.assertEqual(list(self.store.station(LEAVES.name)["kept"]), ["upto"])      # and no longer done
        self.assertEqual(self.refresh([STAYS])["kept"], 1)
        self.assertEqual(set(self.ends(LEAVES)), {None})

    def test_a_second_leaving_loses_nothing_to_the_thousands_kept_at_the_first(self):
        if isinstance(self.store.table, store.DynamoTable):
            self.store.table.client.page = 5000
        first = [play(f"First {n}", NOW + n * 240, LEAVES.name) for n in range(11_000)]
        for entry in first:
            self.store.add_play(entry)
        self.now = first[-1]["seen"] + 60
        self.round(BOTH)
        with mock.patch.object(shelf, "ROWS", 30_000):
            self.refresh([STAYS])
        self.round(BOTH)                                        # back, for longer than a month
        back = self.now + 60
        second = [play(f"Second {n}", back + n * 1200, LEAVES.name) for n in range(31 * 72)]
        for entry in second:
            self.store.add_play(entry)
        self.now = back + 31 * DAY - 360                        # its oldest new song has 6 minutes left
        self.round(BOTH)
        for _ in range(40):
            self.refresh([STAYS])
            self.ttl()
        self.now += 90 * DAY
        self.ttl()
        kept = [entry["title"] for entry in self.store.recent_plays(LEAVES.name, limit=20_000)]
        self.assertEqual([t for t in kept if t.startswith("First")], [entry["title"] for entry in first])
        self.assertEqual([t for t in kept if t.startswith("Second")], [entry["title"] for entry in second])

    def test_a_station_on_the_air_is_left_alone(self):
        before = self.ends(STAYS)
        self.refresh([STAYS])
        self.assertEqual(self.ends(STAYS), before)
        self.assertNotIn(None, before)

    def test_it_waits_until_no_round_of_the_poller_can_still_be_writing(self):
        self.assertEqual(self.refresh([STAYS], minutes=2), {"read": 0, "failed": []})
        self.assertIn("kept", self.refresh([STAYS]))

    def test_a_run_does_only_so_much_and_the_next_goes_on(self):
        with mock.patch.object(shelf, "ROWS", 8):
            self.assertEqual(self.refresh([STAYS])["kept"], 8)
            self.assertEqual(self.paused, [1 / shelf.A_SECOND] * 8)
            self.assertEqual(self.ends(LEAVES).count(None), 8)
            self.assertEqual(self.ends(LEAVES)[:5].count(None), 4)          # the oldest first
            for _ in range(8):
                self.refresh([STAYS])
        self.assertEqual(set(self.ends(LEAVES)), {None})
        self.assertEqual(sorted(self.store.station(LEAVES.name)["kept"]["done"]), ["programme", "song"])

    def test_a_run_that_dies_at_any_row_loses_and_doubles_nothing(self):
        real, left = self.store.table.put, [0]

        def dies(*args, **more):
            left[0] -= 1
            if left[0] < 0:
                raise OSError("throttled")
            return real(*args, **more)

        for n in range(0, 45, 3):
            left[0] = n
            with mock.patch.object(self.store.table, "put", dies):
                self.assertEqual(self.refresh([STAYS])["failed"], [])       # the refresher's own work stands
        self.refresh([STAYS])
        self.assertEqual(self.ends(LEAVES), [None] * 40)
        self.assertEqual(self.titles(LEAVES), self.SONGS)

    def test_out_of_time_it_stops_at_once_and_goes_on_later(self):
        self.now += 300
        self.assertEqual(shelf.keep_songs(self.store, [STAYS], lambda: self.now, 0), 0)
        self.assertEqual(self.refresh([STAYS])["kept"], 40)

    def test_a_row_past_its_end_and_not_deleted_yet_is_kept_too(self):
        self.now += 5 * DAY
        self.refresh([STAYS])
        self.ttl()
        self.assertEqual(self.titles(LEAVES), self.SONGS)


class OnMemoryTable(Contract, unittest.TestCase):
    def make_table(self):
        return store.MemoryTable()


class OnDynamoTable(Contract, unittest.TestCase):
    def make_table(self):
        self.client = FakeClient(page=7)
        return store.DynamoTable(self.client, "table")

    def test_once_done_it_is_one_read_and_no_write(self):
        self.refresh([STAYS])
        for name in ("put_item", "update_item", "get_item"):
            self.addCleanup(setattr, self.client, name, getattr(self.client, name))
            setattr(self.client, name, None)
        self.client.queries = 0
        self.refresh([STAYS])
        self.assertEqual(self.client.queries, 2)                # the cards, and the guides the refresher always reads


if __name__ == "__main__":
    unittest.main()
