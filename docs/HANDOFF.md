# Handoff: how this project got here (18 Dec 2026)

This project started in a Claude chat session on Miles's phone and was moved to Claude Code the
same day. This file is the context from that session that is not obvious from the code.
Read it once, then treat CLAUDE.md as the standing guide.

## What Miles asked for, in order

1. Fill the WiiM presets with the country's best independent and NPR music stations at the best
   stream quality (he named KUTX and KEXP), so the front button on the Pro cycles through them.
   Plus one great jazz and one great classical station, and WNCU (the NCCU station, local to him).
2. A live, mobile-first dashboard showing what each station is playing.
3. Now-playing data for every station, from whatever source exists.
4. Play button = put every WiiM in one group behind BeatBaton and play that preset, overriding
   whatever was playing and any other groups.
5. Proper folder, Claude Code project, private GitHub repo.
6. Later on 18 Dec, in Claude Code: keep the dashboard running and deployed without him (the menu
   bar item and the git hooks), a roadmap of ideas, and then four items from it: the last 10
   songs, a home screen icon, better streams for WYEP and WUNC, and logo art. A separate session
   measured how far each station's sound runs behind its feed and shifted the pies to match.
7. Later still on 18 Dec, in a software-factory run: three more roadmap items were built and
   verified offline (272 tests on Python 3.9): L12 (buttons that hold while the house is
   switching), L11 (play on this device instead of the house), and L4 (one-tap Save to a private
   "On Air" YouTube Music playlist and Share a direct song link).

His standing rules since then are in CLAUDE.md: main is what is running, test what was deployed,
sound quality first, streamers come and go, keep every doc current, mark finished roadmap items
as done without removing them, and keep the change log (`CHANGELOG.md`, mirrored to GitHub's
Releases page, with versions back to the first commit).

His stated preference: Claude does the work end to end; he plugs things in and confirms results.

## Decisions and why

- **Direct stream URLs, not TuneIn or vTuner.** Those services often hand the WiiM a low-bitrate
  feed. Presets are saved as "Linkplay Radio" entries pointing at each station's best stream.
- **Lineup of 12** (the app shows 12 slots). WFMU was dropped to make room for WNCU. Miles's old
  presets KUT 90.5, Hot 97.1, WESA and BBC Radio 3 were dropped with his approval; WYEP and WUNC
  were kept. Originals are in the first BeatBaton backup.
- **WBGO is the jazz pick, WQXR the classical pick.** Jazz24 (256k) and KCSM were the alternatives
  considered for jazz.
- **Local server instead of a hosted page.** A hosted page cannot call the station sites or reach
  the streamers on the LAN. So the dashboard is a stdlib Python server on the Mac, opened from the
  phone over home Wi-Fi.
- **Stdlib only, Python 3.9.** So it runs on the Mac with nothing to install.
- **A branch and a pull request for everything** (Miles, 19 Dec). Nothing is pushed straight to
  main, and Miles merges. The same goes for the menu bar item in his `helpers` repository.
- **Merging is the deploy** (19 Dec, roadmap R7 and R2). The hosted dashboard looks at GitHub
  every five minutes, tests new code in a bare copy before taking it, and restarts itself.
  Miles wanted "Go back one version" in place before the Mac updated itself, and wanted new code
  tested first. Chosen while building and his to change: five minutes; the looking is done by
  the dashboard, not the menu; the menu's Update is not gated.
