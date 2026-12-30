# hosted/: the radio on the internet

The backend of the hosted site (epic #33): AWS Lambda, DynamoDB and EventBridge Scheduler, inside
the permanent free tier. It imports `onair/` as it is and never `house/`. **It is live
since 22 Dec 2026**: [`docs/going-live.md`](../docs/going-live.md) is Miles's list for it (#94), and "Deploying" below is how it works.

| File | What it is |
| :--- | :--- |
| `store.py` | What is kept between runs, the key layout, and the two tables: in memory, and DynamoDB |
| `poller.py` | The one-minute poller and the guide refresher |
| `shelf.py` | Keeps the songs of a station that has left the lineup |
| `api.py` | The HTTP API behind a Lambda Function URL, the same `/api/*` the page asks the Mac |
| `listeners.py` | How many are listening to each station right now, and the totals ("Listener counts") |
| `totals.py` | The command that prints those totals (not bundled) |
| `local.py` | That API on this computer, fed by a real poller, for trying the page (not bundled) |
| `auth.py` | The password gate, and the command that makes its settings; later Google Sign-In (#95) |
| `package.py` | Makes the Lambda bundle |
| `template.yaml` | The AWS SAM template: one table, three functions, two schedules, their roles and logs |
| `first.yaml` | What is made before it: the budget alert and the bucket for the code |
| `deploy.py` | Makes, changes, takes back and deletes all of it, asking first (not bundled) |
| `autodeploy.py` | What GitHub does after a merge, and `wait` (not bundled) |
| `github.yaml` | The role on AWS that GitHub may take for that |
| `wrangler/` | Cloudflare's wrangler for GitHub, pinned with all it needs |
| `check_site.py` | Is the live site well? Reads only (not bundled) |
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

Run on the Mac, `hosted.poller` and `hosted.local` ask the stations from the dashboard's address, so both start with
what the dashboard there has been refused (`refusals.json`, read and never written) and wait it out (#539).
It is read once: `hosted.local` goes on polling, sees no refusal that the dashboard gets later, and counts its pages
by itself, so restart it then, and do not leave it running for nothing.

`hosted.poller` reads every schedule and asks every station once, keeps what it gets in a memory that
is thrown away, and prints one line per station as `/api/now` would give it, with the size of the
item that would be kept. It writes nowhere else.

In a test or a script, `store.Store(store.MemoryTable())` is the whole database. `boto3` comes with
the Lambda runtime and is imported only where the real table is made, so it is not installed here.
A function on AWS opens its store with `store.open_store()`, which needs `TABLE_NAME`.

`hosted.local` serves the API on 127.0.0.1 from a memory store that a real poller keeps filled. It
plays the site's proxy too (it adds a secret of its own, and with `--place "lat,lon,City"` a
listener; `--no-proxy` leaves that part to the real one, see "The proxy"). To see the page against it, in `web/`:

```sh
ONAIR_TRIAL_URL=http://127.0.0.1:8787 npm run dev:trial
```

Add `--lock` to try the password gate: it makes up a password for that run and prints it. `--lock --open` is the
same gate with its door open ("The door"). Without either there is no gate and everyone is let in. The `Secure` cookie needs no help over plain http here: Chrome 159 keeps it on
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
- **Stations that take turns** (those on Spinitron, which wants 10 seconds between two requests) are asked
  one after another beside the rest, and written as they come: about 12 seconds a round for two of them, in
  which nobody else's card waits and the others' cover art is looked for. The one looked at longest ago goes first, so one that missed its turn on a slow round
  (the log names it) is first in the next. WMSE, whose stream is read too, is given 30 seconds' start in that line
  (`HEAD_START`), so that on an ordinary round it goes first and its second look comes far enough after, and one that missed its turn still goes ahead of it. The functions take turns there with each other too, through a lease
  (`turn at spinitron.com`), and a site that refuses us is remembered in the table (`REFUSED`) and left
  alone (`onair/guest.py`).
- **After a refusal Spinitron is asked less often** (`guest.SLOWER`, #489): each station's page every 3 minutes,
  until 6 hours pass with no refusal, and a second refusal in that time waits twice as long. The pace is kept in
  the table (`REFUSED`, and a lease for each page), so a new copy keeps to it. A station whose page is not due is
  passed up: nothing is written as failed, its card stays, and WMSE's stream is still read. The poller's log says
  "every 3 min" when it slows and "at the usual pace again" when it stops; search for those to see if it helps.
- **A second look** (`SECOND_LOOK`) comes 26 seconds after the first, for the stations that may be asked twice a minute
  (`nowplaying.may_look_twice`: not those on Spinitron, KALX, WXYC or WNXP). WMSE's stream is its own and not Spinitron's, so
  that alone is looked at again (`live.listen_again`). It writes only the cards that changed, and one that
  fails is dropped. `/api/now` says when the next cards are due (`next_look`, from `CARDS_KEPT`), and the page asks 1 to 4 seconds
  after that, so a new song on those stations waits 40 seconds at most where it was 90, for the same number of requests.
- **A stream that opens with an advert** (WNXP) plays it to every listener it does not know. It goes by address, and AWS
  gives each new instance another, at a deploy and by itself every few hours. So all instances give it one name (`poller.LISTENER`, sent as
  `listenerId`), and are one listener: asked once a minute, it plays no other advert. The half hour between two adverts
  (`nowplaying.ADVERT_EVERY`) is a lease that all instances go by. A new one looks at it before it connects at all, and waits for its end
  unless the advert was sat through under that name (`guest.now_known`). An advert met all the same is left at once, and then all wait half
  an hour. **That the name also counts from another address has only been tried with another `User-Agent`** (26 Dec 2026). If it does not, the first
  new instance finds out: the log says "a new copy was not known by its name", and for a day new ones wait as if they had none
  (`guest.DOUBT`). If that line keeps coming, take the name out. A deploy that changes nothing of the poller's leaves it running: it has a bundle of its own (`package.poller_key`), with no commit in it. Until
  25 Dec 2026 every deploy replaced it. (Before #340 each new instance began the half hour again.) The log says "The advert at ...: left alone
  for N min" when that happens.
- **Overlapping runs:** a run holds a lease in the table (`Store.claim`), and a second run that
  finds it taken does nothing. A run that dies holds it for 40 seconds, the function's own limit.
- **The song log:** the log is read with a consistent read, so a run that follows another sees its
  lines, and a station's line is written before its snapshot. A run that dies half way can neither
  lose a song that is still on nor log one twice.
- **The refresher runs every five minutes** and reads only the schedules that are due by the Mac's
  own rule (`schedule.Guide.due`): day-by-day ones every half hour, weekly ones every six hours, a
  failed one after five minutes. One that gives nothing keeps the shows stored before.

A station whose page gives no start time for the show on air (WFUV, off the air here since #257) gets it from
the stored schedule when a refresher has just started, else the top of the hour.

## The API

| Asked | Answered |
| :--- | :--- |
| `GET /api/now` | As on the Mac, without `devices` and `switching`. `saved_count` is 0, `youtube.connected` is false, `listener` is the asker's city or `null`, and `abroad` is `true` for one outside the USA (absent otherwise). A row has `listeners` when somebody is ("Listener counts") |
| `GET /api/history/<slot>`, `/api/guide` | As on the Mac |
| `GET /api/status` | `now`, `version`, `feeds`, `youtube`; `streamers` is empty and there is no `updates` |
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

**The proxy** is `web/functions/api/[[path]].ts`, a Cloudflare Pages Function. It sends every request with:

| Header | Value |
| :--- | :--- |
| `x-onair-proxy-secret` | The same secret as the `ProxySecret` parameter of the template (32 characters or more) |
| `x-onair-country` | The visitor's country, two letters. Outside the USA and its territories `/api/now` says `"abroad": true`, and nobody there is told to get an antenna (#307). It limits nothing |
| `x-onair-region` | The visitor's state, two letters, sent in the USA only. `/api/now` says it back as `"state"` and the page picks that state's NPR station by it (#38). Kept and logged nowhere |
| `x-onair-city` | The visitor's city, as `encodeURIComponent` writes it |
| `x-onair-latitude`, `x-onair-longitude` | Where that is; rounded here to one decimal place |
| `x-onair-address` | The visitor's address (`CF-Connecting-IP`), for counting wrong passwords, and how many listen from one address |
| `x-onair-listening` | Only while a page plays: the page's `X-Listening`, when it has exactly that shape |

It makes its request afresh: of a visitor's own headers only `Content-Type`, `Cookie` and a well-shaped `X-Listening` (under its `x-onair-` name) go through, so nobody can
write an `x-onair-*` one, and of the answer's only `Set-Cookie`. It takes GET and POST, paths of letters, digits and dashes, and
4 KB of body; it drops what follows a question mark, follows no redirect, gives up after 14 seconds (20 for a POST) and logs
nothing. An answer that is not `api.py`'s own (AWS out of room, or switched off) becomes a 503 in plain words. It never sends a 502 or 504, not even one of `api.py`'s: at a domain
of its own Cloudflare puts its own text in place of those. Its settings
are two secrets of the Pages project, `ONAIR_API_URL` and `ONAIR_PROXY_SECRET`: without good ones it answers 503. A request
without the secret gets 403, and a function with no secret set answers 503 to everything: forgetting
it shuts the site, it does not open it. A third, `ONAIR_CHECK_SECRET`, is for the Pages project's own addresses, which are not under the domain's rules at
Cloudflare: there only the check after a deploy is answered, and all others get 403 (#310). The domain never looks at it, and without
it every address is answered. The listener is kept nowhere and logged nowhere.

## Listener counts

The number on a station's key, and on its place on the signal map and the screensaver (#98, #278):
the pages whose phone or browser is really playing it, on the
public site only. The house is not counted and the Mac's dashboard sends nothing.

A page that is playing adds `X-Listening: <slot>.<id>` to the `/api/now` it already asks every 30
seconds, also with the screen locked, and asks once more as it starts, moves or stops (`0.<id>`). The
id is 32 random hex digits, held in the page's memory only and forgotten at the stop, so the next play
is somebody new and one page counts once. A page that goes away without a word is gone 75 seconds
later. A stream that has not made a sound yet counts for nothing, and a short stall is not a stop.

**What is kept for a while**, so that the counting can be done:

| Row | Holds | Used for |
| :--- | :--- | :--- |
| `LISTEN#`: each id, in each 90-second stretch | The id, the station's slot, the time, how long this play has been heard, how many of the marks it passed, and a keyed hash of the address | 75 seconds to count it, 10 minutes to know a page that comes back |
| `PLAY#`: each id | That its start, and each mark, was counted | A day |

No address, no name, no cookie, nothing about the device, and nothing in any log. DynamoDB deletes both "within a few days" after
that. Until then someone signed in to the AWS account could follow one id from stretch to stretch, so: which stations one unnamed
play went through, and when; and which plays came from one address in the same 15 minutes. The hash is made as for wrong passwords
("The password"), is another one every 15 minutes, and is never the same as the password's. It hides an address from whoever
sees the table, not from someone who also has the site's `CookieKey` and tries every address.

**What is kept for a year** (#270) is totals only, in quarters of an hour (`TOTAL#<day>`, UTC), and then it is deleted by itself.
No id and no hash is in them:

- plays begun, for each station (the one the play began on);
- plays that passed 3 minutes, 30 minutes and 2 hours (`MARKS`), in the quarter in which they did;
- how many were listening at once, average and highest, for each station and for all together.

Miles reads them, signed in to AWS as for `hosted.deploy`. It changes nothing; days are by his computer's clock:

```sh
python3 -m hosted.totals                 # the last 7 days, against the launch goal (#283)
python3 -m hosted.totals --days 30
```

**How sure the totals are**

- **A play** is one id from its start to its stop, through any change of station. It counts once at its start and once at each mark,
  whichever instances of the function its words reach: each of those is claimed by a write that only one can win (`Store.first`).
- **How long** is the time between a page's words by the server's clock. A page cannot say how long it has listened, and a silence
  counts for 75 seconds at most. A page that is back within about 10 minutes goes on with its time. After a longer silence its time starts
  again, and it still counts nowhere twice. A page closed without a word is missing up to its last 30 seconds.
- **Average and highest** come from the poller, which looks once a minute, also when nobody listens. A peak between two looks is not seen.
- **A play that is asked for but not counted** (over a limit, below) is in no total.

**Made-up listeners.** Whoever is let in can make ids up. So 20 at most are counted from one address at once (`MOST_HERE`), which leaves
room for a household, an office, and phones that share the address of a mobile network, and 300 in all (`MOST`). All IPv6 addresses of one
/56 are one. A play that has stopped keeps its place for 75 seconds, so pressing Play and Stop by turns makes no more than 20 plays in that
time. Over the limit the music plays on and the cards still come; the page is just not counted until there is room. The limit
is worked out from the rows an instance has read, up to 10 seconds old. So ids sent through several instances in the same moment can get past it,
to 20 for each instance at the very most; the newest of them are then refused, and gone 75 seconds later, but their starts stay in the
total. Someone with many addresses can still make up as many as `MOST`.

**Cost.** Of the 20 write units a second:

| When | Units |
| :--- | :--- |
| Each playing page, every 30 seconds | 1 |
| A start | 3: the page's row, its claim, the total |
| A move or a stop | 1 |
| Each of the three marks | 2 |
| The poller's look, once a minute | 1 |

So 300 at once are 10 a second, beside the poller's 3. If all 300 also came new every 75 seconds, which only a flood does, that is
12 for their starts and 4 for their stops: 16, and still inside. Pages that change station every 3 seconds without end could use up more. The
fifty of the launch goal are under 2 a second. A page that is refused writes nothing. Reads are shared: each warm instance reads two stretches
at most once in 10 seconds, about 6 units each with 300 pages, so 1.2 a second an instance and 12 with all 10 busy, and the poller
reads them once a minute with the quarter's sums (13 units at that size). A page that an instance does not know costs up to 8 half units more, and
that is rare. One that only says it stopped costs 1 at most, and an instance looks for 10 of those (`STOPS_LOOKED_FOR`) in the same 10 seconds. A day of `hosted.totals` is a few units. Kept for a year, the totals are at most about 600,000 items of some 100 bytes: under 0.1 GB of 25.

The requests are the ones a playing page already makes, so the ceiling stays the free requests under "What it costs", not
the table: at 120 an hour for each listener, Cloudflare's day is about 830 listener-hours and Lambda's
month about 7,900. No change to `template.yaml` or to any permission.

## The password

One password for everyone (#93). After the proxy's secret, every route but the three `/api/auth` ones
answers 401 without a good session cookie. The 401 of `/api/now` also has `asleep`: each station's slot and
colours, so that the page can draw its keys in their places before the password (`web/README.md`, "The
lock"). No name, song or listener is in it.

The page for this site is built with `npm run build:hosted` in `web/` (which sets `VITE_ONAIR_HOSTED=1`), so that it
never shows an empty deck before it knows whether it is locked.

| Asked | Answered |
| :--- | :--- |
| `POST /api/auth/login` with `{"password": "..."}` | 200 and the cookie, 401 `Wrong password`, or 429 `Try again later` |
| `POST /api/auth/logout` with `{}` | 200, and this browser's cookie is cleared |
| `GET /api/auth/me` | `{"authenticated": true or false, "mode": "passphrase"}` |

**Setting it.** `python3 -m hosted.deploy` asks for the password and makes both settings by itself. By hand, on Miles's own computer: the first of these asks for the password
twice without showing it, and takes it from nowhere else, so it is in no shell history, file or log:

```sh
python3 -m hosted.auth password      # prints the PasswordHash parameter
python3 -m hosted.auth key           # prints the CookieKey parameter
```

Treat both as secrets: they belong in the deployment's parameters only. If either is missing or makes
no sense the site answers 503 to everything.

**Changing it, or logging everyone out:** `python3 -m hosted.deploy api --new-password`. The cookies are signed with a key made from both settings, so every old one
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
about a seventh of a processor, so it should take most of a second there. That is an estimate: `check_site`
says how long a login took on the live site; the function's limit is 15 seconds. A login is 2 writes, and 2 more when it is right.

## The door

Whether the site wants its password at all (#280). It does, unless Miles has said otherwise:

```sh
python3 -m hosted.deploy open        # no password any more
python3 -m hosted.deploy shut        # the password again, the same one as before
```

- **The setting** is the parameter `Door` of `template.yaml`, which reaches the API as `DOOR`. Only the exact word `open` opens. Missing,
  misspelt or anything else is shut, and so is a site without its password or cookie key (503). The commands change that one
  setting with the template that is live, so no code goes up.
- **Open:** every `/api/*` read answers without a cookie, so the page goes from its dark sign straight to the deck. `/api/auth/me` says
  `"mode": "open"`. The proxy's secret is still wanted, what the site cannot do still says 501, and at most 20 listeners count from one address.
- **Shut again:** the old password works, and so do the cookies people had. A page that is open locks itself at its next ask; what it plays goes on.
- **A deploy keeps it,** GitHub's and `hosted.deploy` both: they give AWS no word about `Door`, so it stays. Code from before
  there was a door (`back`) knows nothing of the setting and wants the password; the next deploy of newer code finds the setting as it was left.
- **The check after a deploy** is told which way the door is meant to be by the job that read AWS's settings after its change, and by the
  job that put AWS back. It never asks the site: one that is open by mistake would say it is open. When nothing is known (no
  answer from AWS, no setting) the door is meant to be shut, so an open one is wrong and the deploy is taken back.
- **Opening or shutting while a deploy runs.** AWS allows one change at a time, so whichever comes second there stops and changes nothing. If
  the door is changed after the deploy's own change and before its check, the check finds the door other than it was told and the merge
  is taken back. Miles's choice stays, and the check after that is told the new one. `open` therefore refuses while GitHub is
  at work; `shut` only warns, since shutting must always be possible. To put the merge up again: `gh workflow run deploy.yml`.

## Cover art

For a song whose station sends none, or whose station's art comes second (the `art_first` trait), the poller looks the sleeve up (`onair/art.py`: MusicBrainz and
the Cover Art Archive) after every card is written, for at most 8 seconds a round (`ART_SECONDS`; with stations that take turns, while they are being asked,
and 3 more for theirs, or all 8 for theirs where no other station wants art),
and writes what it finds to the station's item and to an `ART#` item shared by everyone. A song it had
no time for, or that MusicBrainz was too busy to answer, is tried by a later round while it is still on;
a catalogue that otherwise fails is tried three times. MusicBrainz allows one request a second per
address and is often busy. The Mac and the poller ask from their own addresses and each keeps its
own pace; Lambda's addresses are shared with strangers, so expect fewer sleeves here than on the Mac
until #94 measures it.

## Trying the whole of it here

The page, the real proxy and the API with its lock, as they will be, with throwaway secrets. In one terminal:

```sh
python3 -m hosted.local --lock --no-proxy --port 8787      # prints a secret and a password for this run
```

In another, in `web/` (wrangler runs from npx's cache, signs in nowhere and is no dependency of the page):

```sh
npm run build:hosted
WRANGLER_SEND_METRICS=false npx wrangler@4.177.0 pages dev --port 8788 \
  -b ONAIR_API_URL=http://127.0.0.1:8787 -b ONAIR_PROXY_SECRET=<the secret it printed>
```

Then `python3 -m hosted.check_site --site http://127.0.0.1:8788 --no-aws` (and `--door open` after `--lock --open`). Tried so on 22 Dec 2026: every check was well, and
in Chrome all 13 stations of that day played under the page's content policy with nothing refused.

## Deploying

`python3 -m hosted.deploy --help` lists the commands. What is behind them:

- **AWS** is two CloudFormation stacks in `us-east-1`: `onair-first` (`first.yaml`) and `onair-site`
  (`template.yaml`). Every change is a change set, so AWS's own list of what will be made, changed or deleted is
  shown before the yes. A first try that fails is removed again, and a failed change is put back.
- **The right account** is one that has `onair-first`; every command but `first` refuses any other (`down` also takes one with only `onair-site`, and wants the account's digits). No account
  number is in the repository.
- **Secrets** go to `aws` and `wrangler` through their standard input, never as arguments, and are never printed.
  They are kept as settings of the API's function, which anyone who can sign in to the AWS account can read. The proxy's
  copy is read from there at each deploy of the page.
- **The order matters twice.** The code is uploaded after the yes and before the change. Cloudflare gives a deployment the
  secrets that exist when it is made, so they are set before the page goes up. After `--new-secret` the site is shut for the
  minute between the two halves, and an older deployment of the page no longer fits.
- **Two bundles:** the API's, a new one for each commit, and the poller's and refresher's, named after what is in it, so that AWS
  replaces those two only when their own code changed.
- **`back`** runs an earlier bundle, in all three functions, with the template that is live. Every bundle is kept, for that and because AWS fetches
  the running one again when a change has to be put back.
- **The page** is uploaded by wrangler to a "direct upload" Pages project. Cloudflare does not let such a project be tied to
  GitHub later, so a workflow of ours does it ("After a merge", below).
- **Which code is live:** `https://impressivelyadequate.com/build.json` says it to anyone: the commit, and a short name for what each half
  is made of. `python3 -m hosted.deploy page` alone leaves AWS's name empty, since it does not know it; the next merge then deploys both.
- **Another domain:** `address` in `web/site.json` (the hosted page's link card and `check_site.py` read it), `name` in
  `web/wrangler.jsonc`, the address written in `.github/workflows/deploy.yml`, and the custom domain in Cloudflare.
- **A shared link's preview** needs no password: the page's head and `link-card.png` are plain files on Pages. Only
  `/api/*` is locked. So the preview says the site's name and the description in `web/index.html`, and nothing it plays.

Checked on 22 Dec 2026, before the first deploy: `cfn-lint` finds nothing in either template; SAM's own translator turns
`template.yaml` into the resources expected, with both permissions that
[a public Function URL needs since October 2025](https://docs.aws.amazon.com/lambda/latest/dg/urls-auth.html);
[`python3.14` is a Lambda runtime](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html); and AWS's public image
of it (`public.ecr.aws/lambda/python:3.14-arm64`) has the time zones in `/usr/share/zoneinfo`, and `boto3`. **The first deploy
showed, the same day:** the live runtime works; signing in takes 0.8 s, scrypt included; no station refuses AWS's addresses
(25 rounds in 25 minutes, none failed); `off` and `on` work; and the account may run only 10 functions at once, so the site
has no cap of its own until AWS raises that.

## After a merge

`.github/workflows/deploy.yml` starts when `CI` has ended on `main`, and runs the steps of `autodeploy.py`. Miles's set-up is in
[`docs/going-live.md`](../docs/going-live.md).

| Job | Holds | Does |
| :--- | :--- | :--- |
| `plan` | nothing | Takes the newest commit of `main` that passed CI, with the release commits on top of it. Is the site made of anything else than what `build.json` says is live? Then it builds the page in `Auto Release`'s sandbox. |
| `aws` | the AWS role | AWS's list of changes, `held` or made, then one round of the poller, if that is new |
| `page` | the Cloudflare token | wrangler, then the check from outside for up to two minutes or so. Not well: the page before goes up again (Cloudflare's rollback). |
| `undo` | the AWS role | Only when AWS changed and the rest did not work: the bundles and the template from before, and the check again |

- **What the site is made of** (`package.py`): the files of the bundle and `template.yaml` for AWS; the built files, `web/functions/` and
  `web/wrangler.jsonc` for Cloudflare. When either differs, both go up, so that one commit is live everywhere.
- **Order.** Runs go one at a time. Each chooses its commit when it starts, and never one older than what is live.
- **What is held** (`held`, `HARMLESS`): all that is not known to be harmless. AWS also lists what only *names* a changed function
  (its timers' roles, its permissions) as changing: a "dynamic evaluation". Those are let through when the function itself is not
  replaced, because its name and ARN then stay the same.
- **AWS lets in** a token from GitHub that says this repository (by number), the environment `public-site`, and `main`; GitHub gives such a
  token only to a job of that environment. [GitHub's form of the name](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims)
  has the owner's and the repository's numbers in it for a repository made after 15 July 2026, as this one was; `deploy.py github` asks GitHub for it.
  [AWS checks the other two](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_iam-condition-keys.html) as well.
- **The role** has no right to make or delete anything, to change the table, a role or a permission. CloudFormation works with the
  rights of whoever asks (the stack has no service role), so a template cannot widen them, `CAPABILITY_IAM` or not. What it does to functions it may do only
  [through CloudFormation](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_condition-keys.html#condition-keys-calledvia), so it cannot ask for the API's settings, where the secrets are.
  **What is left:** code that runs in the function can read them. Whoever can merge to `main` can have them.
- **Cloudflare's token** can change Pages and nothing else. wrangler is npm code and has to hold it: its version and all it needs are pinned in
  `wrangler/package-lock.json`, none of its install scripts run, and it is on a computer with no way into AWS. **What is left:** a bad
  release of one of those packages, taken in when the pin is raised, could put up another page or proxy, and that proxy would see the
  secret between Cloudflare and AWS. A new version goes in `WRANGLER` (`deploy.py`) and `wrangler/` together; then
  `npm install --package-lock-only --ignore-scripts` in that folder.
- **No secret of the site is needed,** but for the one the check shows at the Pages address (`ONAIR_CHECK_SECRET`, `autodeploy.Site`; a deploy is well without it too). Cloudflare's [settings stay from one deployment to the next](https://developers.cloudflare.com/pages/functions/wrangler-configuration/#source-of-truth);
  if they ever did not, the proxy would answer 503, the check would fail and the page would go back.
- **The door** (above) is asked for in both states: shut, a 401 that names no station; open, every station and a round of the poller in the last two minutes.
  A site that was put back is older than the code that checks it, so there it is enough that it has stations at all.
- **`wait`** says that a merge changes nothing only when the run says so itself. When a run put a page up that this computer does not get yet,
  it looks for another 90 seconds and then ends with 1 (#286).
- **What the check cannot see** without the password, while the door is shut: songs and schedules. The round of a new poller stands in for the first; an unchanged one gets no round and keeps running.

## What it costs

Looked up on 22 Dec 2026; prices are for `us-east-1`, from [AWS's public price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/index.json).

| | Free each month | This site, normally | Beyond it |
| :--- | :--- | :--- | :--- |
| [Lambda](https://aws.amazon.com/lambda/pricing/) requests | 1 million | 53,000 for the poller and the guide, and 2 a minute for each page that is open or playing | $0.20 a million |
| Lambda time | 400,000 GB-s | about 60,000 (300,000 as worked out with three stations taking turns, one more than now, see "Free tier arithmetic"); 346,000 if every round were at its slowest | $0.0000133 a GB-s |
| [DynamoDB](https://aws.amazon.com/dynamodb/pricing/provisioned/) | 25 and 25 units, 25 GB, for each region | 20 and 20, under 1 GB | the units are a ceiling: more is refused, not billed |
| [EventBridge Scheduler](https://aws.amazon.com/eventbridge/pricing/) | 14 million | 52,000 | |
| [CloudWatch Logs](https://aws.amazon.com/cloudwatch/pricing/) | 5 GB | well under 0.1 GB | $0.50 a GB |
| [Data out](https://aws.amazon.com/ec2/pricing/on-demand/) | 100 GB | 10 KB for each `/api/now` | $0.09 a GB |
| [Budget alerts](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/), [CloudFormation](https://aws.amazon.com/cloudformation/pricing/) | free | | |
| S3, for the bundles | nothing for an older account | 100 KB a deploy | $0.023 a GB: well under a cent a year |
| [Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/) | 100,000 a **day**, shared with any Workers of the account | 2 a minute for each open page | refused until midnight UTC, never billed |

The page and its files are free on Cloudflare without a limit: `_routes.json` sends only `/api/*` to the proxy.

- **Listeners.** A page asks twice a minute while it is open or playing. The free Lambda requests are 11 pages around the
  clock, or 130 people for two hours a day; Cloudflare's day is 34 pages, or 400 people.
- **A flood through Cloudflare** stops at 100,000 a day: 3.1 million a month, **$0.43**, and 31 of the 100 free GB.
- **A flood on the Function URL itself**, whose address is random and in no file or page. An API with a cap of 5 copies answers
  [at most 50 requests a second](https://docs.aws.amazon.com/lambda/latest/dg/urls-configuration.html): $27 a month for
  requests, and up to $39 more if all five copies were busy all the time (a refusal takes milliseconds, so nearer nothing). **About $2 a
  day.** The API writes no log line for each request, since those would have doubled it.
- **A new AWS account** may be allowed only [10 copies of everything at once](https://repost.aws/questions/QUto8jBkZtQfSL-Qr3XEHybg/what-can-i-do-about-lambda-concurrency-being-set-to-10-in-new-accounts-even-though-default-is-1000).
  AWS lets nobody reserve any of so few, so `deploy.py` leaves the caps out (`Reserve`) and those 10 are the cap: about twice the
  cost, **under $5 a day**, and a flood could also crowd out the poller. Asking AWS for a higher limit is free, and
  AWS also [raises it by itself](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html) with use. The caps
  need a limit of 108 or more (`NEEDED`) and a deploy after it, or after `on`. Until both, the raised limit is the only cap and a flood
  can cost more, in proportion: below 108, ask AWS for more.
- **The alert is late.** AWS updates budgets [every 8 to 12 hours](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)
  and the alert stops nothing. `python3 -m hosted.deploy off` does. No AWS page found says in words that requests
  turned away then are free.
- **What the alert counts.** Six kinds of service, by the names AWS bills them under (`servicename` in the price list above):
  AWS Lambda, Amazon DynamoDB, AmazonCloudWatch (the logs), CloudWatch Events (Scheduler), Amazon Simple Storage Service and
  AWS Data Transfer. A flood costs Lambda requests and time first, so it is counted even if AWS books the data elsewhere: no AWS page
  found says where a Function URL's data is booked, and the price list has Lambda's data only under AWS Data Transfer.
  It misses tax and any kind of service added later (a test holds the template to these), and it counts anything else in the account that
  uses these six. The "heading past $1" alert needs [about five weeks of use](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-best-practices.html) first.
- **The exact way, later.** What the site is made of has the tag `project: onair` (not the schedules, which take none, nor the bucket). Switched
  on as a [cost allocation tag](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/activating-tags.html), which takes up to a
  day, it could replace the list of services.
- **Old and new accounts.** The amounts above are [always free on both](https://aws.amazon.com/free/). An account made since
  15 July 2025 can be on a free plan, which [closes it after 6 months](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)
  or when its credits are gone: choose the paid plan. The budget counts use before credits, so credits cannot hide a cost.
- **Shared.** Every free amount is for the whole account, so other things in it count too.

## Share and badges

**Share and the YouTube quota.** A search key has 100 searches a day (their own allowance since
1 June 2026, apart from the 10,000 units everything else shares), and anyone on the site can press
Share. So a song is searched for only when the station named really played it (it is on the card or
among its last 30 songs), at most 60 times a day (`SEARCHES_A_DAY`, counted in the table and reset at
midnight Pacific, when YouTube's quota is), and every answer is kept for everyone. A search key used
elsewhere in the same Google Cloud project shares that quota.

**A search that fails** still counts, because YouTube's quota counts
[every request, also one that is not valid](https://developers.google.com/youtube/v3/determine_quota_cost). Its song is then left
alone for 5 minutes (`youtube.FAILED_CACHE_TTL`) and the rest of the day's searches are there for other songs.
Only a search that never got as far as YouTube (no connection) is given back.

**A match is kept 30 days** (YouTube's developer policies). Of YouTube's answer only the video's id is
kept, and one older than that is asked about by the id before it is sent on: 1 unit, no search. A
video that is gone is searched for again, within the 60, and only for a song the station named has
played: for any other there is no link. When YouTube cannot be asked (it does not
answer, or there is no `YouTubeApiKey`), the old link is not sent: the page shares the song's name,
the station and the site's address. A match younger than 30 days is sent even with no key; an older
one gets "Song links are not set up".

**Badges** (#183) are worked out by the poller and kept on each station's snapshot, which hands them
back to `badges.station_badges` next round. The season is by the clock of the machine, which is UTC
on Lambda, so it starts and ends a few hours before it does in the house. That is left as it is.

## The table

The key layout is at the top of `store.py`. `expires` is the table's TTL attribute: a line of the
song log goes after 31 days (for good once its station has left, below), a song YouTube did not have (or no sure match for) after 6 hours, one whose search failed after 5 minutes, a song with no cover art
after 30 days. DynamoDB deletes "within a
few days" of that, so `store.py` filters expired items out of every read.

**A station that leaves the lineup** (#257). Its songs are kept for good, in case it is added back. The refresher
takes the end date off its rows (`shelf.py`), after the schedules in the same run, so the deploy that takes a
station out starts it. It finds the station by its card, which stays in the table when nobody asks the
station any more, and notes on that card how far it is. When the station is back, the poller's cards keep
only how far it came, so that a second leaving goes on right after the rows already kept. Its list goes on from the
old songs, and those stay: only what it plays from then on goes after 31 days.
A station that is back before the walk has finished (a quick revert, say) keeps the end date on the rows not reached
yet: they go 31 days after they were played, unless it leaves again first. That window is about 3 hours after the deploy for one station
with a full log, and about 13 for four at once.
A run looks at 300 rows, oldest first, and writes 5 a second for at most 75 seconds. It may stop anywhere or run
twice. `{"kept": 300}` in the refresher's log is this at work. Cover art and YouTube links that were
found have no end date and belong to a song, not to a station, and the listener totals keep their year.
(A YouTube link's video id is asked about again after 30 days, "Share and badges".)

For later: `youtube.Credentials.update` must be one step that no other update can come between, so
#96 needs a conditional write (a version number on the item), which the tables do not have yet.

## Free tier arithmetic

Permanently free: 25 write and 25 read capacity units (provisioned) and 25 GB. The template takes
20 and 20. One write unit is one item of up to 1 KB a second; one read unit is 4 KB a second read
consistently, or 8 KB eventually consistent. A query is rounded up as a whole. Unused capacity is
banked for up to 300 seconds, which is 6,000 units.

Item sizes below are from real runs, over 13 stations on 22 Dec 2026 and all 17 on 23 Dec: a station's snapshot 437
to 1070 bytes, a line of the song log at most 286, a station's guide at most 6.1 KB (39 KB for all
of them: 272 shows, 22 KB without their descriptions). With a description of the full 300 characters
on every show, which is the most the parser keeps, a station's guide would be 12 KB and all of them
106 KB.

**Writes, one round of the poller a minute:**

| Written | Units |
| :--- | :--- |
| The lease, taken and given back | 2 |
| 18 snapshots, counted as 2 KB each (most are under 1 KB) | 36 |
| New song log lines, only when the song has changed | 0 to 18 |
| Cover art: the kept answer and the snapshot again for a song found out (3 units), the snapshot again for one not had (2) | 0 to 54 |
| The look at how many are listening | 1 |
| A turn at a site stations share, for each of them | 1 or 2 |
| The second look: a snapshot, a log line and art for each of 14 stations whose song has changed since | 0 to 84 |
| One round | 40 to 197 |

197 units a minute, with every station on a new song that needs art at both looks, is **3 a second on average,
against 20 provisioned**. All in the same second, it is 99 over, paid from the bank. The refresher adds about 20 every half hour (the day-by-day
schedules) and about 25 more every six hours; with every description at its longest, about 45 and 40.

**When a station leaves** (`shelf.py`), its log is written once more, one unit a row. A station with a song every four minutes has
11,000 rows in 31 days, and its programmes about 750. So four stations are at most some 48,000 rows: 160 runs, about 13 hours at 5
units a second for a minute in every five, beside the poller's 3 and the listeners' 16 at the very worst. The bank covers what
little that is over 20. Oldest first, each station gets through hours of its log in every five minutes, so its rows are done long before
they run out. Reading them is about 2,000 units in all. In money it is nothing (the units are provisioned and free), and 160 minutes of the
function are 2,400 GB-s, once, of the month's 400,000. After that it is one read of the cards every five minutes (2 units), and each card of a
station that has left adds about 0.1 to the poller's read. The rows kept take about 20 MB of the 25 GB for all four.

**Reads by the poller:** one round is the 18 snapshots (2 units), the stored guide (5), each
station's last songs read consistently (18, since 10 lines are under 4 KB) and the lease (1), and the sites that refused us (0.5): about
**27 units a minute, 0.4 a second**. A new song with no art of its own has one read more for the
kept answer (0.5), 9 a minute at the very most. In the badge season (20 Nov to 6 Jan) a station that named no
song, or a programme, has one read more, so at worst **45 a minute, 0.7 a second**. The refresher
reads the guide every five minutes (5 units). A guide of 106 KB is 13.5 units rather than 5, which
puts the poller's worst at 54 a minute, 0.9 a second.

**Reads by the API**, per warm instance (measured 23 Dec 2026: `/api/now` 12 KB, the stored guide
39 KB):

| Asked | Units |
| :--- | :--- |
| `/api/now`, `/api/status`: the 18 snapshots, kept for 5 seconds | 2, at most 0.4 a second |
| The guide, for any of those and `/api/guide`, kept for 60 seconds | 5 (13.5 at 106 KB), at most 0.23 a second |
| A station's last 30 songs, for `/api/history/<slot>` and `/api/share`, kept as long as the snapshots | 1 (1.5 with every line at its largest, 1 for a station with programmes only), at most 0.3 a second for each station asked about |
| `/api/share`: the kept answer | 0.5 (1 for a song the station has not played), for 10 songs in those 5 seconds (`LINKS_AT_ONCE`): at most 2 a second |

So the number of pages open does not matter, and neither does how often each asks: only the number of instances does, and how
many different stations' songs are asked for. AWS gives a new account 10 instances at once (an older one is held to 5, see "What it costs").
For the snapshots and the guide those 10 would read about 7 units a second at the very most, against 20 provisioned.
The songs come on top: `/api/history` is asked when someone opens Last 10, and `/api/share` when someone shares a song. The logs of all
18 stations at once are about 4 a second an instance, and with Share's kept answers it is about 6. Past its 10 songs an instance
answers a Share with 429, and the page then shares the song without a link. The listener counts have their own sums ("Listener counts").

**Writes by the API** are Share's (a count and the kept answer, at most 60 of each a day) and the
gate's (2 to 4 a login; an instance that has been told an address is out of tries stops asking), and
the listener counts' ("Listener counts"). The
API also needs `dynamodb:UpdateItem`, for the count.

**Function time:** the free tier is 400,000 GB-s a month. At 256 MB, 43,200 rounds of about 3
seconds are 32,000. The next figures had three stations taking turns (KALX left that line on 30 Dec 2026, so two take turns
now and they err high). With three, their answers came about 1, 12 and 23 seconds into a
round (measured 23 Dec 2026), nearly all of it waiting, so a round is 24 to 27 seconds: 260,000 to
290,000, and more only for rounds where art is wanted for nothing but their songs. The second look is asked while the last of
them answers and ends about 28 seconds in (a round of the twelve it asks: 27.7, 24 Dec 2026), 31 at the latest: about 300,000, and still under the 346,000 below. It was 31 seconds, 340,000, while cover art was looked for only afterwards (#316). It is
346,000 even if every round ran to 32 seconds, past which no cover art is
looked for (`ART_BY`). The refresher's 8,640 runs,
nearly all of them reading nothing, are a few thousand.

**Storage:** if every station logged something every minute for 31 days, that is 800,000 lines of
under 400 bytes, about 0.3 GB of 25.
