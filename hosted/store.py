"""What the hosted site keeps between Lambda runs, in one DynamoDB table.

`Store` holds the rules (which key, how long to keep it); a table under it only gets, puts and
queries. There are two tables: `MemoryTable` for tests and local work, and `DynamoTable` for AWS.

Every item has `pk` and `sk` (strings), `data` (JSON text) and, when it should be deleted one day,
`expires` (seconds since 1970: DynamoDB's TTL attribute, see template.yaml).

    pk                              sk              data                            kept
    NOW                             <station>       {"entry", "health", "on",       until replaced
                                                     "looked", "badges", "art"},
                                                     and "kept" if it ever left: shelf.py
    HISTORY#<station>#<kind>        <seen>          a line of the song log          31 days; for good once its
                                                                                    station has left: shelf.py
    GUIDE                           <station>       what `Guide.held` gives         until replaced
    VIDEO#<sha256 of the song key>  VIDEO           a `VideoCache` entry            misses 6 hours,
                                                                                    failed searches 5 minutes
    ART#<sha256 of the song key>    ART             {"url"}, "" for no cover art    misses 30 days
    LEASE#<job>                     LEASE           who is at work on the job       until it says so
    REFUSED                         <site>          {"at", "until", "times", "code"}: 2 days after "until"
                                                    a site to leave alone (onair/guest.py)
    COUNT#<what>                    <when>          `used`, a number, and no data   2 days
    LISTEN#<bucket>                 <page's id>     {"slot", "at", "heard",         counts 75 s,
                                                     "marks", "from"}: listeners.py  looked at 10 min
    PLAY#<page's id>                start, <mark>   that it has been counted        1 day
    TOTAL#<day>                     <time>#crowd    {"looks", "all", "stations"}    1 year
                                    <time>#plays#<station>, <time>#long#<mark>      1 year
                                                    `used`, a number, and no data

`<when>` is a day for YouTube searches and a quarter of an hour for wrong passwords (auth.py), whose
`<what>` has a keyed hash of the address in it, never the address. A session is in its cookie only.
`<time>` is the start of a quarter of an hour, "18:45", and it and `<day>` are UTC. `<mark>` is in seconds.

Room for what is not built yet (#95, #96):

    USER#<id>                       PROFILE, YOUTUBE, SAVED#<song key>

DynamoDB deletes expired items "typically within a few days", not at once, so every read leaves
them out itself. Stations are keyed by name, as the Mac's song log is, so moving a station to
another slot keeps its past.

`boto3` is part of the Lambda runtime and is imported only in `dynamo_table`, so this module and
its tests run without it.
"""
import hashlib
import json
import os
import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Mapping, Optional, Tuple

from onair import guest, history, youtube

HISTORY_SECONDS = history.KEEP_DAYS * 24 * 3600
NOW = "NOW"
GUIDE = "GUIDE"
VIDEO = "VIDEO"
ART = "ART"
ART_MISS_SECONDS = 30 * 24 * 3600      # then asked again: a sleeve may have been added since
LEASE = "LEASE"
REFUSED = "REFUSED"
COUNT = "COUNT"
LISTEN = "LISTEN"
PLAY = "PLAY"
PLAY_SECONDS = 24 * 3600
TOTAL = "TOTAL"
CROWD, PLAYS, LONG = "crowd", "plays", "long"      # what is totalled
QUARTER = 15 * 60
TOTAL_SECONDS = 365 * 24 * 3600
NO_LIMIT = 10 ** 9

Item = Dict[str, Any]       # {"sk": str, "data": str, "expires": int or None}


