# WiiM radio presets and On Air dashboard

Twelve public and independent radio stations, loaded as presets on the WiiM streamers, plus extra
dashboard-only stations beyond the twelve (starting with 104.5 Dave FM in Helena, Montana), and a
phone-friendly page showing what each one is playing right now.

**Sound quality comes first.** This plays over the hi-fi, so wherever there is a choice the
project takes the option that sounds best: each station's highest quality stream, lossless over
compressed where both exist, and nothing that re-encodes the audio on its way to the streamers.

## Everyday use

Open **http://onair.local** on any phone or laptop on home Wi-Fi.

The dashboard runs in the background on the Mac. It starts when you log in, comes back by itself
if it ever stops, and updates itself whenever the `main` branch changes on GitHub, so there is
nothing to start, stop or deploy by hand.

To see how it is doing from the couch, tap **Status** beside "Updated" at the top of the page, or
open **http://onair.local/status** (see "The status page" below).

### The new page, side by side (preview)

While the redesigned page (`web/`, epic #61) is being built, it is served at
**http://onair.local/next/** (and `https://onair.local/next/`) next to today's page, which stays
exactly as it is. The Mac never builds anything: when a merge changes `web/`, GitHub's release job
builds it and commits the result in `house/static/next/` together with the release commit, and the
dashboard takes the merge and its build in one restart. Until the first build there, `/next/` says
"The new page is not built yet". Its text files (page, scripts, styles) are sent gzipped to browsers
that accept it. Nobody edits or commits `house/static/next/` by hand. To try the
page on your own copy before then, use `npm run dev` in `web/` (see `web/README.md`).

### The Christmas tree on a station

From 20 November to 6 January, a station that is playing mostly Christmas music wears a small
tree on the top right corner of its key, on the new page (above). It goes up when 6 of the
station's last 10 songs were Christmas music and comes down when fewer than 4 of 10 were.
Only songs from the last 75 minutes count, and with fewer than 5 of them there is no tree, so
a talk station does not keep last night's. A song counts by the words in its title or album
("Christmas", "Santa Claus", "Sleigh" and so on, not "Holiday" alone), or by Apple's genre
where the dashboard already looked the song up for its length. Every station is judged by the
same rule.

### The menu bar item

The small radio in the Mac's menu bar is the control for it. Click it for:

- whether the site is being served, which version, since when, and which streamers it sees
- **Open On Air**
- **Restart**
- **Update to latest main**: pulls the newest `main` from GitHub and starts it, straight away
  and without testing it first
- **Go back one version**: returns to the version that ran before the last update. Greyed out
  when there is nothing to go back to
- **Show log**

The icon alone tells you the state: a plain radio is all good, one with ! is serving but worth a
look (older code, or blocked from the streamers), one with a cross is not serving, and one with
three dots is working or checking. The pictures are in `house/static/menubar/`. Where the menu
cannot use them, it shows 📻, 📻⚠️, 📻❌ and ⏳ instead.

The menu is a Hammerspoon module, `hammerspoon/onair.lua` in the separate `helpers` folder, and it
is also what keeps the dashboard running. Hammerspoon starts at login, so the dashboard does too.
Restart, Update and Go back never touch playback.

### Updates by themselves, and going back

New versions reach `main` on GitHub through pull requests. The dashboard asks GitHub where its
`main` is every 15 seconds. When there is something newer it first runs the new code's own tests
in a separate copy (about ten seconds); only if they pass does it move this folder forward and
restart onto it. A merged pull request is running here about half a minute later. The page
is away for about half a second and the music carries on. A phone playing on This device keeps
playing.

- A merge is followed a few seconds later by a second commit that stamps the version into the
  change log. The dashboard waits for that one, for up to a minute, and takes the two together:
  one test run and one restart per merge.
- `python3 service.py wait` is for right after a merge: it asks the dashboard to look at once,
  says what happens and how many seconds in, and returns when the new version is running or was
  refused.

- A version whose tests fail on the Mac is left alone, and the status page names it and says
  why. The next version that arrives is tried afresh.
- Nothing is updated while this folder has changes that are not committed, or is not on `main`.
  The status page says so.
- **Update to latest main** in the menu is the override: it takes whatever is on GitHub at once,
  with no tests.
- **Go back one version** is for a version that passed its tests but turned out bad. It returns
  to the one before, restarts, and stays there: the dashboard will not take the version it went
  back from again. It moves on by itself when GitHub has something newer, or when you click
  Update to latest main. It is one step back only, and it changes this Mac, never GitHub.
- Update, Go back and the dashboard's own updating take turns. A click while the dashboard is
  half way through testing a new version wins: the dashboard drops that test and looks again
  later. If two of them really do collide, the second says so and changes nothing; click again.
- To switch updating off, add `"auto_update": false` to `config.json`. It takes effect within
  15 seconds, with no restart.
- A version from before v11 does not know how to update itself. After going back that far, the
  Mac stays put until Update to latest main is clicked.
- A Google sign-in that is half way through at `/youtube/setup` when an update lands has to be
  started again.

### The status page

**http://onair.local/status** is a plain page for a phone that answers "is it working?":

- **Version**: which version is running and since when, when it last looked at GitHub and what
  it found, and a line if it has been sent back one version or refused a newer one.
- **Station feeds**: a green dot for a feed that is answering, amber for one that is failing
  while its card still shows the last good answer, red for one that has failed for longer, with
  what each last said and how long ago. Tap a station for where its information comes from,
  the error if there is one, and what is worth knowing about it (read from a web page, no song
  lengths, how far the sound runs behind, whether a connection can open with an advert). A feed
  that answers but has named nothing for half an hour is called out, which is how a web page
  that changed its layout shows up. The same place shows the station's programme schedule:
  where it comes from, how many shows it holds, when it was last read, what it cannot show, and
  the error if the last read failed.
- **Streamers**: which are on, who leads, what is playing, volume and mute, and each one's
  firmware. A streamer whose presets are behind the lineup says so here, with what differs and
  a **Bring up to date** button (see "When a streamer was off for a change" below).
- **YouTube Music**: connected or not, and how many saved songs are still waiting to reach the
  playlist.
- **HTTPS & full screen**: whether HTTPS is active (local certificate, custom certificate, or
  hosted proxy), the HTTPS address, certificate expiry, and a link to `/https` setup.

It refreshes every 30 seconds. Bring up to date is the only thing on it that changes anything.
`http://onair.local/api/status` gives the same as data.

macOS asks once whether Hammerspoon may find devices on the local network. It must be allowed
(System Settings > Privacy & Security > Local Network > Hammerspoon), or every streamer shows as
off.

On a Mac without Hammerspoon, `python3 service.py install` runs the dashboard from launchd
instead. macOS then counts it as "Python", and Python has to be allowed under Local Network.

The name `onair.local` exists only while the dashboard is running, and it follows the Mac if the
router gives it a new address. If a device cannot find the name (Android before version 12, some
work laptops), use the numeric address the dashboard prints next to "also at".

Pressing play on a station starts it on the leader streamer (BeatBaton) and pulls every other WiiM
into its group, so the whole house plays in sync. The twelve presets start by preset slot; extra
stations beyond slot 12 start by handing their stream address directly to BeatBaton over UPnP (so
the Pro's front Preset button still cycles the twelve presets only). This takes over from
whatever was playing and breaks up any other groups. While a switch is running, the page shows
"Switching to ..." and holds every Play button across all open phones until the leader says the
station is playing (or 8 seconds have passed with no stream); taps during a switch are ignored
rather than queued, tapping the already-playing station skips restarting the stream when rooms
are already in sync, and Stop always gets through immediately to stop the whole group, also
while a station is still starting.

### House or this device

Use the **House** / **This device** toggle in the header to choose where Play goes. In **This
device** mode your phone or computer plays each station's best stream directly in the browser
with no re-encoding, with lock-screen controls (station, song, artwork, play and stop). Playing
on a device leaves the house alone, and Stop controls whichever mode is active.

### Saving and sharing songs

Every station's current song and each row in its last 10 songs has **Save** and **Share**
buttons, and the **Saved** button in the header opens your saved list.

- **Save** adds the song straight to a private "On Air" playlist in YouTube Music in one tap,
  and keeps a local record in `saved.jsonl`. Anything saved before YouTube is connected (or
  while Google is unreachable) backfills to the playlist automatically once sign-in is set up.
- **Share** sends a message naming the song, artist, station and direct YouTube video link.
  Over HTTPS on a phone it opens the native Share sheet; on desktop or plain http it copies
  the message to the clipboard (or opens a pre-selected copy box if clipboard access is
  restricted). If no confident match is found it says so instead of sending a wrong song.
- **One-time YouTube setup:** open **http://onair.local/youtube/setup** (or run
  `python3 -m onair.youtube setup`) to connect your Google account once for both search and playlist
  writes. Credentials and tokens are stored in `config.json` with `0600` permissions.

Switching a streamer on while the house is playing is enough. A Mini remembers its group and
rejoins by itself a couple of seconds after it starts up. As a safety net for one that starts up
outside the group, the dashboard (while it is running) checks every 10 seconds and adds it. That
only happens once each time a streamer is switched on, and never to one that is already in a
group or playing something of its own, so a room you take out of the group in the WiiM app stays
out. To turn the safety net off, add `"auto_join": false` to `config.json`.

The small pie next to a song shows roughly how far through it is. It turns red for the last
stretch, and goes with the song once that has finished (see below). It is an estimate. On the
eight stations timed against their audio it is usually within 20 seconds (WFUV within 30); on
KCRW, WWOZ and 104.5 Dave FM it may run about a minute early.

So that a key never offers a song that has finished, a song gives way to the programme from the
guide ("Overnight Music") half a minute after it ends. An open page asks every 30 seconds, so
the key is right within about a minute. Where the guide names no show, the key says "Nothing
reported right now". This happens between songs while a DJ talks, and for hours where a station
stops reporting songs overnight. There is no Save or Share then (the song is still in the last
10), and the next song shows as soon as the station reports it.

How close it can be depends on what the station says:

- KUTX, The Current, WYEP, WBGO, WWOZ and WQXR give each song's length.
- For KEXP, KCRW, WXPN, WFUV and 104.5 Dave FM the length is looked up. A longer take than the
  one found leaves the key while still playing, and a shorter one stays up after it has ended.
- A song with no length is taken to run 5 minutes. One with no start time either (WNCU) is
  counted from when the dashboard first heard it, so a restart starts that count again.

### The last 10 songs

Tap a station's song to open the last 10 songs it played, newest first, with the time each one
started. Tap again to close it. Tapping the "now playing" bar at the bottom opens the list for
the station the house is on. On a laptop it is a click, or Enter with the keyboard.

The times are when the house heard each song begin, as near as is known: the station's own start
time, moved later by that station's measured delay (see the table further down).

The dashboard asks every station what it is playing once a minute, all day, whether or not the
page is open, and keeps a month of answers in `history/`, one file per day. A few things follow
from how the stations report:

- A music station's list holds songs only. Talk segments and DJ names between songs are logged
  but not shown. WUNC plays no songs, so its list shows programmes instead.
- WNCU and WUNC do not say when something started, so their times are when the dashboard first
  saw it, up to a minute late.
- A station that falls behind with its own playlist lists the last song it reported, at that
  song's real, old time, even after its key has moved on to the programme (see above).
- WWOZ's site stores each answer for 30 minutes per address, so the dashboard puts the minute in
  the address it asks. Without that, WWOZ showed one song for half an hour and most of the rest
  never reached its list.
- Songs played while the Mac was off or asleep are not in the list.
- WNCU's song title is read from the audio stream itself, so the dashboard opens that stream for
  a moment about 1,400 times a day.

### The programme guide

Every card names the show or DJ on air, and under it when that ends and what follows: "Until
5:00 PM, then Roots & Rhythm". The times are your phone's, wherever the station is.

**Guide** in the header opens the whole lineup as a TV guide: stations down the side, hours
across the top, from about an hour ago to the end of tomorrow. Scroll it sideways; the station
names and the hours stay put, a line marks now, and the corner says whether you are looking at
today or tomorrow.

- Tap a show for its host and its times.
- Tap a station's name to close the guide and open that station's card. Nothing in the guide
  starts playback.
- A show with a dashed outline that says "usually" is a guess: The Current does not publish
  what is coming, so its later hours show what it had on the same day a week before.
- A blank stretch means the station has not said. WFUV lists only its next few shows.
- KEXP, WXPN, WWOZ and WNCU publish their regular week, so a guest host or a special is not
  shown there.

Where each station's schedule comes from is in "Where the programme guide comes from" below.

### Where you are, for the signal map

The redesigned page's signal map (#77) draws a route from the station to where you are listening.
The Mac finds that itself, to the city, from its public internet address: at start and then once a
day it asks **https://ipwho.is/** (free, no account; its terms allow personal use). Nothing is sent
but the request, which like any web request shows the service the house's public address. Only the
city's name and its latitude and longitude, rounded to one decimal place (about 11 km), are kept,
in memory: nothing is written to disk, and the address is never stored, logged or sent to the page.
On a VPN the route ends wherever the VPN comes out. Anyone who can open the dashboard can see the
city.

`"listener_place"` in `config.json` changes it, within half a minute:

- `"auto"` (the default): look it up.
- `"off"`: ask nobody. The map draws no house and no route.
- A place by hand, also asking nobody: `"listener_place": {"lat": 30.3, "lon": -97.7, "city": "Austin"}`.

Anything else counts as `"off"`, and the dashboard says so once in its log. A trial dashboard
(`--trial`) never looks anything up; to see a place there, write one by hand into the
`config.json` of its `--data-dir`.

### On the phone's home screen (full screen over HTTPS)

The dashboard serves **https://onair.local** alongside plain **http://onair.local** using an
automatically generated local certificate in `certs/` (renewed automatically before expiry).

- **Full screen on Android:** open **http://onair.local/https** on your phone, tap **Download CA
  certificate**, install `onair-local-ca.crt` once under Android's CA certificate settings, then
  open **https://onair.local** in Chrome and tap the three-dot menu -> **Add to Home screen** ->
  **Install** (or **Install app**). That puts the On Air icon on your home screen, opens full
  screen with no address bar, and unlocks the native Android Share sheet.
- **Guests:** plain **http://onair.local** stays open alongside HTTPS, so anyone on Wi-Fi can
  use it without installing a certificate.
- **Custom or hosted certificates:** pass `--tls-cert` and `--tls-key` (or set `"tls": {"cert":
  "...", "key": "..."}` in `config.json`) to serve your own certificate, or run behind a hosted
  HTTPS reverse proxy with `--trust-proxy` (or `"trust_proxy": true`; only use this behind a
  proxy that overwrites `X-Forwarded-*` headers, never with direct LAN access). Set
  `"https": false` in `config.json` (or `--no-tls`) to switch local HTTPS off.

## Files

| Path | What it is |
| --- | --- |
| `onair/` | Shared internet-radio core (no WiiM or macOS dependencies, ready to share with the hosted site): `stations.py` (lineup: slots 1-12 presets, 13+ extra stations), `traits.py` (station traits model and grid), `nowplaying.py` (feed parsers/fetchers), `schedule.py` (programme schedule readers and Guide), `live.py` (now-playing cache, feed health and guide answers), `history.py` (rolling 30-day song log), `saved.py` (saved songs deduplication), `place.py` (the listener's city, for the signal map), `youtube.py` (YouTube Data API search, OAuth 2.0, playlist sync), `icon.py` (pure-Python PNG icon), and `config.py` (worktree-aware `data_dir` and atomic `0600` config helpers). |
| `house/` | Local Mac server and WiiM streamer control: `dashboard.py` (web server, cache, switching, Bonjour, auto-updater), `wiim.py` (WiiM HTTPS/UPnP client, grouping, discovery), `presets.py` (preset CLI), `upkeep.py` (preset drift and firmware watch), `tls.py` (local HTTPS CA and cert renewal), `service.py` (Hammerspoon/launchd service, bare-copy test gate, rollback), and `webbuild.py` (what the committed build of the new page is made from, and the check that it is whole), and `static/` (`dashboard.html`, `status.html`, and `next/`, the built new page that the release commits, served at `/next/`). |
| `tools/` | Developer and release tooling: `dev.py` (checks that are offline once `web/` is installed, secret scanner, worktree cleanup, pre-commit hook) and `release.py` (`CHANGELOG.md` and `changelog.d/` validation, version stamping, GitHub Releases, and the build of `web/` into `house/static/next/`). |
| `dashboard.py`, `service.py`, `wiim_presets.py`, `dev.py`, `release.py` | Thin root CLI entrypoints into `house.*` and `tools.*`. |
| `web/` | The new On Air page (redesign epic #61), built with Vite, React and TypeScript, which will also be the hosted site's front end (#33). It is built in small feature folders, with its own checks (`npm run check`). Start with `web/README.md`. The design it follows is in `docs/design/`, with `inspiration.md` there (Rafaël Rozendaal's websites) for whatever it leaves open. |
| `config.json` | Remembered streamers and optional YouTube credentials, created on first run (not in git, `0600` permissions). Add `"leader": "name"` to change the group leader, `"auto_join": false` to stop streamers joining by themselves, `"auto_update": false` to stop the dashboard updating itself, `"listener_place": "off"` to stop it looking up which city it is in (see "Where you are, for the signal map"), `"https": false` to disable local HTTPS, `"tls": {"cert": "...", "key": "..."}` for custom certs, or `"trust_proxy": true` behind a hosted HTTPS proxy. `"firmware"` is each streamer's firmware as last checked; the dashboard keeps it. |
| `certs/` | Local HTTPS Root CA and auto-renewing server certificate/keys (not in git, `0700` dir and `0600` keys). |
| `backups/` | Preset tables saved before each change, one small file (about 14 KB) per streamer per write. Nothing clears them out, on purpose: a file is made only when presets are written, so the folder grows by a few files a year, and old ones can be deleted by hand. |
| `history/` | The song log, one file per day, a month deep (not in git). Safe to delete; the lists start again. |
| `saved.jsonl` | Local record of songs saved from the page, with YouTube playlist sync status (not in git). |
| `youtube_cache.json` | Cached YouTube search results for Share and Save (not in git). Safe to delete. |
| `deploy.json` | What updating remembers: the version to go back to, a version being held back from, a version whose tests failed (not in git). Deleting it only forgets those. `deploy.lock` beside it is an empty file that makes updates take turns. |
| `tests/` | Offline tests covering parsers, preset XML, lineup and traits, song log, saved songs, YouTube lookup and OAuth, switch hold, device playback, icon, schedules, cache and address, status page, updating and rollback, offline streamers, package boundaries, and changelog validation. |
| `CHANGELOG.md` | What changed in each version, newest first. Updated automatically on merge from `changelog.d/`, and mirrored to the repository's Releases page on GitHub. |
| `changelog.d/` | Pending release-note fragments added by open pull requests (unnumbered, so parallel PRs never collide on version numbers). |
| `hosted/` | The hosted site's backend, not deployed yet (epic #33): see [hosted/README.md](hosted/README.md). |
| `runtests.py` | Runs the offline tests one process per test file, several at a time (~10s). Used by `dev.py check` and the preflight update gate. |
| `.python-version` / `.node-version` | Pinned Python (`3.14.3`) and Node.js (`26.15.1`) versions shared by local checks and CI. |
| `.github/` | GitHub Actions: single-job CI (pinned Python `3.14.3`, Node `26.15.1`, `ruff`, `gitleaks`, `dev.py check`, SHA-pinned Actions on `ubuntu-24.04`), `Claude PR Review` on every push to a pull request (`claude-review.yml`, Claude Sonnet 5.6 on the Claude membership; it says so on the pull request when it cannot run), automatic version stamping and GitHub Releases from `changelog.d/` (the same job builds `web/` into `house/static/next/` when it changed), daily feed/schedule health checks, Dependabot, and issue/PR templates. |
| `AGENTS.md` / `CLAUDE.md` / `.agents/skills/` | Unified standing rules and shared runbooks for Antigravity and Claude Code. |

## Common jobs

    python3 wiim_presets.py find                 # list streamers (also picks up new ones)
    python3 wiim_presets.py apply all            # back up, then load the lineup on every streamer that is on
    python3 wiim_presets.py check all            # does each streamer have the current lineup?
    python3 wiim_presets.py show BeatBaton
    python3 wiim_presets.py restore BeatBaton backups/<file>.xml
    python3 wiim_presets.py accept BeatBaton     # its firmware changed and you have read its presets: trust it again
    python3 service.py status                    # is the dashboard running, and on the latest code?
    python3 service.py restart                   # the menu's Restart
    python3 service.py wait                      # after a merge: wait until the dashboard is running it
    python3 service.py update                    # the menu's Update to latest main
    python3 service.py back                      # the menu's Go back one version
    python3 -m onair.traits                      # how the stations differ, as a grid
    python3 dashboard.py --check                 # test every station feed and programme schedule once
    python3 -m onair.youtube status              # is YouTube Music connected, and how many saves are pending?
    python3 -m onair.youtube setup               # one-time Google OAuth setup (or open /youtube/setup)
    python3 -m onair.youtube sync                # backfill pending saved songs to the YouTube Music playlist
    python3 -m house.tls status                  # show HTTPS certificate mode, expiry, SANs, and CA fingerprint
    python3 dev.py check                         # tests, Python & JS checks, docs, secrets; offline once web/ is installed
    python3 dev.py worktrees                     # list git worktrees (--prune removes clean merged ones)
    python3 dev.py hooks                         # install pre-commit secret and syntax safety hook
    python3 dashboard.py --trial                 # isolated local trial dashboard on a free port
    python3 runtests.py                          # offline tests, in about 10 seconds
    python3 release.py                           # versions in the change log, and which are on GitHub
    gh issue list                                # planned features, bugs, and real-hardware testing checklists

To change a station: edit its line in `onair/stations.py`. If you changed one of the twelve presets
(slots 1 to 12), run `python3 wiim_presets.py apply all` to write the updated preset table to the
streamers; extra stations (slot 13+) are played directly by URL and need no `apply`. Use the best
stream the station offers, and record its real bitrate and codec on that line. Measure the bitrate
from the audio, since the label a stream sends can be wrong: WYEP and WUNC both say 56 and send
128k. Preset art is a square PNG or JPEG of 150 pixels or more. The same line states the station's
traits, the ways it differs from the others; `onair/traits.py` lists them and what each means.
Each station also states its look: a colour (`hue` and `lightness`), the pulse of its light (`pulse`
and `pulse_period`), the real `latitude`, `longitude` and `time_zone` of its city, and its FM
`frequency` (never read from the name; a web-only channel gives its parent station's). The dashboard
sends them with every station in `/api/now` as one `look` object, for the redesigned page's keys,
ON AIR light, map and tuning dial. Hues must stay 15 degrees apart (a test checks), so the add-station runbook
has a step to choose them.

The background dashboard writes to `~/Library/Logs/onair-dashboard.log`. To remove it from the
Mac completely, take the On Air lines out of `helpers/hammerspoon/init.lua`, reload Hammerspoon,
and run `python3 service.py uninstall`.

A streamer that is switched off is skipped and named in the output; nothing waits for it.
On the dashboard it shows greyed out and is left out of the group until it is switched on again.

### When a streamer was off for a change

It keeps its old presets. The next time it is on, the dashboard reads its presets within half
a minute. If they are behind, its pill at the bottom of the main page turns amber and says
"presets behind"; tap it for the status page, which lists what differs. **Bring up to date**
there, tapped twice, saves the streamer's presets as they are into `backups/`, writes the
lineup and reads it back. Nothing is written until you tap. From a terminal, `check all` shows
the same and `apply all` does the same.

### When a streamer's firmware changes

The streamers update their own firmware. Presets are written through a call WiiM does not
document, so On Air remembers each streamer's firmware and, when it changes, compares the
streamer's preset table with what On Air writes. Nearly always it still matches: the status
page notes the change for a week and nothing else happens. If it does not match, the status
page says so in red and nothing is written to that streamer, by the button or by `apply`,
until its presets have been read by hand (`show`, `backup`) and
`python3 wiim_presets.py accept <name>` has been run.

## Where the now-playing data comes from

| Source | Stations | Notes |
| --- | --- | --- |
| NPR Cadence (`cadence.nprstations.org`) | WYEP, WBGO, WUNC | What the stations' own web players call. Needs the channel id from the station site. |
| NPR Composer | KUTX | Older NPR service. |
| Station API | KEXP, KCRW, WWOZ, WQXR, WXPN | |
| SecureNet Systems XML | 104.5 Dave FM | Official XML status feed; marks commercial breaks and gives UTC start times. |
| Stream metadata (ICY) | WNCU, fallback for WYEP and WQXR | Read from the audio stream itself, once a minute for WNCU. |
| Scraped web page | The Current, WFUV | Fragile: breaks if the site is redesigned. The card shows "Feed unavailable". |
| Apple iTunes search | song lengths for KEXP, KCRW, WXPN, WFUV, 104.5 Dave FM | These feeds give a start time but no length. No match means no pie. |
| MusicBrainz and the Cover Art Archive | cover art for any song whose station sends none | See "Cover art" below. No sure match means no art. |

Song timing for the pie: KUTX, The Current, WYEP, WBGO, WWOZ and WQXR publish both the start
time and the length. WNCU publishes neither, so it never shows a pie.

For KEXP, KCRW, WXPN, WFUV and 104.5 Dave FM the length is looked up by artist and title, and that is the
roughest part of the pie. Scored on 18 Dec 2026 against 254 songs that KEXP and WXPN had just
played, comparing the looked-up length with how long each song was really on air:

| Out of 254 songs | |
| --- | --- |
| Length within 20 seconds of the time on air | 138 |
| Length more than 20 seconds too long (the pie shows time left that is not there) | 39 |
| Length shorter than the gap to the next song (usually the DJ talking, so it cannot be judged) | 45 |
| Not found, so no pie | 32 |

The too-long ones are mostly not a wrong match. The station faded the song, talked over its end
or played only part of it; half of them are over by 20 to 40 seconds. Where the catalogue holds
several cuts of a song (album, single edit, live, remix) the lookup takes the first, and choosing
differently was tried five ways on the same songs: the shortest, the most common length, the one
from the same album, refusing live takes and remixes, and giving up when the cuts disagree. None
did better, and picking with hindsight would have fixed only 7 of them. The one rule that earned
its place is that the whole title has to match, which stops a medley getting the length of its
first half.

The audio reaches the house well after the feed says a song started, so each station can carry a
`delay` trait in `stations.py` that shifts its pie later. The values were measured on 18 Dec 2026
by watching the song titles inside each audio stream and timing them against the feed:

| Station | Delay | Measured on |
| --- | --- | --- |
| The Current | 70 s | 12 songs, 64 to 74 s |
| WYEP | 75 s | 13 songs, 70 to 86 s |
| KUTX | 63 s | 5 songs, 60 to 82 s |
| WQXR | 50 s | 3 pieces, 45 to 69 s |
| WBGO | 50 s | 2 songs, 49 and 52 s |
| KEXP | 40 s | 6 songs, 37 to 46 s |
| WXPN | 40 s | 3 programme segments, 37 to 38 s (no songs were on air) |
| WFUV | 60 s | 7 songs, 32 to 80 s |

The first five were timed with a fresh connection every 10 seconds, which hears what a player
that has just pressed play hears. KEXP, WXPN and WFUV only show their titles to a listener that
stays connected, and such a listener reads the stream's newest audio, about 10 seconds ahead of
a player (each of these streams hands a new listener its last 10 seconds to start on, and a
player stays that far behind). Their figures include those 10 seconds. The Current, measured
both ways, came out at 70 and 67 seconds.

WFUV's feed gives start times to the minute only, so its pie can be half a minute out either way
whatever the delay. KCRW, WWOZ and 104.5 Dave FM send no titles in their streams; their delay is
recorded as unknown and nothing is shifted, so their pies probably fill early. They would have to
be timed by ear.

The delay is one of the station traits. `python3 -m onair.traits` prints all of them as a grid, with
what each observation rests on: which streams were seen to open with an advert on 18 Dec 2026
(KEXP and WFUV on one of three looks, WXPN and WUNC on two), which carry song titles, which
feeds give a song's length, and so on. An answer nobody has checked shows as "?".

### Cover art

A station's own cover art is always used (KEXP, KCRW, The Current, WXPN and 104.5 Dave FM send
it; WWOZ and KUTX have a field for it that was empty on every play looked at). For any other song
On Air looks the sleeve up by artist and title, preferring the album the feed names, in
MusicBrainz and the Cover Art Archive, which are run by a non-profit. It happens after the card is
drawn, so the picture can arrive a little after the song does: on the Mac's dashboard cards and on
the lock screen.

No art is better than wrong art: a compilation, a live recording or a various-artists collection is
only used when the station names that very album, and nothing is looked up for WQXR, whose feed
gives the composer, so any recording of the piece would look like a match. Programmes and talk are
never looked up. Each song is looked up once and a miss is remembered.

Scored on 22 Dec 2026 against 95 songs from the stations that send no art (KUTX, WFUV, WWOZ,
WYEP, WBGO, WNCU and WQXR): 64 got a sleeve, 8 were WQXR's and are never looked up, and 23 got
none. The sleeves were looked at where the same one had come up in a first pass (52); the other 12
were judged by the album's name, and none seemed wrong. Four show a real release of the song that
is not the album the station named. Apple's iTunes search would have found about 73 of the same
87, faster and more reliably, but Apple only allows its artwork to be used to promote its own
store. MusicBrainz is often too busy to answer (about two searches in five that day, even at one a
second), so a sleeve can take a minute to appear, and some songs end before it does.
`tests/test_art.py` holds the plays and the answers.

## Where the programme guide comes from

Each station publishes its schedule its own way, so `schedule.py` has a reader per kind, and
each station names its reader in the `guide` trait. All twelve were read live on 20 Dec 2026,
and where a station's now-playing feed names its show the two agreed.

| Station | Where its schedule comes from | What it cannot show |
| --- | --- | --- |
| KUTX | NPR Composer, one day at a time | |
| WYEP, WBGO, WUNC | NPR Cadence, one day at a time | No hosts. |
| KEXP | The station's weekly time slots | The regular week only: no guest hosts or specials. |
| WXPN | The station's list of programmes, each with its weekly times | The regular week only. |
| WNCU | The station's weekly schedule | The regular week only. Nothing is listed from midnight to 3 AM on Mondays or before 6 AM on Sundays. |
| WWOZ | The weekly table on its site, read from the web page | The regular week only. |
| WQXR | Its schedule page for each day, read from the web page | |
| WFUV | The "on air" strip on its home page, read from the web page | Only its next few shows, about ten hours ahead. |
| The Current | Its schedule page, read from the web page | It publishes nothing ahead. Later hours are what it had on the same day a week before, marked "usually", and can have holes. |
| KCRW Eclectic24, 104.5 Dave FM | Nothing to read | One programme around the clock. |

Where a station says something about a programme, the new page's Guide shows it (at most 300
characters, as plain text). WUNC, WYEP, WBGO and KUTX send it with the schedule, only for the
programmes they have written one for, and so do WQXR and WXPN. KEXP (its programme list, else the
slot's tags) and WNCU (its show pages) each take one more request, once a day. WWOZ, WFUV, The
Current and the two one-programme stations send nothing to show.

The four read from web pages are fragile in the same way as the scraped now-playing feeds: when
a site is redesigned that station's row in the guide says there is no schedule, its card loses
the "then ..." line, and the status page says why. The cards and the guide keep the last good
schedule in the meantime.

A day-by-day schedule and the two that only know the near future (WFUV, The Current) are read
again every 30 minutes; a weekly pattern every 6 hours; one that failed, five minutes later.
Nothing is written to disk, so after a restart the guide says "Reading the schedules" for about
20 seconds.

On a card the station's own now-playing feed wins where it names the show, because it knows
about today (WQXR's names a guest host). The schedule fills in where the feed names none.

## Things to know

- Presets are written through an undocumented interface (the one the WiiM app uses). A
  firmware update could change it. Backups are taken automatically before every write.
- The dashboard has no login. Keep it on the home network. The status page shows no keys or
  tokens, but it does show the streamers' addresses.
- It asks every station what it is playing once a minute, round the clock, for the song log
  (every 20 seconds while the page is open), and reads each station's programme schedule every
  30 minutes or every 6 hours.
- For a song whose station sends no cover art it asks MusicBrainz (artist, title and album) and
  the Cover Art Archive, and the page loads the picture from the archive (which is at archive.org).
- Once a day it asks ipwho.is which city the house's internet address is in, for the signal map
  (`"listener_place": "off"` stops that).
- Needs Python 3.14.3 (pinned in `.python-version`, Homebrew `/opt/homebrew/bin/python3.14` on this Mac). No packages to install for the local Mac dashboard (`onair/`, `house/`, `tools/`).
- Planned ideas, bugs, and real-hardware testing checklists live in **GitHub Issues**. What changed and when
  is in `CHANGELOG.md`.

## License

Copyright (C) 2026 Miles Camp.

On Air is free software under the [GNU Affero General Public License, version 3.0](LICENSE)
(AGPL-3.0).

Station names, logos, streams and song data belong to their owners. This project is not
affiliated with, or endorsed by, any of them. The third-party code and fonts in the built page
keep their own licenses, listed in the `THIRD-PARTY-NOTICES.txt` the build puts beside it.
