# Roadmap

Ideas and add-ons to consider. Nothing in the lists of ideas is built, and nothing gets built
until Miles picks it. Each idea says what it is, why it might be worth having, roughly how big it
is, and what would need deciding first, so it can be tuned before any work starts.

**Finished ideas stay here, marked ✅.** When an idea is built it keeps its row in the table
("All ideas at a glance") and its section further down, and both are marked done with the date.
The section then says what was built and how it differs from the idea. Other ideas that leaned on
it are corrected in the same pull request as the code.

This file is not the change log. What changed and when is in `CHANGELOG.md` and on the
repository's Releases page on GitHub.

One rule sits over all of it: sound quality comes first, since this plays over the hi-fi (see
README). Where an idea offers a choice, the better sounding option is the default.

Sizes are about scope, not time:

- **Small**: one focused change, mostly in one file.
- **Medium**: touches several files, or needs a careful test on the real streamers.
- **Large**: a new area of the project.

## Where things stand (20 Dec 2026)

What exists today, in brief. For how it got here, see `CHANGELOG.md`.

- Twelve station presets on all three streamers, written from `stations.py`. Every preset stream is
  128k or better, and every preset has square logo art.
- Extra dashboard-only stations beyond the twelve presets (starting with 104.5 Dave FM in Helena,
  Montana, at 64k AAC, the only stream it offers). They stay off the WiiM preset tables and play on
  the whole house by handing their stream address directly to BeatBaton over UPnP, with the same
  grouping, switch hold, song log, Save/Share, and This device support. On the page they sit in the
  same flat list after the twelve presets, without a preset number.
- The On Air page at http://onair.local: what every station is playing, a small pie showing how
  far through each song is, each station's last 10 songs (tap its card), Play on the whole
  house or on **This device** (with lock-screen controls), Stop, and which streamers are on.
- Switching on the house holds every Play button across all open phones with "Switching to ..."
  until the switch finishes, ignores taps during a switch, skips restarting the already-playing
  station when rooms are in sync, and lets Stop through immediately.
- One-tap **Save** and **Share** buttons on every station's current song and last-10 list, with
  a Saved list in the header, local backup and automatic backfill in `saved.jsonl`, private
  "On Air" YouTube Music playlist sync once Google sign-in is connected at `/youtube/setup` (or
  `python3 youtube.py setup`), and direct YouTube Share links with a copy dialog fallback.
- Pies that follow the sound, not the website. The sound reaches the house 40 to 75 seconds after
  a station's website says a song started. Eight stations were timed on 18 Dec 2026 and each
  carries its own measured `delay` in `stations.py`, which shifts its pie and the times in its
  last 10. KCRW, WWOZ and 104.5 Dave FM could not be timed that way (see T1), and WNCU and WUNC give no start
  times.
- The programme on air on every card, with when it ends and what follows ("Until 5:00 PM, then
  Roots & Rhythm"), and a **Guide** in the header: stations down the side, hours across the top,
  from an hour ago to the end of tomorrow, in the phone's own time. Each station's schedule is
  read from the station itself (`schedule.py`).
- Station traits. Every way the stations differ from each other (a delay, an advert on
  connecting, a feed read from a web page, and so on) is a named trait, and each station states
  only where it differs. `python3 traits.py` prints the whole grid.
- A song log. Every station is asked once a minute round the clock, and what it played is kept
  for one month in `history/`, one file per day.
- HTTPS and full-screen app support (L13). The dashboard serves https://onair.local alongside
  plain http://onair.local using an auto-renewing local certificate (`tls.py`), with a `/https`
  phone setup page, a network-first service worker (`/sw.js`), native Share sheet support over
  HTTPS, and `--tls-cert`/`--tls-key` plus `--trust-proxy` support ready for a hosted site (R8).
- A status page at http://onair.local/status, linked from the main page: the version and how
  long it has been running, how each feed and each programme schedule is doing, which streamers
  are on, whether YouTube Music is connected, and HTTPS status.
- Presets and firmware looked after. The dashboard reads each streamer's presets when it comes
  on. One that is behind the lineup is named on the status page and on its pill on the main
  page, and **Bring up to date** on the status page puts it right after saving what it had.
  Each streamer's firmware is remembered, and after a change the presets are checked against
  what On Air writes before any are written again.
- The 📻 menu bar item: is it serving, Restart, Update to latest main, Go back one version.
- Updates by themselves. Work reaches main through a pull request. Once one is merged the Mac
  notices within 15 seconds, runs the new code's tests (about ten seconds), and restarts onto
  it: well under a minute from the merge, where it used to be about five (made quicker on
  21 Dec 2026, see R7). `python3 service.py wait` reports it as it happens. If a version
  turns out bad, Go back one version returns to the one before and holds there.

## Miles's five (added 18 Dec 2026)

Five ideas Miles put forward himself. Everything that came from Miles is marked "yes" in the
table below, including the Grateful Dead idea (B1) that started this file and its bonus (B2).

| Idea | Entry |
|---|---|
| See the last 10 songs played | L3, ✅ done 18 Dec 2026 |
| Auto switch when a station goes to a break, to a song that has just started | L9 |
| More than twelve stations: not presets, but still playable | S4, ✅ done 20 Dec 2026 |
| Track what gets played most, and perhaps sort the stations by it | L10 |
| A TV guide of DJs and programmes across the stations | L8, ✅ done 20 Dec 2026 |

They lean on each other, which suggests an order:

1. **L3, the last 10 songs. ✅ Done on 18 Dec 2026.** With it came a log of what every station
   plays, kept for one month. That log is the foundation for the next two.
2. **L10, listening stats.** The same log, plus a note of which station the house was on.
3. **S4, more than twelve stations. ✅ Done on 20 Dec 2026.** Direct stream playback over UPnP now
   works on the WiiMs, so extra stations get stats, history, Save/Share and whole-house play for
   free.
4. **L8, the programme guide. ✅ Done on 20 Dec 2026**, all three stages at once, ahead of L10
   because Miles picked it.
5. **L9, auto switch.** Last, because it needs the log to make its choices and a week or two of
   watching before it should be trusted to change what the house is playing.

**L11, play on this device. ✅ Done on 18 Dec 2026.** Added later the same day. It stands alone
and is also the easiest place to try things out, because a browser will play any stream address
without a streamer being involved.

**L4, save and share a song, and L12, buttons that hold. ✅ Both done on 18 Dec 2026.** Added
later the same day. L12 stood alone. L4 builds on the last 10 songs, because the song you want
is often the one that just ended, and needs a one-time Google sign-in at `/youtube/setup` (or
`python3 youtube.py setup`) before YouTube Music sync and Share links go live.

**C1, station traits. ✅ Done on 19 Dec 2026.** Added later on 18 Dec. It changes nothing you can
see, but it is the groundwork that keeps S4, S6, L8 and L9 from turning into a pile of
per-station special cases. Miles picked it as its own piece of work, ahead of those.

**L14, badges** (added 19 Dec 2026) stands alone. Its first badge, the Christmas tree, reads
the song log that came with L3, so nothing else has to be built first.

**Four more, added 19 Dec 2026: R8, H4, S7 and S8.** R8, a hosted version, is the big one and
changes what the project is. S7, Dave FM, was built on 20 Dec 2026 right after S4. S8, the local
NPR station, mostly makes sense once R8 exists, and can now build on S4's direct playback. H4,
Chromecast, stands apart from the rest; it needs the code to stop assuming that "the house" means
the WiiM group.

**S6, the stream analyzer** (added later the same day) sits underneath several of these. Its
first two stages are cheap and would make the song log more accurate and L9 far more realistic, so they
belong between steps 1 and 5, not after them.

The Grateful Dead pair is its own track: S4 (✅ done 20 Dec 2026), then B1, then B2 on top.

## Small extras worth slipping in

None of these were asked for. They are cheap and remove a daily annoyance each:

- **Volume per room on the page** (L1). The one thing that still sends you to the WiiM app.
- **Feed health in the menu bar** (S3). Two feeds and four programme schedules are read from web
  pages and will break one day; this is how you find out the same day instead of weeks later. The status page (R6) already shows it
  to anyone who looks.
- **Update waiting indicator** (R1). Mostly overtaken by R7: updates now arrive by themselves.
  What is left is saying in the menu when one is being held back or was refused.

## All ideas at a glance

An empty Status means an idea that has not been started. ✅ means built and running; its section
below says what was built.

| # | Idea | Area | Size | Miles's | Status |
|---|---|---|---|---|---|
| L1 | Volume and mute per room | Listening | Small | | |
| L2 | Add to Home Screen as an app | Listening | Small | | ✅ Done 18 Dec 2026 |
| L3 | The last 10 songs played | Listening | Small to medium | yes | ✅ Done 18 Dec 2026 |
| L4 | Save a song to YouTube Music, and share a link to it | Listening | Medium, in stages | yes | ✅ Done 18 Dec 2026 |
| L5 | Choose which rooms play | Listening | Medium | | |
| L6 | Sleep timer | Listening | Small | | |
| L7 | Wake-up and scheduled play | Listening | Medium | | |
| L8 | Programme guide across the stations | Listening | Large, in stages | yes | ✅ Done 20 Dec 2026 |
| L9 | Auto switch when a station goes to a break | Listening | Large | yes | |
| L10 | Listening stats, and sorting by them | Listening | Medium | yes | |
| L11 | Play on this device instead of the house | Listening | Small to medium | yes | ✅ Done 18 Dec 2026 |
| L12 | Buttons that hold while the house is switching | Listening | Small | yes | ✅ Done 18 Dec 2026 |
| L13 | Full screen on Android, which needs https | Listening | Medium | | ✅ Done 20 Dec 2026 |
| L14 | Badges on stations, starting with a Christmas tree | Listening | Small to medium | yes | |
| S1 | Better streams for WYEP and WUNC | Stations | Small | | ✅ Done 18 Dec 2026 |
| S2 | Logo art for WBGO and WNCU | Stations | Small | | ✅ Done 18 Dec 2026 |
| S3 | Feed health in the menu bar | Stations | Small | | |
| S4 | More than twelve stations | Stations | Medium | yes | ✅ Done 20 Dec 2026 |
| S5 | Work out the WWOZ repeats | Stations | Small | | |
| S6 | Stream analyzer: listen to the streams themselves | Stations | Large, in stages | yes | |
| S7 | Add Dave FM | Stations | Small, after S4 | yes | ✅ Done 20 Dec 2026 |
| S8 | Your local NPR station, wherever the device is | Stations | Medium | yes | |
| B1 | Today in Grateful Dead history | Beyond radio | Large | yes | |
| B2 | Show intro: a one-minute spoken segment before the show | Beyond radio | Large, in stages | yes | |
| B3 | Line in to the whole house | Beyond radio | Medium | | |
| R1 | Update waiting indicator | Running it | Small | | |
| R2 | Go back one version | Running it | Small | | ✅ Done 19 Dec 2026 |
| R3 | Play and stop from the menu bar | Running it | Small to medium | | |
| R4 | Keyboard shortcuts | Running it | Small | | |
| R5 | Tell me when something breaks | Running it | Small | | |
| R6 | A status page for the phone | Running it | Small | | ✅ Done 19 Dec 2026 |
| R7 | Update by itself | Running it | Small | | ✅ Done 19 Dec 2026 |
| R8 | A hosted version, for listening anywhere | Running it | Very large, in stages | yes | |
| H1 | Presets catch up when a room comes on | Hardware | Medium | | ✅ Done 20 Dec 2026 |
| H2 | Firmware change warning | Hardware | Small | | ✅ Done 20 Dec 2026 |
| H3 | Switch a room on from the page | Hardware | Unknown | | |
| H4 | Play to other speakers, starting with Chromecast | Hardware | Large | yes | |
| C1 | Station traits: one data model for how stations differ | Under the hood | Medium | yes | ✅ Done 19 Dec 2026 |
| T1 | Finish the untested list | Testing | Medium | | |

---

## Listening: the page

### L1. Volume and mute per room

A slider and a mute button on each streamer row.

- **Why:** the dashboard already reads each streamer's volume and mute; the page neither shows
  nor changes them. This is the main reason to still open the WiiM app.
- **Size:** Small. One new endpoint, one control per row.
- **Decide:** BeatBaton's volume is fixed at 100 into the amp, and sending it a volume command
  clears its mute, so it should get mute only, or nothing. Should there be one "whole house"
  slider too, or only per room?

### ✅ L2. Add to Home Screen as an app

**Done on 18 Dec 2026** (v4 in `CHANGELOG.md`).

The idea: a web app manifest and an icon, so "Add to Home Screen" gives a proper icon that opens
full screen with no browser bar.

- **Why:** the page is used from the phone; this makes it one tap from the home screen.
- **What was built:** the page now has a manifest, the name "On Air", and an icon: an amber dot
  with two rings on the page's dark background. The icon is drawn in code (`icon.py`), so the
  project still holds no image files.
- **Decided by Miles:** Android and Chrome only; icon and name only; that icon; that name.
- **Where it differs from the idea:** in L2 it opened an ordinary Chrome tab on Android because
  the dashboard spoke only plain http. HTTPS, the service worker, and Android full-screen setup
  were added later in L13.
- **Still owed:** nobody has added it to a phone's home screen yet (see T1).

### ✅ L3. The last 10 songs played

**Done on 18 Dec 2026** (v4 in `CHANGELOG.md`).

*Miles's idea.* See the last 10 songs, not only the one on air.

- **Why:** radio's oldest problem is the song you just missed.
- **What was built:**
  - Tap a station's song and its last 10 open inside the card, newest first: the time, with the
    title over the artist. One card is open at a time. The bar at the bottom opens the list of
    the station the house is on.
  - A song log behind it. Every station is asked once a minute round the clock, and what it
    played is kept for one month in `history/`, one file per day.
- **Decided by Miles:** per station, not what the house played. Inside the card. Rows did
  nothing when tapped in L3 (L4 later added Save and Share buttons on each row). Music stations
  list songs only, and a station with no songs logged (WUNC) lists its programmes. Keep one
  month. Ask once a minute when the page is closed.
- **Limits:** WNCU and WUNC give no start times, so theirs are when the dashboard first saw the
  song. A station whose website falls behind shows old times. Nothing is logged while the Mac is
  off. README has the full list.
- **What it opened up:** L4, L9 and L10 read from the song log. L10 wants "all time" and the log
  keeps a month; that is noted there.
- **Still owed:** the log dropping old days after a month has only been tested offline (see
  T1). The list after midnight was seen on the running dashboard on 20 Dec 2026: at four in the
  afternoon WUNC's ten were all from the evening before, and the day's file had begun at 00:00.

### ✅ L4. Save a song to YouTube Music, and share a link to it

**Done on 18 Dec 2026** (v9 in `CHANGELOG.md`).

*Miles's idea (18 Dec 2026).* One-tap buttons on the page to save a song straight to a YouTube
Music playlist and to copy a shareable message with a direct link to the song.

- **Why:** radio's best moment is a song you did not know, and before this it was gone when it
  ended.
- **What was built:**
  - **Save** and **Share** buttons on every station's current song and on every song row in its
    last-10 list, plus a **Saved** button and modal in the header showing saved tracks and their
    sync status.
  - A single Google OAuth 2.0 sign-in covering both YouTube search and playlist writes, set up
    once at `/youtube/setup` or via `python3 youtube.py setup` (with `status` and `sync`
    commands alongside it). Credentials and tokens live in `config.json` (written atomically
    with `0600` permissions), and YouTube search results are cached in `youtube_cache.json`.
  - A private "On Air" YouTube playlist is created automatically on the first save. Every Save
    also writes a local record in `saved.jsonl` so nothing is lost before sign-in or when Google
    is unreachable; pending songs backfill automatically once YouTube Music is connected.
  - Share looks up the song on YouTube and sends a message naming the song, artist, station and
    direct YouTube link. It refuses uncertain matches rather than sending a friend the wrong
    song. Over HTTPS (L13) it opens the phone's native share sheet (falling back to clipboard
    copy on desktop), and over plain http it copies with a pre-selected `<dialog>` box fallback.