class MemoryTable:
    """The table in a dict, for tests and local work. Nothing is kept after the process ends."""

    def __init__(self):
        self._items: Dict[str, Dict[str, Item]] = {}
        self._lock = threading.Lock()

    def get(self, pk: str, sk: str, consistent: bool = False) -> Optional[Item]:
        item = self._items.get(pk, {}).get(sk)
        return dict(item) if item else None

    def put(self, pk: str, sk: str, data: str, expires: Optional[int] = None) -> None:
        self._items.setdefault(pk, {})[sk] = {"sk": sk, "data": data, "expires": expires}

    def put_if_free(self, pk: str, sk: str, data: str, expires: int, now: int) -> bool:
        """Put the item only where there is none, or one that has run out by `now`. One step that
        nothing can come between."""
        with self._lock:
            held = self._items.get(pk, {}).get(sk)
            if held and (held["expires"] is None or held["expires"] > now):
                return False
            self.put(pk, sk, data, expires)
            return True

    def put_if_same(self, pk: str, sk: str, data: str, expires: int) -> bool:
        """Put the item only where the one there holds this very `data`: a new end for it. One step
        that nothing can come between."""
        with self._lock:
            held = self._items.get(pk, {}).get(sk)
            if not held or held["data"] != data:
                return False
            self.put(pk, sk, data, expires)
            return True

    def count_up(self, pk: str, sk: str, limit: int, expires: int) -> bool:
        """Add one to the count at this key unless it has reached `limit`. One step that nothing can
        come between. True if it was added."""
        with self._lock:
            held = self._items.get(pk, {}).get(sk)
            used = int(held["data"]) if held else 0
            if used >= limit:
                return False
            self.put(pk, sk, str(used + 1), expires)
            return True

    def count_down(self, pk: str, sk: str) -> None:
        """Take one off the count at this key, if there is one. One step, as `count_up` is."""
        with self._lock:
            held = self._items.get(pk, {}).get(sk)
            if held and int(held["data"]) > 0:
                self.put(pk, sk, str(int(held["data"]) - 1), held["expires"])

    def query(self, pk: str, newest_first: bool = False, limit: Optional[int] = None,
              consistent: bool = False, after: str = "") -> List[Item]:
        """The items under `pk` in the order of `sk`, at most `limit` of them, and only those whose
        `sk` comes after `after` when it is given. `consistent` is what a table on AWS needs to be
        asked for; here every read is."""
        items = sorted((item for item in self._items.get(pk, {}).values() if item["sk"] > after),
                       key=lambda item: item["sk"], reverse=newest_first)
        return [dict(item) for item in items[:limit]]


class DynamoTable:
    """The same on a DynamoDB table, through boto3's low-level client (which threads may share).
    Reads are eventually consistent, at half the price, unless one asks for `consistent`."""

    def __init__(self, client, name: str):
        self.client, self.name = client, name

    @staticmethod
    def _item(found: dict) -> Item:
        expires = found.get("expires")
        data = found["data"]["S"] if "data" in found else found["used"]["N"]        # a count has no data
        return {"sk": found["sk"]["S"], "data": data, "expires": int(expires["N"]) if expires else None}

    def get(self, pk: str, sk: str, consistent: bool = False) -> Optional[Item]:
        found = self.client.get_item(TableName=self.name, Key={"pk": {"S": pk}, "sk": {"S": sk}},
                                     ConsistentRead=consistent).get("Item")
        return self._item(found) if found else None

    def put(self, pk: str, sk: str, data: str, expires: Optional[int] = None, **more) -> None:
        item = {"pk": {"S": pk}, "sk": {"S": sk}, "data": {"S": data}}
        if expires is not None:
            item["expires"] = {"N": str(int(expires))}
        self.client.put_item(TableName=self.name, Item=item, **more)

    def put_if_free(self, pk: str, sk: str, data: str, expires: int, now: int) -> bool:
        try:
            self.put(pk, sk, data, expires, ConditionExpression="attribute_not_exists(pk) OR expires <= :now",
                     ExpressionAttributeValues={":now": {"N": str(int(now))}})
        except self.client.exceptions.ConditionalCheckFailedException:
            return False
        return True

    def put_if_same(self, pk: str, sk: str, data: str, expires: int) -> bool:
        try:
            self.put(pk, sk, data, expires, ConditionExpression="#data = :data",      # `data` is a reserved word
                     ExpressionAttributeNames={"#data": "data"}, ExpressionAttributeValues={":data": {"S": data}})
        except self.client.exceptions.ConditionalCheckFailedException:
            return False
        return True

    def count_up(self, pk: str, sk: str, limit: int, expires: int) -> bool:
        try:
            self.client.update_item(
                TableName=self.name, Key={"pk": {"S": pk}, "sk": {"S": sk}},
                UpdateExpression="ADD used :one SET expires = :expires",
                ConditionExpression="attribute_not_exists(used) OR used < :limit",
                ExpressionAttributeValues={":one": {"N": "1"}, ":limit": {"N": str(limit)},
                                           ":expires": {"N": str(int(expires))}})
        except self.client.exceptions.ConditionalCheckFailedException:
            return False
        return True

    def count_down(self, pk: str, sk: str) -> None:
        try:
            self.client.update_item(
                TableName=self.name, Key={"pk": {"S": pk}, "sk": {"S": sk}},
                UpdateExpression="ADD used :less", ConditionExpression="used > :none",
                ExpressionAttributeValues={":less": {"N": "-1"}, ":none": {"N": "0"}})
        except self.client.exceptions.ConditionalCheckFailedException:
            pass

    def query(self, pk: str, newest_first: bool = False, limit: Optional[int] = None,
              consistent: bool = False, after: str = "") -> List[Item]:
        ask: Dict[str, Any] = {"TableName": self.name, "KeyConditionExpression": "pk = :pk",
                               "ExpressionAttributeValues": {":pk": {"S": pk}},
                               "ScanIndexForward": not newest_first, "ConsistentRead": consistent}
        if after:
            ask["KeyConditionExpression"] = "pk = :pk AND sk > :after"
            ask["ExpressionAttributeValues"][":after"] = {"S": after}
        items: List[Item] = []
        while limit is None or len(items) < limit:
            if limit is not None:
                ask["Limit"] = limit - len(items)
            page = self.client.query(**ask)
            items.extend(self._item(found) for found in page.get("Items", []))
            if not page.get("LastEvaluatedKey"):        # one answer holds 1 MB at most
                break
            ask["ExclusiveStartKey"] = page["LastEvaluatedKey"]
        return items


