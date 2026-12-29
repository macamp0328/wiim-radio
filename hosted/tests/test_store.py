"""The store, on both tables: MemoryTable, and DynamoTable over a stand-in for boto3's client that
is as strict as the real one about shapes and answers a query in pages."""
import unittest
from datetime import datetime, timezone

from hosted import store
from onair import history, live, youtube
from onair.nowplaying import PROGRAMME

DAY = 24 * 3600
NOW = 1_800_000_000


class FakeClient:
    """get_item, put_item, update_item and query as DynamoDB takes and gives them, for one table. It refuses
    anything DynamoTable has no business sending."""

    class exceptions:
        class ConditionalCheckFailedException(Exception):
            pass

    def __init__(self, page: int = 2):
        self.items = {}
        self.consistent = []        # which reads asked for it
        self.page = page
        self.queries = 0

    @staticmethod
    def _check(table, values):
        assert table == "table", table
        for name, value in values.items():
            (kind, held), = value.items()
            assert kind in ("S", "N") and isinstance(held, str), (name, value)
            assert held or kind != "S" or name not in ("pk", "sk"), "a key cannot be empty"

    def get_item(self, TableName, Key, ConsistentRead):
        self._check(TableName, Key)
        assert set(Key) == {"pk", "sk"}
        self.consistent.append(ConsistentRead)
        item = self.items.get((Key["pk"]["S"], Key["sk"]["S"]))
        return {"Item": dict(item)} if item else {}

    def put_item(self, TableName, Item, ConditionExpression=None, ExpressionAttributeValues=None,
                 ExpressionAttributeNames=None):
        self._check(TableName, Item)
        if ConditionExpression == "#data = :data":
            assert ExpressionAttributeNames == {"#data": "data"}, ExpressionAttributeNames
            self._check(TableName, ExpressionAttributeValues)
            held = self.items.get((Item["pk"]["S"], Item["sk"]["S"]))
            if not held or held.get("data") != ExpressionAttributeValues[":data"]:
                raise self.exceptions.ConditionalCheckFailedException()
        elif ConditionExpression:
            assert ConditionExpression == "attribute_not_exists(pk) OR expires <= :now", ConditionExpression
            self._check(TableName, ExpressionAttributeValues)
            held = self.items.get((Item["pk"]["S"], Item["sk"]["S"]))
            now = int(ExpressionAttributeValues[":now"]["N"])
            if held and ("expires" not in held or int(held["expires"]["N"]) > now):
                raise self.exceptions.ConditionalCheckFailedException()
        self.items[(Item["pk"]["S"], Item["sk"]["S"])] = dict(Item)
        return {}

    def update_item(self, TableName, Key, UpdateExpression, ConditionExpression, ExpressionAttributeValues):
        self._check(TableName, Key)
        self._check(TableName, ExpressionAttributeValues)
        if UpdateExpression == "ADD used :less":
            assert ConditionExpression == "used > :none", ConditionExpression
            assert ExpressionAttributeValues == {":less": {"N": "-1"}, ":none": {"N": "0"}}
            held = self.items.get((Key["pk"]["S"], Key["sk"]["S"]))
            if not held or int(held["used"]["N"]) <= 0:
                raise self.exceptions.ConditionalCheckFailedException()
            held["used"] = {"N": str(int(held["used"]["N"]) - 1)}
            return {}
        assert UpdateExpression == "ADD used :one SET expires = :expires", UpdateExpression
        assert ConditionExpression == "attribute_not_exists(used) OR used < :limit", ConditionExpression
        pk, sk = Key["pk"]["S"], Key["sk"]["S"]
        held = self.items.get((pk, sk))
        used = int(held["used"]["N"]) if held else 0
        if held and used >= int(ExpressionAttributeValues[":limit"]["N"]):
            raise self.exceptions.ConditionalCheckFailedException()
        self.items[(pk, sk)] = {**Key, "used": {"N": str(used + 1)}, "expires": ExpressionAttributeValues[":expires"]}
        return {}

    def query(self, TableName, KeyConditionExpression, ExpressionAttributeValues, ScanIndexForward,
              ConsistentRead, Limit=None, ExclusiveStartKey=None):
        after = ExpressionAttributeValues.get(":after", {"S": ""})["S"]
        assert KeyConditionExpression == ("pk = :pk AND sk > :after" if after else "pk = :pk"), KeyConditionExpression
        assert Limit is None or Limit > 0
        self._check(TableName, ExpressionAttributeValues)
        self.queries += 1
        self.consistent.append(ConsistentRead)
        pk = ExpressionAttributeValues[":pk"]["S"]
        keys = sorted((k for k in self.items if k[0] == pk and k[1] > after), reverse=not ScanIndexForward)
        if ExclusiveStartKey:
            keys = keys[keys.index((pk, ExclusiveStartKey["sk"]["S"])) + 1:]
        size = min(self.page, Limit or self.page)
        answer = {"Items": [dict(self.items[k]) for k in keys[:size]]}
        if len(keys) > size:
            answer["LastEvaluatedKey"] = {"pk": {"S": pk}, "sk": {"S": keys[size - 1][1]}}
        return answer


