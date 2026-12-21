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

8. On 20 Dec: "build L8 from the roadmap", the programme guide. He chose all three stages in
   one pull request, a window from about an hour ago to the end of tomorrow, one
   sideways-scrolling grid on every screen, and last week's same day marked "usually" for The
   Current, which publishes nothing ahead.
9. On 21 Dec: of the wait between merging and the Mac running it, "far too long. It should be
   much snappier", and "Our goal is for all CI and CD jobs to be super fast, as that allows us
   to iterate faster, and it costs less money." From the plan he was shown he chose all four
   rollout changes (a look every 15 seconds and a wait command, the test gate run side by
   side, a quicker restart, one restart per merge), AI reviews only for pushes that bring new
   code, one CI job where there were three, and of the Gemini reviewer, which was failing most
   runs: "Lets just have a system that toggles gemini action off until it provides value
   again". He did not choose to drop the CI run on main or to skip the pinned Python download.

On 20 Dec he picked H1, H2 and T1 from the roadmap. He chose "tell me, one tap fixes" for H1,
with the button on the status page, which ended that page's "changes nothing". For T1 he
allowed muted playback tests, preset writes, going back a version and a failing update on
purpose, and chose to leave what needs his phone, ears or hands owed.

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
- **Stdlib only, pinned to Python 3.14.3.** Originally built on macOS system Python 3.9 (`/usr/bin/python3`)
  while CI ran 3.9 and 3.13. On 20 Dec 2026 Miles condensed the project onto one Python version,
  `3.14.3` (`.python-version`, matching Homebrew `/opt/homebrew/bin/python3.14`), and pinned Node.js
  (`.node-version`), `ruff`, Ubuntu runners (`ubuntu-24.04`), and all GitHub Actions by commit SHA.
- **A branch and a pull request for everything** (Miles, 19 Dec). Nothing is pushed straight to
  main, and Miles merges. The same goes for the menu bar item in his `helpers` repository.
- **Dynamic version assignment on merge** (Miles, 20 Dec). Because multiple PRs and agent sessions
  stay open in parallel and merge in dynamic order, PRs never edit `CHANGELOG.md` or pick a version
  number. Instead, a PR adds an unnumbered fragment in `changelog.d/`, and GitHub Actions
  (`Auto Release` via `release.py auto`) stamps the next sequential `vN` entry into `CHANGELOG.md`,
  deletes the fragment, pushes the release commit, and publishes the GitHub Release on merge.
- **Merging is the deploy** (19 Dec, roadmap R7 and R2). The hosted dashboard looks at GitHub
  every 15 seconds (every five minutes until 21 Dec), tests new code in a bare copy before
  taking it, and restarts itself. Miles wanted "Go back one version" in place before the Mac
  updated itself, and wanted new code tested first. Chosen while building and his to change:
  the looking is done by the dashboard, not the menu; the menu's Update is not gated.
- **Fast and cheap** (Miles, 21 Dec; the rules are in CLAUDE.md). What he chose is item 9
  above. Decided while building, and his to change:
  - The reviewers start only after the checks pass, because they are now jobs of the CI
    workflow that need the checks job. A push whose checks fail is not reviewed.
  - Auto Release runs on the runner's own Python (3.12), not the pinned one. The Mac waits for
    its commit, and downloading Python 3.14.3 was 12 of its 21 seconds. The CI job runs
    `tests/test_release.py` on that Python so `release.py` stays able to.
  - The Gemini switch is a repository variable, `GEMINI_REVIEW`. Unset or anything but `on`
    means off. A run started by hand (`gh workflow run "Gemini PR Review" -f pr_number=<n>`)
    ignores the switch.
  - The first look is 15 seconds after the dashboard starts (it was a minute), and a look
    that hit a problem is followed by the next a minute later. At 15 seconds the Mac asks
    GitHub about 5,800 times a day, one small `git ls-remote` each.
  - Asked to exit, the dashboard ends its process without waiting for reads in flight. It
    does wait, up to 20 seconds (`LEAVE_PATIENCE`), for a preset write or a station switch
    that is half way through, and for a line of the song log. The automatic reviewer on pull
    request 55 pointed out that a restart by hand during Bring up to date would otherwise
    have cut the write off. Its second review asked for two more things, both done: when the
    wait for a release commit runs out, the log and the status page say "testing ... as it
    is: no release commit came in 60 seconds"; and CLAUDE.md now says that anything new the
    dashboard writes to disk must be atomic or be waited for in `_leave`.
  - The gate's temporary folder sits beside the copy it tests, not inside it. With the test
    files running side by side, the secret scan of the copy (`tests/test_dev.py`) was finding
    the throwaway certificate keys another test was writing, and refused a good version one
    run in three until this was changed.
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
Firmware on 20 Dec: BeatBaton `Linkplay.4.8.833748`, newnewnew `Linkplay.4.6.833047`; old funk
was off. `find` lists it, and `config.json` remembers it per streamer (H2).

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
- **L12 on the real streamers** (19 Dec, muted, judged by status, old funk off, Miles's
  go-ahead whatever was playing). Play and Stop went through the running dashboard as a phone's
  do; mute and volume went straight to the streamers. Thirteen checks, all passed: Play on the
  station already on is a no-op (0.7 s, stream position keeps counting); a second Play during a
  switch gets 409 with the station's name, for another station and for the same one; the hold
  lasted 1.2 s and 3.0 s in two runs and was gone afterwards; newnewnew released from the
  group and Play on the same station brought it back in 0.5 s without restarting the stream;
  Stop 0.4 s into a switch answered in 0.2 s, the Play it interrupted said `cancelled`, and
  BeatBaton read `stop` for the next 10 s; Stop with nothing playing is fine; Play right after
  Stop is accepted. No mute flag flipped at any point. Volumes, mutes, group and station were
  put back and read back twice.