- **Decided by Miles:**
  - **One tap on Save straight into the playlist,** with zero extra steps per song. The odd wrong
    version can be tidied up in YouTube Music later.
  - **Share must link to the song itself,** not a YouTube search page.
  - **Anyone at home may press Save.** The page has no login and household or guests can add
    songs.
- **Notes and traps kept in mind:** Google OAuth projects left in "testing" status expire tokens
  after 7 days, so the Google Cloud project should be switched to "in production" during setup.
  Using YouTube's official Data API keeps the project's stdlib-only, nothing-to-install rule.
- **Still owed:** running the one-time Google OAuth sign-in via `/youtube/setup` (or
  `python3 youtube.py setup`), confirming the private "On Air" playlist appears in the YouTube
  Music app, and checking Share clipboard copy on the Android phone (see T1).

### L5. Choose which rooms play

Play to some rooms and not others, instead of always the whole house.

- **Why:** whole-house Play replaced per-room play in the first session, and it has not been
  asked for back. It would matter if someone else is in a room that should stay quiet.
- **Size:** Medium. Grouping logic changes, and auto-join must respect the choice so it does not
  pull a room back in.
- **Decide:** is this ever wanted? The Minis are already switched off at the outlet when a room
  is not in use, which may be all the room control needed.

### L6. Sleep timer

"Stop in 30 minutes."

- **Why:** falling asleep to the radio without it playing all night.
- **Size:** Small. The dashboard is always running, so it can keep the timer.
- **Decide:** stop everything, or only chosen rooms (which needs L5).

### L7. Wake-up and scheduled play

Start a station at a set time, for example a morning station on weekdays.

- **Why:** the house starts the day with music with no taps.
- **Size:** Medium. Needs a schedule, and care: it starts playback with nobody pressing anything.
- **Decide:** it should only play in rooms that are switched on, should never override something
  already playing, and needs an obvious off switch. Volume at start matters more here than
  anywhere else.

### ✅ L8. Programme guide across the stations

**Done on 20 Dec 2026** (v21 in `CHANGELOG.md`).

*Miles's idea.* A TV guide for the lineup: stations down the side, hours across the top, the
shows and DJs in the grid.

- **Why:** on these stations the show is half the reason to tune in, and there was no way to see
  what was coming up anywhere.
- **What was built**, all three stages in one go:
  - **The show on air, on every card.** Where a station's now-playing feed names its show, that
    still wins (WQXR's names the day's guest host). Where it names none, the schedule fills it
    in: KEXP, WWOZ and WNCU now say who is on, and WXPN shows its programme and not its city.
  - **What is next, on every card.** One more small line: "Until 5:00 PM, then Roots & Rhythm",
    in the phone's own time. It is left out when the schedule does not know.
  - **The Guide.** A button in the header beside Saved opens a grid over the page: station names
    pinned down the left, hours pinned across the top, two and a half hours to a phone screen,
    and it scrolls sideways from an hour ago to the end of tomorrow. A line marks now, the
    corner says Today or Tomorrow, and a show's name stays in view while its block scrolls.
    Tap a show for its host and times. Tap a station's name to close the guide and open that
    station's card. Nothing in the guide starts playback.
  - **A schedule reader per station** in the new `schedule.py`, shaped like `nowplaying.py`: a
    pure parser and a thin fetcher per source, listed in `schedule.GUIDES`, with each station
    naming its reader in the new `guide` trait. The dashboard reads them in the background
    (every 30 minutes, or every 6 hours for a weekly pattern) and keeps them in memory only.
  - **Health.** The status page shows each schedule under its station: where it comes from, how
    many shows, when it was read, and what it cannot show. `python3 dashboard.py --check` reads
    every schedule after the feeds, so the daily Station Feed Health job reports a broken one.
- **Where each schedule comes from** is in the README ("Where the programme guide comes from").
  In short: seven stations publish theirs as data (KUTX, WYEP, WBGO and WUNC day by day; KEXP,
  WXPN and WNCU as a weekly pattern), four are read from web pages (WWOZ, WQXR, WFUV, The
  Current), and KCRW Eclectic24 is one programme around the clock.
- **Decided by Miles** (20 Dec 2026): all three stages in one pull request; the guide sees from
  about an hour ago to the end of tomorrow; one sideways-scrolling grid on every screen, with
  the station names pinned, and not a separate list for the phone; and The Current, which
  publishes nothing ahead, shows what it had on the same weekday a week before, marked "usually".
- **Decided while building, say if any should change.**
  - TuneIn is no longer asked for show names. Its listings were out of date, and the stations'
    own schedules name the host too. Every round of asking now makes three fewer requests.
  - The guide is a layer over the main page and not a page of its own, because leaving the page
    would stop This-device playback.
  - A schedule that cannot be read counts as a failure in the daily health check, the same as a
    feed.
  - "Until 3:00 PM, then ..." used to be written into the show line of the three NPR Cadence
    stations in the station's clock. The card's new line says it for every station in yours.
- **Where it differs from the idea:** it is a grid on the phone too. The idea guessed the phone
  would want a list; with the names and the hours pinned and the show names staying in view,
  the grid reads well at 390px.
- **What it cannot show:**
  - KEXP, WXPN, WWOZ and WNCU publish their regular week, so a guest host or a one-off special
    is not shown. WNCU lists nothing between midnight and 3 AM on Mondays or before 6 AM on
    Sundays, and those hours are blank.
  - WFUV lists only its next few shows, about ten hours ahead. The rest of its row is blank.
  - The Current's later hours are a guess from last week, drawn with a dashed outline. Its page
    for a past day is sometimes incomplete, which leaves blank hours.
  - Four schedules and two feeds are read from web pages. When a site is redesigned that row
    says there is no schedule, and the status page says why.
- **On the deployed dashboard (21 Dec 2026, v21):** the Mac took it by itself five minutes
  after the merge. All 12 schedules were read within 35 seconds of the restart; the cards, the
  guide and the status page were right at 390px with the house playing, and tapping a
  station's name in the guide opened its card without touching playback. The daily feed health
  job, run once by hand, read every schedule from GitHub's servers. The Current's row had a
  blank Tuesday morning because the station's page for the Tuesday before was incomplete.
- **Still owed:** the guide on the phone itself, and the readers over a week (see T1).

### L9. Auto switch when a station goes to a break

*Miles's idea.* A switch on the page. While it is on, when the station that is playing goes to
a break, the house hops to a station where a song has just started.

- **Why:** continuous music across the whole lineup with no taps.
- **What is there to build on:** ten of the twelve feeds give each song's start time (checked
  18 Dec 2026), so "which station has the newest song" is answerable now, and the page already
  draws it as the pie beside each song. Six feeds also publish the song's length; for four more
  the dashboard looks a length up, which is rougher and sometimes missing: scored on 254 songs
  from KEXP and WXPN (18 Dec 2026), 1 in 8 had no length and 1 in 6 a length more than 20 seconds
  too long, mostly because the station ended the song early. A length says when a song should be
  ending, so on those four stations "the length has run out" is a weak signal. Hopping between presets uses the Play that already exists.
- **The hard part is knowing a break has started.** These are public stations: a break is a DJ
  talking, an underwriting spot, news on the hour, or a pledge drive, and the feeds do not mark
  most of those. The likely signals are "the song's length has run out and no new song has
  appeared" and "the feed has gone quiet". Both are guesses. On top of that the sound runs 40 to
  75 seconds behind the feed. Eight stations now carry a measured `delay` for this (18 Dec 2026),
  so a hop can allow for it; without that it would clip the end of a song or land in the tail of
  someone else's break. KCRW and WWOZ have no measured delay yet. Which stations can open with
  an advert is recorded too (the `opens_with_advert` trait, C1), so a hop can avoid landing in
  one.