def play(title, seen=NOW, station="KEXP", **more):
    return history.entry_for(station, {"title": title, "artist": "Someone", **more}, seen)


class StoreContract:
    """What a Store must do whatever table is under it."""

    def make_table(self):
        raise NotImplementedError

    def setUp(self):
        self.now = NOW
        self.store = store.Store(self.make_table(), clock=lambda: self.now)

    def test_a_ration_is_used_up_and_each_day_has_its_own(self):
        self.assertEqual([self.store.take("search", "2027-01-15", 2) for _ in range(3)], [True, True, False])
        self.assertTrue(self.store.take("search", "2027-01-16", 2))
        self.assertFalse(self.store.take("search", "2027-01-15", 2))

    def test_a_go_can_be_given_back_but_never_more_than_were_taken(self):
        self.store.give_back("login", "7")
        self.assertEqual([self.store.take("login", "7", 2) for _ in range(3)], [True, True, False])
        self.store.give_back("login", "7")
        self.assertEqual([self.store.take("login", "7", 2) for _ in range(2)], [True, False])
        for _ in range(5):
            self.store.give_back("login", "7")
        self.assertEqual([self.store.take("login", "7", 2) for _ in range(3)], [True, True, False])

    def test_the_first_to_say_it_of_a_play_is_the_only_one(self):
        self.assertTrue(self.store.first("a" * 32, "start"))
        self.assertFalse(self.store.first("a" * 32, "start"))
        self.assertTrue(self.store.first("a" * 32, "180"))
        self.assertTrue(self.store.first("b" * 32, "start"))

    def test_totals_are_kept_by_the_quarter_and_read_by_the_day(self):
        quarter = NOW - NOW % store.QUARTER
        self.store.tally(quarter, "plays#One FM")
        self.store.tally(quarter + store.QUARTER - 1, "plays#One FM")
        self.store.tally(quarter, "long#180")
        self.store.put_crowd(quarter + 60, {"looks": 1, "all": [2, 2], "stations": {}})
        day = datetime.fromtimestamp(NOW, timezone.utc).strftime("%Y-%m-%d")
        self.assertEqual(self.store.totals(day), [
            (quarter, "crowd", {"looks": 1, "all": [2, 2], "stations": {}}), (quarter, "long#180", 1), (quarter, "plays#One FM", 2)])
        self.assertEqual(self.store.totals("2020-01-01"), [])

    def test_a_station_is_kept_as_live_made_it(self):
        entry = live.settle(None, NOW + 0.5, {"title": "Puppet", "artist": "SAULT"}, {"title": "Puppet"})
        health = live.settle_health(None, NOW + 0.5, heard={"title": "Puppet"})
        on = {"on_now": {"title": "The Morning Show", "start": NOW, "end": NOW + 3600}}
        self.assertIsNone(self.store.station("KEXP"))
        self.store.put_station("KEXP", entry, health, on)
        self.store.put_station("WYEP", entry, health)
        self.assertEqual(self.store.station("KEXP"), {"entry": entry, "health": health, "on": on, "looked": None})
        self.assertEqual(sorted(self.store.stations()), ["KEXP", "WYEP"])
        self.assertEqual(self.store.stations()["WYEP"]["on"], {})

    def test_every_station_comes_back_however_many_pages_that_takes(self):
        names = [f"Station {n:02d}" for n in range(13)]
        for name in names:
            self.store.put_station(name, {}, {})
        self.assertEqual(sorted(self.store.stations()), names)

    def test_a_job_is_one_runs_at_a_time_until_it_gives_it_back_or_runs_out(self):
        first = self.store.claim("poller", 40)
        self.assertTrue(first)
        self.assertIsNone(self.store.claim("poller", 40))
        self.assertTrue(self.store.claim("another", 40))
        self.store.release("poller", first)
        second = self.store.claim("poller", 40)
        self.assertTrue(second)
        self.now += 42                              # it died without giving it back
        third = self.store.claim("poller", 40)
        self.assertTrue(third)
        self.store.release("poller", second)        # too late: the job is someone else's
        self.assertIsNone(self.store.claim("poller", 40))

    def test_a_claim_can_be_given_another_end_by_its_owner_alone(self):
        first = self.store.claim("turn", 30)
        self.assertTrue(self.store.hold("turn", first, 10))
        self.now += 9
        self.assertIsNone(self.store.claim("turn", 30))
        self.now += 3
        second = self.store.claim("turn", 30)
        self.assertTrue(second)
        self.assertFalse(self.store.hold("turn", first, 100))       # too late: the job is someone else's
        self.now += 32
        self.assertTrue(self.store.claim("turn", 30))
        self.assertFalse(self.store.hold("never claimed", first, 10))

    def test_how_long_a_claim_still_stands(self):
        self.assertEqual(self.store.claimed_for("advert"), 0)
        self.store.claim("advert", 30)
        left = self.store.claimed_for("advert")
        self.assertTrue(30 <= left <= 31)
        self.now += left                        # to the moment it can be had again, no sooner and no later
        self.assertEqual(self.store.claimed_for("advert"), 0)
        self.assertTrue(self.store.claim("advert", 30))

    def test_history_gives_the_newest_plays_oldest_first(self):
        for n in range(15):
            self.store.add_play(play(f"Song {n}", NOW - (15 - n) * 200))
        titles = [e["title"] for e in self.store.recent_plays("KEXP")]
        self.assertEqual(titles, [f"Song {n}" for n in range(5, 15)])
        self.assertEqual([e["title"] for e in self.store.recent_plays("KEXP", limit=3)],
                         ["Song 12", "Song 13", "Song 14"])
        self.assertEqual(self.store.recent_plays("WYEP"), [])

    def test_songs_and_programmes_and_stations_are_kept_apart(self):
        self.store.add_play(play("A song"))
        self.store.add_play(play("A show", kind=PROGRAMME))
        self.store.add_play(play("Elsewhere", station="WYEP"))
        self.assertEqual([e["title"] for e in self.store.recent_plays("KEXP")], ["A song"])
        self.assertEqual([e["title"] for e in self.store.recent_plays("KEXP", PROGRAMME)], ["A show"])

    def test_what_is_read_back_serves_the_song_logs_rules(self):
        first = play("Puppet", NOW - 60)
        self.store.add_play(first)
        again = play("Puppet", NOW)
        self.assertFalse(history.is_new_play(again, self.store.recent_plays("KEXP", history.kind_of(again), 3)))
        self.assertTrue(history.is_new_play(play("Next one"), self.store.recent_plays("KEXP", limit=3)))

    def test_an_expired_play_is_left_out_before_dynamodb_has_deleted_it(self):
        self.store.add_play(play("Old", NOW - 31 * DAY - 1))
        self.store.add_play(play("Kept", NOW - 31 * DAY + 60))
        self.assertEqual([e["title"] for e in self.store.recent_plays("KEXP")], ["Kept"])
        self.assertEqual(self.store.table.query("HISTORY#KEXP#song")[0]["expires"], NOW - 1)

    def test_the_guide_is_kept_a_station_at_a_time(self):
        held = {"shows": [{"title": "Morning", "start": NOW, "end": NOW + 3600}], "tried": NOW, "good": NOW, "error": ""}
        self.assertIsNone(self.store.guide("KEXP"))
        self.store.put_guide("KEXP", held)
        self.assertEqual(self.store.guide("KEXP"), held)
        self.assertEqual(self.store.guides(), {"KEXP": held})

    def test_a_video_found_is_kept_and_a_miss_runs_out(self):
        found = {"found": True, "cached_at": NOW, "result": {"video_id": "abc", "confident": True}}
        missed = {"found": False, "cached_at": NOW}
        self.store.videos.put("puppet sault", found)
        self.store.videos.put("nothing " * 1000, missed)
        self.assertEqual(self.store.videos.get("nothing " * 1000), missed)
        self.now = NOW + youtube.MISS_CACHE_TTL + 1
        self.assertIsNone(self.store.videos.get("nothing " * 1000))
        self.now = NOW + 400 * DAY
        self.assertEqual(self.store.videos.get("puppet sault"), found)      # its id can still be asked about

    def test_a_match_that_is_not_sure_runs_out_with_the_time_it_is_used_for(self):
        unsure = {"found": True, "cached_at": NOW, "result": {"video_id": "abc", "confident": False}}
        self.store.videos.put("puppet sault", unsure)
        self.assertEqual(self.store.videos.get("puppet sault"), unsure)
        self.now = NOW + youtube.MISS_CACHE_TTL + 1
        self.assertIsNone(self.store.videos.get("puppet sault"))

    def test_the_youtube_client_searches_once_for_a_song_it_has_cached(self):
        class Key:
            def read(self):
                return {"api_key": "not-a-real-key"}

            def update(self, change):
                raise AssertionError("searching changes no settings")

        asked = []

        def opener(request, timeout):
            asked.append(request.full_url)
            return 200, b'{"items": []}'

        self.now = youtube.time.time()
        for _ in range(2):
            client = youtube.YouTubeClient(credentials=Key(), cache=self.store.videos, opener=opener)
            self.assertIsNone(client.find_video("SAULT", "Puppet"))
        self.assertEqual(len(asked), 1)


class OnMemoryTable(StoreContract, unittest.TestCase):
    def make_table(self):
        return store.MemoryTable()


class OnDynamoTable(StoreContract, unittest.TestCase):
    def make_table(self):
        self.client = FakeClient()
        return store.DynamoTable(self.client, "table")

    def test_a_query_follows_the_pages_and_stops_at_the_limit(self):
        for n in range(9):
            self.store.add_play(play(f"Song {n}", NOW - (9 - n) * 200))
        self.assertEqual(len(self.store.recent_plays("KEXP", limit=5)), 5)
        self.assertEqual(self.client.queries, 3)

    def test_the_time_to_live_is_a_number_dynamodb_reads(self):
        self.store.add_play(play("Puppet"))
        item, = self.client.items.values()
        self.assertEqual(item["expires"], {"N": str(NOW + 31 * DAY)})

    def test_a_read_is_consistent_only_when_asked(self):
        self.store.recent_plays("KEXP")
        self.store.recent_plays("KEXP", consistent=True)
        self.assertEqual(self.client.consistent, [False, True])

    def test_a_store_without_a_table_name_is_not_opened(self):
        with self.assertRaises(KeyError):
            store.open_store({})


if __name__ == "__main__":
    unittest.main()