- **The page during a real switch** (19 Dec, same muted house): two copies of the page at 390px
  in one browser tab, the second in a frame, standing in for two phones. The copy that was
  tapped held 12 of 12 Play buttons within 7 ms. The other, tapped 0.4 s later while it still
  showed the old picture, got the 409, showed "Switching to KEXP 90.3" and held its 12. Both
  let go at 3.4 s. Stop from the second copy 0.4 s into another switch: both showed the house
  stopped at 1.6 s and it stayed so.
- A restart in the middle of that test: another session's merge restarted the dashboard a few
  seconds after a switch. BeatBaton kept playing and both mutes stayed on.
- **Go back one version on the real Mac** (19 Dec): `service.py back` from a terminal. Main
  went from `d0f1b97` to `1769480` and the dashboard was serving it on both ports 2 seconds
  later. `deploy.json` held `{"held": d0f1b97}`; `service.py status` (exit 0), the status page
  ("holding one version back") and the menu ("Version 1769480, one version back", "Not taking
  v12 (d0f1b97) again until there is something newer", Go back greyed) all said so, and the
  next look at GitHub logged "holding one version back" and moved nothing. `service.py update`
  lifted the hold, returned to `d0f1b97` and noted `1769480` to go back to again.
- The v12 fix on the real ports (19 Dec): six restarts and three reloads of Hammerspoon in a
  row, each 0.5 to 8 seconds after the last start, one of them with all 12 feeds still
  unanswered. The new copy had ports 80 and 8377 every time. Before the fix 2 of 25 starts
  came up without port 80, so nine clean ones are a good sign, not proof.
- The gap that test showed, and its fix in v13 (19 Dec). On the real house the hold ended when
  `switch_to` returned, but BeatBaton took another 1 to 3 seconds to report `play`; in between
  no card was lit and Stop was greyed out (the phone that tapped caught up 2.7 s after the hold
  ended, the other 6.4 s after). v13 keeps the hold until the leader reports `play` with the
  station's address, for at most `PLAYING_WAIT`, and the page lets Stop through for `load` and
  `loading`. Tried only against a stand-in house: a trial copy with two made-up streamers in
  memory, the leader saying `load` for 3 seconds after Play. Two copies of the page at 390px:
  the one that tapped went from "Switching to KEXP 90.3..." straight to the station at 3.2 s,
  the other at its next look (5.1 s), both holding 12 of 12 until then and Stop usable
  throughout. Stop during the wait: both stopped within 50 ms. A stream that never starts:
  held 9.3 s, then "Starting..." with Stop usable. A start from the front button: "Starting..."
  with Stop usable, then the station.
- **The v13 hold on the real streamers** (19 Dec, muted, old funk off, Miles's go-ahead), from a
  trial copy of the fix on spare ports before it was merged; the deployed dashboard was still
  v12. Three switches: Play answered after 3.3, 3.4 and 3.2 s, and at the first look after the
  hold ended the leader read `play` with the new station every time, so there was no moment
  with nothing held and nothing lit. Asked directly every 0.1 s, BeatBaton went from `play`
  with the old address to `load` with no known address 0.5 to 0.7 s after the tap, and to
  `play` with the new address 1.6 to 3.0 s after it. It never read `play` for the old station
  after `load`. Play on the station already on still answered in 0.65 s. Stop 1.8 s into a
  switch answered in 0.16 s and BeatBaton read `stop` for the next 8 s. No mute came undone;
  volumes, mutes, group and station were put back and read back three times.
- **20 Dec, a muted session for T1** (Miles's go-ahead; old funk off throughout; house stopped
  before and after; no mute came undone; group, volumes, mutes and station read back twice,
  equal to what was saved before the first change). The deployed dashboard was v14.
  - *The v13 hold on the deployed dashboard.* Play KEXP from stopped: answered after 2.88 s,
    and the first look afterwards showed the leader playing it, nothing held, no warning.
    BeatBaton asked directly: `stop`, `load` at 0.8 s, `play` KEXP at 2.6 s. Switch to WXPN:
    3.0 s, same. Play on the station already on: 0.57 s. A second Play 0.5 s into a switch:
    turned away, "Switching to WBGO 88.3". Stop 1.0 s into a switch: answered in 0.14 s, the
    interrupted Play answered "cancelled" 2.87 s after it was sent, and the house stayed
    stopped. Stop with nothing playing: fine.
  - *Play while a Mini is off.* Every Play above. Old funk was shown as off and nothing waited
    for it.
  - *`restore`.* Two backups restored onto newnewnew from the command line and read back.
    `newnewnew-20261218-170733.xml` turned out to equal the lineup. `newnewnew-20261218-152621.xml`
    left 9 of 12 behind (8 with different artwork, WUNC at its older stream address).
  - *H1 on one that is already on.* A trial copy of the branch logged "newnewnew has 9 presets
    behind the lineup" and its status page listed the same nine lines as `check`. Before that
    the trial had missed the restore for as long as it was watched, because it read a streamer
    that stays on only once an hour; that became five minutes (`upkeep.REREAD_SECONDS`).
  - *Bring up to date, on a streamer that is playing.* Two taps on the trial's status page at
    phone width while newnewnew followed the muted group: "Done: 9 presets put right", backup
    `newnewnew-20261220-153737.xml`, `check all` clean. Asked 66 times over the 45 s around the
    write: the group and state never changed, the stream position went from 80.8 s to 125.2 s
    and never stood still or went back, and no answer took longer than 0.83 s.
  - *A table from before the lineup change still compares.* The restored 18 Dec table gave no
    `table_problems`: lineup presets that are in place are byte for byte what the code writes,
    and the older ones have the same fields.
  - *H2, made up.* A second trial on a scratch config that remembered `Linkplay.4.6.820000`
    for newnewnew logged "newnewnew's firmware changed from 4.6.820000 to 4.6.833047; its
    preset table still reads the way this code writes it", wrote `was` and `since`, and showed
    the amber line.
  - *The restart command.* `reboot` sent to newnewnew: it answered `unknown command` and stayed
    up. So a Mini cannot be restarted from here; a power cycle needs its outlet.
  - *An ungrouped Mini that stays on is left alone.* newnewnew was released from the group
    while the house played and sat alone for about 45 s; auto-join did not pull it in, which
    is the rule. Play on the same station regrouped it in 1.0 s.
- **20 Dec, read-only on the deployed dashboard.** The last 10 across midnight: at 4pm WUNC's
  list was ten plays from 23:29 to 23:58 the evening before, on a dashboard started that
  afternoon; the 19 Dec file ends at 23:59 and the 20 Dec file begins at 00:00; replaying the
  real log as of ten past midnight gives every station ten, mixing both days.
- **20 Dec, L11 in a Mac browser** (the built-in browser at phone width, the page's audio
  element muted, the deployed dashboard). This device, Play KEXP: the element ran from KEXP's
  own stream address, its clock advanced, and the lock-screen details read the song, artist
  and "KEXP 90.3". Play KUTX replaced it. Stop: paused, address cleared, details cleared. The
  house stayed stopped throughout. Nobody listened.
- **20 Dec, a hold lifting by itself (R2).** `python3 service.py back` at 15:47:18 moved the
  Mac from 3b85287 to 16432bd; `service.py status` and `/api/status` both named the hold.
  GitHub's main had gained a merge at 15:45. The dashboard's first look, at 15:48, logged
  "updated from v14 (16432bd) to v15 (6ab112c)", passed its tests, and restarted onto it at
  15:48:55 with no hold left. The streamers were stopped and stayed as they were. The hold
  was read from the status data, not looked at on the page: it lasted a minute and a half.
- **20 Dec, v20 on the deployed dashboard** (H1 and H2; read-only towards the streamers, old
  funk off, house stopped). Miles merged it and the Mac took it by itself: the log has
  "updated from v19 (3f8cb6c) to v20 (66344e5)" at 19:52, after its tests passed in the gate,
  and `service.py status` named 66344e5. GitHub's Auto Release published v20.
  - *The rows.* `/api/status` and `/api/now` gave BeatBaton and newnewnew 0 of 12 presets
    behind and firmware 4.8.833748 and 4.6.833047; old funk, off, had neither. `find` listed
    the same firmware and `check all` agreed.
  - *The button's address.* A request claiming to come from another site: turned away (403).
    Old funk: "old funk is off, or not answering." An address nobody is at: "No streamer is
    remembered at that address." newnewnew, which was up to date: answered with 0 written and
    no backup, and `backups/` held 13 files before and after. The same refusal came back over
    `https://onair.local`, checked against the certificate authority from `/https/ca.crt`.
  - *The pages at 390px* (the built-in browser). The status page showed a firmware line under
    each streamer that was on, no button since nothing was behind, and did not scroll
    sideways. The main page's pills read as before. No errors in either page's console.
  - *The log.* Nothing from the preset watch, which is right: it only speaks when something
    changes, and both firmware versions were already remembered.
  - Not seen on the deployed copy, because nothing was behind: the button writing, and the
    amber pill. Both were seen on the trial copy earlier the same day.
- **21 Dec, an update refused on the real Mac (R7)**, on purpose and with Miles's go-ahead.
  Pull request 28 added `tests/test_refused_on_purpose.py`, which failed only in a folder
  named `onair-preflight-*` (where `service.preflight` tests new code) and only until 22 Dec.
  GitHub's checks and `dev.py check` passed it; `service.preflight` run by hand on the commit
  refused it in 31 s. Miles merged it (661a09a) and by 08:40, within a minute and a half, the
  log had "Update check: the newest version failed its tests here".
  - The dashboard did not restart: still 66344e5, running since 19:52 the evening before.
  - The status page at 390px showed two amber lines under the version: "Updates itself from
    GitHub. Looked 22 s ago: the newest version failed its tests here." and "It did not take
    v20 (661a09a): its tests failed on this Mac (FAILED (failures=1, skipped=3))."
  - `python3 service.py status` printed "It did not take v20 (661a09a): its tests failed here
    (FAILED (failures=1, skipped=3))." and still exited 0. `status --json` has no word of a
    refusal, which is why the menu cannot show one (roadmap R1).
  - The next look repeated the line without running the tests again, and no
    `onair-preflight-*` folder was left in the temporary folder.
  - The file was removed by the pull request after it (29), merged at 09:12. The dashboard's
    next look, at 09:16, logged "updated from v20 (66344e5) to v20 (21f6caf)" and restarted
    onto it. Afterwards the status data had no refusal and no reason, the status page had no
    amber line, and `service.py status` said only which commit was running. So a refusal
    clears by itself when a good version follows. BeatBaton was playing straight after the
    restart, which had not been asked to do anything about that.
- **The programme guide, L8** (20 Dec, a Sunday; nothing here touches the streamers). Every
  reader was first tried as a throwaway against the live sites, then through `schedule.Guide`:
  all 12 stations read in about 16 seconds, 1 to 28 shows each. `python3 dashboard.py --check`
  printed 12 feeds and 12 schedules with no errors, and for the eight stations whose
  now-playing feed names its show, the schedule's show on air was the same one. On a trial copy
  (`--trial`) in a browser at 375px, 768px and 1280px: the cards showed the show and "Until
  ..., then ..."; the Guide opened at now with the names and hours pinned, show names stayed in
  view while scrolling, the corner changed from Today to Tomorrow, The Current's later hours
  were dashed and said "usually", tapping a show filled the strip at the bottom, and tapping a
  station's name closed the guide and opened its card. The status page listed each schedule.
  The trial was left running across 4:00 PM Eastern: at 4:02 the cards had moved on by
  themselves (The Current to Gannon, which was the "usually" guess and turned out right, WFUV to
  Cavalcade, WUNC to BBC Newshour). A second reviewer then read the whole change and found nine
  edge cases, all fixed with tests before the pull request: clock-change days, the same show
  listed twice, a KEXP slot changing hands, and a schedule's show hiding a silent feed on the
  status page.
- **21 Dec, v21 on the deployed dashboard** (L8; a Monday; read-only towards the streamers,
  and the house was playing WFUV throughout). Miles merged it at 09:29 and the Mac took it by
  itself: the log has "updated from v20 (2059b6f) to v21 (d5908fd)" at 09:34, after its tests
  passed in the gate, and `service.py status` named d5908fd. GitHub's Auto Release published
  v21 and tagged that commit.
  - *The data.* 35 seconds after the restart `/api/guide` said it was ready with all 12
    stations, 1 to 28 shows each, reaching 48 hours ahead (WFUV 15). `/api/now` carried a show
    on air and one after it for the 11 stations with shows. The guide's address also answered
    over `https://onair.local`, checked against the certificate authority, and on port 8377.
  - *The song log.* KEXP's and WNCU's feeds name no show, and none of their plays had one the
    day before. Their first plays after the restart were logged with the schedule's: "Early
    with Eva Walker" and "Morning Jazz". WWOZ had not logged a new play yet.
  - *The pages at 390px* (the built-in browser). Twelve cards, eleven with an "Until ..., then
    ..." line; The Current's said "then usually ...". The Guide opened at now with WFUV's row
    lit, a tapped show filled the strip at the bottom, the corner read Tomorrow further along,
    and tapping WYEP's name closed the guide and opened its card while the house went on
    playing WFUV. Neither page scrolled sideways and neither had an error in its console. The
    status page named v21 and listed a schedule line for every station.
  - *The Current's row* had real shows for the morning, guesses to 1 AM, then nothing until
    11 AM on Tuesday: the station's own page for the Tuesday before holds only three shows,
    from 10 AM its time. The reader took everything that page has. Its morning show also
    changes hosts at 9:15 its time, so the card read "then usually The Current Morning Show
    with Jill Riley and Zach McCormick" while that show was on. Both are the station's data.
  - *From GitHub's servers.* The Station Feed Health job, run once by hand on main (d5908fd),
    read all 12 feeds and all 12 schedules with no errors, so its runners reach every schedule
    host, the three that were new to it included.
  - *The log* had nothing from the guide, which is right: it only speaks when a read fails.
- **21 Dec, the quicker rollout, before it was merged** (offline tests and a trial copy; the
  streamers were only read). Measured before anything was changed, then again on the branch:

  | What | Before | After |
  |---|---|---|
  | Merge to running, pull requests 25 and 31 | 5 min 5 s and 3 min 53 s | not yet seen: expected about half a minute (see the next entry) |
  | The Mac noticing a merge | 0 to 300 s, 150 on average | 0 to 15 s |
  | Auto Release's commit after the merge | 21 s (12 s of it downloading Python) | expected about 10 s |
  | The test gate (`service.preflight`) | 37 to 39 s | 11.5 s, eight runs |
  | The old copy leaving | up to 10.75 s | 0.01 s |
  | The new copy serving, a Mini off | 4.2 to 8.2 s | 0.2 s |
  | Its first `/api/now` | 9.9 s | 1 to 2 s |
  | `python3 dev.py check` | 71 s (the suite twice, one test at a time) | 13 to 15 s |
  | The suite, one test at a time | 34 to 39 s | the same; side by side 13 s, with the bare copy run inside it |

  - *Where the test time was.* `tests/test_service.py` took 20 s alone, so it was split into
    six files that run side by side. Twenty tests each waited half a second for a test web
    server to stop (`serve_forever` polls every 0.5 s unless told otherwise).
  - *The trial copy* was started, asked for `/api/now` and stopped five times with old funk
    off; none was left running.
  - *A flaky refusal, found and fixed.* Run by hand on the branch, the gate refused a good
    commit one time in three ("FAILED in tests/test_dev.py"), and five times in six in a copy
    made by hand. The cause and the fix are under "Fast and cheap" above. Afterwards the gate
    passed eight runs in eight.
  - *GitHub Actions, before:* three CI jobs on every push to a pull request, 4 billed minutes
    (Verify 76 to 85 s, Lint 20 s, Secret scan 6 to 12 s; each job is rounded up to a whole
    minute and the repository is private), then the Claude review (about 52 s, 1 to 2
    minutes) and the Gemini review (80 s to 8 min, 2 to 5 minutes). Gemini failed 13 of its
    16 runs that day: its free quota is 20 requests a day. Eight of that day's 13 pushes to
    pull requests brought no new code (five merged main in, three changed only docs) and were
    reviewed all the same.
  - *GitHub Actions, after,* from pull request 55's own first push: the one checks job took
    71 s, 2 billed minutes where the three took 4 (set up 3 s, checkout 4, the pinned Python
    14, Node 11, gitleaks 4, ruff 1, `release.py` on the runner's Python 2, `dev.py check`
    27). The Claude review started when the checks had passed and took 58 s. The Gemini review
    was skipped by its switch. Ruff, which is not installed on the Mac, passed first time.
    The second push, which changed code again, took 60 s and was reviewed in 59 s. So a push
    with new code costs about 3 billed minutes where it cost 7 to 11, and the checks job sits
    right on the edge of one billed minute: without the pinned Python download or the Node
    set-up it would be well under, which Miles has not chosen.

- **21 Dec, v24 on the deployed dashboard** (the quicker rollout; read-only towards the
  streamers; old funk off, and the house playing WFUV throughout). Miles merged pull request
  55 at 11:33:39.
  - *Auto Release* ran on the runner's own Python for the first time: its `Release v24` commit
    was on main 8 s after the merge (it was 21 s), the job took 12 s (it was 27 s), and the
    v24 release and tag were published.
  - *The update itself was the slow kind,* as expected: the old code was still running. Its
    next five-minute look found both commits, and v24 was running at 11:37:42, 4 min 3 s
    after the merge. `python3 service.py wait`, run from the branch with a longer limit, said
    "219 s  The dashboard is running it." and exited 0. It could not ask the old copy to look.
  - *The looks.* Five in a row were 15.6 s apart, and the log's update lines now carry
    seconds ("11:37:58  Update check: up to date").
  - *Asked to look now* (`SIGUSR1`, what `service.py wait` sends) 3.5 s and 3.2 s after a
    look, the hosted dashboard looked again 0.48 s and 0.50 s later and went on running. With
    nothing new, `python3 service.py wait` answered in 1 s and exited 0.
  - *A restart, three times* (`python3 service.py restart` twice and the same signal sent by
    hand once). Watching the processes: the old copy was gone 0.66 s after being asked, the
    Bonjour announcer just before it; Hammerspoon started the next 0.97 s later; that became
    the pinned Python 0.16 s on and answered 0.16 s after that. The page answered again 2.0 s
    after the command and `/api/now` at 2.4 s, with BeatBaton already shown playing and old
    funk off in its first answer. That answer named songs for 7 of the 13 stations, and all 13
    had one by 3.9 s. BeatBaton read `play` before and after each restart. One `dns-sd -P`
    process afterwards, and no `onair-preflight-*` folder.
  - *Found:* most of the old copy's 0.66 s was the web and HTTPS ports each waiting up to half
    a second to notice they were asked to close. They now look every 0.05 s
    (`dashboard.SERVE_POLL`); a trial copy with HTTPS on leaves in 0.04 to 0.07 s. Not yet
    seen on the hosted copy.
  - *A measuring mistake worth knowing:* a poller that gives each request one second reads a
    restart as five seconds, because the first `/api/now` answers from a fresh copy can take
    longer than that while the stations are first asked.
  - *The pages at 390px* (the built-in browser). The status page named v24 and said "Updates
    itself from GitHub. Looked 5 s ago: up to date."; the main page had its 13 cards. Neither
    scrolled sideways. The tab that had been open across the restarts had one console error,
    "An unknown error occurred when fetching the script", most likely the page's service
    worker asking for `/sw.js` while the dashboard was restarting; `/sw.js` answers.
  - `python3 service.py status --json` has the same twelve keys as before, so the menu bar
    item needs nothing.

- **L13 HTTPS, PWA, and native Share (20 Dec, offline and trial HTTPS copy):** `tls.py` local
  CA + 365-day SAN leaf cert generation, `0600` key permissions, `openssl verify`, automatic
  leaf renewal on LAN IP change without rotating the CA, custom cert loading, and `tls.py` CLI
  (`status`, `init`, `renew`). `ThreadingHTTPSServer` verified end-to-end on `/`, `/status`,
  `/https`, `/https/ca.crt`, `/manifest.webmanifest`, `/sw.js`, and `/api/status` over real
  TLS verified against the downloaded `ca.crt`, plus graceful handling of plain-HTTP probes on
  the HTTPS port and clean `_close_ports` ordering. Reverse-proxy mode (`--trust-proxy`) tested
  for hosted R8 scheme, same-origin, and OAuth redirect URI handling. Port 443 confirmed
  bindable without root on this Mac. Not yet tried on a real Android phone.
- **S4 and S7 on the real streamers** (20 Dec 2026, muted, old funk off, Miles's go-ahead):
  `WiiM.play_url` (UPnP `AVTransport#SetAVTransportURI` with DIDL-Lite title/art + `Play`) started
  104.5 Dave FM (`https://ice6.securenetsystems.net/KIMOHD2`, 64k AAC measured via `afinfo`) on
  BeatBaton in 2.68 s (`load` at 0.92 s, `play` at 2.68 s), with `title='104.5 Dave FM'` and
  `current_uri()` matching Dave FM's stream URL while newnewnew stayed grouped under BeatBaton.
  `Devices.switch_to(13)` while already playing answered as a no-op in 0.84 s; switching to preset
  2 (KEXP, 3.68 s) and back to direct-URL Dave FM (3.32 s) worked cleanly, as did Stop. No mute
  flag came undone; volumes, mutes and group were restored and read back. BeatBaton had been on a
  Chromecast session (`vendor: CAST`, empty `current_uri`), which could not be resumed via the WiiM
  API after Stop. `wiim_presets.py check all` confirmed BeatBaton and newnewnew stayed up to date
  on the 12 presets with station 13 left off the preset tables.
- **v23 deployed on the real streamers and browser (21 Dec 2026, muted, old funk off, Miles's go-ahead):**
  - *Through the deployed dashboard (`http://onair.local`, commit `f0f44b8`):* `POST /api/play/13`
    (104.5 Dave FM) answered 200 in 3.22 s with BeatBaton reading `play` on slot 13 (`current_uri()`
    matching `https://ice6.securenetsystems.net/KIMOHD2`) and newnewnew synced; a second
    `POST /api/play/13` answered as an already-playing no-op in 0.59 s; switching to preset 2
    (KEXP, 3.47 s), Stop preemption mid-switch to Dave FM (Stop answered in 0.52 s, interrupted
    Play returned `cancelled`, BeatBaton read `stop`), and `POST /api/play/13` pulling an ungrouped
    Mini back into the group (3.67 s) all passed with zero warnings and no mute flags flipping.
  - *Standalone `play_url` directly on a WiiM Mini (`newnewnew`, muted, vol 0):* released from
    BeatBaton (`leader_ip=None`), `newnewnew.play_url` for 104.5 Dave FM went from `load` (0.39 s)
    to `play` (3.60 s) with `title='104.5 Dave FM'` and `current_uri()` matching Dave FM's stream
    URL, with mute and vol 0 intact.
  - *Live page at 390x844 (`http://onair.local` and `/status`):* verified all 13 cards (`01`-`12`
    on presets, no number badge on 104.5 Dave FM), **Variety** filter chip, **Guide** row
    (`104.5 Dave FM` around the clock), `/status` showing `v23` with 0 of 12 presets behind on both
    online streamers, House Play -> lit card -> Stop on Dave FM (while muted), and **This device**
    playback of Dave FM's 64k HE-AAC stream transitioning from buffering to playing and stopping
    cleanly in the Mac browser.
  - Initial state (WFUV 90.7 playing on BeatBaton, newnewnew grouped at vol 40, both unmuted) was
    restored and read back twice.

Not tested:
- A merge timed to running with the quicker code on the Mac, and with it the wait for Auto
  Release's commit on the real GitHub and the status page's "Now testing ..." line during a
  real test run. v24 itself was taken by the old code. Time the next merge that carries a
  change log fragment with `python3 service.py wait`.
- S4 direct-URL playback and S7 (104.5 Dave FM, 64k AAC) unmuted by ear on the house or on a real
  phone, and whether direct connections to Dave FM ever open with an audio advert.
- The Guide under a finger on a real phone, and whether Chrome on Android keeps the names and
  hours pinned. A browser at phone width stood in.
- The schedule readers on any day but a Sunday and a Monday, and across a daylight-saving
  change. The weekday and time zone handling, including both clock-change nights, is covered
  by offline tests only.
- The play and stop buttons pressed on a phone. The endpoints behind them are tested; the taps
  themselves are not.
- L12 with fingers on two real phones. See the tested list for what stood in for them.
- The v13 hold on a phone. Whether BeatBaton reports `play` before the new stream is audible
  is not known either: nobody listened.
- L11 playback on the Android phone, including lock-screen controls and how the pie timing
  feels on a device. Nobody has listened to it on any device.
- L4 one-time Google OAuth sign-in via `/youtube/setup` (or `python3 youtube.py setup`),
  confirming the private "On Air" playlist appears in the YouTube Music app, and Share
  clipboard copy on the Android phone.
- Whether anything was audible during the muted tests. Nobody listened, and BeatBaton feeds an
  amp at fixed volume, so its mute is trusted from status alone.
- Standalone preset playback on either Mini (preset-slot playback as leader is still untested;
  standalone direct-URL playback via `play_url` on `newnewnew` passed muted on 21 Dec 2026).
- Auto-join acting on a real streamer. It needs a Mini that starts up outside the group
  (ungrouped, then switched off and on at its outlet); the one power-on seen so far rejoined by
  itself, and the Mini does not accept a restart command (20 Dec).
- Play with BeatBaton being the one that is off.
- A Mini that comes on behind the lineup by its outlet being noticed (H1). Only one that was
  already on has been seen.
- Bring up to date tapped on a phone, and whether a preset write can be heard on a streamer
  that is playing.
- A real firmware update being noticed, and a preset table that no longer compares (H2). The
  second is covered by offline tests only; its red line was looked at with made-up data.
- Old days dropping out of the song log. The first can on 18 Jan 2027.
- `Start Dashboard.command` was written from a Linux sandbox; Miles has run the dashboard from it,
  so it works, but nobody has checked it after the folder move.
- "Add to Home screen" and L13 HTTPS on the Android phone: installing `onair-local-ca.crt` from
  `/https`, launching `https://onair.local` full screen in Chrome, and tapping Share to verify
  the native Android share sheet. There is no Android phone emulator on this Mac.
- The new logo art in the WiiM app. Nine presets changed, and several images have transparent
  backgrounds; nobody has seen how the app draws them.
- "Go back one version" clicked in the menu with a mouse. The command it runs has been run.
- The status page on a phone.

## Loose ends

- A refused version can carry the same name as the one running. A merge with no change log
  entry is still "v20", so the status page said "It did not take v20 (661a09a)" on a Mac
  running v20 (66344e5). The commit is what tells them apart.
- The reason kept for a refusal is the last line of the test run. Since 21 Dec that names the
  test file ("FAILED in tests/test_dev.py"), not the test; for that, run `python3 runtests.py`
  in a bare copy, or `service.preflight` by hand.
- The menu's restart still waits one second before starting the next copy, and its "Update to
  latest main" is not gated. Both live in `helpers/hammerspoon/onair.lua`, which the quicker
  rollout did not touch.
- CI still runs on a merge to main (64 s for v24's). Miles did not choose to drop it (21 Dec).
  The `Release vN` commit starts no run: GitHub starts no workflows for a push made with the
  workflow's own token.
- Hammerspoon's one-second pause is now half of the two seconds a restart takes (see 21 Dec,
  v24 on the deployed dashboard). It is in `helpers/hammerspoon/onair.lua`.
- Preset tests leave backups behind. `backups/` gained `newnewnew-20261220-153211.xml` (taken
  before the 20 Dec tests) and `newnewnew-20261220-153737.xml` (taken by the button; it holds
  the table from before the 18 Dec lineup change, not something worth restoring).
- A trial dashboard keeps backups in the main folder's `backups/` although the rest of its
  data is temporary, because a backup of a real streamer has to outlive the trial.
- The dashboard reads the presets of a streamer that stays on every five minutes, so a change
  made from a terminal or the WiiM app can take that long to show. One that comes on, or is
  already behind, is read within 30 seconds.

- A Play that Stop interrupts can take a couple of seconds to answer (2.7 s on 19 Dec), because
  it only notices between steps and asking a switched-off Mini costs `JOIN_PATIENCE`. Every
  other phone is released at once. The phone whose Play it was keeps its buttons held until
  the answer comes. It was like this before v13.
- A page or a `curl` that goes away while the dashboard is exiting leaves a `BrokenPipeError`
  traceback in the log. Harmless, but it makes the log look worse than things are.
- When muting the house for a test with a script that re-mutes whatever comes unmuted, stop
  that script before putting volumes back. On 19 Dec it undid a restore and the house sat
  silent for about a minute until it was noticed and restored again.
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
- The Current and WFUV are scraped from web pages and will break when those sites change. Since
  L8 so are four programme schedules: WWOZ's weekly table, WQXR's day pages, WFUV's home page
  strip and The Current's schedule page. A broken one leaves that row of the guide blank and
  shows on the status page.
- TuneIn's schedule listings are out of date (it had the wrong times for The Current on 20 Dec),
  which is why show names no longer come from it. The Current publishes nothing ahead anywhere:
  its site and its parent's services were searched. Its page for a past day can be incomplete
  (15 Dec 2026 listed three shows), so its "usually" hours can have holes.
- WFUV's home page gives start times with no year and no end times. The reader takes the year
  that puts a date nearest to now and remembers a show's start once it is on air; after a
  restart the show on air starts "at the top of the hour" until the next one begins.
- WBGO's feed was naming "RETURN_TO_PROGRAM" as artist and title on 20 Dec, as noted before for
  its stream text. Still not known whether that marks a break or is a stuck value.
- WWOZ's API sometimes repeats the same track for a long time; unclear if that is the feed or real.
- The dashboard is kept running by a Hammerspoon menu bar item (📻, in Miles's `helpers` folder)
  through `service.py`. Since 19 Dec it moves itself onto whatever is merged to main on GitHub;
  git hooks still restart it when main changes in the main folder by hand. Built in the first
  Claude Code session at Miles's request. A launchd agent was tried first and dropped for this
  Mac: macOS blocked it from the streamers unless all of "Python" was allowed.
- The update gate runs the offline tests with `/opt/homebrew/bin/python3.14` (pinned in
  `.python-version`) before taking a new version. A test that is slow, needs the internet or needs
  a git checkout would stop every update. The gate gives up after two minutes; the suite takes
  about 11 seconds there since 21 Dec (`runtests.py`, the test files side by side), so mind the
  slowest file before adding a slow test.
- `~/my_files/dev/helpers/hammerspoon/onair.lua` (in Miles's separate `helpers` repo) may still
  invoke `service.py` with `/usr/bin/python3`; `service.py run` immediately `os.execv`s into
  `/opt/homebrew/bin/python3.14`, so the dashboard itself runs on 3.14.3 either way, and updating
  `onair.lua` can happen in its own PR when convenient.
- Per-room play was removed when whole-house play went in. Miles has not asked for it back.

## How the first session was constrained (so you do not repeat its workarounds)

The chat session reached the Mac through a sandboxed Linux VM behind NAT. That is why discovery
sweeps looked flaky there and why nothing could be left running. Claude Code on the Mac has none
of those limits: it is on the LAN directly, can run the dashboard, and can use git normally.