- **S6 changes this picture.** Some streams announce their own breaks in text that travels with
  the audio. Where that exists it is a fact, not a guess, and it is in step with what is heard.
- **How to get there safely:** first run it in watch-only mode, where it changes nothing and
  just logs each hop it would have made (using the song log). Read that for a week or two, tune
  it, and only then let it act.
- **Size:** Large. The code is medium; the tuning is what takes the time.
- **Decide:**
  - Which stations it may hop between: all of them, only a chosen few, or only the same kind of
    music (jazz probably should not hop to classical or to NPR news).
  - Whether it returns to the station you chose once the music is back, or stays where it landed.
  - The shortest stay before it may hop again, so it does not skip around.
  - Whether a DJ talking counts as a break. On some of these stations the DJ is the point.
- **Guard rails:** it changes playback without a tap, so it should be off by default, obvious on
  the page while it is on, and switch itself off when you press Stop or pick a station yourself.

### L10. Listening stats, and sorting by them

*Miles's idea.* Keep track of how much each station gets played, show it, and perhaps order the
stations by it.

- **Why:** real numbers on what you listen to, and the stations you use most at the top.
- **What is there to build on:** the dashboard already looks at the streamers every 10 seconds.
  Noting which station the leader is playing each time gives hours per station. Because it reads
  the streamer and not the page, it also counts plays started from the Pro's front button or the
  WiiM app.
- **Size:** Medium. A small addition to the song log, a stats view, and the sort.
- **Decide:**
  - What to show: hours per station this week, this month and all time is the obvious start.
    Time of day ("jazz in the evening") is possible from the same data.
  - The song log keeps one month (Miles's choice, 18 Dec 2026). "All time" needs either the log
    kept longer or the stats keeping their own running totals, which is the smaller change.
  - Sorting the page only, or also the presets. The page order is free to change. The preset
    order is the Pro's front-button order, and changing it means rewriting presets on every
    streamer. Sorting the page only seems right; say if you want the button order to follow.
  - How often the order may change. Live sorting makes cards jump around under your thumb;
    re-sorting once a week keeps the page familiar.
  - Whether a station left playing in an empty house should count. The dashboard cannot tell if
    anyone is listening, only that a streamer is on and playing.

### ✅ L11. Play on this device instead of the house

**Done on 18 Dec 2026** (v9 in `CHANGELOG.md`).

*Miles's idea.* A second way to listen: open the page on a phone or computer and play any
station directly through that device instead of the WiiMs.

- **Why:** listen through headphones, or in a room with no streamer, with the same lineup and
  the same now-playing page.
- **What was built:**
  - A **House** / **This device** toggle in the header that every Play button obeys.
  - Direct `<audio>` playback in the browser over each station's best HTTPS stream (stream
    addresses are now sent with the station data), so no audio passes through the dashboard and
    nothing is re-encoded.
  - Media Session lock-screen controls (station, song, artwork, play and stop) so playback keeps
    going when the screen is off.
  - Starting a station on a device leaves the house alone, and Stop controls whichever mode is
    active (the device or the house).
- **Decided by Miles:** either/or only. Device playback never joins the WiiM group and nothing
  tries to keep the two in sync.
- **How it helps other ideas:** a browser plays any stream address, so "more than twelve
  stations" (S4) can arrive on devices before the WiiM side is solved, and auto switch (L9) can
  be tried on a device without touching the house. Browsers still do not play one file into the
  next without a gap, so Grateful Dead shows (B1) would not be gapless on a device without extra
  work.
- **Tried in a Mac browser (20 Dec 2026), with the page's sound muted:** the stream starts and
  keeps running, a second station replaces the first, Stop ends it, and the lock-screen
  details carry the song, artist and station. The house was not touched. Nobody listened.
- **Still owed:** playback on the Android phone, including lock-screen controls and how the pie
  timing feels on a device compared with the WiiMs, and anyone listening to it (see T1).

### ✅ L12. Buttons that hold while the house is switching

**Done on 18 Dec 2026** (v9 in `CHANGELOG.md`).

*Miles's idea (18 Dec 2026).* Debounce the buttons on the page while the house takes a few
seconds to switch stations and regroup the streamers.

- **Why:** before this, pressing Play dimmed only that one button until the next refresh, quick
  taps queued up in order and ran one after another, and Stop could lose a race against a switch
  already in flight.
- **What was built:**
  - Server-side switch hold in `Devices.switch_to` so every open phone sees the same switching
    state and two phones cannot trip over each other.
  - While switching, the page shows "Switching to ..." and holds every Play button until the
    switch finishes or fails. Any Play request arriving mid-switch is rejected with HTTP 409 and
    ignored rather than queued.
  - Tapping Play on the station the house is already playing skips restarting the stream when
    every on-line room is already in sync (and still regroups if a room is out of sync).
  - Stop always gets through immediately, preempting an in-progress switch.
  - Since v13 the hold lasts until the leader says the station is playing, not only until the
    streamers are regrouped, with a limit of 8 seconds for a stream that never starts.
- **Decided by Miles:** taps during a switch are ignored until it is done, neither queued nor
  latest-wins.
- **Tried on the real streamers (19 Dec 2026):** everything muted, one Mini off, judged by
  status, through the running dashboard. All of it held up:
  - Play on the station already on, with everyone in sync, answered in 0.7 seconds that there
    was nothing to do, and the stream's position kept counting.
  - During a switch a second Play was refused (409, naming the station being switched to),
    for another station and for the same one. The buttons were held for 1.2 and 3.0 seconds
    in two runs; the station was playing about 4 seconds after the tap and the Mini was in
    sync half a second after that.
  - With the Mini dropped out of the group, Play on the same station only brought it back
    (0.5 seconds) and the stream's position kept counting.
  - Stop sent 0.4 seconds into a switch answered in 0.2 seconds, the interrupted Play said it
    was cancelled, and the house stayed stopped. Play straight after a Stop was accepted.
  - Two copies of the page at phone width, standing in for two phones: the one that tapped
    held all 12 buttons at once; the other, tapped while its picture was out of date, said
    "Switching to KEXP 90.3" and held its 12 too; both let go together. Stop from the second
    copy during a switch left both showing the house stopped.
- **Found in that test and fixed in v13 (19 Dec 2026):** the hold ended when the streamers were
  regrouped, which is before the leader says it is playing. For about 3 seconds on the phone
  that tapped, and until its next refresh on any other (6 seconds there), no station was lit
  and Stop was greyed out. Miles asked for it to be fixed. The hold now lasts until the leader
  reports the station playing, and Stop works on a streamer that is still starting. Tried with
  two copies of the page against a stand-in house whose leader takes 3 seconds to start: the
  page went straight from "Switching to ..." to the station, on both. Then on the real
  streamers, muted, from a trial copy of the fix: in three switches the station was lit the
  moment the buttons let go, 3.2 to 3.4 seconds after the tap, and Stop during the hold worked
  at once.
- **Seen on the deployed dashboard (20 Dec 2026, muted, old funk off):** Play answered after
  2.9 and 3.0 seconds, and the first look afterwards showed the station playing both times.
  A second Play during a switch was turned away with the station's name, and Stop one second
  into a switch answered in 0.14 seconds and left the house stopped.
- **Still owed:** fingers on two real phones (see T1).

### ✅ L13. Full screen on Android, which needs https

**Done on 20 Dec 2026** (v19 in `CHANGELOG.md`).

The home screen icon (built 18 Dec 2026) opened the page in an ordinary Chrome tab because the
dashboard spoke only plain http. Serving over https unlocks full-screen standalone launch on
Android, the phone's native Share sheet, and the modern Clipboard API.

- **What was built:**
  - `tls.py`, a stdlib-only certificate helper that runs in two direct modes: an automatic local
    Root CA (scoped with X.509 `nameConstraints` to `onair.local`, `localhost`, and private LAN
    IP ranges) and a 365-day `onair.local` server certificate in `certs/` (renewed automatically
    at startup and daily while running whenever within 30 days of expiry or when the Mac's LAN
    address changes, without reinstalling the CA), or supplied certificate files via
    `--tls-cert`/`--tls-key` or `"tls"` in `config.json`.
  - Direct HTTPS serving in `dashboard.py` (`ThreadingHTTPSServer`) on port 443 (falling back to
    8443 if 443 is busy), alongside HTTP on 80 and 8377 so guests who do not install the local CA
    can keep using `http://onair.local` with no certificate warning. All auxiliary ports close
    before the main port on reload.
  - Reverse-proxy support (`--trust-proxy`, `"trust_proxy": true`, or `ONAIR_TRUST_PROXY=1`) so
    the exact same app works behind a hosted HTTPS proxy for R8, honouring `X-Forwarded-Proto`
    and `X-Forwarded-Host` for same-origin checks and Google OAuth redirect URIs.
  - A `/https` setup page and `/https/ca.crt` public CA download (hidden when not using a local
    CA), plus an **HTTPS & full screen** card on `/status` and `/api/status`.
  - A minimal network-first service worker at `/sw.js` (registered only in secure contexts,
    never caching `/api/*`, OAuth, or audio streams) and explicit `"id": "/"` in
    `/manifest.webmanifest`, plus standalone meta tags in `dashboard.html`.
  - Native Share sheet support (`navigator.share`) in `dashboard.html` over HTTPS without
    duplicating the link in the shared message, staying quiet if dismissed, and falling back to
    the modern Clipboard API and copy dialog on desktop or plain http.
- **Decided by Miles (20 Dec 2026):**
  - **Build it so it makes sense for a hosted R8 website too**, not only as a home-only hack.
  - **Open the phone's native share sheet over HTTPS**, falling back to clipboard copy on
    desktop.
- **Where it differs from the idea:** instead of choosing only one of the two certificate routes,
  both local CA (zero-config at home) and supplied certs / hosted reverse-proxy TLS (for a real
  domain or R8) are supported through the same PWA layer, and plain http stays open alongside
  https so guests never hit a certificate warning.
- **Still owed:** trusting `onair-local-ca.crt` from `/https`, installing `https://onair.local`
  as a full-screen app in Chrome on the real Android phone, and confirming the native Share sheet
  on Android (see T1).

### L14. Badges on stations, starting with a Christmas tree

*Miles's idea (19 Dec 2026).* Add a concept of badges to the stations. The first badge is for
stations that are currently playing mostly Christmas music instead of their normal stuff. It
should be a Christmas tree.

- **What a badge is:** a small symbol on a station's card that says something true right now.
  The genre label on a card is fixed; a badge comes and goes. It is the passing counterpart to
  the lasting traits in C1: a badge is a rule that reads recent songs, the show on air (known
  for every station since L8) and a station's traits, and answers yes or no.
- **Each badge needs:** a symbol, a plain name for screen readers, the rule that switches it on,
  and a reason shown on a tap ("7 of the last 10 songs were Christmas music"), so a badge that
  looks wrong can be understood.
- **What is there to build on:** the song log. Every station is asked once a minute and a month
  of plays is kept, so "what has this station been playing" can be answered today, and a rule
  can be tried against the saved log before it goes near the page.

**What the song log shows.** Read on 19 Dec 2026, covering about 22 hours from 18 Dec 15:37,
counting songs with a Christmas word in the title or album:

| Station | Songs logged | Christmas | Share | Most in any ten in a row |
|---|---|---|---|---|
| WUNC | 57 | 49 | 85% | 10 |
| WWOZ | 24 | 8 | 33% | 5 |
| WXPN | 289 | 57 | 19% | 10 |
| WNCU | 253 | 32 | 12% | 9 |
| The Current | 338 | 38 | 11% | 9 |
| WBGO | 236 | 24 | 10% | 6 |
| WQXR | 84 | 5 | 5% | 2 |
| WYEP | 327 | 14 | 4% | 6 |
| KEXP | 293 | 11 | 3% | 6 |
| KUTX, KCRW, WFUV | about 300 each | 0 | 0% | 0 |

What that says:

- **Over a whole day nobody is mostly Christmas.** WUNC only looks it because it is a talk
  station whose songs all came from one Friday night music show. WWOZ logged too few songs to
  judge.
