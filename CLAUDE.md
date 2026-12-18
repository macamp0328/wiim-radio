# wiim-radio

Radio presets for the WiiM streamers at home, plus "On Air": a phone-first web page that shows
what each preset station is playing and starts a station on the whole house in sync.
Personal project. README.md is the user guide; ROADMAP.md holds ideas that are NOT to be built
until Miles asks, with the finished ones marked done; CHANGELOG.md says what changed in each
version.

## Start here

`docs/HANDOFF.md` has the history: what Miles asked for, why things are the way they are, and
exactly what has and has not been tested on the real streamers. Read it at the start of a
session before changing device code.

Slash commands: `/check` (tests plus live feed check), `/dashboard` (run it), `/add-station`.

## Commands

    python3 -m unittest discover tests     # offline tests; run after any change to parsers or preset XML
    python3 dashboard.py --check           # live check of all 12 station feeds (needs internet)
    python3 service.py status              # the running dashboard: up? on the commit main is at? sees streamers?
    python3 service.py restart             # deploy by hand; normally the git hook does it
    python3 service.py update              # pull main from GitHub (fast-forward only), then restart onto it
    python3 release.py                     # the change log's versions, and which are on GitHub's Releases page
    python3 release.py publish             # after shipping: publish the newest CHANGELOG.md entry as a release
    python3 dashboard.py                   # run a dashboard in the foreground (fails while the real one has the ports)
    python3 youtube.py status              # YouTube Music connection and pending saved songs
    python3 youtube.py setup               # one-time Google OAuth setup (browser page also at /youtube/setup)
    python3 youtube.py sync                # sync pending saved.jsonl entries to the "On Air" playlist
    python3 wiim_presets.py find           # sweep the LAN for streamers; lists remembered ones that are off too
    python3 wiim_presets.py check all      # read-only: does each streamer that is on match stations.py?
    python3 wiim_presets.py apply all      # back up, then write stations.py to every streamer that is on

## Layout

- `stations.py`: the lineup, single source of truth. Slot order is the Pro's front-button order.
- `nowplaying.py`: one fetcher per source. Each is a pure `parse_*` function plus a thin `fetch_*`.
- `wiim.py`: device client (HTTPS command API, UPnP for presets), grouping, discovery, and
  `wiim.update_config` for atomic locked `0600` updates to `config.json` (shared by `wiim.py`
  and `youtube.py`).
- `dashboard.py` + `dashboard.html`: stdlib HTTP server, background cache, and the page.
- `history.py`: the song log. `History.note` is handed every good now-playing answer and decides
  whether it is a new play; `recent` gives a station's last 10. One JSON line per play in
  `history/YYYY-MM-DD.jsonl`, a month deep, read back at start so a restart logs nothing twice.
- `saved.py`: local saved-songs log (`saved.jsonl`) with normalized title+artist deduplication,
  atomic rewrites, and playlist sync state. `dashboard.SAVED` is only initialized in `main()`,
  never on import or `--check`.
- `youtube.py`: YouTube Data API v3 search scoring, OAuth 2.0 setup (`/youtube/setup` and CLI
  `status|setup|sync`), private "On Air" playlist creation/sync, and search cache
  (`youtube_cache.json`).
- `icon.py`: draws the home screen icon as PNG in pure Python. There are no image files here.
- `CHANGELOG.md` + `release.py`: the change log, and the tool that checks it and publishes each
  entry as a GitHub release with a tag (`v1`, `v2`, ...). `release.py` is the only thing here that
  needs the `gh` command line tool; the dashboard never does.
- `wiim_presets.py`: CLI over `wiim.py`.
- `service.py`: everything about keeping the dashboard running from the main checkout with
  `/usr/bin/python3`: `run`, `stop`, `restart`, `update`, `status [--json]`, and the git hooks. Log:
  `~/Library/Logs/onair-dashboard.log`.
- The menu bar item is not in this repository. It is `~/my_files/dev/helpers/hammerspoon/onair.lua`,
  a thin Hammerspoon module over `service.py`, in Miles's separate `helpers` repository. Ask before
  editing that repository. A change to the JSON from `status --json` or to the command names has to
  be matched there.
- The address: `dashboard.py` keeps a `/usr/bin/dns-sd -P` process running that announces
  `onair.local` by Bonjour, and re-announces if the Mac's address changes. It serves port 80 when
  that is free and always port 8377. Stopping the dashboard withdraws the name; after a hard kill
  check `pgrep -fl "dns-sd -P"` for a leftover.
