# Repo layout and commands

Read this to find your way around or to look up a command. The core rules are in `AGENTS.md`; these are part of them.

## Architecture and repo layout

```text
onair/                  Shared internet-radio core (Python 3.14.3 stdlib only; ZERO house/ or Mac deps)
  config.py             Worktree-aware data_dir() and atomic 0600 config.json helpers
  stations.py           Station lineup (slots 1-12 = WiiM presets, slots 13+ = extra stations), and SHELF: those that have left, whole
  traits.py             Station traits data model, bundles, and CLI grid (`python3 -m onair.traits`)
  picking.py            Who picks each station's music now (person, talk or unknown), by hand and dated (#274)
  nowplaying.py         Now-playing parsers (`parse_*`) and fetchers (`fetch_*`)
  guest.py              Manners towards sites that are not made for programs: time between requests, and leaving one alone that refuses
  schedule.py           Programme schedule parsers, fetchers, and in-memory Guide store
  live.py               Now-playing cache, its rules one station at a time (`settle*`, `*_row`, when a song is over), guide payload, feed health
  badges.py             Station badges from the song log (the Christmas tree), sent as `badges` in `/api/now`
  christmas_songs.py    Christmas songs the words in badges.py miss, one a line
  art.py                Cover art for songs whose station sends none (MusicBrainz + Cover Art Archive), looked up off the card's path
  history.py            JSONL song log, 31 days (`history/YYYY-MM-DD.jsonl`), and for good in `history/kept/` once a station has left; `entry_for` + `is_new_play` are its rules for any store
  saved.py              Deduplicated saved-songs log (`saved.jsonl`)
  place.py              The listener's city for the map, from the public address (ipwho.is; in memory only)
  youtube.py            YouTube Data API v3 search, OAuth 2.0 setup, and playlist sync (files by default, or any `Credentials` + `VideoCache`)

house/                  Local Mac server and WiiM streamer control (Python 3.14.3 stdlib only)
  dashboard.py          HTTP server, device switching, Bonjour, auto-updater
  wiim.py               WiiM HTTPS API, UPnP PlayQueue/AVTransport client, grouping, discovery
  presets.py            WiiM preset management CLI (invoked via root `wiim_presets.py`)
  upkeep.py             Preset drift and firmware change monitor
  logos.py              The station logo notes in `dashboard.py --check`
  service.py            Hammerspoon/launchd service, bare-copy preflight test gate, rollback
  webbuild.py           What the committed build of the page is made from, and the check that it is whole
  static/menubar/       The Mac menu bar's four pictures, drawn from web/icons/ (`npm run icons`); for helpers' onair.lua, not served
  static/next/          The built page (web/), written by the release job, served at / (never edited by hand)

hosted/                 Hosted site's backend (epic #33): AWS Lambda + DynamoDB, imports onair/, never house/
  store.py              The one DynamoDB table: key layout, rules, in-memory table and the real one (boto3)
  poller.py             The one-minute station poller and the guide refresher (`python3 -m hosted.poller` runs one real round)
  api.py                Lambda handler: the page's /api/* from the table, behind the proxy's secret and the password gate (auth.py; `python3 -m hosted.auth password` makes its hash)
  local.py              The same API on 127.0.0.1, fed by a real poller, for `npm run dev:trial` (`python3 -m hosted.local`, `--lock` for the password gate, `--lock --open` with its door open)
  deploy.py             Makes, updates, rolls back and deletes the site on AWS and Cloudflare, asking first (`python3 -m hosted.deploy --help`; only Miles answers it)
  totals.py             How many listened and for how long, against the launch goal: reads only (`python3 -m hosted.totals`, signed in to AWS)
  autodeploy.py         The steps of `.github/workflows/deploy.yml`, which puts each merge live, and `wait` for after a merge
  github.yaml           The AWS role that workflow may take (`python3 -m hosted.deploy github` makes it)
  wrangler/             Cloudflare's wrangler for that workflow, pinned with a lockfile
  check_site.py         Read-only check of the live site and every stream (`python3 -m hosted.check_site`; `--streams` needs no site)
  first.yaml            The $1 budget alert and the bucket for the code, made before template.yaml
  shelf.py              Keeps the songs of stations that have left the lineup, from the guide refresher
  package.py            Lambda bundle of hosted/ + onair/ (`python3 -m hosted.package`)
  template.yaml         AWS SAM template, provisioned capacity inside the free tier (arithmetic in hosted/README.md)
  tests/                Offline tests, run by dev.py check and not by the Mac's preflight

tools/                  Repo guardrails, release and station tooling (Python 3.14.3 stdlib only)
  dev.py                Verification (offline once web/ is installed), secret scanner, worktrees, pre-commit hook
  release.py            CHANGELOG.md and changelog.d/ validator, version stamper, GH releases
  try_station.py        Try a station's stream before it joins: browsers, codec and bitrate, text, opening clip, free hues (`python3 -m tools.try_station <url>`; `--wiim` also plays it, muted)
  try_keys.py           Press the page's keys on the real streamers, muted, and put all back (`python3 -m tools.try_keys [slot ...]`)
  loudness.py           How loud each station runs, sampled over a day, and how far apart they are (`python3 -m tools.loudness sample <file>` then `table <file>`; reads only, findings in `docs/station-loudness.md`, #247)
  muted.py              What those two share: find, refuse when in use, mute, and put back however it ends
  try_cast.py           Try casting to a TV before it is built (#334): a bare Cast page and a sender from cast_rig/, for an app that is never published (`python3 -m tools.try_cast --app <id>`; makes sound on the TV)
  cast_trail.py         Read the diary of the On Air page that is open on a TV: what its streams did lately (`python3 -m tools.cast_trail <address>`; it only asks)
  check_local.py        Which streams on the local NPR list (`web/src/api/local/stations.json`, #38) no longer answer: by hand (`python3 -m tools.check_local`)
  opening_clips.py      Count the clips a station plays to each new listener, over five rounds (`python3 -m tools.opening_clips record <folder> <names>`, then `compare <folder>`)
  grade_now_playing.py  How right is now playing: watches streams and the sites' cards, and grades (`docs/now-playing-accuracy.md`)
  hop_watch.py          The hops On Air would have made when a station goes to a break, from recordings of grade_now_playing; plays nothing (`docs/hop-on-a-break.md`, #35)
  accuracy.py           The score of every station over time: whose turn it is, the log (branch `accuracy-log`) and the sheet in the `accuracy` issue
  sound_check.py        Holds the cards against the sound itself, with Apple's previews: on Miles's Mac only, for stations with no titles in their streams
  protect.py            Miles's command that closes main to all but tested pull requests, and makes the release job's key
  overlaps.py           Which files two or more open pull requests or worktrees are changing

dashboard.py            Thin root CLI shim -> house.dashboard
service.py              Thin root CLI shim -> house.service (must stay Python 3.9-parseable)
wiim_presets.py         Thin root CLI shim -> house.presets
dev.py                  Thin root CLI shim -> tools.dev
release.py              Thin root CLI shim -> tools.release
runtests.py             Parallel test runner (one process per test file, ~10s)
tests/                  Offline unittest suite (parallel-safe, must pass in a bare copy with no .git folder)
.agents/skills/         Shared agent runbooks (auto-discovered by Antigravity; wrapped in .claude/commands/)
docs/who-picks-the-music.md  Station by station, the hours a person is known to pick the music, with sources (#274)
docs/design/            On Air redesign reference: screens A to O, decisions, values, sketch sources, inspiration.md for open design questions, and drawings/ with the options drawn for each issue (epic #61; not shipped code)
docs/station-stories/   Written "about this station" pieces, one file a station with its sources (#321; on the Mac's page and the public site, with the page's copy in web/src/stories/)
docs/station-loudness.md  How loud each station runs, as measured on 28 and 29 Dec 2026, what matching them would take and what was chosen (#247)
docs/station-research.md  What is known about current and possible stations: who picks the music, measured streams, song data, and background on independent radio
docs/casting.md         Publishing the Cast app with Google: the day's steps, every answer for the form, and what Google asks of the page (#334)
docs/hop-on-a-break.md  If On Air left when a station goes to a break: what recorded cards say (#35)
docs/road-trip-research.md  Where true roads, scenery and each station's reach would come from for a map to ride on, with sizes (#437; what is built is `web/src/features/road/`)

web/                    The On Air page (epic #61): Vite + React + TypeScript, its own toolchain (see `docs/agents/web.md`)
  functions/api/        the public site's proxy: a Cloudflare Pages Function from /api/* to the Lambda Function URL (tests in proxy.test.ts)
  hosted/, wrangler.jsonc  what only the public site's build has (headers, routes, 404), and its Pages project
  src/shell/            the frame: header, screen stack, sheets, wide-layout slots; declares every hash route and mounts every feature
  src/theme/            tokens, fonts, shared parts (keys, panels, lights)
  src/stories/          the station stories the Last 10 paper turns to (#321): one file a station, loaded when a paper with a story opens
  src/api/              types, client, store, sample data; `cast*.ts` is the phone's half of casting to a TV (#334); its key is in features/more/CastRow.tsx
  src/tv/               the TV's half (#334): the page at /tv of the public site (tv.html), opened by casting
  src/features/<name>/  one folder per piece: index.tsx (mounted by the shell), bench.tsx (its bench page), *.test.tsx (its tests)
  icons/, public/       drawn sources of the app, tab, link-card and menu bar icons, and the pictures `npm run icons` makes from them
  public/logos/         our own small copies of the station logos that are on another company's server (#556, `Station.web_logo`)
  src/bench/            finds every bench page by itself and shows one piece at a time, in each of its states
```

