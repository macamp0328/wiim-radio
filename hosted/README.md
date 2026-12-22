# hosted/: the radio on the internet

The backend of the hosted site (epic #33): AWS Lambda, DynamoDB and EventBridge Scheduler, inside
the permanent free tier. It imports `onair/` as it is and never `house/`. **Nothing has been
deployed**; that is #94.

| File | What it is |
| :--- | :--- |
| `store.py` | What is kept between runs, the key layout, and the two tables: in memory, and DynamoDB |
| `poller.py` | The one-minute poller and the guide refresher (stubs until #91) |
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
```

In a test or a script, `store.Store(store.MemoryTable())` is the whole database. `boto3` comes with
the Lambda runtime and is imported only where the real table is made, so it is not installed here.
A function on AWS opens its store with `store.open_store()`, which needs `TABLE_NAME`.

The Mac's update gate runs `tests/` only, so nothing here can hold back the local dashboard.

## The table

The key layout is at the top of `store.py`. `expires` is the table's TTL attribute: a line of the
song log goes after 31 days, a song YouTube did not have after 6 hours. DynamoDB deletes "within a
few days" of that, so `store.py` filters expired items out of every read.

For later: `youtube.Credentials.update` must be one step that no other update can come between, so
#96 needs a conditional write (a version number on the item), which the tables do not have yet.

## Free tier arithmetic

Permanently free: 25 write and 25 read capacity units (provisioned) and 25 GB. The template takes
20 and 20. One write unit is one item of up to 1 KB a second; one read unit is 4 KB a second, or
8 KB eventually consistent. A query is rounded up as a whole. Unused capacity is banked for up to
300 seconds, which is 6,000 units.

Item sizes below are from one read of all 13 stations' real feeds and schedules on 22 Dec 2026: a
station's snapshot 380 to 1005 bytes, a line of the song log at most 286, a station's guide at most
2.3 KB (16 KB for all of them).

**Writes, one round a minute over all 13 stations:**

| Written | Units |
| :--- | :--- |
| 13 snapshots, counted as 2 KB each (the largest today is just under 1 KB) | 26 |
| New song log lines, at most one a station | 0 to 13 |
| One round | 26 to 39 |

39 units a minute is **0.65 a second on average, against 20 provisioned**. All in the same second,
it is 19 over, paid from the bank. The guide, every 6 hours, adds about 24.

**Reads:** `/api/now` is one query of the 13 snapshots: under 9 KB, so **1.5 units**. A page asking
every 30 seconds uses **0.05 a second**, and 20 provisioned carry 400 pages open at once (170 if
the snapshots doubled). The poller's round reads the same query and 13 short histories, about 8
units a minute. `/api/guide` is 2.5 units and only asked when the guide is open.

**Storage:** if every station logged something every minute for 31 days, that is 580,000 lines of
under 400 bytes, about 0.23 GB of 25.