class Store:
    def __init__(self, table, clock: Callable[[], float] = time.time):
        self.table, self._clock = table, clock
        self.videos: youtube.VideoCache = _Videos(self)

    def _live(self, item: Optional[Item]) -> bool:
        return bool(item) and (item["expires"] is None or item["expires"] > self._clock())

    def _get(self, pk: str, sk: str, consistent: bool = False):
        item = self.table.get(pk, sk, consistent=consistent)
        return json.loads(item["data"]) if self._live(item) else None

    def _put(self, pk: str, sk: str, value: dict, expires: Optional[float] = None) -> None:
        data = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        self.table.put(pk, sk, data, None if expires is None else int(expires))

    # ---- what is on air, one item a station --------------------------------------
    def put_station(self, name: str, entry: dict, health: dict, on: Optional[dict] = None,
                    looked: Optional[float] = None, badges: Optional[list] = None,
                    art: Optional[dict] = None, upto: Optional[dict] = None,
                    began: Optional[float] = None) -> None:
        """`entry` and `health` as `live.settle` and `live.settle_health` return them, and `on` as
        `live.on_and_next` does, kept here so that /api/now need not read the whole guide. `looked`
        is when the poller asked, whether or not the feed answered, and `badges` what
        `badges.station_badges` said, which the next round hands back to it. `art` is what the
        poller knows of cover art for the song in `entry`: its `key`, and the `url` found ("" for
        none) or how many `tries` at finding out have failed and how many found it `busy`. `upto` is
        how far its log was kept for good when it was last out of the lineup (shelf.py). `began` is when the
        round that wrote it began, from which the API works out when the next cards are due."""
        item = {"entry": entry, "health": health, "on": on or {}, "looked": looked}
        if began:
            item["began"] = began
        if badges:
            item["badges"] = badges
        if art:
            item["art"] = art
        if upto:
            item["kept"] = {"upto": upto}
        self._put(NOW, name, item)

    def station(self, name: str) -> Optional[dict]:
        return self._get(NOW, name)

    def stations(self) -> Dict[str, dict]:
        """Every station's item by name, in one read."""
        return {item["sk"]: json.loads(item["data"]) for item in self.table.query(NOW) if self._live(item)}

    # ---- cover art ---------------------------------------------------------------
    @staticmethod
    def _art_pk(key: str) -> str:
        return f"{ART}#{hashlib.sha256(key.encode('utf-8')).hexdigest()}"

    def art(self, key: str) -> Optional[str]:
        """The cover art found for a song (`art.Song.key`), "" when there is none, or None when
        nobody has found out."""
        kept = self._get(self._art_pk(key), ART)
        return None if kept is None else kept["url"]

    def put_art(self, key: str, url: str) -> None:
        self._put(self._art_pk(key), ART, {"url": url},
                  expires=None if url else self._clock() + ART_MISS_SECONDS)

    # ---- the song log ------------------------------------------------------------
    def add_play(self, entry: dict) -> None:
        """Keep a line from `history.entry_for`. Ask `history.is_new_play` first, with
        `recent_plays` of the same station and kind."""
        self._put(f"HISTORY#{entry['station']}#{history.kind_of(entry)}", f"{entry['seen']:010d}", entry,
                  expires=entry["seen"] + HISTORY_SECONDS)

    def recent_plays(self, name: str, kind: str = history.SONG, limit: int = history.PER_STATION,
                     consistent: bool = False) -> List[dict]:
        """A station's last `limit` songs (or programmes), oldest first. `consistent` also sees a
        line written a moment ago, at twice the price."""
        items = self.table.query(f"HISTORY#{name}#{kind}", newest_first=True, limit=limit, consistent=consistent)
        return [json.loads(item["data"]) for item in reversed(items) if self._live(item)]

    def log_from(self, name: str, kind: str, after: str, limit: int) -> List[Item]:
        """The next `limit` rows of a station's log as they are in the table, oldest first, from past
        the row `after` ("" for the start). Those that have run out and are still there are among them."""
        return self.table.query(f"HISTORY#{name}#{kind}", limit=limit, after=after)

    def keep_for_good(self, name: str, kind: str, row: Item) -> None:
        """Take the end date off one of those rows."""
        self.table.put(f"HISTORY#{name}#{kind}", row["sk"], row["data"])

    def put_kept(self, name: str, kept: dict) -> None:
        """How far shelf.py is with a station that has left, beside its last card. Once the station
        is back, the poller hands `put_station` its `upto` alone, so it is no longer done."""
        card = self.station(name)
        if card is not None:
            self._put(NOW, name, {**card, "kept": kept})

    # ---- one run at a time -------------------------------------------------------
    def claim(self, job: str, seconds: float) -> Optional[str]:
        """Take `job` for `seconds`: a token for `release`, or None while someone else has it. A run
        that dies without releasing holds it until the seconds are over."""
        token, now = uuid.uuid4().hex, self._clock()
        free = self.table.put_if_free(f"{LEASE}#{job}", LEASE, json.dumps(token), int(now + seconds) + 1, int(now))
        return token if free else None

    def claimed_for(self, job: str) -> float:
        """The seconds until `job` can be claimed. 0 when it can be now."""
        item = self.table.get(f"{LEASE}#{job}", LEASE, consistent=True)
        return max(0.0, item["expires"] - self._clock()) if self._live(item) else 0.0

    def put_off(self, job: str, seconds: float) -> None:
        """Nobody can claim `job` for `seconds` from now, whoever had it."""
        self._put(f"{LEASE}#{job}", LEASE, uuid.uuid4().hex, expires=int(self._clock() + seconds) + 1)

    def release(self, job: str, token: str) -> None:
        """Give `job` back, unless the claim ran out and another run has it by now."""
        if self._get(f"{LEASE}#{job}", LEASE, consistent=True) == token:
            self._put(f"{LEASE}#{job}", LEASE, token, expires=self._clock() - 1)

    def hold(self, job: str, token: str, seconds: float) -> bool:
        """Have the claim on `job` end `seconds` from now, sooner or later than it would have. False when
        it ran out and another run has it by now. Nobody can take the job in between."""
        return self.table.put_if_same(f"{LEASE}#{job}", LEASE, json.dumps(token), int(self._clock() + seconds) + 1)

    # ---- sites that have refused us (onair/guest.py) -----------------------------
    def refusals(self) -> Dict[str, dict]:
        """What each site that refused us said, by site, in one read."""
        return {item["sk"]: json.loads(item["data"]) for item in self.table.query(REFUSED) if self._live(item)}

    def put_refusal(self, site: str, row: Optional[dict]) -> None:
        """`row` as onair/guest.py keeps it, or None once the site has answered again."""
        self._put(REFUSED, site, row or {}, expires=row["until"] + guest.FORGET if row else self._clock() - 1)

    # ---- rationing ---------------------------------------------------------------
    def take(self, what: str, when: str, limit: int) -> bool:
        """One of the `limit` goes at `what` that `when` (a day, say) has. False when they are all used."""
        return self.table.count_up(f"{COUNT}#{what}", when, limit, int(self._clock() + 2 * 24 * 3600))

    def give_back(self, what: str, when: str) -> None:
        """Undo one `take`."""
        self.table.count_down(f"{COUNT}#{what}", when)

    # ---- who is playing (listeners.py) -------------------------------------------
    def put_listening(self, bucket: int, who: str, row: dict, expires: float) -> None:
        self._put(f"{LISTEN}#{bucket}", who, row, expires=expires)

    def listening(self, bucket: int) -> Dict[str, dict]:
        """The rows of one stretch of time, by page."""
        return {item["sk"]: json.loads(item["data"]) for item in self.table.query(f"{LISTEN}#{bucket}")
                if self._live(item)}

    def heard(self, bucket: int, who: str) -> Optional[dict]:
        """One page's row of one stretch of time."""
        return self._get(f"{LISTEN}#{bucket}", who)

    def first(self, who: str, what: str) -> bool:
        """True for the first to say `what` of this play, and for nobody else."""
        now = self._clock()
        return self.table.put_if_free(f"{PLAY}#{who}", what, "true", int(now + PLAY_SECONDS), int(now))

    # ---- totals, by the quarter of an hour (listeners.py, totals.py) -------------
    @staticmethod
    def _quarter(at: float) -> Tuple[str, str]:
        start = datetime.fromtimestamp(at - at % QUARTER, timezone.utc)
        return f"{TOTAL}#{start:%Y-%m-%d}", f"{start:%H:%M}"

    def tally(self, at: float, what: str) -> None:
        """Add one to `what` in the quarter that `at` is in."""
        day, quarter = self._quarter(at)
        self.table.count_up(day, f"{quarter}#{what}", NO_LIMIT, int(at + TOTAL_SECONDS))

    def crowd(self, at: float) -> Optional[dict]:
        day, quarter = self._quarter(at)
        return self._get(day, f"{quarter}#{CROWD}", consistent=True)

    def put_crowd(self, at: float, crowd: dict) -> None:
        day, quarter = self._quarter(at)
        self._put(day, f"{quarter}#{CROWD}", crowd, expires=at + TOTAL_SECONDS)

    def totals(self, day: str) -> List[Tuple[float, str, Any]]:
        """All that is totalled of one day (UTC, "2026-12-23"): the start of the quarter, what, and how many."""
        found = []
        for item in self.table.query(f"{TOTAL}#{day}"):
            if self._live(item):
                quarter, _, what = item["sk"].partition("#")
                start = datetime.fromisoformat(f"{day}T{quarter}:00+00:00").timestamp()
                found.append((start, what, json.loads(item["data"])))
        return found

    # ---- the programme guide -----------------------------------------------------
    def put_guide(self, name: str, held: dict) -> None:
        """`held` is what `schedule.Guide.held` gives: the shows and the guide's health."""
        self._put(GUIDE, name, held)

    def guide(self, name: str) -> Optional[dict]:
        return self._get(GUIDE, name)

    def guides(self) -> Dict[str, dict]:
        return {item["sk"]: json.loads(item["data"]) for item in self.table.query(GUIDE) if self._live(item)}


