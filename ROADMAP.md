# Roadmap

Ideas and add-ons to consider. Nothing in the lists of ideas is built, and nothing gets built
until Miles picks it. Each idea says what it is, why it might be worth having, roughly how big it
is, and what would need deciding first, so it can be tuned before any work starts.

**Finished ideas stay here, marked ✅.** When an idea is built it keeps its row in the table
("All ideas at a glance") and its section further down, and both are marked done with the date.
The section then says what was built and how it differs from the idea. Other ideas that leaned on
it are corrected in the same push as the code.

This file is not the change log. What changed and when is in `CHANGELOG.md` and on the
repository's Releases page on GitHub.

One rule sits over all of it: sound quality comes first, since this plays over the hi-fi (see
README). Where an idea offers a choice, the better sounding option is the default.

Sizes are about scope, not time:

- **Small**: one focused change, mostly in one file.
- **Medium**: touches several files, or needs a careful test on the real streamers.
- **Large**: a new area of the project.

## Where things stand (18 Dec 2026)

What exists today, in brief. For how it got here, see `CHANGELOG.md`.

- Twelve station presets on all three streamers, written from `stations.py`. Every stream is
  128k or better, and every preset has square logo art.
- The On Air page at http://onair.local: what every station is playing, a small pie showing how
  far through each song is, each station's last 10 songs (tap its card), Play on the whole
  house, Stop, and which streamers are on.
- Pies that follow the sound, not the website. The sound reaches the house 40 to 75 seconds after
  a station's website says a song started. Eight stations were timed on 18 Dec 2026 and each
  carries its own `delay` in `stations.py`, which shifts its pie and the times in its last 10.
  KCRW and WWOZ could not be timed that way (see T1), and WNCU and WUNC give no start times.
- A song log. Every station is asked once a minute round the clock, and what it played is kept
  for one month in `history/`, one file per day.
- A home screen icon and name for the phone. On Android it opens in a Chrome tab; full screen
  is L13.
- The 📻 menu bar item: is it serving, Restart, Update to latest main.
- Pushing to main restarts the dashboard by itself.

## Miles's five (added 18 Dec 2026)

Five ideas Miles put forward himself. Everything that came from Miles is marked "yes" in the
table below, including the Grateful Dead idea (B1) that started this file and its bonus (B2).

| Idea | Entry |
|---|---|
| See the last 10 songs played | L3, ✅ done 18 Dec 2026 |
| Auto switch when a station goes to a break, to a song that has just started | L9 |
| More than twelve stations: not presets, but still playable | S4 |
| Track what gets played most, and perhaps sort the stations by it | L10 |
| A TV guide of DJs and programmes across the stations | L8 |

They lean on each other, which suggests an order:

1. **L3, the last 10 songs. ✅ Done on 18 Dec 2026.** With it came a log of what every station
   plays, kept for one month. That log is the foundation for the next two.
2. **L10, listening stats.** The same log, plus a note of which station the house was on.
3. **S4, more than twelve stations.** Independent of the log. It needs one new ability, playing
   a stream address directly, and then stats and history cover the extra stations for free.
4. **L8, the programme guide.** Independent, and it can be built in stages.
5. **L9, auto switch.** Last, because it needs the log to make its choices and a week or two of
   watching before it should be trusted to change what the house is playing.

**L11, play on this device** (added later the same day) stands alone and is small. It is also
the easiest place to try things out, because a browser will play any stream address without a
streamer being involved.

**L4, save and share a song, and L12, buttons that hold** (added later the same day). L12 is
small and stands alone. L4 needs a free Google key before either button does anything useful,
and can build on the last 10 songs, because the song you want is often the one that just ended.

**C1, station traits** (added later the same day) changes nothing you can see, but it is the
groundwork that keeps S4, S6, L8 and L9 from turning into a pile of per-station special cases.
It is best done as the first step of whichever of those is built first.

**S6, the stream analyzer** (added later the same day) sits underneath several of these. Its
first two stages are cheap and would make the song log more accurate and L9 far more realistic, so they
belong between steps 1 and 5, not after them.

The Grateful Dead pair is its own track: S4, then B1, then B2 on top.

## Small extras worth slipping in

None of these were asked for. They are cheap and remove a daily annoyance each:

- **Volume per room on the page** (L1). The one thing that still sends you to the WiiM app.
- **Feed health in the menu bar** (S3). Two feeds are scraped and will break one day; this is
  how you find out the same day instead of weeks later.