- **Christmas comes in blocks.** A trial rule, "6 or more of the last 10 songs", would have lit
  a tree on seven stations at some point: WXPN from 18:23 to 23:09 on the Friday, The Current
  from 09:22 to 11:01 on the Saturday, WNCU twice for about 45 minutes, and WBGO, KEXP and WYEP
  for under 25 minutes each. That fits "currently" in the idea: the tree is about now, and it
  comes and goes through the day.
- **The show name did not help.** During those blocks the shows on air had ordinary names
  ("Funky Friday", "Teenage Kicks"). The one show name with a Christmas word, WQXR's "Mozart's
  The Magic Flute: Holiday Presentation", was over music that is not Christmas music.

**Two traps the trial showed:**

- **Old songs.** WUNC would have kept its tree all through Saturday's news, because its last
  ten songs were still Friday night's. The rule has to look only at recent songs, for example
  those from the last hour, and say nothing when there are too few.
- **Flicker.** WYEP's tree came on for 8 minutes, went off, and came back for 5. The tree
  should switch on when the share passes a line and off only when it falls well below.

**How a Christmas song is recognised:**

- **Words in the title or album.** Cheap and fairly good; it is what the table uses. It misses
  carols with no telling word in either, and it misfires now and then: "Holiday" by Naughty by
  Nature counted on KEXP.
- **Apple's genre label.** The dashboard already asks Apple's song search for some song lengths,
  and the same answer carries a genre. Tried on five songs: two Christmas songs came back
  "Holiday" and "Christmas", a jazz version of a carol came back "Jazz", and Vampire Weekend's
  "Holiday" correctly came back "Alternative". A useful second opinion, not a full answer.
- **By hand.** A way to set or clear the tree yourself for a station, for when the rule is wrong
  or a station announces a full day of it.
- **A season.** Only look between late November and early January. It saves work and avoids a
  tree in July because of one song.

**Other badges the same mechanism could carry.** None of these were asked for; they are listed
to show the shape:

- On a break right now (from S6).
- A live session or studio guest (from the show name).
- A pledge drive.
- May open with an advert (the trait in C1).

**Decided by Miles (19 Dec 2026):**

- **The tree is information only.** It is neither a warning nor an invitation. No filter comes
  with it, and auto switch (L9) takes no notice of it.
- **"Mostly" means right now.** More than half of a station's songs over the last hour or so.
  The tree comes and goes through the day; it does not wait for a station to go Christmas all
  day.
- **Takeover only.** A station with a sprinkle of Christmas songs in its normal mix shows
  nothing. There is no lighter mark.

- **Size:** Small to medium. The log and the traits are there already. What is new is the rule,
  the symbol on the card, and a test that runs the rule over a saved log.
- **Decide:**
  - The exact line: how many songs, over how long, and how few are too few to say. The trial
    used 6 of the last 10.
  - Whether you can set or clear a station's tree by hand.
  - Where the badge sits. The cards are tight at phone width.

---

## Stations and feeds

### ✅ S1. Better streams for WYEP and WUNC

**Done on 18 Dec 2026** (v4 in `CHANGELOG.md`).

The idea: both report 56k. Look for a higher quality feed for each.

- **Why:** every other station is 128k or better, and sound quality comes first here.
- **What was found:** neither was ever 56k. Both send 128k; only the label in the stream's
  header says 56, and `stations.py` had copied the label. Neither station offers anything above
  128k.
- **What was done:**
  - WUNC moved from 128k MP3 to its 128k AAC stream, which measured no narrower than the MP3 and
    slightly fuller at the top. It was started muted on BeatBaton and read back as playing.
  - WYEP stays on 128k MP3. Its only alternative is a lower-rate kind of AAC.
  - Both lines in `stations.py` now state the measured figure, and bitrates are measured from
    the audio from now on, not read from the label.
- **Still owed:** nobody has listened to WUNC on the new stream (see T1).

### ✅ S2. Logo art for WBGO and WNCU

**Done on 18 Dec 2026** (v4 in `CHANGELOG.md`).

The idea: both show no logo in the WiiM app.

- **What was done:** it grew, at Miles's word, into a review of all twelve. Every preset now has
  square art of 150px or more, and eight logos changed. Five of the old ones were poor: an SVG,
  a 16px icon, a wide banner, an odd size and a 96px image.
- **Where the art comes from:** the station's own site where it has a usable square image.
  Four come from TuneIn's logo host instead: KUTX, WFUV, WBGO (its site icon is cropped
  mid-word) and KCRW (its image host refuses anything that is not a browser).
- **Still owed:** nobody has looked at them in the WiiM app. Several have transparent
  backgrounds (see T1).

### S3. Feed health in the menu bar

Check every station feed on a timer and show it: a warning on the 📻 icon and a line in the
dropdown naming the station whose feed has stopped answering.

- **Why:** The Current and WFUV are read from web pages and will break when those sites change,
  and since the programme guide (L8) so are four schedules: WWOZ, WQXR, WFUV and The Current.
  Today the only sign is a greyed-out card that is easy to miss, or a blank row in the guide.
  (A daily GitHub Actions job now checks all 12 feeds and all 12 schedules and opens an issue
  when one breaks; this idea adds a live warning right in the Mac menu bar.)
- **Size:** Small, and smaller since R6. The dashboard now keeps each feed's health (when it
  last answered, when it last named anything, since when it has been failing) and shows it on
  the status page, and since L8 each programme schedule's too. What is left is passing that to
  the menu through `service.py status --json`.
- **Decide:** how long a feed must be silent before it counts as broken (overnight automation on
  some stations sends nothing for hours and that is normal).

### ✅ S4. More than twelve stations

**Done on 20 Dec 2026** (see `CHANGELOG.md`).

*Miles's idea.* Extra stations beyond the twelve. They are not presets, so the Pro's front Preset
button still cycles only the twelve presets, but they can be started from the page just like any
preset.

- **What was built:**
  - `stations.py` separates the 12 presets (`PRESET_SLOTS = 12`, `PRESETS`, `Station.is_preset`)
    from extra stations (`slot > 12`). `wiim_presets.py` and `wiim.write_presets` /
    `wiim.preset_differences` touch only the 12 presets and leave slots 13+ untouched.
  - `WiiM.play_url` starts any direct HTTPS stream address on the leader using UPnP
    `AVTransport#SetAVTransportURI` (passing station name and logo in DIDL-Lite metadata) followed
    by `AVTransport#Play`.
  - `Devices.switch_to` and `Devices.play_everywhere` call `play_preset` for slots 1 to 12 and
    `play_url` for extra stations, keeping whole-house grouping, the switch hold until the leader
    reports `play`, already-playing no-op detection (matched via `current_uri()`), Stop preemption,
    the last-10 song log, Save/Share, status page health, and This device playback working
    identically.
  - On `dashboard.html`, extra stations sit in the same flat list right after the 12 presets, with
    no preset number badge. `python3 traits.py` marks non-preset rows with `-`.
- **Decided by Miles (20 Dec 2026):** one flat list (12 presets numbered `01` to `12`, then extra
  stations with no preset number), rather than a separate "More stations" heading.
- **Tried on the deployed dashboard and real streamers (20 and 21 Dec 2026):** BeatBaton and
  newnewnew, muted (old funk off), judged by status:
  - Direct UPnP `play_url` on BeatBaton (20 Dec) and through the deployed `v23` `POST /api/play/13`
    (21 Dec, 3.22 s) went cleanly to `play` with `title='104.5 Dave FM'` and `current_uri()`
    matching Dave FM's stream URL while newnewnew stayed synced (and pulled an ungrouped Mini back
    into the group in 3.67 s).
  - Already-playing no-op on slot 13 (0.59 s), switching to preset 2 (KEXP, 3.47 s), and Stop
    preemption mid-switch to Dave FM (Stop in 0.52 s, interrupted Play cancelled) all passed.
  - Standalone `play_url` directly on the WiiM Mini (`newnewnew`, released from BeatBaton, muted
    at vol 0) also went from `load` (0.39 s) to `play` (3.60 s) with `current_uri()` matching Dave
    FM.
  - Live 390x844 browser clicks on `http://onair.local` verified House Play -> lit card -> Stop
    (muted) and **This device** playback of Dave FM's 64k AAC stream.
- **Still owed:** hearing direct-URL playback unmuted on the house and tapping Play on a real
  phone (see T1).

### S5. Work out the WWOZ repeats

WWOZ's feed sometimes shows the same track for a long time.

- **Size:** Small. Compare the feed against the stream's own title for a day.
- **Decide:** nothing; this is an investigation.

### S6. Stream analyzer: listen to the streams themselves

*Miles's idea.* A background listener that connects to the streams and reports what is really
going out, instead of trusting each station's website to say so. It fills gaps the feeds leave,
and it has to be realistic and efficient: cheap to run all day and fair to the stations.

**What the probes found (18 Dec 2026).** Each of the twelve streams was opened once for about
eight seconds, then twice more briefly later the same day:

