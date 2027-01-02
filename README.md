# On Air

Streaming was a solution in search of a problem.\
Radio was already on.

Eighteen stations. Touch one.

https://impressivelyadequate.com

<p>
  <img src="docs/pictures/deck.jpg" width="300" alt="On Air on a phone: a coloured key for each radio station showing the song it is playing, one of them pressed down, and below them the current song with Last 10, Share, Guide and Stop keys. Sample data.">
</p>

Most of them are paid for by the people who listen.\
If one gets you, send it some money.

## Run it at home with WiiM streamers

[WiiM](https://www.wiimhome.com) streamers are small boxes that play internet radio through your
speakers. This needs at least one, an Apple silicon Mac on the same network, and Python 3.14 from
Homebrew (`brew install python@3.14`; On Air is tested on 3.14.3). There are no Python packages to
install.

Twelve stations go on the preset buttons. The Mac serves the page to your home, and a station
plays in every room.

**Sound quality comes first.** This plays over the hi-fi, so wherever there is a choice the
project takes the option that sounds best: each station's highest quality stream, lossless over
compressed where both exist, and nothing that re-encodes the audio on its way to the streamers.

    git clone https://github.com/macamp0328/wiim-radio.git
    cd wiim-radio
    python3 wiim_presets.py find         # find your streamers
    python3 wiim_presets.py apply all    # replace their presets with On Air's (backed up first)
    python3 service.py install           # run the page in the background

Open **http://onair.local**. macOS has to allow Python to find devices on the local network
(System Settings > Privacy & Security > Local Network). The dashboard updates itself from this
repository. `"auto_update": false` in `config.json` stops that.

The rest of this page is the guide to running it at home.

## Everyday use

Open **http://onair.local** on any phone or laptop on home Wi-Fi.

The dashboard runs in the background on the Mac. It starts when you log in, comes back by itself
if it ever stops, and updates itself whenever the `main` branch changes on GitHub, so there is
nothing to start, stop or deploy by hand.

To see how it is doing from the couch, tap **More**, then **Open the status page**, or open
**http://onair.local/status** (see "The status page" below).

<p>
  <img src="docs/pictures/guide.jpg" width="260" alt="The programme guide: the stations down the side, hours across the top, shows as coloured blocks">
</p>

The picture shows sample data.

### What is on the page

The front is a deck, like a portable radio:

- **A key for every station**, three to a row, with what each one is playing. Tap a key to play
  it; it stays pushed down while it does. Hold a key for half a second (or press Shift+Enter) and
  a slip of paper comes out of it and unrolls as that station's last 10 songs, without tuning to it.
- **Your local NPR station** (public site only): one more key, white and as wide as the deck, after the
  last station. It is one public radio station for your state, chosen by the state your connection
  seems to come from, so it says "NPR for Colorado" and not that it is yours. The station may be far
  across the state, and on mobile data or a VPN the state can be wrong. Once it plays, the strip says
  which city it is in. It plays like any other key and never by itself. It shows no songs or shows, so
  **Save** and **Share** are faded and its last 10 is empty, and it is on no map. There is no extra
  key where your state's station is already on the deck (WUNC in North Carolina), or outside the
  USA. New Jersey's is WBGO, which plays jazz, not news. Nothing is asked of NPR: the list is our own.
- **The strip**, between the station keys and the bottom keys, tells you about the station you are listening to: its city and
  stream quality, the song and artist, how far through the song it is, and until when the show
  runs. Tap it for the last 10 songs. Its **Screensaver** key is there too. A small phone on
  its side (under 650 px wide) leaves the city and the quality out, so the station's name has room.
- **The album cover**, when there is one for the song, is on the small box at the start of the strip:
  the box turns from the station's logo to the cover, and back when the song is over. Tap the cover and
  it is taped up large over the page; tap it again, press Escape or, in Chrome on Android, go Back, and
  it returns to the box. Tap the logo for the screensaver. Many songs have no cover, and one can come
  up to a minute after the song starts.
- **Last 10**, **Save**, **Share**, **Guide** and **Stop** are the keys along the bottom. **Stop**
  stays in the same corner over every screen that covers them (More, What changed, Round the back, Status, Saved songs,
  the map, the Guide, the road trip, Last 10 and the screensaver): it stops the sound and leaves you where you are.
- **More**, at the top, is the back of the deck: **Round the back**, **Screensaver**, **Signal map**, **What changed**, the streamers,
  **Open the status page**, **Saved songs**, **Bigger keys and text**, **Button sounds** and
  **Little figures**. The public site also has **Even out loud stations** and **What is this?**, which brings the welcome letter back.
- **Road trip** (its key is on the signal map, by Screensaver): the lower 48 with their true roads, and
  you on a bike. You start at the station that plays, or at home when nothing does. Touch the country and you dive in where you
  are; lean your finger and the bike goes that way; let go and you come back up. Tap a station's face and you ride there by yourself.
  Stations rise as you near them, and the key at the foot tunes the one you hear. Riding never changes what is on. On a
  computer the arrow keys ride, **Enter** tunes and **Escape** comes back up.
- **Round the back** (on the Mac's page only, for now): two knobs and a speaker. One knob goes from a cup of tea to a
  boilermaker, the other from a tune you know to "What is this?", and three stations step out; **Talk** brings out whoever
  is talking instead. Drag a knob or tap a side of it. Tapping a face shows what it has on; only **Play** changes the
  station. Where each one sits is hand-picked opinion, and some programmes move their station while they are on.
- **What changed**, in More: a short list of what a listener might have noticed, newest first, and one line that says which version
  the page is and from what day. A small dot on its row says there is something on it that this device has not seen. The full
  record is `CHANGELOG.md`.
- **The welcome letter** (public site only): on a first visit a handwritten page comes up out of the strip and says what
  this is, and a small stick creature corrects it with a red pen. Every key beside it plays meanwhile. **Fair enough**, a pull
  downwards or Escape puts it away, and it does not come back by itself. This device remembers that it has been seen.
- **Little figures**: once in a long while a small stick creature with a big head turns up on the deck, does one thing
  and is gone again. There is never more than one, for less than half a minute; the first comes a minute or more after you
  arrive and the next 6 to 15 minutes later, and only while something plays. One goes for a walk along the station keys
  and waves, one sits on the strip with its legs over the edge, one only peeks over it, one with headphones dances on the
  key of the station that plays, and now and then there is a cartwheel. At most once a day the one with headphones jumps
  on a station this device has never played and points at it. Tapping one with headphones makes it jump and wave; it
  never tunes, and a press on a key is what does. When the station changes, whoever is there turns to it. Scroll the
  stations and it rides along on its key, arms up; hold a key and it ducks to make room for the last songs. With "reduce
  motion" on it only stands or sits there, and none come with bigger keys or on a phone on its side. **Little figures**,
  in More, turns them off, and turned on again one comes to say hello.
- **Button sounds**: Stop clunks like a tape deck, a station key clicks, and a tap on the ON AIR sign
  checks the mic. Only a real press sounds, never a hold or a scroll, and the radio plays on as it
  was. The sound comes from this phone or computer, never from the speakers in the house (unless the
  device itself is sending its sound to one). **Button sounds**, in More, turns them off.
- **Even out loud stations**, in More on the public site: stations run at different levels, so changing
  station can jump in volume. With this on, the louder ones play softer, each by one fixed amount worked out from
  samples of the station (`docs/station-loudness.md`), so you may want your own volume up a little. Nothing
  is made louder, a show can still run above or below its station's usual level, and a cast to a TV is left as
  it is. It is on until you turn it off, and the device remembers. An iPhone does not let a page set the
  volume, so it has no switch.
- **Bigger keys and text**, in More, is for anyone who finds the page hard to read. It makes each station
  key as wide as the deck, with everything on it larger, and nearly everything else about an eighth larger
  (not the map or the screensaver). The stations turn like a dial: the harder you flick, the more of them
  go by, and one always stops at the needle. On an Android phone you feel a click as each one gets there.
  Slide a thumb along the scale at the left (upright only) to run through all of them. A song title too long for its key
  rolls by, line by line. Turning the dial never changes what is playing; a tap does. A
  finger put down to stop a turning dial only stops it, however long it stays, and so does one put
  down on any keys that are still scrolling. This phone or
  computer remembers the choice. With "reduce motion" on, it is a plain list.
- The browser's own zoom works too: far in, the stations stand two to a row and then one, so that every name
  is whole, and the other screens fit too.

The deck is the same on every screen. A laptop, or a phone or tablet turned on its side, adds a
narrow column on the right: the **Guide**, the next three hours of every station, each show a bar as
long as it lasts with a red line at now (press one to read about the show; a small phone on its side
has room for two hours), with **Full guide** for the rest of today and tomorrow, and the bottom row has no Guide key there. **Last 10** puts the
last ten songs in that column, and the same key brings the Guide back. On a phone on its side the
strip heads the column and the stations are one row you slide sideways. The **signal map** is under
**More**; on a small phone on its side (under 700 px wide) it takes the whole window, and **Bigger keys and
text** makes only the station keys larger there.

The **signal map** shows where the stations are, each as its screensaver face over its letters; tap
one to tune to it, and the one playing sings. A dot marks each station's true city, and the crowded
East has its faces out at sea. You are the glowing dot. From off the map
(abroad, Alaska, Hawaii) it stands on a little island in the sea. The **screensaver** puts
the song, a clock and the country over the whole screen, each station's face on the kind of tower it broadcasts
from (a few of the East on pins at sea); tap a face to tune, and
any other touch goes back. It keeps the screen awake while something plays, and for ten minutes after it stops;
then the screen may go dark as usual. When the song has a cover, the cover takes the map's place for
its first minute or so (on a TV too). A new song brings its cover in from where the sun, or the moon when it is out at night, really stands in your sky, and the season drifts by, two or three at a time: snow, petals, leaves or fireflies. Under a song it says a host **is choosing the music** only where the record of
who picks says a person is (see the Status screen below); otherwise the host is named with the show
("with ..."), and a name that is not a person's, such as "Festive Music", is left out. Each face is a thing from the station or its town (a bat for Austin, a coffee
cup for Seattle, a cracked bell for Philadelphia and so on), and it sings (most dance too) while that
station plays; a new station nobody has drawn yet gets a lumpy little radio creature. A laptop or tablet goes to it by itself after five minutes without a
touch while something is playing. A phone does not.

On the public site, **Cast**, beside More, puts the screensaver and the sound on a TV with Google Cast, and the
phone stays the remote. Tap it again for **More**, which has the TV's volume and **Cast to a TV**, the key that lets go of
the TV. It is in Chrome and browsers like it, not on an iPhone. Until it is published with
Google, only the TVs registered for it can be chosen ([`docs/casting.md`](docs/casting.md)). A TV whose browser is too old to draw the
screensaver (a second generation Chromecast is one) shows a plain card instead: station, song and cover.

On the public site, a small number by a station on the map and on the screensaver says how many are
listening to it, as the number on its key does. Nobody listening is no number, and at home there
are none.

Each screen has an address of its own (`/#/guide`, `/#/map`, `/#/status` and so on), so Android's
Back button works as you expect and a screen can be bookmarked.

The page is built from `web/`. The Mac never builds anything: when a merge changes `web/`, GitHub's
release job builds it and commits the result in `house/static/next/` together with the release
commit, and the dashboard takes the merge and its build in one restart. Nobody edits or commits
that folder by hand. If the build in it is ever missing or damaged, `/` says so in plain words and
what to do about it, and the music and `/api/now` carry on.

### The Christmas tree on a station

From 20 November to 6 January, a station wears a bright tree on the top left corner of its key
while the song on now is Christmas music. A station that has mostly been playing Christmas music
also keeps it between songs and over the odd other song: that starts when 6 of its last 10 songs
were Christmas music and ends when fewer than 4 of 10 were. For that only songs from the last
75 minutes count, and fewer than 5 of them say nothing, so a talk station does not keep last
night's. A finished song, a programme and a card kept from a failing feed earn no tree by
themselves. A song counts by the words in its title or album
("Christmas", "Santa Claus", "Sleigh Ride" and so on, not "Holiday" alone), by being in a list
of known carols and songs (where a title is also an ordinary song, such as "River" or "Joy to
the World", only when a named artist or album agrees), or by Apple's genre where the dashboard
already looked the song up for its length. Of Handel's Messiah, the Christmas part (Part I) and
the Hallelujah chorus count, and the Passion and Easter pieces do not. Every station is judged by
the same rule. To add a song, add its line to `onair/christmas_songs.py`.

While a station wears the tree it also wears a Santa hat, on its face on the signal map and on
the screensaver. Each station has a hat of its own (floppy, tall, tiny, striped, bent and so
on, leaning one way or the other), and it keeps it. The bobble swings only on the station that is
playing, and holds still under "reduce motion".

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
is away for about half a second and the music carries on. The public site is
not touched by it.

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

The status page answers "is it working?". Open it from **More**, then **Open the status page**, or
at **http://onair.local/status** (which leads to `/#/status`):

- **Version**: which version is running and since when, when it last looked at GitHub and what
  it found, and a line if it has been sent back one version or refused a newer one.
- **Station feeds**: a green dot for a feed that is answering, amber for one that is failing
  while its key still shows the last good answer, red for one that has failed for longer, with
  what each last said and how long ago. Tap a station for where its information comes from,
  the error if there is one, and what is worth knowing about it (read from a web page, no song
  lengths, how far the sound runs behind, whether a connection can open with an advert). A feed
  that answers but has named nothing for half an hour is called out, which is how a web page
  that changed its layout shows up. The same place shows the station's programme schedule:
  where it comes from, how many shows it holds, when it was last read, what it cannot show, and
  the error if the last read failed.
  Each station's row also says who is choosing the music right now: **a person picks now**,
  **talk now**, or **nobody says who picks**. It goes by what the station or reporting says about
  that hour (`onair/picking.py`, research in `docs/who-picks-the-music.md`), read by hand and dated,
  never by listening, and it never guesses. A record more than a year old says nobody says.
- **Streamers**: which are on, who leads, what is playing, volume and mute, and each one's
  firmware. A streamer whose presets are behind the lineup says so here, with what differs and
  a **Bring up to date** button (see "When a streamer was off for a change" below).
- **YouTube Music**: connected or not, and how many saved songs are still waiting to reach the
  playlist.

It asks again every 30 seconds. Bring up to date is the only thing on it that changes anything.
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
whatever was playing and breaks up any other groups. While a switch is running, the key and the
strip show the station being tuned in, on every open phone, until the leader says it is playing
(or 8 seconds have passed with no stream). A tap on another station in that time is ignored
rather than queued, and says which station it is switching to. Tapping the already-playing
station skips restarting the stream when rooms are already in sync, and Stop always gets through
immediately to stop the whole group, also while a station is still starting.

### Where it plays

This page, on the Mac, plays on the speakers in the house and nowhere else. To hear a station on
your phone or computer, use the public site, **https://impressivelyadequate.com**: it plays each
station's best stream directly in the browser with no re-encoding, with lock-screen controls
(station, song, artwork, play and stop). The two leave each other alone. It has no ads and no
trackers, and sells nothing: https://impressivelyadequate.com/privacy says what it keeps.

The browser tab, and an installed app's window, say what is playing: song, artist and station, or
the show and station between songs, so you can tell without switching to it. With nothing playing
it says On Air. While the house plays, a tab in the background keeps up too (it may be a minute
behind). Music started from elsewhere while the house was quiet shows when you next look at the tab.

On the public site, **Pause** on the lock screen, a call or unplugged headphones keeps the station: the strip says it
is paused and has a **Play** key where the station's picture was (the station's key
starts it again too). A dropped stream is tried again by itself, and only if that fails does the
page say the signal is lost, with **Try again**, and ask whether you just turned on a VPN.

The site is open in every country, but some stations choose where they can be heard. One that never
starts says **Not reaching you**: it is likely your location or your VPN, or it is just having a bad
day. A browser cannot tell which, so try another station. On the map, the guide, the screensaver or over
a list of songs, a short message says it instead. The stations under the paper can be scrolled clear of
it, and Escape on a keyboard puts it away.

A page left open picks up a newer version by itself the next time you come back to it, without a
word. Never while your phone is playing, or within an hour of a pause, or while you are in the
middle of something.

### Coming back

On the public site each phone or computer remembers the last station it played, on that device
only, and takes it up again when the page is opened. A browser that will not start sound without a touch
(most will not on a first visit) leaves it waiting: the key is down with its lamp dark, and
**Play** in the strip, or the key, starts it. Beside that Play, **Stop** is faded; pressing it
lets the station go. If you pressed **Stop**, it stays stopped and the
strip says which station was last; if you paused it, it waits for Play. Opening the Mac's page never
starts the speakers.

### Saving and sharing songs

**Save** and **Share**, along the bottom, act on the song that is playing. Every row of a
station's last 10 songs has both too, and **More**, then **Saved songs**, opens your saved list.

- **Save** adds the song straight to a private "On Air" playlist in YouTube Music in one tap,
  and keeps a local record in `saved.jsonl`. Anything saved before YouTube is connected (or
  while Google is unreachable) backfills to the playlist automatically once sign-in is set up.
  Each song in the saved list says whether it is in the playlist yet.
  YouTube lets what it told an app be kept for 30 days, so a saved song's link older than that is
  checked with YouTube when the list is opened. A video that has gone is looked for again, and the
  song waits to be added to the playlist with the new one. While YouTube cannot be asked, that song
  shows without its link, and the list says so. After an expired sign-in, signing in again brings it
  back; otherwise it returns once YouTube answers.
- **Share** sends a message naming the song, artist, station and direct YouTube video link.
  On the public site a phone opens its own Share sheet; elsewhere it copies the message to the
  clipboard (or, if the browser will not, opens a pre-selected copy box). If no confident match is found it says so instead of sending a wrong song.
  A link found more than 30 days ago is checked with YouTube first, which uses none of the day's
  searches.
- **One-time YouTube setup:** open **http://onair.local/youtube/setup** (the saved list and the
  status page link to it while YouTube is not connected, or run `python3 -m onair.youtube setup`)
  to connect your Google account once for both search and playlist writes. Credentials and tokens
  are stored in `config.json` with `0600` permissions.

