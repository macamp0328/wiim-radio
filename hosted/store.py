"""What the hosted site keeps between Lambda runs, in one DynamoDB table.

`Store` holds the rules (which key, how long to keep it); a table under it only gets, puts and
queries. There are two tables: `MemoryTable` for tests and local work, and `DynamoTable` for AWS.

Every item has `pk` and `sk` (strings), `data` (JSON text) and, when it should be deleted one day,
`expires` (seconds since 1970: DynamoDB's TTL attribute, see template.yaml).

    pk                              sk              data                            kept
    NOW                             <station>       {"entry", "health", "on"}       until replaced
    HISTORY#<station>#<kind>        <seen>          a line of the song log          31 days
    GUIDE                           <station>       what `Guide.held` gives         until replaced
    VIDEO#<sha256 of the song key>  VIDEO           a `VideoCache` entry            misses 6 hours

Room for what is not built yet (#93, #95, #96):

    USER#<id>                       PROFILE, YOUTUBE, SAVED#<song key>
    SESSION#<id>                    SESSION

DynamoDB deletes expired items "typically within a few days", not at once, so every read leaves
them out itself. Stations are keyed by name, as the Mac's song log is, so moving a station to
another slot keeps its past.

`boto3` is part of the Lambda runtime and is imported only in `dynamo_table`, so this module and
its tests run without it.
"""
import hashlib
import json
import os
import time
from typing import Any, Callable, Dict, List, Mapping, Optional

from onair import history, youtube

HISTORY_SECONDS = history.KEEP_DAYS * 24 * 3600
NOW = "NOW"
GUIDE = "GUIDE"
VIDEO = "VIDEO"

Item = Dict[str, Any]       # {"sk": str, "data": str, "expires": int or None}


class MemoryTable:
    """The table in a dict, for tests and local work. Nothing is kept after the process ends."""

    def __init__(self):
        self._items: Dict[str, Dict[str, Item]] = {}

    def get(self, pk: str, sk: str) -> Optional[Item]:
        item = self._items.get(pk, {}).get(sk)
        return dict(item) if item else None

    def put(self, pk: str, sk: str, data: str, expires: Optional[int] = None) -> None:
        self._items.setdefault(pk, {})[sk] = {"sk": sk, "data": data, "expires": expires}

    def query(self, pk: str, newest_first: bool = False, limit: Optional[int] = None) -> List[Item]:
        """The items under `pk` in the order of `sk`, at most `limit` of them."""
        items = sorted(self._items.get(pk, {}).values(), key=lambda item: item["sk"], reverse=newest_first)
        return [dict(item) for item in items[:limit]]


class DynamoTable:
    """The same on a DynamoDB table, through boto3's low-level client (which threads may share).
    Reads are eventually consistent, at half the price: the poller writes a minute before it reads
    its own writes back."""

    def __init__(self, client, name: str):
        self.client, self.name = client, name

    @staticmethod
    def _item(found: dict) -> Item:
        expires = found.get("expires")
        return {"sk": found["sk"]["S"], "data": found["data"]["S"], "expires": int(expires["N"]) if expires else None}

    def get(self, pk: str, sk: str) -> Optional[Item]:
        found = self.client.get_item(TableName=self.name, Key={"pk": {"S": pk}, "sk": {"S": sk}}).get("Item")
        return self._item(found) if found else None

    def put(self, pk: str, sk: str, data: str, expires: Optional[int] = None) -> None:
        item = {"pk": {"S": pk}, "sk": {"S": sk}, "data": {"S": data}}
        if expires is not None:
            item["expires"] = {"N": str(int(expires))}
        self.client.put_item(TableName=self.name, Item=item)

    def query(self, pk: str, newest_first: bool = False, limit: Optional[int] = None) -> List[Item]:
        ask: Dict[str, Any] = {"TableName": self.name, "KeyConditionExpression": "pk = :pk",
                               "ExpressionAttributeValues": {":pk": {"S": pk}},
                               "ScanIndexForward": not newest_first}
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

    def _get(self, pk: str, sk: str) -> Optional[dict]:
        item = self.table.get(pk, sk)
        return json.loads(item["data"]) if self._live(item) else None

    def _put(self, pk: str, sk: str, value: dict, expires: Optional[float] = None) -> None:
        data = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        self.table.put(pk, sk, data, None if expires is None else int(expires))

    # ---- what is on air, one item a station --------------------------------------
    def put_station(self, name: str, entry: dict, health: dict, on: Optional[dict] = None) -> None:
        """`entry` and `health` as `live.settle` and `live.settle_health` return them, and `on` as
        `live.on_and_next` does, kept here so that /api/now need not read the whole guide."""
        self._put(NOW, name, {"entry": entry, "health": health, "on": on or {}})

    def station(self, name: str) -> Optional[dict]:
        return self._get(NOW, name)

    def stations(self) -> Dict[str, dict]:
        """Every station's item by name, in one read."""
        return {item["sk"]: json.loads(item["data"]) for item in self.table.query(NOW) if self._live(item)}

    # ---- the song log ------------------------------------------------------------
    def add_play(self, entry: dict) -> None:
        """Keep a line from `history.entry_for`. Ask `history.is_new_play` first, with
        `recent_plays` of the same station and kind."""
        self._put(f"HISTORY#{entry['station']}#{history.kind_of(entry)}", f"{entry['seen']:010d}", entry,
                  expires=entry["seen"] + HISTORY_SECONDS)

    def recent_plays(self, name: str, kind: str = history.SONG, limit: int = history.PER_STATION) -> List[dict]:
        """A station's last `limit` songs (or programmes), oldest first."""
        items = self.table.query(f"HISTORY#{name}#{kind}", newest_first=True, limit=limit)
        return [json.loads(item["data"]) for item in reversed(items) if self._live(item)]

    # ---- the programme guide -----------------------------------------------------
    def put_guide(self, name: str, held: dict) -> None:
        """`held` is what `schedule.Guide.held` gives: the shows and the guide's health."""
        self._put(GUIDE, name, held)

    def guide(self, name: str) -> Optional[dict]:
        return self._get(GUIDE, name)

    def guides(self) -> Dict[str, dict]:
        return {item["sk"]: json.loads(item["data"]) for item in self.table.query(GUIDE) if self._live(item)}


class _Videos:
    """`onair.youtube.VideoCache` in the table, shared by everyone. A song not found is forgotten
    after `youtube.MISS_CACHE_TTL`; one that was found is kept."""

    def __init__(self, store: Store):
        self.store = store

    @staticmethod
    def _pk(key: str) -> str:
        # hashed: a song's title comes from outside, and a DynamoDB key has a size limit
        return f"{VIDEO}#{hashlib.sha256(key.encode('utf-8')).hexdigest()}"

    def get(self, key: str) -> Optional[dict]:
        return self.store._get(self._pk(key), VIDEO)

    def put(self, key: str, entry: dict) -> None:
        expires = None if entry.get("found") else entry["cached_at"] + youtube.MISS_CACHE_TTL
        self.store._put(self._pk(key), VIDEO, entry, expires=expires)


def dynamo_table(name: str) -> DynamoTable:
    import boto3            # in the Lambda runtime, and nowhere else it has to be
    return DynamoTable(boto3.client("dynamodb"), name)


def open_store(env: Mapping[str, str] = os.environ) -> Store:
    """The store a Lambda function uses. TABLE_NAME is set by template.yaml; without it this fails
    rather than keep everything in a memory that is about to be thrown away."""
    return Store(dynamo_table(env["TABLE_NAME"]))
