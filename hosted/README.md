# hosted/: the radio on the internet

The backend of the hosted site (epic #33): AWS Lambda, DynamoDB and EventBridge Scheduler, inside
the permanent free tier. It imports `onair/` as it is and never `house/`. **Nothing has been
deployed**; that is #94.

| File | What it is |
| :--- | :--- |
| `store.py` | What is kept between runs, the key layout, and the two tables: in memory, and DynamoDB |
| `poller.py` | The one-minute poller and the guide refresher |
| `api.py` | The HTTP API behind a Lambda Function URL, the same `/api/*` the page asks the Mac |
| `local.py` | That API on this computer, fed by a real poller, for trying the page (not bundled) |
| `auth.py` | The password gate, and the command that makes its settings; later Google Sign-In (#95) |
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
python3 -m hosted.local --port 8787                   # the API here, needs the internet
```

`hosted.poller` reads every schedule and asks every station once, keeps what it gets in a memory that
is thrown away, and prints one line per station as `/api/now` would give it, with the size of the
item that would be kept. It writes nowhere else.

In a test or a script, `store.Store(store.MemoryTable())` is the whole database. `boto3` comes with
the Lambda runtime and is imported only where the real table is made, so it is not installed here.
A function on AWS opens its store with `store.open_store()`, which needs `TABLE_NAME`.

`hosted.local` serves the API on 127.0.0.1 from a memory store that a real poller keeps filled. It
plays the site's proxy too (it adds a secret of its own, and with `--place "lat,lon,City"` a
listener). To see the page against it, in `web/`:

```sh
ONAIR_TRIAL_URL=http://127.0.0.1:8787 npm run dev:trial
```

Add `--lock` to try the password gate: it makes up a password for that run and prints it. Without it
everyone is let in. The `Secure` cookie needs no help over plain http here: Chrome 159 keeps it on
127.0.0.1 and on localhost, `__Host-` name and all (tried 22 Dec 2026; no other browser was).

The page shows itself as This phone only, because `/api/now` has no `devices`. Share needs
`YOUTUBE_API_KEY` in the environment and says it is not set up without one.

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

## The API

| Asked | Answered |
| :--- | :--- |
| `GET /api/now` | As on the Mac, without `devices` and `switching`. `saved_count` is 0, `youtube.connected` is false, `listener` is the asker's city or `null` |
| `GET /api/history/<slot>`, `/api/guide` | As on the Mac |
| `GET /api/status` | `now`, `version`, `https`, `feeds`, `youtube`; `streamers` is empty and there is no `updates` |
| `GET /api/version` | `commit` and when this instance started |
| `GET /api/saved` | An empty list, until accounts (#95) |
| `POST /api/share` | The song's link and a message, as on the Mac (see below) |
| `POST /api/play/<slot>`, `/api/stop`, `/api/presets/apply`, `/api/save`, `/api/saved/sync`, `/api/youtube/config` | 501 with a sentence saying why |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | See "The password" |
| Anything else | 404 |

Every answer is JSON and `no-store`. A fault gives `Something went wrong` and a line in the log, with
nothing of the request in it.

**The rows** go through `live.station_row` at the time of the request, so a finished song leaves the
card as on the Mac, and the show on air is worked out then from the stored guide.

**`age`** is how late the answer is, not how old: 0 until the next round of the poller is overdue.
The page asks again within seconds when `age` is large, which suits the Mac (it fetches when asked)
and would only cost reads here.

**The proxy (#94 builds it)** sends every request with:

| Header | Value |
| :--- | :--- |
| `x-onair-proxy-secret` | The same secret as the `ProxySecret` parameter of the template (32 characters or more) |
| `x-onair-city` | The visitor's city, as `encodeURIComponent` writes it |
| `x-onair-latitude`, `x-onair-longitude` | Where that is; rounded here to one decimal place |
| `x-onair-address` | The visitor's address (`CF-Connecting-IP`), for counting wrong passwords |

It must pass `Content-Type`, `Cookie` and `Set-Cookie` on and must not pass on any `x-onair-*` header a visitor sends. A request
without the secret gets 403, and a function with no secret set answers 503 to everything: forgetting
it shuts the site, it does not open it. The listener is kept nowhere and logged nowhere.

## The password

One password for everyone (#93). After the proxy's secret, every route but the three `/api/auth` ones
answers 401 without a good session cookie. The 401 of `/api/now` also has `asleep`: each station's slot and
colours, so that the page can draw its keys in their places before the password (`web/README.md`, "The
lock"). No name, song or listener is in it.

The page for this site is built with `VITE_ONAIR_HOSTED=1 npm run build` in `web/` (for #94), so that it
never shows an empty deck before it knows whether it is locked.

| Asked | Answered |
| :--- | :--- |
| `POST /api/auth/login` with `{"password": "..."}` | 200 and the cookie, 401 `Wrong password`, or 429 `Try again later` |
| `POST /api/auth/logout` with `{}` | 200, and this browser's cookie is cleared |
| `GET /api/auth/me` | `{"authenticated": true or false, "mode": "passphrase"}` |

**Setting it** (for #94). Both commands run on Miles's own computer. The first asks for the password
twice without showing it, and takes it from nowhere else, so it is in no shell history, file or log:

```sh
python3 -m hosted.auth password      # prints the PasswordHash parameter
python3 -m hosted.auth key           # prints the CookieKey parameter
```

Treat both as secrets: they belong in the deployment's parameters only. If either is missing or makes
no sense the site answers 503 to everything.

**Changing it, or logging everyone out:** run `python3 -m hosted.auth password` again and deploy with
the new `PasswordHash`. The cookies are signed with a key made from both settings, so every old one
stops working at once, even if the password typed was the same. A new `CookieKey` does it too.
Logging out clears one browser's cookie; nothing about sessions is stored, so a copied cookie works
until it runs out or everyone is logged out.

**The cookie** is `__Host-onair`: signed, `HttpOnly`, `Secure`, `SameSite=Lax`, 30 days, with the day
it runs out inside the signature.

**Guessing.** Wrong passwords are counted in the table in windows of 15 minutes: 10 from one address,
200 from everyone together. One person at one address can therefore only shut out themselves (and
whoever shares that address), for 15 minutes at most. Someone with 20 or more addresses could hold up
new logins for as long as they go on; people already in are never affected. An address is stored only as
a keyed hash that changes every window. All IPv6 addresses of one /56 count as one. At 200 a window,
that is 19,200 guesses a day, so the password has to be long: the command wants 12 characters.

**scrypt** is set to 32 MB and one pass (`n` 2^15, `r` 8): 0.05 s on the Mac. A 256 MB function has
about a seventh of a processor, so it should take most of a second there. That is an estimate, to be
measured in #94; the function's limit is 15 seconds. A login is 2 writes, and 2 more when it is right.

## Cover art

For a song whose station sends none, the poller looks the sleeve up (`onair/art.py`: MusicBrainz and
the Cover Art Archive) after every card is written, for at most 8 seconds a round (`ART_SECONDS`),
and writes what it finds to the station's item and to an `ART#` item shared by everyone. A song it had
no time for, or that MusicBrainz was too busy to answer, is tried by a later round while it is still on;
a catalogue that otherwise fails is tried three times. MusicBrainz allows one request a second per
address and is often busy. The Mac and the poller ask from their own addresses and each keeps its
own pace; Lambda's addresses are shared with strangers, so expect fewer sleeves here than on the Mac
until #94 measures it.

## Share and badges

**Share and the YouTube quota.** A search costs 100 of the day's 10,000 units, and anyone on the site
can press Share. So a song is searched for only when the station named really played it (it is on the
card or among its last 30 songs), at most 60 times a day (`SEARCHES_A_DAY`, counted in the table and
reset at midnight Pacific, when YouTube's quota is), and every answer is kept for everyone. A search
key used elsewhere in the same Google Cloud project shares that quota. With no `YouTubeApiKey` set,
songs already kept still have links and others say song links are not set up.

**Badges** (#183) are worked out by the poller and kept on each station's snapshot, which hands them
back to `badges.station_badges` next round. The season is by the clock of the machine, which is UTC
on Lambda, so it starts and ends a few hours before it does in the house. That is left as it is.

## The table

The key layout is at the top of `store.py`. `expires` is the table's TTL attribute: a line of the
song log goes after 31 days, a song YouTube did not have after 6 hours, a song with no cover art
after 30 days. DynamoDB deletes "within a
few days" of that, so `store.py` filters expired items out of every read.

For later: `youtube.Credentials.update` must be one step that no other update can come between, so
#96 needs a conditional write (a version number on the item), which the tables do not have yet.

## Free tier arithmetic

Permanently free: 25 write and 25 read capacity units (provisioned) and 25 GB. The template takes
20 and 20. One write unit is one item of up to 1 KB a second; one read unit is 4 KB a second read
consistently, or 8 KB eventually consistent. A query is rounded up as a whole. Unused capacity is
banked for up to 300 seconds, which is 6,000 units.

Item sizes below are from real runs over all 13 stations on 22 Dec 2026: a station's snapshot 437
to 1070 bytes, a line of the song log at most 286, a station's guide at most 6.1 KB (35 KB for all
of them: 197 shows, 16 KB without their descriptions). With a description of the full 300 characters
on every show, which is the most the parser keeps, a station's guide would be 11 KB and all of them
77 KB.

**Writes, one round of the poller a minute:**

| Written | Units |
| :--- | :--- |
| The lease, taken and given back | 2 |
| 13 snapshots, counted as 2 KB each (most are under 1 KB) | 26 |
| New song log lines, only when the song has changed | 0 to 13 |
| Cover art: the kept answer and the snapshot again for a song found out (3 units), the snapshot again for one not had (2) | 0 to 39 |
| One round | 28 to 80 |

80 units a minute, with every station on a new song that needs art, is **1.3 a second on average,
against 20 provisioned**. All in the same second, it is 60 over, paid from the bank. The refresher adds about 20 every half hour (the day-by-day
schedules) and about 25 more every six hours; with every description at its longest, about 45 and 40.

**Reads by the poller:** one round is the 13 snapshots (1.5 units), the stored guide (4.5), each
station's last songs read consistently (13, since 10 lines are under 4 KB) and the lease (1): about
**20 units a minute, 0.3 a second**. A new song with no art of its own has one read more for the
kept answer (0.5), 6.5 a minute at the very most. In the badge season (20 Nov to 6 Jan) a station that named no
song, or a programme, has one read more, so at worst **33 a minute, 0.55 a second**. The refresher
reads the guide every five minutes (4.5 units). A guide of 77 KB is 10 units rather than 4.5, which
puts the poller's worst at 39 a minute, 0.65 a second.

**Reads by the API**, per warm instance (measured 22 Dec 2026: `/api/now` 9.8 KB, the stored guide
35 KB):

| Asked | Units |
| :--- | :--- |
| `/api/now`, `/api/status`: the 13 snapshots, kept for 5 seconds | 1.5, at most 0.3 a second |
| The guide, for any of those and `/api/guide`, kept for 60 seconds | 4.5 (10 at 77 KB), at most 0.17 a second |
| `/api/history/<slot>`: a station's last 10 songs | 0.5 (1 for a station with programmes only) |
| `/api/share`: up to 30 songs and the kept answer | 2 |

So the number of pages open does not matter to `/api/now`, only the number of instances: AWS gives
a new account 10 at once, which would read 5 units a second at the very most, guide and all, against
20 provisioned. `/api/history` is asked when someone opens Last 10.

**Writes by the API** are Share's (a count and the kept answer, at most 60 of each a day) and the
gate's (2 to 4 a login; an instance that has been told an address is out of tries stops asking). The
API also needs `dynamodb:UpdateItem`, for the count.

**Function time:** the free tier is 400,000 GB-s a month. At 256 MB, 43,200 rounds of about 3
seconds are 32,000, and 346,000 even if every round ran to 32 seconds, past which no cover art is
looked for (`ART_BY`). The refresher's 8,640 runs,
nearly all of them reading nothing, are a few thousand.

**Storage:** if every station logged something every minute for 31 days, that is 580,000 lines of
under 400 bytes, about 0.23 GB of 25.