Switching a streamer on while the house is playing is enough. A Mini remembers its group and
rejoins by itself a couple of seconds after it starts up. As a safety net for one that starts up
outside the group, the dashboard (while it is running) checks every 10 seconds and adds it. That
only happens once each time a streamer is switched on, and never to one that is already in a
group or playing something of its own, so a room you take out of the group in the WiiM app stays
out. To turn the safety net off, add `"auto_join": false` to `config.json`.

The bar in the strip shows roughly how far through the song you are, with the times. It is only
drawn where the song's start and length are known, and goes with the song once that has finished
(see below). It is an estimate. On the stations timed against their audio (the table further
down) it is usually within 20 seconds; on WWOZ, WXYC, KXLU, WMSE and 104.5 Dave FM it may run
about a minute early.

So that a key never offers a song that has finished, a song gives way to the programme from the
guide ("Overnight Music") half a minute after it ends. An open page asks about twice a minute, so
the key is right within about a minute. Where the guide names no show, the key says "Nothing
reported right now". This happens between songs while a DJ talks, and for hours where a station
stops reporting songs overnight. There is no Save or Share then (the song is still in the last
10), and the next song shows as soon as the station reports it.

How close it can be depends on what the station says:

- KUTX, The Current, WYEP and WWOZ give each song's length. Where KUTX stops naming a song well before its end, as
  it does when a new show begins, the song stays until it is nearly over.