- **Traits, not families** (Miles's idea, 19 Dec, roadmap C1). Each way the stations differ is a
  named trait in `traits.py`, and a station states only where it differs. Miles chose to record
  the advert trait without changing the main page for it.

## The devices

| Name | Model | Address on 18 Dec | Notes |
| --- | --- | --- | --- |
| BeatBaton | WiiM Pro | 192.168.86.57 | Group leader. Volume sits at 100 (likely fixed output into an amp). |
| old funk | WiiM Mini | 192.168.86.58 | Follower of BeatBaton. |
| newnewnew | WiiM Mini | 192.168.86.65 | Follower of BeatBaton. Plugged in last. |

Addresses come from DHCP on a Nest Wifi Pro (192.168.86.x) and can change; `find` re-discovers.
The Minis have no preset button; they are driven from the app, a remote, or the dashboard.
Both Minis are on Wi-Fi outlets and are switched on only while Miles is in that room, so at any
moment either may be off. The first session did not know this and assumed all three were up.
All three have the 12 presets as of 18 Dec.

## What has and has not been tested on real hardware

Tested:
- Writing presets to all three streamers, including one that had an empty preset table.
- All 12 presets start playing on BeatBaton (checked muted, by status only; nobody listened).
- Reading status, the playing stream URL, group membership.
- All 12 now-playing feeds, repeatedly over about 12 hours.
- Page layout at phone and tablet widths with sample data.
- **Group take-over** (first Claude Code session, 18 Dec, all muted, checked by status only). Through
  the dashboard's play endpoint: a lone Mini rejoined, a rival group of the two Minis was broken
  up and both joined, and BeatBaton was freed from following a Mini and took the lead back. No
  warnings in any case; followers were in place within a few seconds.
- The dashboard's play and stop endpoints with real presets, and the live page at 390px.
- One Mini switched off (18 Dec): `check`, `show` and `apply all` report it as skipped and carry
  on, and the dashboard stays quick.
- A Mini switched back on while the house was playing rejoined BeatBaton's group by itself within
  two seconds of starting up, at its previous volume, with its presets intact.
- WUNC's AAC stream (18 Dec, second session): with all three on and stopped, the new presets were
  written to all three, then preset 12 was started on BeatBaton with everything muted. It read
  back as playing the new address three times over 25 seconds. Volumes and mutes were put back
  and read back the same. Nobody listened.
- The last 10 songs and the home screen icon were tried on a trial copy of the dashboard at phone
  and tablet widths, with real feeds and a scratch song log. Not on a phone.
- The same on the deployed dashboard (18 Dec), read-only towards the streamers: the song log
  filling with no page open, lists surviving a restart with nothing logged twice, lists opened
  by tap, mouse and keyboard at phone, tablet and laptop widths, and the icons and manifest
  fetched through `onair.local`. The bar at the bottom was tried with a browser tab pretending
  the house was playing, since the house was stopped.
- L12, L11 and L4 (18 Dec, offline only, 272 tests passing on Python 3.9): server-side switch
  hold, HTTP 409 busy rejection, already-playing no-op when synced, Stop preemption, device-play
  stream payloads and UI behaviour, `saved.jsonl` deduplication and atomic writes, YouTube
  candidate scoring, search caching, OAuth token handling and playlist sync, and locked `0600`
  `config.json` updates.
- Station traits (19 Dec): no behaviour was meant to change, and the existing tests and a live
  check of all 12 feeds passed unchanged.
- The status page (19 Dec) on a trial copy at phone width, with real feeds and reading the real
  streamers: one Mini off, the house playing The Current. Not on a phone.
- Updating by itself and going back (19 Dec), as a rehearsal: a throwaway repository standing in
  for GitHub, a clone of it standing in for the main folder, and a dashboard run from the clone
  with `/usr/bin/python3`. A new commit was tested in a bare copy, taken, and the dashboard exited
  by itself, about 27 seconds after the commit appeared. `back` returned to the version before
  and the dashboard then held there. A commit with a failing test was refused and named on the
  status page. Nothing in this touched the real main folder or the real GitHub.
- The whole test suite passes in a copy with no `.git` folder, which the update gate relies on.
- After the code review of the pull request (19 Dec), three more rehearsals of the same kind,
  each with the dashboard half way through testing a newer version. Asked to exit: it stopped
  at once, the test run and everything it had started were gone, nothing was left in the
  temporary folder, and the version was not marked as refused. `update` run as a second program:
  main moved once, to the new version, and the dashboard made way. `back` run as a second
  program: main went back and stayed there with its hold, and the dashboard did not undo it.
  Started again, the dashboard then took the next version by itself in 33 seconds.
- A read of GitHub's main from a terminal with the bare `PATH` the menu gives its programs
  (19 Dec). It worked, so the saved login does not depend on Homebrew being on the `PATH`.
- v11 on the deployed dashboard (19 Dec), read-only towards the streamers, with one Mini off and
  the house playing. `service.py update` took the Mac from v9 to v11. `/api/status` and the
  status page through `onair.local` at phone width: the version, all 12 feeds answering, the
  streamers, YouTube Music, and no key or token in the answer. The Status link on the main page.
  The dashboard's own look at GitHub, started by Hammerspoon, one minute after each start: "up
  to date" both times, so it can fetch. `status --json` carries `back` and `held`. The menu
  after a reload of Hammerspoon lists "Go back one version", greyed out, since the update from
  v9 noted nothing to go back to.
- A real update arriving by itself (19 Dec). Pull request 6 (v12) was merged on GitHub and
  nothing was clicked on the Mac. The dashboard's next look, five minutes after its last, found
  it, ran its tests, moved the main folder forward and exited; Hammerspoon started v12, which
  was answering five and a half minutes after the merge, on both ports. The log says "updated
  from v11 (8b9f1ff) to v12 (8efe18e)". `deploy.json` noted v11, `status --json` and the menu
  offer it to go back to, and no test run or copy was left behind. The new copy's status page
  shows the new version and when it started; the "updated from" line is only in the log.
- That reload showed a fault that was already there (twice in 25 starts in the log): the new
  copy came up on port 8377 only, and `http://onair.local` did not answer until a restart. The
  old copy gave back its main port the moment it stopped serving and its web port only when the
  process was gone, 4 seconds later in a rehearsal with slow feeds. Fixed in v12: both go within
  0.1 seconds in the same rehearsal.

Not tested:
- The play and stop buttons pressed on a phone. The endpoints behind them are tested; the taps
  themselves are not.
- L12 switch hold, already-playing no-op, and Stop preemption on the real streamers and across
  two phones.
- L11 playback on the Android phone and Mac browser, including lock-screen controls and how the
  pie timing feels on a device.
- L4 one-time Google OAuth sign-in via `/youtube/setup` (or `python3 youtube.py setup`),
  confirming the private "On Air" playlist appears in the YouTube Music app, and Share
  clipboard copy on the Android phone.
- Whether anything was audible during the muted tests. Nobody listened, and BeatBaton feeds an
  amp at fixed volume, so its mute is trusted from status alone.
- Playback on either Mini directly.
- Auto-join acting on a real streamer. It needs a Mini that starts up outside the group (for
  example ungrouped, then switched off and on); the one power-on seen so far rejoined by itself.
- Play pressed while a Mini is off, and BeatBaton being the one that is off.
- `Start Dashboard.command` was written from a Linux sandbox; Miles has run the dashboard from it,
  so it works, but nobody has checked it after the folder move.
- `restore`.
- "Add to Home screen" on the Android phone. The manifest and icons are served and tested, but
  there is no Android phone emulator on this Mac.
- The new logo art in the WiiM app. Nine presets changed, and several images have transparent
  backgrounds; nobody has seen how the app draws them.
- An update that fails its tests, on the real Mac. Only rehearsed.
- "Go back one version" clicked in the menu, and `service.py back` in the real main folder.
  The menu has offered "to v11" since v12 arrived.
- The status page on a phone.
- The v12 fix on the real ports: it needs a reload of Hammerspoon at a moment when the old copy
  is still asking a station, which cannot be arranged. After any reload, `service.py status`
  and the log's "On Air dashboard:" line say whether the plain address came up.

## Loose ends

- `config.json` and `backups/` are not in git. The newnewnew backup and the three-device
  `config.json` were written to the old working copy at `~/Claude/wiim-presets`. The backup was
  copied across in the first Claude Code session, so that folder now holds nothing unique and can
  be deleted. `config.json` here still lists two streamers; the dashboard will find newnewnew
  by itself about 30 seconds after it starts.
- WYEP and WUNC were never 56k. Both send 128k; only the label in the stream's header says 56,
  and `stations.py` had copied it. Looked into on 18 Dec: neither station offers anything above
  128k. WUNC moved to its 128k AAC stream, which measured no narrower than the MP3 and slightly
  fuller at the top. WYEP's only alternative is a lower-rate kind of AAC, so it stays on MP3.
- Every preset now has square logo art of 150px or more. Four come from TuneIn's logo host
  because the station's own site had nothing usable: KUTX (only an SVG), WFUV (odd sizes), WBGO
  (its site icon is cropped mid-word) and KCRW (its image host refuses requests that do not come
  from a browser, which the WiiM app's would not).
- The pie delays came from a separate branch, `claude/pie-stream-delay`, which Miles merged on
  18 Dec after the four roadmap items. Eight stations carry a measured `delay`, which since
  19 Dec is one of their traits. KCRW and WWOZ send no titles in their streams, so theirs is
  recorded as unknown; they would have to be timed by ear.
- The observed traits (an advert on connecting, what the stream text carries, whether a stream
  marks its breaks) were typed into `stations.py` from three looks on 18 Dec. Nothing refreshes
  them; that would be the stream survey (roadmap S6). Each carries its date.
- The looked-up song lengths (KEXP, KCRW, WXPN, WFUV) are the pie's weak spot: about 1 song in 6
  gets a length more than 20 seconds too long. Miles asked for the lookup to be tightened; scoring
  the ideas against 254 real plays showed that choosing a different cut does not help, because the
  station usually ended the song early. Only the whole-title rule went in. Numbers in README.
- The Current and WFUV are scraped from web pages and will break when those sites change.
- WWOZ's API sometimes repeats the same track for a long time; unclear if that is the feed or real.
- The dashboard is kept running by a Hammerspoon menu bar item (📻, in Miles's `helpers` folder)
  through `service.py`. Since 19 Dec it moves itself onto whatever is merged to main on GitHub;
  git hooks still restart it when main changes in the main folder by hand. Built in the first
  Claude Code session at Miles's request. A launchd agent was tried first and dropped for this
  Mac: macOS blocked it from the streamers unless all of "Python" was allowed.
- The update gate runs the offline tests with `/usr/bin/python3` before taking a new version. A
  test that is slow, needs the internet or needs a git checkout would stop every update. The
  gate gives up after two minutes; the suite takes about half a minute there (19 Dec), so mind
  that before adding a slow test.
- Per-room play was removed when whole-house play went in. Miles has not asked for it back.

## How the first session was constrained (so you do not repeat its workarounds)

The chat session reached the Mac through a sandboxed Linux VM behind NAT. That is why discovery
sweeps looked flaky there and why nothing could be left running. Claude Code on the Mac has none
of those limits: it is on the LAN directly, can run the dashboard, and can use git normally.