| What | Result |
|---|---|
| Text carried inside the stream | Eleven of twelve have a text channel (WWOZ's was empty) |
| Stations naming the song in that text | Seven: KUTX, KEXP, The Current, WFUV, WYEP, WNCU, WQXR (only four on the first look) |
| Stations announcing their own breaks | KUTX ("this station will continue after this break"). WBGO showed "return to program" on every look, so that may be stuck |
| Stations that can open with a flagged advert | KEXP, WXPN, WFUV, WUNC, 7 to 35 seconds, but not on every connection |
| Decoding with the Mac's own tools | All twelve decoded, MP3 and AAC, nothing installed |
| Cost of measuring the audio | About 20 ms of work for 8 seconds of sound |
| Bitrate label in each stream's header | Matched `stations.py` for all twelve. The label is not the truth, though: WYEP and WUNC say 56 and send 128k (measured from the audio later the same day) |

Three things follow from that:

- **The cheapest layer is the best one.** Reading the text in the stream needs no audio work at
  all, and on some stations it states outright "this is a break" or "this is an advert".
- **The text travels with the audio.** A website feed can run well ahead of or behind the sound.
  Text inside the stream changes when the sound changes, so it gives real song start times,
  including for WNCU, whose feed gives none. This has already been used once, by hand: later on
  18 Dec 2026 the stream text of eight stations was timed against their feeds, which is where
  the `delay` values in `stations.py` come from (the feeds run 40 to 75 seconds ahead).
- **Connecting has a price.** Four stations can open a new connection with an advert of 7 to 35
  seconds. It did not happen on a reconnect 35 seconds later, so it is not every time. Even so,
  a listener that dips in and out risks hearing adverts instead of the programme, and looks to
  the station like a stream of new listeners. The listener has to connect and stay.

**Three layers, cheapest first:**

1. **Read the text in the stream.** Song titles, break markers, advert flags. Free with any
   connection.
2. **Measure the sound.** Dead air and a stream that has stopped (useful for S3), how loud each
   station runs, and music against talk. Dead air and loudness are easy. Music against talk is
   not: a first crude measure in the probe did not separate them, so it needs proper design and
   testing. The stations that announce their own breaks give labelled examples to test against
   for free.
3. **Name a song from its sound.** This needs a fingerprint service online, with an account and
   likely a cost. Between the feeds and the stream text every station already names its songs
   most of the time, so this layer buys little. Parked unless a real gap shows up.

**Keeping it efficient:**

- **Listen where it matters, not everywhere.** Holding all twelve streams open is roughly
  1.6 megabits a second and about 17 GB a day, and makes this house twelve permanent listeners on
  stations that pay for their bandwidth. The sensible plan: always the station the house is
  playing; the hop candidates only while auto switch (L9) is on; and for everything else a slow
  walk round the lineup, one station at a time for a few minutes each.
- **Stay connected for minutes, not seconds,** because of the pre-roll adverts above.
- **Throw the audio away.** Nothing is recorded. Only the findings are kept: a title, a marker,
  a loudness figure, a time.
- **Stop when nobody is listening.** If no streamer is on, the walk can slow right down.

**What it would feed:**

- **L9, auto switch:** announced breaks and advert flags, in step with the sound.
- **The last 10 songs:** true start times, and a second source when a website feed is down.
- **S3, feed health:** "the stream itself is silent or unreachable", which no website feed shows.
- **C1, station traits:** the observed traits (opens with an advert, marks its breaks, what the
  stream text carries) are typed into `stations.py` by hand today, from the looks of 18 Dec 2026.
  A survey would refresh them and their dates.
- **S4, more stations:** a station with no usable website feed can still show its song if the
  stream names it.
- **A bonus, level the loudness:** stations run at different levels (in the probe the quietest
  measured about a seventh of the loudest, though eight seconds is far too short to trust).
  With real figures, a hop from one station to another need not jump in volume.

- **Size:** Large as a whole, but the stages stand alone:
  1. Survey: a command that prints what each stream carries, like the probe above. Small.
  2. Listen to the playing station and put titles, breaks and adverts in the song log. Medium.
  3. Dead air and loudness from the sound. Small on top of 2.
  4. Music against talk. The uncertain one; could turn out to be not worth it if the text
     markers cover the stations you care about.
  5. Widen to the hop candidates for L9.
- **Decide:**
  - The data budget: how many streams may be open at once, and whether the slow walk round the
    lineup is wanted at all or only the playing station.
  - Whether to level loudness between stations, which means the dashboard adjusting volume by
    itself on the Minis (BeatBaton's is fixed).
  - Whether stage 4 is worth attempting, once stages 1 to 3 show how much the text already says.
- **Fits the project's rules:** standard library plus the Mac's own audio converter, nothing to
  install. One note: Python 3.14 no longer includes the old `audioop` module, so loudness
  measurement would read the converted PCM samples in pure Python (or via macOS tools) instead.

### ✅ S7. Add Dave FM

**Done on 20 Dec 2026** (see `CHANGELOG.md`).

*Miles's idea (19 Dec 2026).* Add 104.5 Dave FM from Helena, Montana ("Helena's hits and variety",
KIMO-HD2 / K283BP) as the first extra station beyond the twelve presets.

- **What was built:**
  - Added as station 13 (`104.5 Dave FM`, Helena, `Hits / variety`) in `stations.py`, outside the
    12 presets, using its official SecureNet Systems Icecast stream
    (`https://ice6.securenetsystems.net/KIMOHD2`) and square 360x360 PNG logo from its SecureNet
    assets.
  - **Stream quality:** measured at `64056` bps (`64k AAC`, stereo 48 kHz HE-AAC v2 / `aacp`) via
    `afinfo`. No higher-bitrate stream is published by the station or directories, so 64k AAC is
    the best available stream.
  - **Now-playing feed:** new `securenetsystems` fetcher (`parse_securenetsystems` /
    `fetch_securenetsystems`) reading SecureNet's XML status endpoint (`KIMOHD2.xml`). It reports
    song title, artist, album art (skipping generic default art), UTC start time (with Apple
    catalogue length lookup for the pie, since live XML reports duration 0), and turns `ADV`/`PRL`
    or `adBlockPos` entries into "Commercial break" so adverts stay out of the song log.
  - **Traits:** `platform="SecureNet Systems"`, `timing="start_only"`, `stream_text="empty"`
    (observed on two looks, 20 Dec 2026). `delay` and `opens_with_advert` stay `unknown` because
    the Icecast stream carries empty ICY titles.
  - **Filter chip:** added a **Variety** chip in `dashboard.html` alongside Indie, Jazz, Classical
    and News.
- **Decided by Miles:** Helena's 104.5 Dave FM, added as a thirteenth non-preset station after S4
  (19 Dec 2026), with a **Variety** filter chip (20 Dec 2026).
- **Tried on the deployed dashboard and real streamers (20 and 21 Dec 2026):** played muted on
  BeatBaton (with newnewnew synced and ungrouped-Mini regrouping) and standalone on newnewnew via
  UPnP `play_url`, played in the Mac browser over **This device**, and verified live across
  `/api/now`, `/api/history/13`, `/api/guide`, `/api/status`, and 390x844 phone width (see S4
  above).
- **Still owed:** listening to 104.5 Dave FM unmuted by ear on the house and on a real phone,
  checking whether direct connections ever open with an audio advert, and timing its pie delay by
  ear (see T1).

### S8. Your local NPR station, wherever the device is

*Miles's idea (19 Dec 2026).* We already have WUNC, but it would be cool to include the local
NPR station based on the device's location.

- **Finding the stations is solved.** NPR runs a public station finder that answers without a
  key or an account. Tried on 19 Dec 2026 with a test point in New York: it returned seven
  stations (WNYC on FM and AM, WFUV, WBGO and others) with names, cities and stream entries.
- **Knowing where the device is.** A browser tells a page its location only on a secure (https)
  page. HTTPS is now available at home via L13 (`https://onair.local`) and will come with no CA
  step on R8. Without https, the choices are a city or zip code typed in once, or the rough
  location of the internet connection.
- **Where it earns its place.** At home the answer never changes, and it is already in the
  lineup. The value is on This device away from home, which pairs it with R8.
- **What is playing.** Many NPR stations run on the two platforms the dashboard already reads
  (WYEP, WBGO and WUNC on one, KUTX on the other), but each station has its own id there, and
  whether the finder gives it was not checked. Without it the card shows the station's name and
  whatever its stream says about itself.
- **Sound quality.** The finder lists a stream per station, which may not be the station's
  best. For WUNC it listed an MP3 stream, while the lineup uses a 128k AAC stream found by
  hand. A station found this way should say so, not pose as hand-picked.
- **It is a dynamic extra station,** whose identity changes with location, building on S4 (now
  built).
- **Decided by Miles (19 Dec 2026): one local NPR station,** not a list to choose from.
- **Size:** Medium.
- **Decide:**
  - Which one, when a place has several. The test point in New York returned seven. The
    natural pick is the main news station nearest the device, but the finder's order and what
    marks a station as the main one were not examined.
  - On This device only, or on the house as well.
  - What to show at home, where the local station is already one of the twelve.

---

## Beyond radio

### B1. Today in Grateful Dead history

Show the Grateful Dead concerts recorded on today's month and day, pulled from archive.org,
and let me pick one to start streaming on the WiiMs.

- Inspired by the Grateful Dead Time Machine (https://www.spertilo.net/), which I bought as
  a kit and built a few years ago.
- Source: the Internet Archive's Grateful Dead collection (searchable by date; many dates
  have several recordings of the same show, so the list needs a way to choose between them).
- Open questions for when this gets picked up: how to choose a default recording per show,
  how to queue a whole show (many tracks) on a WiiM rather than a single stream, and where
  it lives in the dashboard (a second tab next to the station list seems natural).
- **Size:** Large. Direct playback of a stream address is now in place from S4; what remains is a
  queue of tracks, which is a different kind of playback from a radio stream.
- **A way in:** S4 is now built, so a single-track test from the archive can show how the
  streamers behave before the queue is designed.

**Gapless playback** (added by Miles, 18 Dec 2026). When a show plays, one track should run into
the next with no gap. Dead shows are full of songs that flow straight into each other, and a
half-second of silence at every track change would spoil exactly those moments.

Three things have to line up for that:

- **The files.** The archive offers most shows both as MP3 and in lossless formats. MP3 files
  carry a sliver of padding at each end, which leaves a small gap even on a player that does
  everything right. Lossless files do not, so those are the ones to play. This also answers part
  of "how to choose a default recording": prefer one that offers lossless files.
- **The streamer.** A read-only look at the Pro on 18 Dec 2026 shows it lists the standard
  command for lining up the next track before the current one ends, and its queue service
  mentions preloading. So the plumbing exists on paper. Whether the result is truly gapless, and
  stays gapless on the Minis following in a group, is untested.
- **A fallback if it is not.** The dashboard could join the whole show into one continuous
  stream on the Mac and hand the streamers a single long track. With no track changes there is
  nothing to gap. The cost: the Mac does the decoding, and track names and skipping have to be
  worked out by the dashboard from the position in the stream. Whether the Mac's own converter
  reads the archive's lossless formats has not been checked.

- **How it gets tested:** by ear, on a well-known transition between two songs. Status readings
  cannot show a gap, so this is one test that needs you listening, unmuted.
- **Decide:** whether gapless is required from the first version, or whether a first version
  with small gaps is acceptable while the gapless route is proven.

### B2. Show intro: a one-minute spoken segment before the show

*Miles's idea, a bonus on top of B1.* When a show is started, a spoken segment of about a minute
plays first, like a host break on the Sirius Grateful Dead channel, and then the show begins.
It is a small generated "podcast" for that one night, made from what is written about it online.

It should cover three things:

- **What is special about the show:** where it sits in the tour and the band's history, what it
  is known for, anything unusual that happened.
- **The setlist:** the shape of the night and the standout songs, not a full reading of the list.
- **The world that day:** what was in the news on that date.

**How it would work, in four steps:**

1. **Gather.** For the chosen show, collect what exists: the archive.org entry (date, venue,
   track list, notes on the recording, listener reviews), setlist details, and the events of that
   exact date. Which other Dead reference sites allow automated reading has to be checked site
   by site.
2. **Write.** A language model turns that material into a script of about 150 words, which is
   roughly a minute when spoken. Claude through its API is the natural fit.
3. **Speak.** Turn the script into audio. Two routes:
   - The Mac's built-in voice. Free, private, works offline, and tested on 18 Dec 2026 to produce
     a file the dashboard could serve. But only the standard voices are installed and they sound
     like a computer, which fights the radio-host feel.
   - A voice service online. Far more natural, and it can be one consistent "host" voice. Needs
     an account and costs a little per segment.
4. **Play.** The dashboard serves the audio file, the streamers play it, then the show follows.

**Make it ahead of time.** Steps 1 to 3 take a while, too long to wait for after a tap. Each
morning the dashboard would prepare the segments for that day's shows and keep them, so pressing
play is instant. A date usually has a handful of shows across the years, not hundreds.

**The hard parts:**

- **Getting the facts right.** A language model will happily invent a guest appearance or a
  news story. The script should say only what the gathered material supports, the sources should
  be saved beside each script, and the page should let you read both. This matters most for
  "what is special", which is where the good stories and the made-up ones both live.
- **Other people's words.** Listener reviews and fan write-ups are opinions and belong to their
  authors. The segment should draw facts from them, not read them out.
- **Thin dates.** Some shows have little written about them and some dates had quiet news. The
  segment should get shorter then, not pad.
- **Playing a file from the Mac.** Whether a WiiM will play audio served by the dashboard, and
  move cleanly from it into the show, is untested. It rides on the same direct play as S4 and
  the queue from B1.

**New for this project:** it would be the first feature that needs a paid outside service. Its
secret key would live in `config.json` (which already holds the Google credentials for L4 with
`0600` permissions, is not in git, and must never be committed). Sending requests with the
standard library keeps the "nothing to install" rule.

- **Size:** Large on top of B1, but it stages well:
  1. Script only: show the written segment on the page beside the show. This proves the research
     and the writing cheaply, with no audio at all.
  2. Audio with the built-in voice, played by tapping it.
  3. A better voice.
  4. Plays by itself before the show.
- **Decide:**
  - The voice: built in, or a service, and which one. Whether the host has a name and a manner
    (late-night FM, or lively).
  - Whether it plays every time, or there is a switch and a skip.
  - One minute exactly, or "up to" a minute.
  - Whether a cost ceiling per month is wanted. It should be small either way; work out the real
    figure when this is picked up, not from memory.
  - Later, not first: the voice over the opening of the first song, the way radio does it.
    Mixing audio is a much bigger job than playing one file and then the next.

### B3. Line in to the whole house

Switch BeatBaton to its line in or optical input from the page, and have the Minis follow.

- **Why:** anything plugged into the Pro (a turntable, a TV) could play in every room.
- **Size:** Medium. Switching input is one command; whether followers carry a line-in source in
  sync, and with how much delay, has to be tried on the real streamers.
- **Decide:** is anything plugged into the Pro's inputs, or likely to be?

---

## Running it: menu bar and deploys

### R1. Update waiting indicator

The menu checks GitHub now and then and says "2 updates waiting" beside Update to latest main.

- **Why:** when this was written the menu could not tell you whether Update would do anything.
- **Mostly overtaken by R7 (19 Dec 2026).** The dashboard now looks at GitHub every 15 seconds
  (every five minutes until 21 Dec 2026) and takes what it finds, so there is normally nothing waiting. Two cases remain where
  something is: the Mac was sent back one version and is holding there, or the newest version
  failed its tests on the Mac. The status page says both, and `service.py status --json` carries
  the hold (`held`), which the menu shows as a line. The refused case is not in the menu yet.
- **Size:** Small. What is left is one more line in the menu.
- **Decide:** whether it is still wanted at all.

### ✅ R2. Go back one version

**Done on 19 Dec 2026** (v11 in `CHANGELOG.md`).

A menu item that returns to the version that was running before the last update.

- **Why:** if an update breaks the page, this fixes it in one click, without git. It was built
  together with R7, because R7 said it should exist first.
- **What was built:**
  - `python3 service.py back`, and **Go back one version** in the 📻 menu, which runs it. The
    menu item is greyed out when there is nothing to go back to.
  - Every time main moves in the main folder (an update by itself, Update to latest main, or a
    commit or merge made there), the version that was running is noted in `deploy.json`.
  - Going back moves this Mac's main to that version, restarts the dashboard, and holds: the
    dashboard will not update itself onto the version it went back from. It moves on when
    GitHub's main has something newer, or with Update to latest main. A hold also ends when
    main is moved onto or past that version in the main folder by hand.
  - Go back, Update to latest main and the dashboard's own updating take turns through a lock
    file, so a click while a newer version is being tested is not undone a moment later.
  - It refuses, and changes nothing, when the main folder has uncommitted changes, is not on
    main, or has commits GitHub does not have.
  - The status page, the menu and `service.py status` all say when the Mac is being held back.
- **Decided by Miles:** build it alongside R7 (18 Dec 2026). The idea's own question, whether
  going back should leave GitHub alone, was settled the way the idea proposed: it only changes
  what this Mac runs.
- **Where it differs from the idea:** it is one step. After going back there is nothing further
  back until main moves again. "Go back to v6" by tag was not built.
- **Mind:** a version from before v11 has no updater and no `back`. After going back that far
  the Mac stays put until Update to latest main is clicked.
- **Run on the real Mac (19 Dec 2026):** `python3 service.py back`, which is what the menu
  item runs. The main folder was one update back and the dashboard restarted on it within 2
  seconds, on both ports, with the music untouched. The status page said "holding one version
  back", the menu said "one version back" and "Not taking ... again until there is something
  newer" with Go back greyed out, and the dashboard's next look at GitHub left the newer
  version alone. `python3 service.py update` then lifted the hold and returned to the latest.
- **It goes back one update, not one version number.** After two pull requests with no change
  log entry it offered "v12" from "v12": the same code with older docs.
- **A hold lifting by itself, seen on 20 Dec 2026.** `service.py back` at 15:47 took the Mac
  from 3b85287 to 16432bd and held it there. GitHub's main had moved two minutes earlier. At
  its first look, 15:48, the dashboard logged "updated from v14 (16432bd) to v15 (6ab112c)" and
  restarted onto it; the hold was gone from `service.py status` and the status data.
- **Still owed:** the menu item clicked with a mouse (see T1).

### R3. Play and stop from the menu bar

What is playing, in the dropdown, with Stop and a list of the twelve stations to start.

- **Why:** control from the Mac without opening the page.
- **Size:** Small to medium.
- **Decide:** whether the menu bar should stay a service control only. Mixing "restart the
  server" and "play KEXP" in one dropdown may make it worse at both; a second icon is an option.

### R4. Keyboard shortcuts

Hammerspoon hotkeys or Raycast commands: stop, next station, a favourite station.

- **Size:** Small. Each key is a few lines in the Hammerspoon module, calling the dashboard's
  existing Play and Stop.
- **Decide:** which actions deserve a key.

### R5. Tell me when something breaks

A Mac notification when the dashboard stops serving, a restart fails, or a feed breaks (S3).

- **Why:** the icon only helps if you look at it.
- **Size:** Small.
- **Decide:** what is worth interrupting you for. A streamer going off is normal and should
  never notify.

### ✅ R6. A status page for the phone

**Done on 19 Dec 2026** (v11 in `CHANGELOG.md`).

A plain page at `/status`: version, running since, each feed's health, each streamer.

- **Why:** the menu bar answers "is it working" only at the Mac. This answers it from the couch.
- **What was built:**
  - http://onair.local/status, reached from a small **Status** link beside "Updated" on the main
    page. It refreshes every 30 seconds. It changed nothing until v20, which gave it one
    button: Bring up to date, for a streamer whose presets are behind (H1).
  - **Version:** the change log version and commit that are running and since when, when GitHub
    was last looked at and what was found (R7), and a line when the Mac is held back one version
    or a newer version was refused (R2).
  - **Station feeds:** a dot per station (answering, failing but still showing its last answer,
    failing, not asked yet), what it last said and how long ago. Tap a station for where its
    information comes from, the error and since when if it is failing, and what is worth knowing
    about it from its traits (C1): read from a web page, no song lengths, how far the sound runs
    behind, whether a connection can open with an advert.
  - **Streamers:** on or off, who leads, what the leader is playing, volume and mute. Since v20
    also its firmware, and whether its presets are behind the lineup (H1, H2).
  - **YouTube Music:** connected or not, how many songs are saved and how many are still
    waiting to reach the playlist. No keys or tokens are shown.
  - `/api/status` carries the same as data.
- **Where it differs from the idea:** it also covers YouTube Music and updates, which did not
  exist when the idea was written. A feed that answers but has named nothing for half an hour
  gets its own warning, which is how a scraped page that has changed shows up.
- **Still owed:** opening it on the phone itself (see T1). It was checked in a browser at phone
  width.

### ✅ R7. Update by itself

**Done on 19 Dec 2026** (v11 in `CHANGELOG.md`).

The Mac pulls and restarts whenever main changes on GitHub, with no click.

- **Why:** merging from anywhere deploys. It is also what makes "everything goes through a pull
  request" comfortable: nobody has to be at the Mac to finish the job.
- **What was built:**
  - The dashboard that the menu bar item hosts looks at GitHub's main every 15 seconds (one
    minute after it started and every five minutes after that, until 21 Dec 2026).
  - When there is something newer it first runs that code's offline tests in a separate copy,
    with the same Python that runs the dashboard. Only if they pass does it move the main folder
    forward and exit, and its host starts the new code as with any restart.
  - A version whose tests fail is left alone and not tried again. The status page names it and
    says why. The next version that reaches GitHub is tried afresh.
  - It waits for a station switch to finish before restarting.
  - Asked to exit while it is testing a newer version, it ends that test run and clears the
    copy first, and does not hold the interruption against the version.
  - It does nothing while the main folder has uncommitted changes or is not on main, and the
    status page says so.
  - A copy started by hand, from a worktree or as a trial never updates anything.
    `"auto_update": false` in `config.json` switches it off.
  - **Update to latest main** in the menu stays the plain override: it runs no tests, and it
    lifts a hold or a refusal.