- For KEXP, WXPN, WXYC, KXLU, WMSE and 104.5 Dave FM the length is looked up. A longer take than the
  one found leaves the key while still playing, and a shorter one stays up after it has ended.
- WNCU's stream gives most songs' length.
- A song with no length is taken to run 5 minutes. One with no start time either (WFMU,
  WKCR, WNCU, WFMT, KALX, WNXP and The Drop) is counted from when the dashboard first heard it. After a restart that is
  read from the song log, so an old title left standing in a stream does not come back as a new song.
- WFMT's works are long, so one stays for as long as the stream still names it, 90 minutes at most.
- WKCR's hosts often name a whole work by its first movement, so one stays in the same way, 15 minutes at most,
  or for the length of the very track it names where that can be looked up. A title that names one part of a
  numbered work ("BWV 232/Gloria") does not go by that part's length.
- WFMU's DJs play long pieces, so one stays there too while the stream names it, for its length where that can be
  looked up, or else 60 minutes at most.

### The last 10 songs

**Last 10**, along the bottom, or a tap on the strip opens the last 10 songs of the station you
are listening to, newest first, with the time each one started. For any other station, hold its
key for half a second. Close it with the X, a tap outside, Escape or Android's Back button; beside
the deck on a wide screen, with the X, the Last 10 key again, Escape or Back.