class _Videos:
    """`onair.youtube.VideoCache` in the table, shared by everyone. A sure match has no end date, so
    that its video can be asked about by id after `youtube.KEPT_SECONDS` instead of searched for
    again: the client does that before using it, and keeps nothing of YouTube's answer but the id.
    Anything else is forgotten after `youtube.MISS_CACHE_TTL` (a search that failed: `FAILED_CACHE_TTL`),
    which is all the client would use it."""

    def __init__(self, store: Store):
        self.store = store

    @staticmethod
    def _pk(key: str) -> str:
        # hashed: a song's title comes from outside, and a DynamoDB key has a size limit
        return f"{VIDEO}#{hashlib.sha256(key.encode('utf-8')).hexdigest()}"

    def get(self, key: str) -> Optional[dict]:
        return self.store._get(self._pk(key), VIDEO)

    def put(self, key: str, entry: dict) -> None:
        sure = bool(entry.get("found")) and bool((entry.get("result") or {}).get("confident"))
        lasts = youtube.FAILED_CACHE_TTL if entry.get("failed") else youtube.MISS_CACHE_TTL
        expires = None if sure else entry["cached_at"] + lasts
        self.store._put(self._pk(key), VIDEO, entry, expires=expires)


def dynamo_table(name: str) -> DynamoTable:
    import boto3            # in the Lambda runtime, and nowhere else it has to be
    from botocore.config import Config
    # its own patience is a minute a try, longer than the poller's whole run
    patience = Config(connect_timeout=2, read_timeout=3, retries={"mode": "standard", "max_attempts": 3})
    return DynamoTable(boto3.client("dynamodb", config=patience), name)


def open_store(env: Mapping[str, str] = os.environ) -> Store:
    """The store a Lambda function uses. TABLE_NAME is set by template.yaml; without it this fails
    rather than keep everything in a memory that is about to be thrown away."""
    return Store(dynamo_table(env["TABLE_NAME"]))
