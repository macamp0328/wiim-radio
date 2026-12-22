# hosted/: the radio on the internet

The backend of the hosted site (epic #33): AWS Lambda, DynamoDB and EventBridge Scheduler, inside
the permanent free tier. It imports `onair/` as it is and never `house/`. **Nothing has been
deployed**; that is #94.

| File | What it is |
| :--- | :--- |
| `store.py` | What is kept between runs, the key layout, and the two tables: in memory, and DynamoDB |
| `poller.py` | The one-minute poller and the guide refresher |
| `api.py` | The HTTP API behind a Lambda Function URL (stub until #92) |
| `auth.py` | The password gate, later Google Sign-In (#93, #95) |
| `package.py` | Makes the Lambda bundle |
| `template.yaml` | The AWS SAM template: one table, three functions, two schedules, their roles and logs |
| `tests/` | Offline tests, run by `python3 dev.py check` |

## Working on it

No AWS account, Docker, network or installed packages:

```sh
python3 dev.py check                                  # everything, these tests included
python3 runtests.py hosted/tests/test_store.py        # one file
python3 -m hosted.package                             # the bundle, in hosted/build/
python3 -m hosted.poller                              # one real round, needs the internet
```

The last one reads every schedule and asks every station once, keeps what it gets in a memory that
is thrown away, and prints one line per station as `/api/now` would give it, with the size of the
item that would be kept. It writes nowhere else.

In a test or a script, `store.Store(store.MemoryTable())` is the whole database. `boto3` comes with
the Lambda runtime and is imported only where the real table is made, so it is not installed here.
A function on AWS opens its store with `store.open_store()`, which needs `TABLE_NAME`.

The Mac's update gate runs `tests/` only, so nothing here can hold back the local dashboard.

## The poller and the refresher

Both are in `poller.py`. What to make of an answer is decided by `onair/`, as on the Mac: a feed is
tried twice (`live.ask`), the guide names the show (`live.with_guide_show`), a failing feed keeps
its card for five minutes (`live.settle`), and `history.is_new_play` says what is a new song.

- **The poller runs every minute** and asks all stations at once. It waits 25 seconds for them (the
  function has 40). A station that has not answered counts as a failed look, the others are written,
  and the slow one is not asked again while its request is still open.
- **Overlapping runs:** a run holds a lease in the table (`Store.claim`), and a second run that
  finds it taken does nothing. A run that dies holds it for 40 seconds, the function's own limit.
- **The song log:** the log is read with a consistent read, so a run that follows another sees its
  lines, and a station's line is written before its snapshot. A run that dies half way can neither
  lose a song that is still on nor log one twice.
- **The refresher runs every five minutes** and reads only the schedules that are due by the Mac's
  own rule (`schedule.Guide.due`): day-by-day ones every half hour, weekly ones every six hours, a
  failed one after five minutes. One that gives nothing keeps the shows stored before.

WFUV publishes no start time for the show on air. A refresher that has just started recalls it from
the stored schedule; with nothing stored, as on the very first run, it takes the top of the hour.

## The table

The key layout is at the top of `store.py`. `expires` is the table's TTL attribute: a line of the
song log goes after 31 days, a song YouTube did not have after 6 hours. DynamoDB deletes "within a
few days" of that, so `store.py` filters expired items out of every read.

For later: `youtube.Credentials.update` must be one step that no other update can come between, so
#96 needs a conditional write (a version number on the item), which the tables do not have yet.

## Free tier arithmetic

Permanently free: 25 write and 25 read capacity units (provisioned) and 25 GB. The template takes
20 and 20. One write unit is one item of up to 1 KB a second; one read unit is 4 KB a second read
consistently, or 8 KB eventually consistent. A query is rounded up as a whole. Unused capacity is
banked for up to 300 seconds, which is 6,000 units.

Item sizes below are from real runs over all 13 stations on 22 Dec 2026: a station's snapshot 437
to 1070 bytes, a line of the song log at most 286, a station's guide at most 2.3 KB (16 KB for all
of them).

**Writes, one round of the poller a minute:**

| Written | Units |
| :--- | :--- |
| The lease, taken and given back | 2 |
| 13 snapshots, counted as 2 KB each (most are under 1 KB) | 26 |
| New song log lines, only when the song has changed | 0 to 13 |
| One round | 28 to 41 |

41 units a minute is **0.7 a second on average, against 20 provisioned**. All in the same second,
it is 21 over, paid from the bank. The refresher adds about 20 every half hour (the day-by-day
schedules) and 4 more every six hours.

**Reads:** one round is the 13 snapshots (1.5 units), the stored guide (2), 13 short histories
read consistently (13) and the lease (1): about **18 units a minute, 0.3 a second**. The refresher
reads the guide every five minutes (2 units).

`/api/now` is one query of the snapshots: under 12 KB, so **1.5 units**. A page asking every 30
seconds uses 0.05 a second, and 20 provisioned carry about 390 pages open at once beside the
poller (170 if the snapshots doubled). `/api/guide` is 2.5 units and only asked when the guide is
open.

**Function time:** the free tier is 400,000 GB-s a month. At 256 MB, 43,200 rounds of about 3
seconds are 32,000, and 325,000 even if every round took 30 seconds. The refresher's 8,640 runs,
nearly all of them reading nothing, are a few thousand.

**Storage:** if every station logged something every minute for 31 days, that is 580,000 lines of
under 400 bytes, about 0.23 GB of 25.