Each station has one line to choose by above its list ("More about WFMU"). Touch it and
the same paper turns over to who runs the station, what makes it sound like itself and where to give;
**Back to the songs** turns it back. It never changes what is playing.

The times are when the house heard each song begin, as near as is known: the station's own start
time, moved later by that station's measured delay (see the table further down).

What you hear is some seconds behind the station itself: 2 to 32 from the first moment, and more after
every hiccup of the connection. Where On Air knows when a song went out, the card waits and changes when
the song reaches you. So two phones on one station may show two songs for a moment, and both are right.

The dashboard asks every station what it is playing once a minute, all day, whether or not the
page is open, and keeps a month of answers in `history/`, one file per day. A few things follow
from how the stations report:

- A music station's list holds songs only. Talk segments and DJ names between songs are logged
  but not shown. WUNC plays no songs, so its list shows programmes instead.
- WNXP's hosts sometimes put a message in its stream where a song goes ("Celia - Back to encore
  broadcast of TS"). A line signed with a host's first or whole name is taken for such a message
  and is not shown as a song, unless Apple knows a song of that title by an artist of that name.
  The hosts are the ones the station's schedule links to a page of their own.
- WNCU and WUNC do not say when something started, so their times are when the dashboard first
  saw it, up to a minute late.
- A station that falls behind with its own playlist lists the last song it reported, at that
  song's real, old time, even after its key has moved on to the programme (see above).
- WWOZ's site stores each answer for 30 minutes per address, so the dashboard puts the minute in
  the address it asks. Without that, WWOZ showed one song for half an hour and most of the rest
  never reached its list.
- Songs played while the Mac was off or asleep are not in the list.
- When a station leaves the lineup, the songs on file for it are kept for good, in `history/kept/`. If it
  comes back, its list goes on from them.
- WNCU's song title is read from the audio stream itself, so the dashboard opens that stream for
  a moment about 1,400 times a day.

### The programme guide

The strip names the show on air and until when it runs, in your phone's time, wherever the
station is.

**Guide**, along the bottom, opens the whole lineup as a TV guide: stations down the side, hours
across the top, from about an hour ago to the end of tomorrow. Scroll it sideways; the station
names and the hours stay put, and a line marks now.