- **Update waiting indicator** (R1). Tells you when the Update menu item has something to do.

## All ideas at a glance

An empty Status means an idea that has not been started. ✅ means built and running; its section
below says what was built.

| # | Idea | Area | Size | Miles's | Status |
|---|---|---|---|---|---|
| L1 | Volume and mute per room | Listening | Small | | |
| L2 | Add to Home Screen as an app | Listening | Small | | ✅ Done 18 Dec 2026 |
| L3 | The last 10 songs played | Listening | Small to medium | yes | ✅ Done 18 Dec 2026 |
| L4 | Save a song to YouTube Music, and share a link to it | Listening | Medium, in stages | yes | |
| L5 | Choose which rooms play | Listening | Medium | | |
| L6 | Sleep timer | Listening | Small | | |
| L7 | Wake-up and scheduled play | Listening | Medium | | |
| L8 | Programme guide across the stations | Listening | Large, in stages | yes | |
| L9 | Auto switch when a station goes to a break | Listening | Large | yes | |
| L10 | Listening stats, and sorting by them | Listening | Medium | yes | |
| L11 | Play on this device instead of the house | Listening | Small to medium | yes | |
| L12 | Buttons that hold while the house is switching | Listening | Small | yes | |
| L13 | Full screen on Android, which needs https | Listening | Medium | | |
| S1 | Better streams for WYEP and WUNC | Stations | Small | | ✅ Done 18 Dec 2026 |
| S2 | Logo art for WBGO and WNCU | Stations | Small | | ✅ Done 18 Dec 2026 |
| S3 | Feed health in the menu bar | Stations | Small | | |
| S4 | More than twelve stations | Stations | Medium | yes | |
| S5 | Work out the WWOZ repeats | Stations | Small | | |
| S6 | Stream analyzer: listen to the streams themselves | Stations | Large, in stages | yes | |
| B1 | Today in Grateful Dead history | Beyond radio | Large | yes | |
| B2 | Show intro: a one-minute spoken segment before the show | Beyond radio | Large, in stages | yes | |
| B3 | Line in to the whole house | Beyond radio | Medium | | |
| R1 | Update waiting indicator | Running it | Small | | |
| R2 | Go back one version | Running it | Small | | |
| R3 | Play and stop from the menu bar | Running it | Small to medium | | |
| R4 | Keyboard shortcuts | Running it | Small | | |
| R5 | Tell me when something breaks | Running it | Small | | |
| R6 | A status page for the phone | Running it | Small | | |
| R7 | Update by itself | Running it | Small | | |
| H1 | Presets catch up when a room comes on | Hardware | Medium | | |
| H2 | Firmware change warning | Hardware | Small | | |
| H3 | Switch a room on from the page | Hardware | Unknown | | |
| C1 | Station traits: one data model for how stations differ | Under the hood | Medium | yes | |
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
- **Where it differs from the idea:** it does not open full screen. On Android the icon opens an
  ordinary Chrome tab, because Chrome gives a page its own window only when it is served over
  https. Full screen is now its own idea, L13.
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
- **Decided by Miles:** per station, not what the house played. Inside the card. Rows do nothing
  when tapped (that is L4). Music stations list songs only, and a station with no songs logged
  (WUNC) lists its programmes. Keep one month. Ask once a minute when the page is closed.
- **Limits:** WNCU and WUNC give no start times, so theirs are when the dashboard first saw the
  song. A station whose website falls behind shows old times. Nothing is logged while the Mac is
  off. README has the full list.
- **What it opened up:** L4, L9 and L10 read from the song log. L10 wants "all time" and the log
  keeps a month; that is noted there.
- **Still owed:** the list after midnight and the log dropping old days have only been tested
  offline (see T1).

### L4. Save a song to YouTube Music, and share a link to it

*Miles's idea (18 Dec 2026).* It replaces a vaguer entry that stood here, "save a track for
later". When a song I like comes on, I want two buttons:

- **Save song.** We create a new YouTube Music playlist. The button finds the song in YouTube
  Music and adds it to that list.
- **Share song.** Find the song on YouTube, falling back to YouTube Music, and put a message on
  my clipboard so I can paste it into whatever app I am sending from:

      I just heard this on the radio ({{station}}), and you should give it a listen:  {{link to the song}}

