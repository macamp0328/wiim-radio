# WiiM radio presets and On Air dashboard

Twelve public and independent radio stations, loaded as presets on the WiiM streamers,
plus a phone-friendly page showing what each one is playing right now.

## Everyday use

Open **http://onair.local** on any phone or laptop on home Wi-Fi.

The dashboard runs in the background on the Mac. It starts when you log in, comes back by itself
if it ever stops, and restarts onto new code whenever the `main` branch changes in this folder,
so there is nothing to start or stop by hand. `python3 service.py status` says whether it is
running and on which version. On a Mac where that has not been set up, run
`python3 service.py install` once, or double-click **Start Dashboard.command** to run it just
while a Terminal window is open.

The first time it runs in the background, macOS must be told it may talk to the streamers:
System Settings > Privacy & Security > Local Network > turn on "Python". Until then every
streamer shows as off. `python3 service.py status` tells you if this is the problem.

The name `onair.local` exists only while the dashboard is running, and it follows the Mac if the
router gives it a new address. If a device cannot find the name (Android before version 12, some
work laptops), use the numeric address the dashboard prints next to "also at".

Pressing play on a station starts that preset on the leader streamer (BeatBaton) and pulls
every other WiiM into its group, so the whole house plays in sync. This takes over from
whatever was playing and breaks up any other groups. Stop stops the whole group.

Switching a streamer on while the house is playing is enough. A Mini remembers its group and
rejoins by itself a couple of seconds after it starts up. As a safety net for one that starts up
outside the group, the dashboard (while it is running) checks every 10 seconds and adds it. That
only happens once each time a streamer is switched on, and never to one that is already in a
group or playing something of its own, so a room you take out of the group in the WiiM app stays
out. To turn the safety net off, add `"auto_join": false` to `config.json`.

## Files

| File | What it is |
| --- | --- |
| `stations.py` | The lineup. Slot order is the front-button order on the Pro. Edit here. |
| `wiim_presets.py` | Command-line tool: find streamers, show, check, back up, apply, restore presets. |
| `dashboard.py` / `dashboard.html` | The web server and the page it serves. |
| `service.py` | Keeps the dashboard running in the background on the Mac, and restarts it when the code changes. |
| `nowplaying.py` | One fetcher per kind of now-playing source. |
| `wiim.py` | Talks to the streamers (playback, presets, groups, discovery). |
| `config.json` | Remembered streamers, created on first run (not in git). Add `"leader": "name"` to change the group leader, `"auto_join": false` to stop streamers joining by themselves. |
| `backups/` | Preset tables saved before each change. |
| `tests/` | Offline tests: parsers, preset XML, the dashboard's cache and address, switched-off streamers. |
| `CLAUDE.md` | Notes for working on this with Claude Code. |

## Common jobs

    python3 wiim_presets.py find                 # list streamers (also picks up new ones)
    python3 wiim_presets.py apply all            # back up, then load the lineup on every streamer that is on
    python3 wiim_presets.py check all            # does each streamer have the current lineup?
    python3 wiim_presets.py show BeatBaton
    python3 wiim_presets.py restore BeatBaton backups/<file>.xml
    python3 service.py status                    # is the dashboard running, and on the latest code?
    python3 service.py restart                   # restart it by hand (normally automatic)
    python3 dashboard.py --check                 # test every station feed once
    python3 -m unittest discover tests           # offline tests

To change a station: edit its line in `stations.py`, then `apply all`.

The background dashboard writes to `~/Library/Logs/onair-dashboard.log`. To remove it from the
Mac completely, run `python3 service.py uninstall`.

A streamer that is switched off is skipped and named in the output; nothing waits for it. The
next time it is on, `check all` will show it is behind and `apply all` brings it up to date.
On the dashboard it shows greyed out and is left out of the group until it is switched on again.

## Where the now-playing data comes from

| Source | Stations | Notes |
| --- | --- | --- |
| NPR Cadence (`cadence.nprstations.org`) | WYEP, WBGO, WUNC | What the stations' own web players call. Needs the channel id from the station site. |
| NPR Composer | KUTX | Older NPR service. |
| Station API | KEXP, KCRW, WWOZ, WQXR, WXPN | |
| Stream metadata (ICY) | WNCU, fallback for WYEP and WQXR | Read from the audio stream itself. |
| Scraped web page | The Current, WFUV | Fragile: breaks if the site is redesigned. The card shows "Feed unavailable". |
| TuneIn | show names for The Current, WXPN, WFUV | |

## Things to know

- Presets are written through an undocumented interface (the one the WiiM app uses). A
  firmware update could change it. Backups are taken automatically before every write.
- The dashboard has no login. Keep it on the home network.
- Needs Python 3.9 or newer. No packages to install.
- Ideas for later are in `ROADMAP.md`.