- Tap a show for its host and its times, and a **Play** key for that station.
- Tap a station's name to play it.
- A show with a dashed outline that says "usually" is a guess: The Current does not publish
  what is coming, so its later hours show what it had on the same day a week before.
- A blank stretch means the station has not said. WXYC names only the show that is on.
- WFMU, KEXP, WWOZ, KXLU, WNCU, WMSE, WXPN and WNXP publish their regular week, so a guest host or a special is not
  shown there.

Where each station's schedule comes from is in "Where the programme guide comes from" below.

### Where you are, for the signal map

The signal map draws a route from the station to where you are listening.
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

### On the phone's home screen

Open **https://impressivelyadequate.com** in Chrome on Android and tap the three-dot menu -> **Add to
Home screen** -> **Install** (or **Install app**). It opens full screen, with nothing to set up first.
`http://onair.local` is plain http only, so Chrome can only make a shortcut to it, which opens with
the address bar.

- **An icon from `https://onair.local`** no longer opens: that address is gone. Remove it.
- **The On Air certificate** is no longer used. Remove it from any phone or computer that has it. On
  Android, search Settings for **Trusted credentials**, open its **User** tab, tap **On Air** and
  remove it. On a Mac, delete it in **Keychain Access**.

## Files

| Path | What it is |
| --- | --- |
| `onair/` | Shared internet-radio core (no WiiM or macOS dependencies, ready to share with the hosted site): `stations.py` (lineup: slots 1-12 presets, 13+ extra stations), `traits.py` (station traits model and grid), `nowplaying.py` (feed parsers/fetchers), `schedule.py` (programme schedule readers and Guide), `picking.py` (who picks each station's music now: a person, talk or nobody says), `live.py` (now-playing cache, feed health and guide answers), `history.py` (the song log: a month, and for good for a station that has left), `saved.py` (saved songs deduplication), `place.py` (the listener's city, for the signal map), `youtube.py` (YouTube Data API search, OAuth 2.0, playlist sync), and `config.py` (worktree-aware `data_dir` and atomic `0600` config helpers). |
| `house/` | Local Mac server and WiiM streamer control: `dashboard.py` (web server, cache, switching, Bonjour, auto-updater), `wiim.py` (WiiM HTTPS/UPnP client, grouping, discovery), `presets.py` (preset CLI), `upkeep.py` (preset drift and firmware watch), `service.py` (Hammerspoon/launchd service, bare-copy test gate, rollback), and `webbuild.py` (what the committed build of the page is made from, and the check that it is whole), and `static/` (`next/`, the built page that the release commits, served at `/`, and `menubar/`, the Mac menu bar's pictures). |
| `tools/` | Developer and release tooling: `dev.py` (checks that are offline once `web/` is installed, secret scanner, worktree cleanup, pre-commit hook) and `release.py` (`CHANGELOG.md` and `changelog.d/` validation, version stamping, GitHub Releases, and the build of `web/` into `house/static/next/`). |
| `dashboard.py`, `service.py`, `wiim_presets.py`, `dev.py`, `release.py` | Thin root CLI entrypoints into `house.*` and `tools.*`. |
| `web/` | The On Air page, built with Vite, React and TypeScript, which will also be the hosted site's front end (#33). It is built in small feature folders, with its own checks (`npm run check`). Start with `web/README.md`. The design it follows is in `docs/design/`, with `inspiration.md` there (Rafaël Rozendaal's websites) for whatever it leaves open. |
| `config.json` | Remembered streamers and optional YouTube credentials, created on first run (not in git, `0600` permissions). Add `"leader": "name"` to change the group leader, `"auto_join": false` to stop streamers joining by themselves, `"auto_update": false` to stop the dashboard updating itself, or `"listener_place": "off"` to stop it looking up which city it is in (see "Where you are, for the signal map"). `"firmware"` is each streamer's firmware as last checked; the dashboard keeps it. |
| `backups/` | Preset tables saved before each change, one small file (about 14 KB) per streamer per write. Nothing clears them out, on purpose: a file is made only when presets are written, so the folder grows by a few files a year, and old ones can be deleted by hand. |
| `history/` | The song log, one file per day, a month deep (not in git). Safe to delete; the lists start again. In it, `kept/` has the songs of stations that have left the lineup, for good: deleting that loses them. |
| `saved.jsonl` | Local record of songs saved from the page, with YouTube playlist sync status (not in git). |
| `youtube_cache.json` | The video id found for each song, for Share and Save (not in git). Safe to delete. |
| `refusals.json` | The sites that have refused the dashboard (Spinitron's "too many requests", say), and when each of its pages was last asked while it is asked less often, so that the restart of an update goes on waiting (not in git). `dashboard.py --check` and a trial dashboard (one not given `--data-dir`) wait too, and neither writes to it; the check marks what it did not ask `--`, waiting, which is not a failure. Deleting it and restarting forgets them, and the site is asked at once: leave it alone. |
| `deploy.json` | What updating remembers: the version to go back to, a version being held back from, a version whose tests failed (not in git). Deleting it only forgets those. `deploy.lock` beside it is an empty file that makes updates take turns. |
| `tests/` | Offline tests covering parsers, preset XML, lineup and traits, song log, saved songs, YouTube lookup and OAuth, switch hold, device playback, icon, schedules, cache and address, status page, updating and rollback, offline streamers, package boundaries, and changelog validation. |
| `CHANGELOG.md` | What changed in each version, newest first. Updated automatically on merge from `changelog.d/`, and mirrored to the repository's Releases page on GitHub. |
| `changelog.d/` | Pending release-note fragments added by open pull requests (unnumbered, so parallel PRs never collide on version numbers). |
| `hosted/` | The public site's backend, live since 22 Dec 2026 (epic #33): see [hosted/README.md](hosted/README.md), and [docs/going-live.md](docs/going-live.md) for how it was put live and how to update it. |
| `runtests.py` | Runs the offline tests one process per test file, several at a time (~10s). Used by `dev.py check` and the preflight update gate. |
| `.python-version` / `.node-version` | Pinned Python (`3.14.3`) and Node.js (`26.15.1`) versions shared by local checks and CI. |
| `.github/` | GitHub Actions: single-job CI (pinned Python `3.14.3`, Node `26.15.1`, `ruff` (`.ruff-version`), `actionlint` (`.actionlint-version`), `gitleaks`, `dev.py check`, SHA-pinned Actions on `ubuntu-24.04`), `Claude PR Review` on every push to a pull request (`claude-review.yml`, Claude Sonnet 5.6 on the Claude membership; it says so on the pull request when it cannot run), automatic version stamping and GitHub Releases from `changelog.d/` (the same job builds `web/` into `house/static/next/` when it changed), daily feed/schedule health checks, Dependabot, and issue/PR templates. |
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
    python3 dashboard.py --check                 # test every station feed and programme schedule once, and note a poor logo
    python3 -m onair.youtube status              # is YouTube Music connected, and how many saves are pending?
    python3 -m onair.youtube setup               # one-time Google OAuth setup (or open /youtube/setup)
    python3 -m onair.youtube sync                # backfill pending saved songs to the YouTube Music playlist
    python3 dev.py check                         # tests, Python and web/ checks, linters if installed, docs, secrets; offline once web/ is installed
    python3 dev.py worktrees                     # list git worktrees (--prune removes clean merged ones nobody works in)
    python3 dev.py hooks                         # install pre-commit secret and syntax safety hook
    python3 dashboard.py --trial                 # isolated local trial dashboard on a free port
    python3 runtests.py                          # offline tests, in about 10 seconds
    python3 release.py                           # versions in the change log, and which are on GitHub
    gh issue list                                # planned features, bugs, and real-hardware testing checklists

To change the stations: follow `.agents/skills/add-station/SKILL.md`, or ask an agent to. The lineup is in
`onair/stations.py`, where a station that has left keeps its entry in `SHELF`, so that it can come back. If you changed one of the twelve presets
(slots 1 to 12), run `python3 wiim_presets.py apply all` to write the updated preset table to the
streamers; extra stations (slot 13+) are played directly by URL and need no `apply`. Use the best
stream the station offers, and record its real bitrate and codec on that line. Measure the bitrate
from the audio, since the label a stream sends can be wrong: WYEP and WUNC both say 56 and send
128k. A station whose stream will not play in every browser can state a second address for the page
alone (`web_url`, with `web_quality` where its format differs); the presets keep `url`. KALX is one: the
streamers get FLAC and the page gets AAC. Preset art is a square PNG or JPEG of 150 pixels or more. The same line states the station's
traits, the ways it differs from the others; `onair/traits.py` lists them and what each means.
Each station also states its look: a colour (`hue` and `lightness`), the pulse of its light (`pulse`
and `pulse_period`), the real `latitude`, `longitude` and `time_zone` of its city, and its FM
`frequency` (never read from the name; a web-only channel gives its parent station's), and whether
it is on the air itself (`own_signal`; the page's antenna joke is told only for one that is). The dashboard
sends them with every station in `/api/now` as one `look` object, for the page's keys,
ON AIR light, map and tuning. Hues must stay 15 degrees apart (a test checks), so the add-station runbook
has a step to choose them.

The background dashboard writes to `~/Library/Logs/onair-dashboard.log`. To remove it from the
Mac completely, take the On Air lines out of `helpers/hammerspoon/init.lua`, reload Hammerspoon,
and run `python3 service.py uninstall`.

A streamer that is switched off is skipped and named in the output; nothing waits for it.
The status page lists it as off, and it is left out of the group until it is switched on again.

### When a streamer was off for a change

It keeps its old presets. The next time it is on, the dashboard reads its presets within half
a minute. If they are behind, **More** says "presets behind" beside it, and **Open the status
page** there lists what differs. **Bring up to date** there, tapped twice, saves the streamer's presets as they are into `backups/`, writes the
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
| NPR Cadence (`cadence.nprstations.org`) | WYEP, WUNC | What the stations' own web players call. Needs the channel id from the station site. |
| NPR Composer | KUTX | Older NPR service. |
| Station API | KEXP, WWOZ, WXPN, WXYC | WXYC's is the feed behind its own playlist page. |
| SecureNet Systems XML | 104.5 Dave FM | Official XML status feed; marks commercial breaks and gives UTC start times. |
| Stream metadata (ICY) | WFMU, WFMT, WKCR, WNCU, WNXP, The Drop; beside their own feed The Current, WYEP and WMSE; the back-up for WUNC when its feed names no song | Read from the audio stream itself, once a minute at most for the first six and twice for the next three. Where there is a feed too, the one that changed last is believed, except (on WYEP and The Current) a song from the feed that would leave the stream's new title under two minutes. |
| Spinitron playlist page | KXLU, WMSE | Read from the web page, once a minute at most and never two pages within 10 seconds, as the site asks. After the site has refused (too many requests), each page is read every 3 minutes until 6 hours pass with no refusal. While it refuses for long, a key whose stream names no song either shows the programme in place of the song. |
| KALX's own "now playing" | KALX | The small piece of a page that the station's front page asks for, read once a minute at most. It gives the song and its cover with no start time, so there is no bar, and the song leaves the key 5 minutes after it was first heard. Should the site send something else altogether, the status page says the feed is failing. KALX's schedule still comes from its calendar on Spinitron. |
| Scraped web page | The Current | Fragile: breaks if the site is redesigned. Where neither the page nor the stream gives a song for long, the key shows the programme, as any station's does. Where the schedule names none, it says that nothing is reported, or "Feed unavailable" if the stream does not answer either. |
| Apple iTunes search | song lengths for KEXP, WXPN, WXYC, KXLU, WMSE, 104.5 Dave FM, WFMU, WKCR | The first six give a start time but no length, and no match means no progress bar. WFMU and WKCR give neither, so they never show one: there the length only says how long a long piece stays on the card. A title typed all in small letters takes Apple's capitals from the same answer, when every word is the same; for such a title Apple is asked on the other stations too. A stream line with two hyphens or more ("Anti-Hero-Taylor Swift", The Drop and The Current) is cut into title and artist where Apple knows the song, and stays whole where it does not. |
| MusicBrainz and the Cover Art Archive | cover art for any song whose station sends none, and first for Dave FM and The Drop | See "Cover art" below. No sure match means no art. |

Song timing for the progress bar: KUTX, The Current, WYEP and WWOZ publish both the start
time and the length. The six read from their stream (WFMU, WFMT, WKCR, WNCU, WNXP, The Drop) publish no start time, so
they never show one. WNCU's puts the length of most songs beside the title, which says when the song leaves the key.

For KEXP, WXPN, WXYC, KXLU, WMSE and 104.5 Dave FM the length is looked up by artist and title, and that is the
roughest part of the bar. Scored on 18 Dec 2026 against 254 songs that KEXP and WXPN had just
played, comparing the looked-up length with how long each song was really on air:

| Out of 254 songs | |
| --- | --- |
| Length within 20 seconds of the time on air | 138 |
| Length more than 20 seconds too long (the bar shows time left that is not there) | 39 |
| Length shorter than the gap to the next song (usually the DJ talking, so it cannot be judged) | 45 |
| Not found, so no bar | 32 |

The too-long ones are mostly not a wrong match. The station faded the song, talked over its end
or played only part of it; half of them are over by 20 to 40 seconds. Where the catalogue holds
several cuts of a song (album, single edit, live, remix) the lookup takes the first, and choosing
differently was tried five ways on the same songs: the shortest, the most common length, the one
from the same album, refusing live takes and remixes, and giving up when the cuts disagree. None
did better, and picking with hindsight would have fixed only 7 of them. The one rule that earned
its place is that the whole title has to match, which stops a medley getting the length of its
first half.

The audio reaches the house well after the feed says a song started, so each station can carry a
`delay` trait in `stations.py` that shifts its bar later. The values were measured on 18 Dec 2026
by watching the song titles inside each audio stream and timing them against the feed:

| Station | Delay | Measured on |
| --- | --- | --- |
| The Current | 70 s | 12 songs, 64 to 74 s |
| WYEP | 88 s | again on 24 Dec: 15 songs, 71 to 102 s; and about 95 to 102 s in the sound of 7 |
| KUTX | 63 s | 5 songs, 60 to 82 s |
| KEXP | 40 s | 6 songs, 37 to 46 s |
| WXPN | 40 s | 3 programme segments, 37 to 38 s (no songs were on air) |

The first three were timed with a fresh connection every 10 seconds, which hears what a player
that has just pressed play hears. KEXP and WXPN only show their titles to a listener that
stays connected, and such a listener reads the stream's newest audio, about 10 seconds ahead of
a player (each of these streams hands a new listener its last 10 seconds to start on, and a
player stays that far behind). Their figures include those 10 seconds. The Current, measured
both ways, came out at 70 and 67 seconds.

WWOZ, WXYC, KXLU and 104.5 Dave FM send no titles in their streams, and WMSE's has not been
looked at; their delay is recorded as unknown and nothing is shifted, so their bars probably fill early. They would have to
be timed by ear.

The delay is one of the station traits. `python3 -m onair.traits` prints all of them as a grid, with
what each observation rests on: which streams were seen to open with an advert on 18 Dec 2026
(KEXP on one of three looks, WXPN and WUNC on two), and which showed none when counted
over five rounds on 25 and 26 Dec 2026, which carry song titles, which
feeds give a song's length, and so on. An answer nobody has checked shows as "?".

### Cover art

A station's own cover art is used (KEXP, WXYC, The Current and WXPN send it; WWOZ and KUTX have
a field for it that was empty on every play looked at). 104.5 Dave FM sends it too, but once sent a
tribute album's sleeve, so there On Air's own lookup comes first and the station's picture stands in
where that finds nothing. The Drop's stream sends a picture too, not always the song's own sleeve, and is
treated the same way. Their cards go without a picture while we look, for a minute from when the
song was first heard at most. For any other song
On Air looks the sleeve up by artist and title, preferring the album the feed names, in
MusicBrainz and the Cover Art Archive, which are run by a non-profit. It happens after the song is
shown, so the picture can arrive a little after it does. The page shows cover art in the box at
the start of the strip, taped up large from there, and on the lock screen. Where a station names a
very small picture kept by Apple or the Internet Archive, the page asks for the larger copy, and
shows the small one if the larger is not there.

No art is better than wrong art: a compilation, a live recording or a various-artists collection is
only used when the station names that very album. For a remix, our lookup takes a sleeve only from
a release with that very remix on it, and most often finds none; a station's own picture still shows. Nothing is looked up for WFMT, whose stream
gives the composer, so any recording of the piece would look like a match. Programmes and talk are
never looked up. Each song is looked up once and a miss is remembered.

Scored on 22 Dec 2026 against 95 songs from the stations of that day that sent no art (KUTX, WFUV, WWOZ,
WYEP, WBGO, WNCU and WQXR): 64 got a sleeve, 8 were WQXR's and are never looked up, and 23 got
none. The sleeves were looked at where the same one had come up in a first pass (52); the other 12
were judged by the album's name, and none seemed wrong. Four show a real release of the song that
is not the album the station named. A play of 23 Dec that named a remix (Cardi B, "I Like It (Ester
Dean No Lies Remix)") used to get the sleeve of an instrumental release, and now gets none. Apple's iTunes search would have found about 73 of the same
87, faster and more reliably, but Apple only allows its artwork to be used to promote its own
store. `tests/test_art.py`
holds the plays and the answers.

MusicBrainz is often too busy to answer, for everyone at once (two searches in three on the
afternoon of 22 Dec, even well under one a second). On Air waits as long as it asks and tries again
for as long as the song is on, a little less often each time. Measured that afternoon on the 34 songs
that started without art over 20 minutes, 20 had a sleeve within a minute and 25 within three; before
this waiting, 5 and 11.

## Where the programme guide comes from

Each station publishes its schedule its own way, so `schedule.py` has a reader per kind, and
each station names its reader in the `guide` trait. All were read live on 20 or 23 Dec 2026,
and where a station's now-playing feed names its show the two agreed.

| Station | Where its schedule comes from | What it cannot show |
| --- | --- | --- |
| KUTX | NPR Composer, one day at a time | |
| WYEP, WUNC | NPR Cadence, one day at a time | No hosts. |
| KEXP | The station's weekly time slots | The regular week only: no guest hosts or specials. |
| WXPN | The station's list of programmes, each with its weekly times | The regular week only. |
| WNCU | The station's weekly schedule | The regular week only. Nothing is listed from midnight to 3 AM on Mondays or before 6 AM on Sundays. |
| WWOZ | The weekly table on its site, read from the web page | The regular week only. |
| WFMU | The weekly table on the station's site, read from the web page | The regular week only, so a fill-in or a special is not shown. |
| KXLU | The weekly grid on the station's site, read from the web page | The regular week only, with no hosts. |
| WMSE | The weekly schedule inside its page of shows | The regular week only. Shows that take turns in one slot are both named. |
| WNXP | The weekly timetable on the station's site, read from the web page | The regular week only. |
| KALX, WKCR | The station's calendar on Spinitron | It is read every six hours, so a late change of DJ may not show. |
| WXYC | The station's own playlist feed | Nothing ahead, and a new DJ can take up to half an hour to show. |
| The Current | Its schedule page, read from the web page | It publishes nothing ahead. Later hours are what it had on the same day a week before, marked "usually", and can have holes. |
| WFMT, 104.5 Dave FM, The Drop | Nothing to read (WFMT's schedule page turns programs away, and The Drop's site turns AI programs away) | One programme around the clock. WFMT's stream names its programme when no piece is on. |

Where a station says something about a programme, the Guide shows it (at most 300
characters, as plain text). WUNC, WYEP and KUTX send it with the schedule, only for the
programmes they have written one for, and so does WXPN. KEXP (its programme list, else the
slot's tags) and WNCU (its show pages) each take one more request, once a day. WWOZ, The
Current and the two one-programme stations send nothing to show.

Those read from web pages are fragile in the same way as the scraped now-playing feeds: when
a site is redesigned that station's row in the guide says there is no schedule, the strip loses
its "until ..." line, and the status page says why. The page keeps the last good schedule in the
meantime.

Some sites now and then ask a machine to show that it is a browser ("One moment, please...") before
they send their page. On Air does not try to get past that. A dashboard that gets such a page
reports the guide as failing, but `dashboard.py --check`, the daily check on GitHub included, marks
it `--`, says that it could not look from there, and does not fail: the site may well answer
everyone else.

WXYC lists only shows that have begun, so when its feed answers and every show in it is over,
nobody is on air: the daily check passes, the guide has a blank row, and a wide window's Guide
column says "No schedule". A feed that fails, or that
has no show that can be read, is still a failure, and so is any other station's empty schedule.

A day-by-day schedule and the two that only know the near future (WXYC, The Current) are read
again every 30 minutes; a weekly pattern every 6 hours; one that failed, five minutes later.
Nothing is written to disk, so after a restart the guide says "Reading the schedules" for about
20 seconds.

On the page the station's own now-playing feed wins where it names the show, because it knows
about today (a guest host, or a special). The schedule fills in where the feed names none.

## Things to know

- Presets are written through an undocumented interface (the one the WiiM app uses). A
  firmware update could change it. Backups are taken automatically before every write.
- The dashboard has no login. Keep it on the home network. The status page shows no keys or
  tokens, but it does show the streamers' addresses.
- It asks every station what it is playing once a minute, round the clock, for the song log
  (every 20 seconds while the page is open, except those read from their stream, from Spinitron, from WXYC's
  playlist or from KALX's own "now playing", which stay at once a minute or, on Spinitron after it has refused,
  once in 3 minutes, and the streams read beside a feed, which are asked twice), and reads each station's
  programme schedule every 30 minutes or every 6 hours.
- For a song whose station sends no cover art it asks MusicBrainz (artist, title and album) and
  the Cover Art Archive, and the page loads the picture from the archive (which is at archive.org).
- Once a day it asks ipwho.is which city the house's internet address is in, for the signal map
  (`"listener_place": "off"` stops that).
- Needs Python 3.14 from Homebrew on an Apple silicon Mac (`/opt/homebrew/bin/python3.14`); it is tested on 3.14.3, pinned in `.python-version`. No packages to install for the local Mac dashboard (`onair/`, `house/`, `tools/`).
- Planned ideas, bugs, and real-hardware testing checklists live in **GitHub Issues**. What changed and when
  is in `CHANGELOG.md`.

## License

Copyright (C) 2026 Miles Camp.

On Air is free software under the [GNU Affero General Public License, version 3.0](LICENSE)
(AGPL-3.0).

Station names, logos, streams and song data belong to their owners. This project is not
affiliated with, or endorsed by, any of them. The small copies of a few stations' logos in
`web/public/logos/` are theirs, held only to name them, and the licence above does not cover them. The third-party code and fonts in the built page
keep their own licenses, listed in the `THIRD-PARTY-NOTICES.txt` the build puts beside it.