- **Why:** radio's best moment is a song you did not know, and today it is gone when it ends.

**The two buttons are very different sizes,** because of what Google asks for. Checked on
18 Dec 2026 against Google's published figures
(developers.google.com/youtube/v3/determine_quota_cost); check again before building.

| Step | What it needs |
|---|---|
| A link that searches YouTube for the artist and title | Nothing. It is only an address. Miles ruled this out: see below. |
| A link to the actual video | A free Google key and a search through YouTube's official service. The free allowance covers about 100 searches a day. |
| Adding the song to your playlist | Signing in to Google once and letting the dashboard manage your YouTube playlists. |

- **YouTube Music has no official service of its own for other programs.** The official route
  is YouTube's general one, whose playlists belong to the same Google account. A playlist made
  that way is expected to show up in the YouTube Music app, but that was not confirmed. A test
  playlist would settle it in a minute.
- **There is an unofficial route** (a library called ytmusicapi) that talks to YouTube Music by
  imitating the website with your browser's cookies. It breaks this project's nothing-to-install
  rule and can stop working whenever the site changes. Not recommended.
- **A trap with the sign-in.** Google sign-ins for a personal project left in "testing" status
  are widely reported to expire after 7 days. The project has to be switched to "in production",
  or you would be signing in again every week.
- **The key and the sign-in are secrets.** They would live in `config.json`, never in git, the
  same as the key in B2.

**The clipboard has a real limit.** Checked on 18 Dec 2026 in a Chrome-based browser: at
http://onair.local the modern way for a page to write to the clipboard is switched off, and so
is the phone's share sheet. Browsers allow both only on secure (https) pages. The older copy
command still works on the plain page and is what this would use. It has not been tried on an
iPhone, where it is fussier. If it fails there, the fallback is to show the message in a box,
already selected, to copy by hand.

**Which song, and which video?**

- The page shows a new song when the station's website says so, and the sound reaches the house
  40 to 75 seconds after that (timed on eight stations, 18 Dec 2026; the figures are in README).
  So for about the last minute of a song the card already shows the next one, and a Save pressed
  then would save the wrong song. The last 10 songs on each card is the fix: save or share from
  the history, not only from the song on air. Each station's measured `delay` could also tell
  the button which of the two songs is being heard.
- Picking the right video is the unreliable part. Radio plays live versions, B-sides and local
  bands. A search can return a cover, a lyric video or nothing.
- Some stations give more to search with. WNCU's stream carries a recording code that
  identifies the exact track (seen in the S6 probe).

**Decided by Miles (18 Dec 2026):**

- **Share must link to the song itself.** A link that only opens a YouTube search is not good
  enough. So Share needs the free Google key from its first version.
- **Save adds the best guess straight away.** One tap, no confirming. The playlist will collect
  the odd wrong version, to be tidied up in YouTube Music.
- **Anyone at home may press Save.** The page has no login and that is fine: household and
  guests can all add songs.

**Stages:**

1. **A saved list kept by the dashboard itself:** station, time, artist, title. It needs no
   Google at all, and it is the record the later stages read from. Small.
2. **Share with a direct link to the video.** Needs the free key. Small to medium.
3. **Save to the YouTube playlist.** Needs the sign-in. Songs recorded in stage 1 can be sent up
   afterwards, so a failed match loses nothing. Medium.

- **Size:** Medium as a whole.
- **Decide:**
  - What Share does when no video is found, or the best one looks doubtful: copy nothing and
    say so, or send the best guess. A wrong song sent to a friend is worse than a wrong song in
    your own playlist.
  - Where the buttons go: on every card, or only on the station that is playing.
  - The playlist's name, and whether it is private.
  - Whether the message should also name the song ("Title by Artist"), so it still makes sense
    if the link is wrong.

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

### L8. Programme guide across the stations

*Miles's idea.* A TV guide for the lineup: stations down the side, hours across the top, the
shows and DJs in the grid.

- **Why:** on these stations the show is half the reason to tune in, and today there is no way
  to see what is coming up anywhere.
- **What is there to build on:** the cards already show the programme or DJ on air where the
  feed gives one. A check on 18 Dec 2026 found a real show name for eight stations, the city in
  its place for WXPN, and nothing for KEXP, WWOZ and WNCU. "What is next" is known for WUNC only.