- `config.json` (gitignored): remembered streamers, optional `"leader"`, `"auto_join"`, and
  `"youtube"` OAuth credentials/tokens (`0600` permissions via `wiim.update_config`). See
  `config.example.json`.
- `backups/` (gitignored): preset tables saved before every write.
- `history/` (gitignored): the song log. Only the running dashboard writes it.
- `saved.jsonl` (gitignored): saved songs and their YouTube Music playlist sync status.
- `youtube_cache.json` (gitignored): cached YouTube search lookups for Share and Save.
- All five live in `wiim.data_dir(HERE)` (the main checkout only), so sessions in a git worktree
  share one device list and backups outlive the worktree. A trial dashboard started from a
  worktree would therefore write to the real song log and saved list: point `dashboard.HISTORY`
  and `dashboard.SAVED` somewhere else first.

## Shipping: main is what is running

Miles's rule: every commit and push to main also restarts the dashboard on this Mac. That is the
deploy, and he does not want to do it or think about it.

- The dashboard that people use is hosted by the Hammerspoon menu bar item: it starts
  `service.py run` (the main checkout's `dashboard.py`) and starts it again whenever it exits. A
  copy started inside a Claude session or a worktree is only for trying things; stop it before
  finishing, since it holds ports 80 and 8377 and the real one cannot start while it does.
- Git hooks in the main checkout (`post-merge`, `post-commit`, `post-rewrite`, installed by
  `service.py install --menu`) restart it whenever main moves there: `service.py restart` asks the
  running dashboard to exit and Hammerspoon starts the next one within a couple of seconds. They
  print one line saying which commit is now running.
- Miles's own way to deploy is the menu's "Update to latest main" (`service.py update`). It only
  fast-forwards, and refuses if the main checkout has uncommitted changes or is not on main, so
  never leave edits lying in the main checkout.
- To ship from a worktree: bring the docs up to date and add the change log entry (see "Keep the
  docs current" and "The change log"), commit, fast-forward main in the main checkout, push main.
  Then run `python3 service.py status` and do not report the work as shipped until it says the
  running commit is the latest. If the hook did not fire (for example after `git reset`), run
  `python3 service.py restart`. Last, `python3 release.py publish`.
- Then test what was deployed. Miles's rule (18 Dec 2026): "be sure to test the best you can
  once deployed". A trial copy passing is not enough. Use the running dashboard itself: the
  addresses that changed, the live page at phone width, its log, and anything it writes to disk.
  Stay read-only towards the streamers unless a playback test was agreed, and say in the report
  what was tested on the deployed copy and what could not be.
- Restarting the dashboard never touches playback. The streamers keep playing.
- Why Hammerspoon and not launchd: macOS decides per app whether a program may reach devices on
  the local network. Started by launchd the dashboard counts as "Python", which is switched off on
  this Mac and which Miles does not want to allow wholesale. Started by Hammerspoon it counts as
  Hammerspoon, which is allowed. `AssociatedBundleIdentifiers` in a launchd job did not change who
  it counts as (tried 18 Dec 2026). `service.py install` (launchd) still exists for a Mac without
  Hammerspoon; do not use it here.
- A blocked dashboard runs but sees every streamer as off. `service.py status` run from a terminal
  detects this (exit code 2) by comparing with what it can reach itself. Only Miles can change
  Local Network settings; never try to approve them for him.
- `dashboard.py` must keep working on `/usr/bin/python3` (3.9); that is what runs it.
- Hammerspoon's `hs` command line tool sometimes hangs when called from a session, mostly right
  after a reload. Always give it a time limit and retry; never wait on it unbounded.

## Keep the docs current

Miles's rule (18 Dec 2026): agents always maintain all the docs, and the roadmap is updated
whenever an item on it is completed. A change is not finished, and is not reported as shipped,
until the docs are true again. Docs go to main in the same push as the code.

- The docs, and what each one has to stay true about:
  - `README.md`: how the thing is used and what it does today, the files table, the common jobs.
  - `ROADMAP.md`: "Where things stand", the table and sections of ideas with the finished ones
    marked done, and T1, the list of what has not been tested on the real house.
  - `CHANGELOG.md`: one entry per shipped version. See "The change log" below.
  - `CLAUDE.md`: commands, layout, and the rules. A new rule from Miles is written here.
  - `docs/HANDOFF.md`: what has and has not been tested on real hardware, and the loose ends.
  - `.claude/commands/*.md`, `config.example.json`, and the comments at the top of `stations.py`.
- Completing a roadmap item. Miles wants to see which items are done, in the table and in the
  detailed list (18 Dec 2026), so a finished idea is never removed:
  - its row in "All ideas at a glance" gets the Status `✅ Done 18 Dec 2026` (that form exactly);
  - its section heading gets the tick, `### ✅ L3. The last 10 songs played`, and its first line
    becomes ``**Done on 18 Dec 2026** (v4 in `CHANGELOG.md`).``;
  - the section is rewritten to say what was built, what Miles decided, where it differs from
    the idea, and what is still owed;
  - "Where things stand" is brought up to date, and every other idea that leaned on it is
    corrected (a size that assumed it was missing, a row in a table, "once L3 exists").
  An item that is only partly done keeps an empty Status and says what is done and what is left.
  `tests/test_roadmap.py` fails if the table and the sections disagree.
- Work that was not on the roadmap still changes it when it settles something an idea talks
  about. Search the roadmap for the thing you changed, not only for an item number.
- Anything checked on real hardware, or found to be impossible to check from here, goes into
  HANDOFF's tested lists and, if it is still owed, into T1.
- Before shipping, search all the docs for the names, numbers and commands the change touched.
- A stale line is yours to fix even if another session or a merged branch left it. After a merge
  lands on main, read the docs against it.
- Updating the roadmap is not permission to build from it. Ideas wait until Miles picks them.

## The change log

Miles's rule (18 Dec 2026): keep a change log, maintained by whoever ships, and do not use the
roadmap for it. `CHANGELOG.md` is the record; GitHub's Releases page shows the same entries.

- Every push to main that changes what the project does, how it is run, or the rules for working
  on it gets a new entry at the top of `CHANGELOG.md`, in the same push: the next version number,
  today's date and a short title, in the form `## v8 (19 Dec 2026): Title`. A push that only
  tidies wording gets none.
- Write it for Miles, not for a programmer: what he would notice, in plain words, each line
  starting `New:`, `Changed:` or `Fixed:`. Name the roadmap item when one was completed. It is
  not a list of commits.
- One push, one version. Several things shipped together share an entry.
- After `service.py status` shows the new commit running, run `python3 release.py publish`. It
  tags that commit `v8` on GitHub and creates the release from the entry. It refuses if the
  entry has not been pushed. `python3 release.py` lists what is and is not on GitHub.
- To correct an entry later, edit `CHANGELOG.md`, push, and run `python3 release.py publish v8`.
  That rewrites the release's text and leaves its tag alone. Never move or delete a tag.
- `python3 release.py check` and `tests/test_release.py` fail on a malformed change log: a
  heading in the wrong form, a missing or repeated version, an empty entry.
- The roadmap says what could be built and what has been; the change log says when it changed.
  Do not put a history of changes in ROADMAP.md.

## Sound quality comes first

Miles's rule for the whole project, not only the roadmap (18 Dec 2026): maximise sound quality
whenever possible, because this plays over the household hi-fi.

- Whenever there is a choice, take the option that sounds best: the highest quality stream a
  station offers, and lossless files over MP3 or AAC where both exist.
- Do not add a step that re-encodes, resamples or otherwise processes the audio on its way to
  the streamers unless Miles asks for it. Hand the streamers the original stream or file.
- When better sound costs something else (more data, more work, a feature that gets harder),
  say so and let him choose. Never quietly pick the cheaper-sounding path.
- This already shaped the lineup: presets point at each station's best direct stream because
  TuneIn and vTuner often hand the WiiM a low-bitrate feed. `stations.py` records each stream's
  real bitrate and codec; keep that honest when a stream changes.
- Measure a stream, do not trust its label. The `icy-br` header says 56 for WYEP and WUNC while
  both send 128k. Read the bitrate from the audio frames, or capture a few seconds
  and run `afinfo` on it.

## Rules for this codebase

- Python standard library only, compatible with Python 3.9 (the Mac's system Python). No pip installs,
  no build step. The page is one HTML file with inline CSS and JS, no frameworks.
- Mobile first. Check any page change at 390px wide; tap targets at least 40px.
- New now-playing source: write `parse_x` (pure, tested in `tests/test_parsers.py`) and `fetch_x`,
  register it in `FEEDS`, point the station at it in `stations.py`. A fetcher may raise; the cache
  retries once and then shows the last good answer greyed out.
- Song timing is optional per source: `started` (epoch seconds) and `duration` (seconds), added with
  `_timing` so a feed without them returns nothing extra. A start with no length gets a rough length
  from Apple's search API (`song_length`). The page draws the pie and hides it when timing looks stale.
- Do not re-tune which catalogue result that lookup takes on a hunch. Five ways of choosing were
  scored against 254 real plays on 18 Dec 2026 and none beat "the first with the same title"; most
  wrong lengths are the station ending a song early (README, "Where the now-playing data comes from").
- `Station.delay` shifts a station's pie later by the seconds its audio stream runs behind its feed.
  Only set it from a measurement (stream title changes timed against the feed's start times, as in
  README "Where the now-playing data comes from"); leave it at 0 for a station nobody has measured.
- Scraped sources (The Current, WFUV) are expected to break when those sites change. A parser must
  return `{}` on an unrecognised page, never raise on layout changes.
- An answer that is a programme, a talk segment or a DJ's name, not a song, carries
  `"kind": nowplaying.PROGRAMME`. The song log keeps those out of a station's list of songs.
- The stations are asked once a minute round the clock (`LOG_SECONDS`, Miles's choice) so the song
  log has no holes, and every 20 seconds while the page is open. Mind that before adding a source
  that is expensive to ask.
- The home screen icon opens an ordinary Chrome tab on Android. Full screen needs https (roadmap
  L13); do not add it in passing.
- No em dashes in user-facing text or docs.

## Streamers come and go

The Minis are powered through Wi-Fi outlets. Miles switches one on when he is in that room
listening and off otherwise, so one on and one off is the normal state of the house. Never
assume any streamer is on, and never assume they were all on when a change was pushed to them.

- A silent streamer is "off", not an error and not a reason to sweep the network.
- Anything that writes to streamers reports which ones it could not reach and carries on with
  the rest. `apply all` does this; `check all` later shows who is behind.
- The dashboard must stay quick with any of them off: a page refresh waits at most `STATE_WAIT`
  for streamer status and not at all for one that was silent last time, and Play waits at most
  `JOIN_PATIENCE` for each other streamer. Every streamer is still asked on every refresh.
- A Mini remembers its group across a power cycle: on 18 Dec 2026 old funk was following BeatBaton
  again 1.7s after it first answered, with no help from this code.
- `Devices.auto_join` (run every `AUTO_JOIN_SECONDS` by the dashboard) is a safety net for a
  streamer that starts up outside the group while the leader is playing. Miles chose to keep it
  although it has never had to act on real hardware; it is covered by offline tests only. It is
  deliberately gentler than Play: once per switching-on, and never one that is grouped, leading,
  or playing. Keep it that way; Play is the only thing that takes over. `"auto_join": false` in
  config.json disables it.
- Test with one Mini on and one off.

## Working with the real devices

The streamers are live audio equipment in the house. Someone may be listening.

- Reading state is always fine (`show`, `find`, status, `getPresetInfo`).
- Do not start, stop or regroup playback as a test without asking first. If a playback test is
  agreed, mute first and restore the previous state afterwards.
- `apply` and `restore` overwrite presets. `apply` backs up automatically; never bypass that.
- Presets are written through an undocumented UPnP call (`PlayQueue#SetKeyMapping`), worked out from
  the devices' own `GetKeyMapping` output. After a firmware update, read a device's table and
  compare it with `_key_xml` before writing.
- A streamer with no presets returns an empty table (`MaxNumber 0`); `write_presets` handles that.
- `leader_ip`/`gather_group` use `multiroom:*` and `ConnectMasterAp:JoinGroupMaster`. Every path
  (lone follower, rival group, leader stuck following) passed on real hardware on 18 Dec 2026.
  See docs/HANDOFF.md.
- Muting for a test: BeatBaton's volume is fixed at 100, and sending it a volume command clears
  its mute, so mute it and leave its volume alone. Mute flags can flip when group membership
  changes, so on the Minis also set volume 0, and re-check mute after every play or regroup.
- Network sweeps are slow and bursty. Known devices are probed directly; a sweep runs only for
  `find`, 30s after the dashboard starts, when nothing is remembered yet, or when a command names
  one streamer and it is silent (it may have come back at a new address).

## Known devices (Dec 2026)

- BeatBaton: WiiM Pro, the group leader, has the front Preset button.
- old funk: WiiM Mini, on a switched outlet.
- newnewnew: WiiM Mini, on a switched outlet.

All three carried the 12 presets on 18 Dec 2026. Run `check all` rather than trusting this.