## Common commands

```sh
python3 dev.py check                     # all checks (under a minute on a quiet Mac; two at a time, a third waits), offline once web/ is installed: Python 3.14.3, stdlib, changelog, em dashes, secrets, ruff and actionlint if installed, web/, tests
(cd web && npm ci && npm run check)      # the new page: install, then types, lint, unit tests and both builds (~4s)
python3 dev.py secrets --staged          # scan staged changes for secrets or forbidden local files
python3 dev.py worktrees                 # list git worktrees with clean/dirty, merged and in-use status (--prune removes merged ones nobody works in)
python3 dev.py hooks                     # install pre-commit safety hook (leaves service.py deploy hooks untouched)
python3 runtests.py                      # offline test suite in tests/, in parallel (~10s)
python3 runtests.py --also hosted/tests  # the hosted site's tests too (dev.py check does this)
python3 -m hosted.package                # the hosted site's Lambda bundle, in hosted/build/
python3 -m hosted.local                  # the hosted API here, for trying web/ against it (needs internet)
python3 -m hosted.autodeploy wait        # after a merge: wait until the public site has it (0 live, 1 held/undone/untested/not seen, 2 not set up)
python3 -m hosted.totals                 # listener totals of the last days (Miles: needs his AWS sign-in; reads only)
python3 -m tools.check_local             # which local NPR stations' streams no longer answer (#38): now and then, and when a visitor's key will not play (needs internet, not in CI)
python3 -m hosted.check_site --streams   # is every stream the page plays https all the way, asked as Chrome and as Safari? (needs internet, no site)
python3 dashboard.py --check             # live check of every station feed and programme schedule (needs internet)
python3 dashboard.py --trial             # isolated trial dashboard on 127.0.0.1 with an ephemeral port (safe in parallel)
python3 service.py status                # live dashboard health: running? latest commit? sees streamers?
python3 service.py wait                  # after a merge: nudge dashboard and wait until latest commit is running
python3 service.py update                # fast-forward main and restart immediately (no tests, lifts holds)
python3 service.py back                  # roll back local main one update and hold there
python3 -m tools.grade_now_playing watch --minutes 40 --stations KUTX,KEXP --out round.jsonl  # then: report round.jsonl
python3 -m tools.sound_check --minutes 15 --out sound.jsonl   # is the song on the card the one in the sound? (needs ffmpeg, fpcalc)
python3 -m tools.accuracy sheet          # the score of every station, from the log (then `add <file>` puts scores in it)
python3 -m tools.protect                 # Miles only: the next step of closing main, or that it is done
python3 -m tools.overlaps                # which files are being changed in two places (or name files: who is changing them?)
python3 -m tools.try_cast --app ABCD1234 # the Cast test pages for a TV, on the house's network (then `report <file>` reads a run)
python3 -m tools.cast_trail 192.0.2.7   # what the streams of a cast did lately (with no address: which TVs answer)
python3 release.py                       # changelog versions, pending fragments, and GitHub Release status
python3 -m onair.traits                  # print station traits grid and observation notes
python3 -m onair.youtube status          # YouTube Music connection and pending saved songs
python3 wiim_presets.py find             # sweep LAN for streamers (also lists remembered offline ones)
python3 wiim_presets.py check all        # read-only: compare reachable streamers against onair/stations.py
python3 wiim_presets.py apply all        # back up, then write presets to reachable streamers (ask Miles first)
python3 wiim_presets.py accept <name>    # trust a streamer after inspecting a firmware preset-table change
```