- **The hard part:** every station publishes its schedule its own way. That is up to twelve
  separate sources to read, some of them web pages that will change, and some stations may
  publish nothing usable. The stations are in four time zones, so every time has to be turned
  into yours.
- **Stages:** (1) fill in the show on air for the four stations that lack it; (2) "on now and
  up next" for every station; (3) the full day as a grid.
- **Size:** Large, but each stage is useful by itself.
- **Decide:** how far ahead it needs to see (next show, tonight, the whole week), and which
  stations matter most if some have to wait. A grid is a poor fit for a phone at 390px; the
  phone may want a list per station, with the grid kept for wider screens.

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
  someone else's break. KCRW and WWOZ have no measured delay yet.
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

### L11. Play on this device instead of the house

*Miles's idea.* Today the page is a remote control for the WiiMs. This adds a second way to
listen: open the page on a phone or computer and have the station play through that device.

**The rule Miles set: it is either/or.** Playing on a device is separate from playing on the
house. It does not join the WiiM group and nothing tries to keep the two in time.

- **Why:** listen through headphones, or in a room with no streamer, with the same lineup and
  the same now-playing page.
- **What is there to build on:** all twelve streams are secure addresses in MP3 or AAC, formats
  the main browsers play (not yet tried here). The browser would connect to the station
  directly, so the dashboard carries no audio and nothing is re-encoded; the device gets the
  station's best stream exactly as the WiiMs do.
- **What it needs:** an audio player in the page, the stream address added to the data the page
  already fetches (it is not there today), and a clear way to choose where Play goes.
- **Worth adding with it:** lock-screen controls. Browsers let a page put the station, song and
  artwork on the phone's lock screen with play and stop buttons, and keep playing when the
  screen is off.
- **Things to expect:**
  - Some stations can open a new connection with an advert (KEXP, WXPN, WFUV and WUNC did in
    the S6 probes, 7 to 35 seconds), though not every time. Starting one of those on a device
    will sometimes begin with it.
  - The song shown comes from the station's website feed, which runs 40 to 75 seconds ahead of
    the sound on the WiiMs (measured 18 Dec 2026; each station's `delay` shifts its pie to
    match). A browser holds a different amount of sound in reserve than a WiiM does, so on a
    device the pie may be out by a different amount. That would need timing on the device.
  - A phone on mobile data would be using its data allowance. The page itself is only reachable
    on home Wi-Fi today, so this arises only if that changes (see "Considered and parked").
- **Size:** Small to medium. It is all in the page and one small change to the data behind it.
  It needs trying on your own phone and on the Mac's browser, since phones are fussier about
  audio than computers.
- **Decide:**
  - How the choice is made. One switch at the top ("House" or "This device") that every Play
    button obeys, or two buttons on each card.
  - What "either/or" means when the house is already playing. Starting playback on a device
    could leave the house alone (someone else may be listening there) or stop it. Leaving it
    alone seems the safer default; say if you want it to stop.
  - Whether Stop on the page should stop only the device, only the house, or whichever is
    selected.
  - Whether device listening should count in the stats (L10). The dashboard cannot hear a
    browser, so the page would have to report it.
- **How it helps other ideas:** a browser will play any stream address, so "more than twelve
  stations" (S4) could arrive on devices before the WiiM side is solved, and auto switch (L9)
  can be tried on a device without touching the house. One limit: browsers do not play one file
  into the next without a gap, so the Grateful Dead shows (B1) would not be gapless on a device
  without considerably more work.

### L12. Buttons that hold while the house is switching

*Miles's idea (18 Dec 2026).* Debounce the buttons on the page, since switching stations takes
a few seconds.

- **What happens today** (read from the code on 18 Dec 2026, not tried on the streamers):
  - Pressing Play dims only that one button. The other eleven Play buttons and Stop stay live.
  - The page draws all its buttons afresh on every refresh, so a refresh during those seconds
    brings the dimmed button back to life.
  - Nothing on the page says "switching". The note symbol on the playing station appears at the
    next refresh, about 2.5 seconds later.
  - The dashboard takes Play presses one at a time, in the order they arrive, and carries out
    every one in full. Three quick taps on three stations start three stations in turn, each
    with its own regrouping of the rooms.
  - Stop does not wait its turn. A Stop pressed during a switch can be followed by the station
    starting anyway.
  - A second tap on the station already playing sends the same command again. That probably
    restarts the stream (not tested), and on a station that can open with an advert (C1) could
    mean hearing the advert again.
