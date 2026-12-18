# wiim-radio

Radio presets for the WiiM streamers at home, plus "On Air": a phone-first web page that shows
what each preset station is playing and starts a station on the whole house in sync.
Personal project. README.md is the user guide; ROADMAP.md holds ideas that are NOT to be built
until Miles asks.

## Start here

`docs/HANDOFF.md` has the history: what Miles asked for, why things are the way they are, and
exactly what has and has not been tested on the real streamers. Read it at the start of a
session before changing device code.

Slash commands: `/check` (tests plus live feed check), `/dashboard` (run it), `/add-station`.

## Commands

    python3 -m unittest discover tests     # offline tests; run after any change to parsers or preset XML
    python3 dashboard.py --check           # live check of all 12 station feeds (needs internet)
    python3 dashboard.py                   # run the dashboard at http://onair.local (ports 80 and 8377)
    python3 wiim_presets.py find           # list streamers on the LAN
    python3 wiim_presets.py apply all      # back up, then write stations.py to every streamer

## Layout

- `stations.py`: the lineup, single source of truth. Slot order is the Pro's front-button order.
- `nowplaying.py`: one fetcher per source. Each is a pure `parse_*` function plus a thin `fetch_*`.
- `wiim.py`: device client (HTTPS command API, UPnP for presets), grouping, discovery.
- `dashboard.py` + `dashboard.html`: stdlib HTTP server, background cache, and the page.
- `wiim_presets.py`: CLI over `wiim.py`.
- The address: `dashboard.py` keeps a `/usr/bin/dns-sd -P` process running that announces
  `onair.local` by Bonjour, and re-announces if the Mac's address changes. It serves port 80 when
  that is free and always port 8377. Stopping the dashboard withdraws the name; after a hard kill
  check `pgrep -fl "dns-sd -P"` for a leftover.
- `config.json` (gitignored): remembered streamers and optional `"leader"`. See `config.example.json`.
- `backups/` (gitignored): preset tables saved before every write.
- Both of those live in the main checkout only. `wiim.data_dir` points the code there when it runs
  from a git worktree, so sessions share one device list and backups outlive the worktree.

## Rules for this codebase

- Python standard library only, compatible with Python 3.9 (the Mac's system Python). No pip installs,
  no build step. The page is one HTML file with inline CSS and JS, no frameworks.
- Mobile first. Check any page change at 390px wide; tap targets at least 40px.
- New now-playing source: write `parse_x` (pure, tested in `tests/test_parsers.py`) and `fetch_x`,
  register it in `FEEDS`, point the station at it in `stations.py`. A fetcher may raise; the cache
  retries once and then shows the last good answer greyed out.
- Scraped sources (The Current, WFUV) are expected to break when those sites change. A parser must
  return `{}` on an unrecognised page, never raise on layout changes.
- No em dashes in user-facing text or docs.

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
  `find`, or 30s after the dashboard starts.

## Known devices (Dec 2026)

- BeatBaton: WiiM Pro, the group leader, has the front Preset button.
- old funk: WiiM Mini.
- newnewnew: WiiM Mini.

All three carry the 12 presets and sit in one group behind BeatBaton.