- **Decided by Miles:** build R2 alongside it, and test new code before taking it (18 Dec 2026).
- **Decided while building, say if any should change:** the looking is done by the dashboard
  itself and not by the menu; Update to latest main is not gated. It first looked every five
  minutes; Miles changed that on 21 Dec 2026 (below).
- **Where it differs from the idea:** it was not built on top of R1, which does not exist. The
  test gate was not in the idea.
- **Mind:** a restart never touches what the house is playing, and a phone playing on This
  device keeps playing. The page blinks for a couple of seconds. A Google sign-in that is half
  way through at `/youtube/setup` would have to be started again.
- **Seen on the real Mac (19 Dec 2026):** v12 was merged on GitHub and nothing was clicked. The
  dashboard tested it, moved onto it and restarted, and v12 was answering five and a half
  minutes after the merge. The log has the line ("updated from v11 to v12"); the status page of
  the new copy shows the new version and when it started, not that line.
- **A refusal, seen on the real Mac (21 Dec 2026).** A version was merged with one test that
  failed only in the Mac's test copy, on purpose, with Miles's go-ahead. Within a minute and a
  half the dashboard had tested it, refused it and carried on running v20 without restarting.
  The status page said so in two amber lines: "the newest version failed its tests here" and
  "It did not take v20 (661a09a): its tests failed on this Mac (FAILED (failures=1,
  skipped=3))". `python3 service.py status` said the same. Later looks repeated the line
  without testing it again, and no test copy was left behind.
- **Found on the way.** A merge with no change log entry carries the same version name as the
  one before it, so the page read "It did not take v20" on a Mac that was running v20; the
  commit in brackets is what tells them apart. And the reason kept is the last line of the
  test run, which counts the failures but does not name the test.
- **The refusal clearing by itself (21 Dec 2026).** The version that removed the failing test
  was merged at 09:12. At 09:16 the dashboard tested it, moved onto it and restarted, and the
  status page and `python3 service.py status` no longer mentioned a refusal. Nothing was
  clicked.
- **Made quicker (21 Dec 2026).** Miles: the wait after a merge "is far too long. It should be
  much snappier". Measured that day, a merge took 3 min 53 s and 5 min 5 s to be running. He
  chose all four of the changes offered:
  - *A look every 15 seconds*, and a cheap one: it asks GitHub where main is and fetches
    nothing until the answer is news. After a look that hit a problem the next is a minute
    later. `python3 service.py wait` asks the dashboard to look at once and reports each step
    until the Mac runs GitHub's main, so nobody polls.
  - *The test gate runs the test files side by side* (`runtests.py`): about 11 seconds where
    it took 38. The same tests, and a version that fails them is refused as before. The reason
    kept for a refusal now names the test file.
  - *A quicker restart.* The old copy leaves without waiting for reads in flight (it took up
    to 10 seconds; it still waits for a preset write or a station switch that is half way) and the new one serves before it has heard from the streamers (it took 4 to
    8 seconds with a Mini off). The page is unanswered for about two seconds.
  - *One restart per merge.* A merge moves GitHub's main twice, because Auto Release adds its
    `Release vN` commit a few seconds later. A main that still carries a `changelog.d/`
    fragment is left alone for up to a minute so both are taken together, with one test run.
  What was not weakened: the refusal of a version whose tests fail, the deploy lock, the
  secret scan, and the tests passing offline in a bare copy.
- **On the deployed dashboard (21 Dec 2026, v24).** The looks were 15.6 seconds apart. Asked
  to look at once, it did within half a second. A restart left the page unanswered for 2.0
  seconds, one of them Hammerspoon's own pause, and the first answer after it already had the
  streamers' real state. Auto Release's commit was on main 8 seconds after the merge, where it
  took 21. Found there and changed since: the web and HTTPS ports took about half a second to
  close.
- **Still owed:** a merge timed from GitHub to running with the quicker code. v24 itself was
  taken by the old code, 4 min 3 s after the merge (see T1 and `docs/HANDOFF.md`).

### R8. A hosted version, for listening anywhere

*Miles's idea (19 Dec 2026).* Make this a hosted site, specifically for the play on this device
feature, so that it does not have to be on my Wi-Fi and I do not need the Mac on. This will
obviously be a bigger project with many tech choices. We will want to let users log in to their
own Google accounts. The WiiM integration would then need to be separated; perhaps that is just
based on scanning what is available on the Wi-Fi.

**What carries over as it is:**

- **Playing on the device.** The browser connects straight to each station, so the server
  carries no audio and nothing is re-encoded. Sound quality is the same as today.