- **What it should do:**
  - One tap shows on the page at once, for example "Switching to KEXP", with every Play button
    held until the switch has finished or failed.
  - The holding is done by the dashboard and not only by the page, so two phones cannot trip
    over each other.
  - **Decided by Miles (18 Dec 2026): taps during a switch are ignored until it is done.** They
    are not queued and the newest does not win. To change your mind, wait for the switch to
    finish and tap again.
- **Size:** Small. The page and one place in the dashboard. The "ignored while switching" rule
  can be covered by offline tests without touching a streamer.
- **Decide:**
  - A tap on the station already playing: do nothing, or keep today's behaviour? Today that tap
    is also how every room gets pulled back into the group, so "do nothing" would need another
    way to do that.
  - Whether Stop should always get through at once, even in the middle of a switch.

### L13. Full screen on Android, which needs https

The home screen icon (built 18 Dec 2026) opens the page in an ordinary Chrome tab, address bar
and all. Opening it like an app, full screen, needs the page to be served over https.

- **Why it is not there already:** Chrome on Android gives a page its own full-screen window
  only when the page is secure. The dashboard speaks plain http, so it gets a shortcut. An
  iPhone does not have this limit.
- **It would unlock more than the look.** L4 found that the phone's share sheet and the modern
  way to copy to the clipboard are switched off on the plain page for the same reason.
- **Two routes, neither proven here:**
  - *A certificate the dashboard makes for itself,* limited to `onair.local`. Each phone has to
    be told once, in Android's settings, to trust it, and Android shows a warning when you do.
    Whether Chrome then offers "Install app" has to be tried on a real phone: there is no Android
    phone emulator on this Mac. A Chrome setting that treats one plain address as secure was
    also looked at; reports disagree on whether current Chrome still has it, so it is not a plan.
  - *A real domain name* pointed at the Mac's address at home, with a free public certificate.
    Nothing to trust on the phone, but it needs a domain, and a certificate that is renewed
    every few months, which is more than the standard library does comfortably.
- **What is already in place:** the page's manifest asks for full screen and the icon is the
  right shape, so the page itself needs no change.
- **Size:** Medium. Mostly the certificate, and proving it on the phone.
- **Decide:** whether losing the address bar is worth this. Which route. Whether guests' phones
  matter, since on the first route each one needs the trust step.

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

- **Why:** The Current and WFUV are read from web pages and will break when those sites change.
  Today the only sign is a greyed-out card that is easy to miss.
- **Size:** Small. `dashboard.py --check` already does the checking; this surfaces it.
- **Decide:** how long a feed must be silent before it counts as broken (overnight automation on
  some stations sends nothing for hours and that is normal).

### S4. More than twelve stations

*Miles's idea.* Extra stations beyond the twelve. They would not be presets, but could still be
started from the page.

- **Why:** twelve is the app's limit, not yours. WFMU was dropped to fit WNCU, and Jazz24 and
  KCSM were runners-up for jazz.
- **What it needs:** a way to play a stream address directly instead of a preset number, which
  the project does not have yet. Grouping the house behind it works as Play does today. The same
  piece is the first step towards B1.
- **What stays the same:** the Pro's front button still cycles the twelve presets only.
- **Size:** Medium. The direct play has to be tried on the real streamers. Each added station
  also needs a now-playing source; many streams carry their own song titles, which costs nothing.
- **Decide:** which stations to add, and whether the page shows everything as one list or the
  twelve presets first with the rest under "more". With L10, the most played could simply rise
  to the top wherever they come from.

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
  install. One caution: the standard-library module that measures loudness is in the Mac's
  Python 3.9 but has been dropped from the newest Python, so this code is tied to the system
  Python the dashboard already runs on.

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
- **Size:** Large. It needs direct playback of a stream address (shared with S4) and then a
  queue of tracks, which is a different kind of playback from a radio stream.
- **A way in:** build S4 first. Once the page can play any address, a single-track test from
  the archive shows how the streamers behave before the queue is designed.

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

**New for this project:** it would be the first feature that needs a paid outside service and
a secret key. The key would live in `config.json`, which is not in git, and must never be
committed. Sending requests with the standard library keeps the "nothing to install" rule.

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

- **Why:** today the menu cannot tell you whether Update would do anything.
- **Size:** Small.
- **Decide:** how often to check. Every 15 minutes is plenty.

### R2. Go back one version

A menu item that returns to the version that was running before the last update.

- **Why:** if an update breaks the page, this fixes it in one click, without git.
- **Size:** Small. `service.py` would note the commit it is leaving on every update. Since
  18 Dec 2026 every shipped version also has a tag (`v1`, `v2` and so on, see `CHANGELOG.md`),
  so "go back to v6" is possible too.
- **Decide:** going back should not rewrite main on GitHub; it only changes what this Mac runs
  until the next update. Is that the behaviour you want?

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

### R6. A status page for the phone

A plain page at `/status`: version, running since, each feed's health, each streamer.

- **Why:** the menu bar answers "is it working" only at the Mac. This answers it from the couch.
- **Size:** Small.

### R7. Update by itself

The Mac pulls and restarts whenever main changes on GitHub, with no click.

- **Why:** pushing from anywhere would deploy.
- **Size:** Small, on top of R1.
- **Decide:** this trades control for convenience; a restart could land mid-song (playback is
  not touched, but the page blinks). R2 should exist first.

---

## Hardware awareness

### H1. Presets catch up when a room comes on

When a Mini that was off during a lineup change is switched on, bring its presets up to date.

- **Why:** the Minis are often off, so they miss `apply all`. Today `check all` has to be run by
  hand to notice.
- **Size:** Medium. It writes to a streamer without being asked, so it must back up first as
  `apply` does, and should start as "tell me it is behind" before it ever becomes automatic.
- **Decide:** notify only, or notify and fix.

### H2. Firmware change warning

Remember each streamer's firmware version and warn when it changes.

- **Why:** presets are written through an undocumented call. After a firmware update the table
  should be read and compared before anything is written again.
- **Size:** Small.

### H3. Switch a room on from the page

If the Wi-Fi outlets can be controlled over the network, a room could be powered on from the
page and would join the group by itself a few seconds later.

- **Size:** Unknown until the outlets' make is known.
- **Decide:** which outlets they are, and whether you want the page to control power at all.

---

## Under the hood

### C1. Station traits: one data model for how stations differ

*Miles's idea.* The stations differ in a lot of small ways, and each difference usually applies
to only a few of the twelve. Give the code one consistent way to record those differences, so a
rule is written once against the difference and not once per station.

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
- **Decide:**
  - When: as its own piece of work, or as the opening step of the first feature that needs it.
    The second is recommended.
  - Where observed traits live: typed into `stations.py` after a survey, or in a file the
    survey writes and the code reads. The second keeps itself current but is more to build.
  - How long an observation is trusted before it is checked again.

---

## Testing still owed

### T1. Finish the untested list

Things that work in tests or by reasoning but have not been seen on the real house:

- Play and Stop tapped on a phone.
- "Add to Home screen" from Chrome on the Android phone: the icon and the name under it.
- The logo art in the WiiM app, nine presets of which changed on 18 Dec 2026. Several images have
  transparent backgrounds and nobody has seen how the app draws those.
- WUNC by ear on its AAC stream. It was started muted and read back as playing; nobody listened.
- The pies on KCRW and WWOZ. Their streams carry no song titles, so their delay could not be
  measured the way the other eight were; they would have to be timed by ear. Until then their
  pies probably fill about a minute early.
- The last 10 songs over days: the list after midnight, and old days dropping out of the log
  after a month. Both are covered by offline tests only.
- Play while a Mini is off, and with BeatBaton as the one that is off.
- Auto-join acting on a Mini that starts up outside the group.
- `restore` from a backup.
- The menu bar item clicked with a mouse: the pop-up messages, Open On Air, Show log.
- Logging out and in again: the dashboard should come back with Hammerspoon.

Some of these start or regroup playback, so they need a time when nobody is listening.

---

## Considered and parked

Not planned. Listed so the reasoning is not lost.

- **Reaching the page away from home.** The dashboard has no login and assumes home Wi-Fi.
  Opening it up would need real access control first.
- **Moving off the Mac to a small always-on box.** It would remove the Hammerspoon and macOS
  permission arrangement, but adds a machine to look after. Worth it only if the Mac stops being
  always on.
- **A launchd service instead of Hammerspoon.** Tried on 18 Dec 2026. macOS counts it as
  "Python" and blocks it from the streamers unless all of Python is allowed.