- **The page.** It is one file and needs little change.

**What still needs a server** (checked 19 Dec 2026):

- **What is playing.** Of seven feeds tried, only three let a page on another site read them
  (KEXP, the NPR platform, KCRW). WWOZ, WQXR, WFUV and The Current do not. So a hosted page
  cannot ask the stations itself; a server has to ask for it, as the Mac does now. This cannot
  be a page with nothing behind it.
- **The song log, the last 10, the pies and the badges.** Something has to ask every station
  once a minute, round the clock. One server doing that serves every listener the same answer.
- **Song lengths and YouTube searches.**

**What changes character:**

- **Sign-in.** Today one Google sign-in lives on the Mac and everyone at home saves into one
  playlist. Hosted, each person signs in and saves to their own YouTube Music, so the server
  holds each person's Google permission and has to keep it safe. Google also reviews apps that
  ask to manage YouTube playlists: until an app is reviewed it shows a warning screen and is
  limited to a small number of named users. That is fine for family and friends and a real job
  for anything wider. (From Google's rules as generally known; check when this is picked up.)
- **The saved list and settings** become per person instead of per house.
- **The project's rules.** Standard library only, no build step and one Mac have kept this
  simple. A hosted service adds a host, a domain, https, accounts, a database, a small monthly
  cost, and a duty of care for other people's data. Python with only its standard library does
  run on a small rented server, so the rules could survive; hosts that run code only on demand
  would push towards a rewrite.
- **It brings public https,** which pairs with the PWA service worker, native share sheet, and
  `--trust-proxy` support built in L13 (with no local CA step on phones) and unlocks device
  location for S8.

**The WiiM side cannot come along as it is.** A page served from the internet is not allowed
by browsers to scan a home network or to talk to the streamers. So scanning the Wi-Fi cannot
happen from the hosted page itself. Three ways to split:

1. **Two front doors.** The hosted site is for listening on a device. The house keeps the
   dashboard on the Mac at http://onair.local, as now. Simplest, and nothing at home is exposed.
2. **A helper at home.** The Mac, or a small always-on box, keeps a connection open to the
   hosted site and carries out house commands for it. That gives house control from anywhere,
   which is real remote control of the house and needs real security.
3. **No house control in the hosted version at all.**

**Decided by Miles (19 Dec 2026):**

- **It is for family and friends.** A handful of named people, each signing in with their own
  Google account. Not a public site. That keeps it inside Google's limits for an app that has
  not been reviewed, and makes the stations' terms a small question.
- **The house side is left open for now.** All three ways above stay on the table.

**Stages:**

1. **Split the code** into listening (stations, feeds, the log, the page, device play) and
   house (streamers, grouping, presets, the menu bar). Worth having even if nothing is ever
   hosted, and it is also what H4 needs.
2. **Host the listening half,** with no sign-in: stations, what is playing, the last 10, play
   on this device. Reached by a private address or one shared password.
3. **Sign in with Google,** with Save and Share per person.
4. **The house link** (the helper at home), if it is wanted.

- **Size:** Very large as a whole. Stage 1 is medium and stands alone.
- **Decide:**
  - Whether controlling the house from away is wanted at all (left open on 19 Dec 2026).
  - Whether the Mac's dashboard stays the main one, with the hosted site as a second door, or
    the hosted site becomes the product and the Mac shrinks to the house helper.
  - Where to host and what monthly cost is acceptable.
  - Whether the standard-library and no-build rules still hold for the hosted half.
  - How family and friends are let in: an invitation list, or anyone with the address who
    signs in.

---

## Hardware awareness

### ✅ H1. Presets catch up when a room comes on

**Done on 20 Dec 2026** (v20 in `CHANGELOG.md`).

When a Mini that was off during a lineup change is switched on, bring its presets up to date.

- **Why:** the Minis are often off, so they miss `apply all`. Until now `check all` had to be
  run by hand to notice.
- **Decided by Miles (20 Dec 2026): tell me, and one tap fixes.** The dashboard never writes
  presets by itself. Fixing a streamer the moment it comes on was the other choice, and was
  not taken.
- **What was built:**
  - The dashboard reads a streamer's preset table when it comes on, within 30 seconds. It reads
    it again every 30 seconds while it is behind, and every five minutes otherwise, because
    presets can be changed from a terminal or the WiiM app while a streamer is on. A read is
    two small requests and changes nothing.
  - A streamer that is behind is named in three places: its row on the status page, with a
    line for each preset that differs; its pill on the main page, which turns amber, reads
    "presets behind" and leads to the status page; and the log.
  - **Bring up to date** on the status page, on a second tap. It saves the streamer's presets
    as they are into `backups/`, writes the lineup, reads it back, and says how many were put
    right and the name of the backup. It refuses, and says why, while the house is switching
    station, while another write is running, when the streamer is off, and when its firmware
    has changed in a way that is not understood (H2).
  - The code is `upkeep.py`. The backing up, writing and reading back is the same code that
    `python3 wiim_presets.py apply` runs.
- **Where it differs from the idea:** it is not automatic, by Miles's choice. It also notices a
  streamer whose presets were changed while it was on, and one that was already on when the
  dashboard started.
- **The status page is no longer read-only.** This button is the one thing on it that changes
  anything, and a test counts it so that a second does not slip in.
- **On the real house (20 Dec 2026):** newnewnew was put nine presets behind by restoring its
  backup from before the 18 Dec lineup change. A trial copy of the dashboard named the same
  nine as `check`. Two taps on the status page at phone width, while newnewnew was following
  the house (playing, muted): nine presets put right, the old table saved, `check all` clean.
  For the 45 seconds around the write the group did not change and the stream position never
  stood still.
- **Found on the way:** the first version read a streamer that stays on once an hour, and so
  did not see the restore. That became five minutes.
- **On the deployed dashboard (20 Dec 2026, v20):** both streamers that were on showed 0 of 12
  behind and their firmware on the status page; the button's address turned away another
  site, a streamer that is off and an unknown address, and wrote nothing for one that was
  already up to date (no backup was made). Nothing was behind, so the button and the amber
  pill themselves were not seen there, only on the trial copy.
- **Still owed** (see T1): the button tapped on a phone; a streamer that comes on behind by its
  outlet (the restart command that was to stand in for the outlet is not one the Mini accepts);
  and whether a write can be heard.

### ✅ H2. Firmware change warning

**Done on 20 Dec 2026** (v20 in `CHANGELOG.md`).

Remember each streamer's firmware version and warn when it changes.

- **Why:** presets are written through an undocumented call. After a firmware update the table
  should be read and compared before anything is written again.
- **What was built:**
  - Each streamer's firmware is remembered in `config.json`. The status page shows it and
    `python3 wiim_presets.py find` lists it. On 20 Dec 2026 BeatBaton had 4.8.833748 and
    newnewnew 4.6.833047; old funk was off.
  - When one changes, the dashboard (or `check`) reads that streamer's preset table and compares
    it with what the code writes. A lineup preset that is in place has to be stored exactly as
    the code writes it, and any other direct stream preset has to have the same fields. That
    is the comparison CLAUDE.md used to ask a person to make by hand.
  - If it still matches, the new firmware is remembered with what it was and the day. The log
    says so and the status page points it out in amber for a week. Nothing else happens.
  - If it does not match, the status page says so in red, the streamer's pill on the main page
    reads "firmware changed", and nothing is written to that streamer: `apply` skips it and
    Bring up to date refuses. That lasts through restarts, until someone has read its table and
    run `python3 wiim_presets.py accept <name>`.
- **Where it differs from the idea:** it does more than warn. The comparison happens by itself,
  so an update that changes nothing about presets costs no attention, and one that does stops
  the writing.
- **What made an exact comparison possible:** read on 20 Dec 2026, both streamers that were on
  held all twelve lineup presets byte for byte as the code writes them, apart from line endings
  and the time stamp. So did the table restored from the 18 Dec backup.
- **Tried:** a real firmware update cannot be produced on demand. A trial copy was given a
  config that remembered an older version for newnewnew: it logged the change, remembered the
  new version, and showed the amber line. A table that no longer matches is covered by offline
  tests only; its red line was looked at with made-up data at phone width.
- **Still owed** (see T1): a real firmware update being noticed.

### H3. Switch a room on from the page

If the Wi-Fi outlets can be controlled over the network, a room could be powered on from the
page and would join the group by itself a few seconds later.

- **Size:** Unknown until the outlets' make is known.
- **Decide:** which outlets they are, and whether you want the page to control power at all.

### H4. Play to other speakers, starting with Chromecast

*Miles's idea (19 Dec 2026).* Expand the device control beyond my local WiiM devices. Being
able to send through Google Chromecast would be a good start.

- **What is on the network.** A read-only listen on 19 Dec 2026 heard two Chromecast receivers
  announcing themselves: a Google Nest Mini, and the WiiM Pro itself. BeatBaton is a Chromecast
  receiver as well as the leader of the WiiM group. Five AirPlay receivers answered too,
  BeatBaton among them.
- **It suits radio and the sound quality rule.** With Chromecast the sender hands the speaker a
  stream address and the speaker fetches the stream itself. Nothing passes through the Mac and
  nothing is re-encoded. How good the speaker is, is another matter.

**Two ways to send:**

- **From the page.** Google's Cast button, added to the page. It works only in Chrome and on
  Android, it loads Google's code from the internet (the page is one self-contained file
  today), and it probably needs https (now available via L13); that last point was not checked.
- **From the Mac.** The dashboard talks to the speaker, so any phone can press Play, an iPhone
  included, the same way the WiiMs are driven now. The Chromecast protocol is not in Python's
  standard library and the usual library for it is an install, so it would be written by hand:
  finding speakers (the project already uses the Mac's tool for that), an encrypted connection,
  and Google's message format. Not tried.

**Keeping time is the catch.** A Chromecast speaker cannot join the WiiM group, so the two
kinds of speaker would not play in step. Either it is either/or, as with This device, or rooms
are allowed to be out of step with each other. One thing worth a test: since BeatBaton is
itself a Chromecast receiver, a speaker group made in the Google Home app containing BeatBaton
and the Nest Mini might keep both kinds in step, with the Minis following BeatBaton as they do
now. Untested, and it would need you listening.

**What it needs underneath.** The code assumes one house, and that the house is the WiiM
group. This needs a list of outputs, each of some kind (the WiiM group, a Chromecast speaker,
this device), each able to play, stop and report. That is the same split as stage 1 of R8, and
it is where L5 (choose which rooms play) would live.

**After Chromecast.** AirPlay is the obvious next one and is harder under this project's rules:
with AirPlay the sender carries the audio, so the Mac would have to fetch each stream and pass
it on, and probably re-encode it.

**Decided by Miles (19 Dec 2026): separate is fine.** A Chromecast speaker is another place to
play, either/or with the house, like This device. It does not have to play in step with the
WiiMs, so the Google Home group test above is a curiosity and not a requirement.

- **Size:** Large. The outputs list is medium; the protocol by hand is the uncertain part.
- **Decide:**
  - Which speakers you want to reach. If it is the Nest Mini, this is about convenience and
    not sound quality.
  - From the page or from the Mac.

---

## Under the hood

### ✅ C1. Station traits: one data model for how stations differ

**Done on 19 Dec 2026** (v11 in `CHANGELOG.md`).

*Miles's idea.* The stations differ in a lot of small ways, and each difference usually applies
to only a few of the twelve. Give the code one consistent way to record those differences, so a
rule is written once against the difference and not once per station.

**What was built.**

- `traits.py` holds the one list of traits. Each has a name, a plain meaning, the answers it can
  take, a default, whether it is stated by hand or observed, and what reads it.
- Each station in `stations.py` states only where it differs. `Station.trait("delay")` gives its
  answer: its own, else its bundle's, else the default. A misspelt trait is an error, in the
  code and in a test.
- Observed answers carry the day they were seen and what they rest on ("seen on 2 of 3 looks",
  "12 songs, 64 to 74 s"). "Unknown" is its own answer: KCRW and WWOZ have an unknown delay,
  which is not the same as none.
- One bundle, because only one is real: the three stations on NPR's Cadence platform.
- `python3 traits.py` prints the grid, stations down the side and traits across, then what each
  column means, what reads it, and what every observation rests on.
- The rules that used to look at a station's own fields now ask about traits: the delay that
  shifts a pie, the time zone of a feed's clock (WXPN's was written into its parser), and the
  order of title and artist in stream text (WNCU's rode in another field). The status page (R6)
  reads traits to say what is worth knowing about each feed.
- Nothing you can see on the main page changed, and the existing tests are what show it.

**Decided by Miles.** Build it now as its own piece of work (18 Dec 2026). Record the advert
trait and change nothing on the main page for it (19 Dec 2026).

**Decided while building, say if any should change.** Observed traits are typed into
`stations.py` with their date, since there is no survey yet to write them (that is S6). Nothing
expires an observation; the grid shows its date so an old one can be seen.

**Where it differs from the idea.**

- A station still has one information source (`feed`). The sketch below shows a list of them;
  that waits for a feature that needs a second source.
- Three traits were recorded that no rule read yet (what the stream text carries, whether the
  stream marks its breaks, whether the feed says what is next), because the table below was to
  be recorded whole. The grid says "read by nothing yet" beside the first two, so they are easy
  to find and to drop if L9 and S6 never use them. The third was dropped on 20 Dec 2026: the
  programme guide (L8) knows what is next for every station, and its `guide` trait took its
  place.
- The time zone trait, `feed_zone`, widened with L8 from "the zone of a feed's clock" to "the
  station's own time zone", because schedules give local clock times too.
- Two extra traits came out of the code: the time zone of a feed's clock, and the platform a
  feed runs on.

**Still owed.** The delay on KCRW and WWOZ (see T1). Whether WBGO's "return to program" text is
a break signal or a stuck value. What WUNC's stream text carries, which nobody noted. Whether
the WiiMs get the opening advert when a preset starts.

**The idea as written on 18 Dec 2026** follows, since it is the reasoning behind the model.

**The shape of the problem.** There are no tidy families. Three looks at the streams on
18 Dec 2026, plus the code, give this:

| Trait | Stations it applies to |
|---|---|
| Can open with an advert | KEXP, WXPN, WFUV, WUNC |
| Marks its own breaks in the stream | KUTX, and possibly WBGO |
| Stream text names the song | KUTX, KEXP, The Current, WFUV, WYEP, WNCU, WQXR |
| Stream text puts the title before the artist | KUTX, The Current, WNCU |
| Stream text is empty | KCRW, WWOZ |
| Publishes each song's length | KUTX, The Current, WYEP, WBGO, WWOZ, WQXR |
| Publishes a start time but no length | KEXP, KCRW, WXPN, WFUV |
| Says what is on next | WUNC |
| Has a measured delay between feed and sound (already in `stations.py`) | KUTX, KEXP, The Current, WXPN, WFUV, WYEP, WBGO, WQXR |
| Information read from a web page that may change | The Current, WFUV |
| Shares an information platform with others | WYEP, WBGO, WUNC |

Almost every row is a different handful of stations. A family tree of station classes cannot
express that: WUNC would have to be a "platform station", an "advert station" and a "says what is
next station" all at once.

**The model that fits: traits, not families.**

- **One list of traits.** Each has a name, a plain meaning, the values it can take and a
  default. The list lives in one place, and a misspelt trait is caught by a test.
- **A station states only where it differs.** Most stations say nothing about most traits and
  get the default. That is what keeps "a few of the twelve" cheap.
- **"Unknown" is a real answer,** separate from "no". A station nobody has checked must not be
  treated as free of adverts.
- **Some answers are "sometimes".** See the advert finding below.
- **Rules ask about traits, never about station names:** "does this station open with an
  advert?", not "is this WXPN?".
- **Shared bundles only where they are real.** Where several stations truly share a set of
  traits (the three on one NPR platform), a named bundle supplies them and a station can still
  override one. No bundle for a group of one.
- **Stated or observed.** Some traits are facts written by hand: which information source, the
  order of title and artist. Others can only be learned by watching: opens with an advert, marks
  its breaks. Observed ones carry the date and how often they were seen, and are refreshed by
  the S6 survey instead of being typed in.

A sketch of how a station might then read:

    Station("WXPN 88.5", stream="https://...", info=["xpn_playlist", "stream_text"],
            traits={"opens_with_advert": "sometimes"})

**The trait Miles raised: does the stream start with an advert?** Checked the same day, and it
shows why yes and no are not enough:

- On a fresh connection KEXP, WXPN, WFUV and WUNC each opened with a flagged advert, of 15, 16,
  7 and 35 seconds.
- On a second connection 35 seconds later, none of them did.
- The first probe, earlier in the day, had caught it on WXPN and WUNC only.

So the honest value is "sometimes". A guess, not yet tested: the advert is limited to once per
listener over some period. Also not checked: whether the WiiMs get these adverts when a preset
starts. They connect in the same way, so probably.

It matters in three places. Auto switch (L9) should not hop away from a break and land in an
advert. Play on this device (L11) can say what to expect. The analyzer (S6) should connect and
stay.

**One look is not enough to fill in a trait.** The first probe found four stations naming the
song in their stream. Three looks found seven, because the others were in a break or an advert
the first time. WBGO has shown the same "return to program" text on all three looks, so that may
be a stuck value and not a break signal. This is the case for observed traits with a count
behind them.

**Why it is worth doing:**

- A new station is a few lines: its addresses, and the traits where it differs. That is what
  makes S4 (more than twelve stations) cheap.
- The ideas above each add facts per station (S6, L8, L9, L11). With traits they have one home.
  Without, they become "if this is WXPN" scattered through the code.
- One command can print the whole grid, stations down the side and traits across, so the
  buckets and the gaps are visible at a glance. The table above would be that printout.

**Why to be careful:**

- Today's pattern works: a pure parsing function per source, each with its own tests. That
  stays. This is a better way to describe the stations around it.
- A trait earns its place when a rule needs it, not because it can be measured. A long list
  that nothing reads from is clutter.
- It changes nothing you can see on the page, and done alone it risks guessing the wrong
  traits. Done as the opening step of S4 or S6, the feature shows which ones are real.

- **Size:** Medium. No new behaviour; the existing tests are what prove nothing changed.
- **Decided, as above:** it was built as its own piece of work, and observed traits are typed
  into `stations.py`. A file that a survey writes and the code reads would keep itself current;
  that belongs to S6. How long an observation is trusted before it is checked again is still
  open, and nothing expires one today.

---

## Testing still owed

### T1. Finish the untested list

Things that work in tests or by reasoning but have not been seen on the real house.

**Worked through on 20 Dec 2026.** Miles gave the go-ahead for muted playback tests and preset
writes, and chose to leave the items that need his phone, his ears or his hands owed. What was
seen is in `docs/HANDOFF.md` under 20 Dec. No longer owed:

- The longer hold of v13 on the deployed dashboard (see L12).
- Play while a Mini is off: old funk was off throughout, Play answered in 2.9 seconds with no
  warning, and old funk was shown as off.
- `restore` from a backup: two backups were restored onto newnewnew and read back as expected.
- The last 10 songs across midnight (see L3).
- L11 in a Mac browser, muted (see L11).
- A hold lifting by itself when GitHub's main has something newer (see R2).
- An update that fails its tests on the real Mac, and the refusal clearing by itself when a
  good version followed, both seen on 21 Dec 2026 (see R7).
- v20 itself on the deployed dashboard (see H1).

**Still owed:**

- Play and Stop tapped on a phone.
- The programme guide (L8) on the phone itself: scrolling it with a finger, whether the names
  stay pinned in Chrome on Android, and tapping a show. It was checked in a browser at phone,
  tablet and laptop widths on a trial copy.
- The schedule readers over a week (L8). All twelve were read live on 20 Dec 2026, a Sunday,
  and on 21 Dec, a Monday, on the deployed dashboard at half past nine in the morning. Nobody
  has yet seen the other weekdays, a daylight-saving change, or what WFUV's and The Current's
  rows look like first thing in the morning.
- L12 with fingers on two real phones, and the hold of v13 seen on a phone.
- L11 on the Android phone: playback, lock-screen controls and how the pie timing feels. Nobody
  has listened to it on any device.
- L4 one-time Google OAuth sign-in via `/youtube/setup` (or `python3 youtube.py setup`),
  confirming the private "On Air" playlist appears in the YouTube Music app, and Share
  clipboard copy on the Android phone.
- "Add to Home screen" and L13 HTTPS on the real Android phone: downloading and trusting
  `onair-local-ca.crt` from `/https`, installing `https://onair.local` as a full-screen app in
  Chrome, and confirming the native Share sheet opens when tapping Share.
- The logo art in the WiiM app, nine presets of which changed on 18 Dec 2026. Several images have
  transparent backgrounds and nobody has seen how the app draws those.
- WUNC by ear on its AAC stream. It was started muted and read back as playing; nobody listened.
- The pies on KCRW, WWOZ and 104.5 Dave FM. Their streams carry no song titles, so their delay
  could not be measured the way the other eight were; they would have to be timed by ear. Until
  then their pies probably fill about a minute early.
- S4 and S7 unmuted and on a real phone: direct UPnP playback of 104.5 Dave FM (64k AAC),
  switching between presets and extra stations, Stop preemption, ungrouped Mini regrouping,
  standalone `play_url` on the WiiM Mini (`newnewnew`), and **This device** playback in a Mac
  browser all passed on the deployed `v23` dashboard on 21 Dec 2026 (streamers muted, judged by
  status); nobody has listened unmuted, tapped Play on a real phone, or checked whether direct
  connections to Dave FM ever open with an audio advert.
- Old days dropping out of the song log after a month. The log began on 18 Dec 2026, so the
  first day that can drop out does so on 18 Jan 2027.
- The quicker rollout of 21 Dec 2026 (see R7): how long a merge takes to be running now, and
  the wait for Auto Release's commit on the real GitHub. The 15-second looks, being asked to
  look, `python3 service.py wait` and the two-second restart were seen on the deployed
  dashboard that day.
- Play with BeatBaton as the one that is off.
- Auto-join acting on a Mini that starts up outside the group. Tried on 20 Dec 2026: the Mini
  was released from the group and sent the LinkPlay restart command, which it does not accept
  ("unknown command"), so this needs the outlet. Seen instead, with the house playing: a Mini
  that is ungrouped and left on is left alone, as intended.
- A Mini that comes on behind the lineup by its outlet, noticed by the dashboard (H1). It was
  seen for one that was already on.
- Bring up to date tapped on a phone, and whether a preset write to a streamer that is playing
  can be heard (H1). By status nothing was disturbed.
- A real firmware update being noticed (H2). Only a made-up one has been.
- The menu bar item clicked with a mouse: the pop-up messages, Open On Air, Show log, and Go back
  one version (R2). What Go back runs, `service.py back`, worked on the real Mac on 19 Dec
  2026; the menu item itself has not been clicked.
- The status page (R6) opened on the phone. It was checked on the deployed dashboard in a
  browser at phone width.
- Logging out and in again: the dashboard should come back with Hammerspoon.

Some of these start or regroup playback, so they need a time when nobody is listening.

---

## Considered and parked

Not planned. Listed so the reasoning is not lost.

- **Reaching the page away from home.** The dashboard has no login and assumes home Wi-Fi.
  Opening it up would need real access control first. Miles has since raised a hosted version
  for listening on a device, which is a different thing from opening up the Mac: see R8.
- **Moving off the Mac to a small always-on box.** It would remove the Hammerspoon and macOS
  permission arrangement, but adds a machine to look after. Worth it only if the Mac stops being
  always on.
- **A launchd service instead of Hammerspoon.** Tried on 18 Dec 2026. macOS counts it as
  "Python" and blocks it from the streamers unless all of Python is allowed.
