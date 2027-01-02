# On Air redesign: what Miles decided

Every line in quotation marks is Miles's own answer or message from the design rounds of 19 to
21 Dec 2026. The rest is the plain reading of the sketch he chose. The letters point at the
screens in [`README.md`](README.md); the issue numbers are the pieces of epic
[#61](https://github.com/macamp0328/wiim-radio/issues/61).

Where a picture and this page disagree, this page wins. The pictures in
[`screens/`](screens/) show the older version of the strip, the keys and Stop: sections 3, 4, 6 and
14 record what Miles decided on 21 Dec 2026 after a design review of the built page.

On 22 Dec 2026 Miles asked for a sweep of the whole page: "Lets make sure we are pixel perfect, every
line, color, shade, and attribute studied and considered. Nothing cut off, nothing changing sizes."
The parts headed "From the sweep" are what the sessions doing it settled to get there (pull requests
#153, #154 and #156). They are not Miles's words, and he can overrule any of them. Whatever would
change the agreed look was drawn for him to choose from, not built. `npm run check:design` in `web/`
measures most of it.

## 1. The look (all screens, #66)

- A boombox or hi-fi faceplate in "warm cream plastic", with deep 3D keys. Of the three early
  takes: "I like boombox the best."
- "I like the 3d style buttons, would like to exaggerate it a bit more. Thinking tape cassette
  and old hifi level depths to buttons and toggles".
- "Colors and roundess is fun".
- No cassette and no level bars. "I don't think it makes a ton of sense, since its radio and not
  a tape player. It also consumes a lot of space without adding value." And: "We also wouldn't be
  able to get accurate "sound bar" displays, so its all a bit fake."
- "Playing things move." At rest only live things animate. A tap gets the showy motion.
- Three typefaces: a fat round one for names and keys, a terminal one for labels, handwriting
  for the paper sheets.
- The idea behind it: "using those traditional 90s computer styles and designs ... but merging
  that with all of the recent modern bleeding edge CSS and graphic animations possible today."

### From the sweep, 22 Dec 2026

- **A faded key is pale, not see-through,** so its words can still be read.
- **Stand-in letters are one set everywhere** (keys, strip, map, screensaver): a call sign loses its
  first letter ("KEXP" is EXP), and a name in words gives its initials ("The Current" is TC).
- **HOUSE and PHONE** were 18 px (round letters at 13 px since #242, below).
- The two deck typefaces travel inside the style sheet, and the page waits for them to be read, so no
  word is drawn in a stand-in and changes width afterwards.

### Only the stations have colour, 23 Dec 2026 (#228)

Shown three ways to stop the page's own colours looking like stations
([the drawings](drawings/228-station-colours/README.md)), Miles picked A, "only the stations have
colour". This overrides the colours of the page's own parts in the pictures and sections here.

- **A colour you see means that station.** The page's keys are cream. Stop alone keeps a colour, a
  dark red no station can have. The chosen side of a switch is white and pressed in, and a saved
  heart is dark.
- **Lamps, words on the dark readouts and the keyboard's focus ring are not counted:** they mean the
  same on every station. So the drawing has it.
- **How close is too close** is measured, in [`tokens.md`](tokens.md), "Only the stations have
  colour". A new station never needs checking against the page.
- **One exception, on purpose: the screensaver's rainbow.** Its sunburst, its rings and the shadow
  under the song's title keep four colours turned from the playing station's hue, some of which
  look like other stations. Shown that beside the station's own colour alone, Miles kept the
  rainbow (23 Dec 2026).

## 2. The ON AIR light (A, B, C, #69)

- "Lets move the on air light concept, and use that in the top left. So its animated and glows
  when a station is playing. Lets make the glow and color all a little unique based on what is
  playing."
- Colour: "Hotter and more neon".
- Each station has its own pulse: "Keep, but subtler". Since 28 Dec 2026 it is twice as slow and its glow half as strong
  (section 10, "Quieter").
- Dark when nothing is playing.
- From the sweep: the unlit letters are a little lighter (`#8b7681`), so the sign can be read when it
  is off.
- Walking through the page on his phone, 22 Dec 2026 (#189): "Tapping the ON AIR logo should play
  some radio static, or sound like someone tapping a mic to check it." A tap gets one or the other,
  made in the browser, quiet and under a second, and the sign moves with it. It never touches what
  is playing.
- After listening to takes on his phone, 24 Dec 2026 (#190): "stop: recordings / on air: number 4,
  two taps / station key: recordings". Stop sounds like a tape deck's key, a station key like the
  buttons of a games console, and the sign gets two taps on a mic (in place of the static or taps
  above). On for everyone, with one switch in More, "Button sounds".

### The speckle, 22 Dec 2026 (#189)

Miles, walking through the page on his phone: "The background's dots stop above Android's
back/home/apps buttons, but the colour continues. It looks wrong." They ended the same way under
the address bar. A page cannot paint on those bars, so the speckle now fades into the plain colour
towards both ends and stops in no line. Where the page does reach behind a bar, the dots run through.

## 3. Station keys and the tray (A, #70)

- Three columns of deep keys ("I like the three column one the best."), each with the logo, name,
  city, artist and song. "We need to be able to put more information into each channel button."
  "I also want to add the stations logos into the design".
- The song boxes are all the same height: "I also want to block boxes to stay the same height
  across all the buttons".
- One even outline where keys meet: "I don't love the double wide stroke currently."
- Preset numbers: "Leave them off".
- "We no longer have a hard limit of 12 stations. Lets assume the upper limit may be closer to
  15-20. We will need to be able to scroll the stations."
- "Scroll, but no rail". The row that peeks in at the bottom is the hint.
- Stations beyond the twelve presets are not marked: "No, all keys alike".
- Logos: "Remote logo, drawn fallback". Each station's own logo address, with the drawn mark when
  it fails to load. No copies in the repo for now.
- Today's genre filter chips are not in the design, and they go.
- Another station's last songs stay reachable ("Keep other stations' songs"), by "Long press on a
  key": press and hold a key to open that station's Last 10 without tuning to it.
- The listener bubble on a key is a bare number (see section 4). **Changed 21 Dec 2026, after the
  design review:** the numbers are hidden on the keys as well, until the real count exists (#98);
  see section 4.

### From the sweep, 22 Dec 2026

- **A playing key goes down 12 px,** not 13.
- **Where the peeking row is cut is chosen:** only under a name, under a city or between two lines of
  a song box, never through a letter. The rows move apart by the least that does it.
- **At some page heights every song box has a third line,** so the rows need not move far apart. The
  height of the page decides it, never what is playing: a key does not change size while the page is
  open.
- **Names:** 15 px at most on one line, 13 px at most on two, and always small enough not to break
  inside a word. City, lamp and song box line up along a row either way.

### Chosen from pictures, 22 Dec 2026

Miles was shown four look changes, before and after, and said "Build all four". The two on the keys:

- **The playing key glows** in its station's own colour. The light lies on the tray, under the keys
  beside it, and does not move. Walking through the page on his phone later that day (#189): "The
  glow of the station keys seems a bit too large and butts up against other stations." The light now
  ends in the gap between keys.
- **Programmes are cream in the song box,** with the line under them in sand. Songs stay green and
  teal, so talk and music can be told apart at a glance.

The other two are "just played" under the phone's map (taken out again by #192, section 9) and the
taller wide keys (section 14).

### Bigger keys, 24 Dec 2026 (#346)

- "Current design won't work for people who don't see as well. We need to offer the station buttons in two
  sizes".
- "One across and scroll in a artful function". Offered a dial, a drum, a stack and one station at a time: "Dial is
  fine. Make it great".
- The switch, after seeing it built with a key at the top as well: "I want the switch to be in the more menu". It is only there.
- Settled by the session that built it, and his to overrule: the needle is ink (only the stations have colour); the dial opens at the station that plays, and only a hand turns it after
  that; the stations beside the middle one lean back and may be cut by the tray, since a turn brings
  them whole.
- Later that day, after trying it on his phone: "Its working. perhaps it could use some tweaks and polish to make it
  best in class. perhaps we can nudge all buttons and text up just a bit, when the bigger setting is on". From pictures of
  12% and 25% larger he chose 12%, and everywhere: not only the deck but Last 10, Guide, More, Saved songs and Status. The map
  and the screensaver stay as they are.
- Of the polish offered he chose whole song titles, livelier turning and the quick jump along the scale, and left out clearer
  neighbours. On his phone the buzz was "Out of step" and the scroll "Too stiff" with a landing that "feels wrong", so the click
  now comes as a station reaches the needle, and a finger's turn is the page's own (`features/keys/turn.ts`).
- Settled by the session, his to overrule: the row in More is now called "Bigger keys and text", since it is no longer only
  the keys.

## 4. The now-playing strip (A, C, #71)

- "And then lets keep the slim strip idea. tahts the cleanest".
- It carries: logo, name, city, song, artist, song progress, stream quality.
- The show line sits at the "Foot of the strip".
- Listener counts: "Keep as a concept", with sample numbers. "I like the idea of sharing counts
  of users who are listening".
- Until a real count exists: "show sample numbers, and make sure we have an issue open to add this
  feature for real". The real feature is #98.
- How the sample numbers are labelled: "Bare numbers everywhere". The sketch's "(sample)" is not
  printed, in the strip or on the keys.
- Stopped: "collapse it, turn the on air light off." On a phone held upright it still does. Beside the
  right column (#193) the strip keeps one height, stopped, tuning and playing, so nothing moves
  there; the session that built it settled that.
- Since #192 and #196 the strip also carries the Screensaver key (section 10), at the right end of
  its foot, in every state. The folded strip stays 34 px, and the key's tap area reaches above it;
  "No speakers are on" is 76 px to hold it.

### Changed on 21 Dec 2026, after the design review of the built page

Decided by Miles, after the review in the comment on issue #61. The pictures `a-deck-playing.jpg`
and `c-stopped.jpg` show the older strip.

- **The song has room.** The artist gets a line of its own under the title, and the title has the
  strip's whole width. The artist is never left out when there is one. The strip keeps one height
  from song to song so the page does not jump (it grew from 108 to 132 px to fit the extra line).
- **No HOUSE or PHONE tag in the strip.** Each version plays in one place (section 18).
- **A shorter show line:** the show and when it ends ("El Sonido until midnight", "World Cafe until
  9 PM"). No host and no next show; those are in the Guide. A guessed schedule keeps "usually", and
  an end that is not known is never made up (just the show's name). No ":00", "noon" and
  "midnight", and the day is named only when the end is more than 24 hours away. Descenders are
  not cut: the show line and the station name get room for their commas and tails.
- **"No speakers are on".** On the Mac's page, when no streamer answers, the strip says so in
  place of "Nothing playing", calmly (switched-off streamers are normal in this house), and as low.
  It had a key that chose This phone until #388; Miles on what goes there: "i guess nothing in its
  place?". It is not shown while the first answer is loading, when the page cannot reach the server,
  or on the public site. It rests on the same fact as the station keys' "The
  speakers are off or not answering".
- **Listener numbers are hidden** in the strip and on the keys until they are real (#98): they are
  drawn only when the server sends a count. They are made up today, and beside real songs a made-up
  "8 in" reads as a fact. This replaces "show sample numbers" above.
- **With the real count (#98), 22 Dec 2026:** nobody is no bubble, and one is a "1", your own play
  included: it is true, and pressing a key that then reads 1 is how the number explains itself. The
  bubble is always on the top right corner. The Christmas tree moved to the top left for it, "even if
  it covers the radio logo" (23 Dec 2026).
- **A larger, brighter tree** (24 Dec 2026): "Christmas tree need to be larger and brighter". It is
  half as large again (37 by 43 px, was 25 by 29), a brighter green with lit bulbs and a glowing
  star. The size is the session's: as large as it goes without touching the station's name.

### The album cover: a box that turns, and tape (#239)

The first build, a sleeve peeking out behind the strip, was live for a day. Miles, 24 Dec 2026, on a
wide screen: "I like the idea of the cover art, but it needs a better home. the space is too tight, and
it breaks up the lines". Shown four homes ([the drawings](drawings/239-cover-home/README.md)), he chose
the logo's square, his own way: "I like the image living where the station logo art. Tapping it should
"tape" it across the screen via animation. And the logo square and cover art should "rotate" animation
when its switching. Like the song ending and going back to the station, or when we first get the album
art in. a 3d box or something". Shown it at the logo's old 50 px, the same day: "The square can get larger.
I like having the tap mean two different things, depending on if tis the station or album art".

Settled by the session that built it, not his words:

- **The box turns once for each real change:** logo to cover, cover to the next song's cover, back to
  the logo, and to another station's logo. It turns only when the next side can be painted, and always
  to the newest answer, so nothing queues up. It never changes size or place.
- **As large as the strip holds without growing:** 82 px on an upright phone, 64 px on a phone on its side
  and on one under 360 px wide (where 82 cut the station's own name), and 100 px on a wide screen, where
  it stands beside all four lines. With the bigger keys (#346)
  the strip and the square are drawn larger too, but on an upright phone under 405 px wide the square stays
  about as it was. Play, while paused, has the same square. The map's strip keeps 50 px.
- **It draws back a little as it turns,** since a box edge on is wider than its side. It stays 5 px or more
  clear of the words, the dotted line and the strip's outline all the way round.
- **A press while the side changes does nothing.** The two sides do different things, and the one that was
  aimed at is leaving. It counts from the finger coming down, for the 0.62 s of a turn, and does not reach
  Last 10 behind it. The name a screen reader hears is that of the side turning in.
- **A slow cover does not leave the last song's beside the new song:** after 1.5 s the logo comes back.
- **Taped up, it lies over the page's lines on purpose,** a little askew, clear of the bottom keys (so
  Stop is always there) and of the strip, except on a phone too small for the column on its side. What
  it does not cover works as ever: it is no screen, and nothing is dimmed.
- **The box stands open while the cover is up,** and a tap on it takes the cover down too. So do Escape,
  Back (where the browser tells the page of it, as Chrome does), opening another screen, and the keyboard
  reaching something under it.
- **The song changes while it is up: it stays, and the next cover fades in under the same tape.** A
  song without one takes it down, then the box turns to the logo. Stop takes it down.
- **The logo's tap is the screensaver, as before.** A cover's is the tape; the strip's Screensaver key is
  always there.
- **No cover is the logo:** a programme, a break, a station waiting for its first tap, no art, art that
  fails, or a picture under 128 px, which taped up would smear. The map's strip keeps the logo. A paused
  phone has Play there.
- "Reduce motion": no turn and no flight, the picture is simply another.

### Coming back to a station, 23 Dec 2026 (#297)

- Miles: this phone only; after Stop it stays stopped; where the browser blocks sound the station
  "waits one tap away and does not look as if it plays".
- Built from the paused strip (Play in the logo's square) and the folded strip's "Last:" line. The
  waiting key is down with its lamp dark and no glow. **Miles picked that look** of three (lit as
  a paused key, dark, or up): "I like B."
- With it: "But its confusing have both the play and stop button active". Wherever the strip offers
  Play for a silent station, waiting or paused, Stop wears the faded look of nothing to stop
  (#237), on the deck and in the corner of every screen. A press still lets the station go. The
  house is unchanged.

### From the sweep, 22 Dec 2026

- **Before the first answer the strip is open and empty,** so nothing jumps when the answer comes.

## 5. Tuning in (B, #81)

- Light warm-up or dial sweep: "Both".
- After the first motion round: "Go further". After the second: "This is it".
- What that is: the light warms up letter by letter and spills its glow, the dial needle sweeps
  and wobbles across a pip for every station, and the key's lamp throws rings.
- Walking through the page on his phone, 22 Dec 2026 (#189): "The tuning animation for a new station
  should be based on the station's actual broadcast signal: 88.9 should be towards the left, for
  example." So the dial is an 88 to 108 FM dial.

### When the sound stops by itself, 26 Dec 2026

Asked what the page should do when a stream hiccups (it used to play the whole tuning-in show, though
nobody had tuned), Miles chose "Hold, then say so" over saying nothing and over tuning in again: the
song and its cover stay; after two seconds, or at once when the signal is known to be lost, the ON AIR
sign dims a little and the strip's small line says "Catching up"; both ease back with the sound. Play
after a pause is somebody pressing a key, and still tunes. The TV holds its picture in the same way.

## 6. The keys along the bottom (A, D, #73, #74)

- Last 10, Save, Share, Guide, Stop.
- Save and Share act on the song playing now: "And we need the share and save buttons for the
  currently playing song too".
- "We need the save button for the save action. We don't need a button to see the saved songs,
  since they should be in youtube music already."
- Last 10 is a handwritten sheet: "For the last 10, every song needs a save and a share button".
- The Last 10 key opens the playing station's list. A long press on any station key opens that
  station's list (see section 3).
- The hint for that long press: "A line in the Last 10 sheet". A small handwritten line (plain letters since #242) at the
  foot of the sheet, "Hold any station key to see its last 10."
- **Changed by Miles, 23 Dec 2026 (#193):** the control keys are Last 10, Save, Share and Stop in
  every layout; the upright phone also has Guide, because it has no column. With a column, the Last 10
  key puts the list in the column and the same key takes it away (section 14).
- **The list is one piece of paper, from the key to the sheet** (#169, 22 Dec 2026). Holding a key
  slides a paper slip up out of it. When the hold is done the slip comes free, rolls up, flies over
  and unrolls as the list, with no cut in between. Closing is the same film backwards, faster, from
  wherever the paper is, and nothing waits for it: the deck can be used at once.
  - A tap shows a sliver of the paper for a moment, so the hold can be found without being told.
  - A press longer than 300 ms is no tap: let go before the half second and the slip drops back,
    and nothing is tuned. A finger that slides off the key or scrolls the tray does not tune either.
  - Another list opened while the first paper is on its way home does not cut it short: both are seen.
  - The Last 10 key, the strip and Shift+Enter let the slip pop out of their own key. An address
    opened by hand simply shows the sheet, as no key was pressed.
  - A phone gives a 12 ms buzz when the hold is done.
  - With "reduce motion" the slip is simply there while the key is held, and then the sheet is.
  - The paper starts 90 ms after the finger, when the key is down. That keeps a tap as quick as it
    was: while something on the page moves by itself, Chrome tells of a lifted finger only with the
    next frame.
  - `npm run check:hold` watches every frame of it.
- **Stop fades when there is nothing to stop** (21 Dec 2026, after the design review), like Save
  and Share without a song, instead of staying pressed in and bright red. It stays lit and working
  whenever something plays, while a switch or tuning is underway, while this phone is connecting,
  and whenever the page is not sure (the first answer loading, the server not answering, an answer
  that is old). A Stop that cannot be pressed while there is sound would be the worst outcome, so
  a faded Stop still sends if it is pressed.

### From the sweep, 22 Dec 2026

- **Last 10 has its ten ruled lines from the start** and is written on when the songs come, so the
  paper does not grow. A long list runs off the foot of the paper.

- **Stop on every screen (#237).** Miles picked "Stop key stays put", 23 Dec 2026: the same red key in
  the deck's bottom right corner on every screen that covers the deck, the way back giving up its end
  for it. No pause key, and Stop does not turn into Play. On Last 10 it alone stays lit. Where the
  deck stays in view beside a screen there is no second one; the full Guide and the screensaver cover
  a wide window, so there it ends their back keys (96 px wide, the session's choice).

## 7. The Guide (E, N, #75)

- What is on across every station, in this style. It scrolls both ways.
- A station can be played from it (#191; this replaces "nothing in it starts playback"). Miles:
  "perhaps tapping the station on the left column? Or there is a 'play this station' button in the
  info box". Both: each name in the left column is a small key in the station's colour that tunes to
  it, latched with a red lamp while it plays and amber while the house switches to it, and the box
  has a labelled Play key for the station of the tapped show. Both do what the station keys do, with
  the same messages. Dragging the grid from the names never tunes, and tapping a show only says more.
- The box at the foot says more about the tapped show: its hours, how long is left, its host, and
  what the station says about the programme where it says anything. With nothing to say it gives
  what comes next. The box keeps one height whatever is tapped, so the grid never changes size under
  the finger; a longer text scrolls inside it.
- From the sweep: A show too narrow for a few letters shows none.
  With a mouse it has slim scrollbars in ink, each only beside what it moves; a touch screen shows
  none.
  A show with no host gives its name a second line before it is cut; a tap says it whole.

- **In a column (#193):** a wide window shows the Guide in the column beside the keys, and "Full
  guide" opens this timeline over the whole window.
- **Three hours in the column** (24 Dec 2026, later the same day): seen live, the named blocks below
  "just looks like the station switch again". Miles: "I do want to see that three(?) hour range with
  the bars representing the time range. just like the real guide." So the column is drawing B: the
  station names as plain lettering, and each show a bar as long as it lasts, in the full Guide's own
  blocks, hours and now line. Settled by the session that built it: it does not scroll sideways; it
  starts on a half hour, 10 to 40 minutes before now; a show that runs past an edge is open at that
  end; a press opens its words under its row, with its times; a column with too little room (a small
  phone on its side) shows two hours; on any phone on its side the hours share a line with "Full
  guide". Still nothing in it tunes or looks like a key.
- **Named blocks** (#364, 24 Dec 2026, replaced the same day by the three hours above): the column was "pretty boring looking. it looks like an
  afterthought". Of the drawings
  ([`drawings/364-guide-column/`](drawings/364-guide-column/README.md)) he picked "A. Named blocks":
  one flat block per station in its colour, with its name as plain lettering, the show on now, when
  it ends, what is next and how much has gone; ON AIR and TUNING are written on their blocks. A
  station with no schedule shows the song on air. A press says more about the show under it. All 17
  stations show at 1440 by 900, two on a phone on its side. **Nothing in the column tunes or looks
  like a key**, on his words about the first round: "keys arent' needed, because the station
  buttons are visible".

## 8. More, round the back (F, #76)

Screen F also draws a row for full screen and HTTPS, and one for the YouTube Music set-up. After
Miles walked the page on his phone (#192), both are gone: "both pages just clutter the more menu".
A row for the screensaver is there instead, and it comes first.

- "I don't think the streamer status needs to always be visible. Once they are on, they are
  stable. I think we could add an extra "settings" or "more" button and screen. This is
  where we can tuck all the extra stuff that distracts from the UX."
- The map goes there too: "Move Map in there too".
- An attention dot on the More key: "No dot at all".
- On a wide window the key opens and closes More (24 Dec 2026, #361): it "should serve as a toggle", and
  "we can keep the 'back to the deck' button too". Settled by the session that built it: the key stays
  down while More is open.
- On the More screen itself, a streamer that needs a look is flagged as screen F draws it (amber
  lamp, tag and note). Asked whether More should stay calm or flag it: "Flag it like F".
- From the sweep: the streamers' panel keeps its place while the first answer is awaited, and no line
  claims anything before it ("Every song you saved", not "Nothing saved yet").
  No line names the playlist, because a name can be any length. A streamer that follows the leader
  says what the leader is doing.

## 9. Signal map (G, M, #77)

- "The map is pretty neat, I very much like the geographic nature of the radio stations."
- Every station pinned at its city, and the route to the listener. No times there (#192): the time
  zone pills along the top of screen G and the line under the map both "aren't helpful or needed".
  The Guide keeps its times.
- Where the listener's end of the route is: "I want it to be located based of internet signals we
  are getting from the users". So it is the listener's own city as the network sees it, at city
  level only, and somewhere else on a VPN. Finding it is #106; with no place known the map draws
  no house pin and no route.
- The small station chips: "Fine as drawn". The keys are the main way to tune. **The chips' look
  is replaced** by the faces below (#365).
- **Faces on the map** (#365, 24 Dec 2026): of three drawings
  ([`drawings/365-faces-on-the-map/`](drawings/365-faces-on-the-map/README.md)) he picked "B, face
  and letters". Every station is its screensaver face, hat and all, with its letters in a tag under
  it, about 32 px and 46 px on air. The face on air **sings**, as on the screensaver, and is still
  under reduce motion. One component draws the face in both places, so a new face or hat is in
  both. No station moved for it: the room each is given on the map is the old chips'.
- **No name is ever covered** (#365): he picked letters so that a station can be chosen by reading.
  Every face and hat is drawn under every tag and number, and at any width a tag or number steps
  aside from another's and from a neighbour's eyes and mouth.
- Stations whose cities are close (two in New York, Newark next door): "Automatic spreading". The
  stations carry real coordinates only (#64); the map spreads chips that would collide, by rule.
- From the sweep: chips keep their size in pixels while the map scales, so they stay easy to tap, and
  a small, crowded map grows taller instead. The words under the map keep room for their longest text.
- **One list on the screen, not two** (#192, after Miles walked the page): "just played" under the
  phone's map is gone ("redundant and separated"). The map takes its room, and a Last 10 key is the
  one clear way into the list. A wide window keeps its "just played" under the map in the side
  panel (screen M).
- **From 23 Dec 2026 (#193)** the map is not on any wide page: it is under More at every size, and
  "just played" is gone everywhere.
- **Last 10 opens over the map** (#192), from that key or from the strip under the map, not over
  the station keys. Closing it leaves you on the map, and the same is true of any screen it is
  opened from.

- **Santa hats** (#279, 23 Dec 2026): a station that wears the tree on its key wears a Santa hat on
  its chip and on its face on the screensaver. "Each one unique and varied": no two of the 13
  stations' hats look the same, and a station keeps its hat (by its slot number). No drawing round;
  he looks at screenshots before it goes live. The keys keep their trees.

- **Listener numbers** (#278, 23 Dec 2026): "I want the listener counts added too. Just a small
  number somewhere". A small plain number by each station on the map and on the screensaver, only
  where the keys would show one. Nothing livelier. He sees screenshots before it goes live.

- **Both maps redrawn** (#434, 25 Dec 2026; [the drawings](drawings/434-maps-without-pins/README.md), four rounds). "The
  current pin and line attaching to icon is a bit clunky ... And then the house and our device often looks bad."
  - **Atlas pins on the signal map**: a fine dot at the true city, a thin line, the face and its letters. The crowded East
    stands in a column out at sea.
  - **A real country**: coast, states, lakes, rivers and mountains from official map data, not from memory: "lets triple check
    the map and details are accurate". `geo.test.ts` holds it to real distances.
  - **You are a glowing dot**, on both maps: "Lets just make ti a cool glowing dot that is easy to see?" No house, no "Your
    house". Amber at rest, the station's colour while it plays. It pulses at rest too, the one thing that does with nothing on.
    Off the map it stands on a small island on its own side, the city's name under it.
  - **No strings.** This ends #194's strings and #289's rules for lines round the house, both below.
- **The routes were strings** (#194, 23 Dec 2026; gone with #434): of three drawings
  ([`drawings/194-livelier-routes/`](drawings/194-livelier-routes/README.md)) he picked "A,
  strings". Every station's line is a solid string tied to the roof. A finger brushed across bends
  it, it slips off and settles; the one on air never quite comes to rest. No sound, and a string
  never tunes. A listener off the map (abroad, Alaska, Hawaii) gets a small island in the sea on their side, under their
  city's name. Strings are on the map only, not the screensaver.
- **Lines kept clear of "Your house"** (#289, 23 Dec 2026; no house since #434), the strings too: where one would cross
  the words, they take another side of the house, and if need be the chips and the house move a
  little. A string may touch the house, being tied to it. Where clearing them would put the house far
  off, one string is let across (a few inland places today).

## 10. Screensaver (H, O, #82)

- Rings pour out of the playing city in that station's colours, and every station is a face.
- **The same faces are on the signal map** (#365, section 9), with each station's letters under it.
- **A face of its own for every station** (#195, 23 Dec 2026): of three drawn sets he picked "B, its
  town" ("I like B"): a thing from the station's town, at rest and singing. A face belongs to the
  station (its call sign), never to its slot. A station nobody has drawn gets a lumpy radio creature
  with an aerial, shaped by its place on the dial and the map, its eyes and mouth by its light.
  A face that cannot stand near its city goes out over the sea, not over another state ("New York
  out of Maine"), with no station moved by hand. The keys' own `FaceIcon` stays the plain face.
- **Towers** (#434, 25 Dec 2026): "I like the towers for the screen saver, but lets add some variety in them". Each face stands
  on the kind of thing its station broadcasts from (`air.ts` says which are known and which are guesses), with its colour on
  the ground as far as its signal reaches. He picked "A, room to stand": only WXYC and WUNC share a mast, as they really do.
  "The towers are also a bit too tall": only crowded ones rise.
- **A few pins at sea on the East Coast** (#434): "Perhaps we can add a few atlas map pins to the east coast, which will help.
  use sparinly". Three: WFMU, WXPN and WNCU. With two, a face still hid behind a mast at some widths; with three, none does.
- **"Fix New York first"** (#195, 23 Dec 2026, on seeing the faces; the towers and pins above replace how it was done): for a listener in the
  north-east, no New York face on New England and no station's line through the house or its words.
  Where the house placed first would be struck, the faces are placed first and the house after them,
  further out if need be, with a dot and a line at the listener's own place. Screensaver only, and
  390 px wide and up: at 320 there is not the room.
- How it comes on: "Both" (its key on the map, and by itself when idle). Since #192 there are more
  ways in: a row in More, and the playing station's logo on the now-playing strip.
- The idle timer: "5 min, only while playing".
- **On a phone it starts only when you open it** (#196, 22 Dec 2026): "sure that sounds fun".
  Computers and tablets keep the 5 idle minutes. A phone is told by a finger for a pointer, nothing
  that hovers, and a screen whose shorter side is under 600 px, never by its user agent.
- **Easier to find** (#192, 22 Dec 2026): "Lets make the screensaver button easier to find." A
  Screensaver key is at the foot of the strip on the main screen; its row in More comes first; on
  the map its key carries a face. The place on the strip was picked from three by the session that
  built it, and Miles can overrule it.
- What it keeps: "The clock,The ticker" (the "Also on air" ticker).
- **A tap on the ticker changes to that station** (#192), the one whose words are under the finger.
  A tap anywhere else still only closes the screensaver.
- **The words under the song say who is behind it** (#192), in place of the city's time and the
  route: the person on air choosing the music, the show and when it ends, and what comes next and
  when. Only what the page already has: a guessed schedule keeps "usually", and nobody is said to be
  choosing when no host is known.
- **The song brings its cover** (25 Dec 2026): Miles asked for "the cover album art to the screen saver page, including the
  chromecast version". Shown it small beside the title with the map always up, he chose to let the cover take the map's place (option D of
  [the drawings](drawings/239-cover-home/README.md)): "I like the roatation idea better actually", with "a very cool animation", "evironmentally
  influence, time of day or something". Then: "its a screen designed to be on for long periods of time. I get nervous of things
  getting boring when its exactly the same every time". A critic counted 137 changes an hour, all alike, so he agreed to let **the music make
  the change, not a clock**, and to cut the show down. Settled by the session, his to overrule:
  - A new song's cover comes up, stays 75 seconds and goes; the map has the rest, and in a long song the cover is back after almost four
    minutes. When the screen opens, and after a change of station, the map has the first 10 seconds.
  - The faces go out from east to west. The cover comes round from where the listener's real sun stands, or at night the moon if it is out, in
    its phase; else from under the horizon. It lands as a sleeve, and goes back the same way. Its shadow falls away from the sun.
  - No cover, or one under 128 px, is the map. A tap on the cover closes the screensaver. A press just as they change does nothing. Tab or an
    arrow brings the map back at once, and it stays while the keyboard is among the faces.
- **Weather, as the old games had it** (25 Dec 2026): "I also like those older game animation styles, which its leaves or snow falling in such a way
  its not obvious its looping". Three sheets, near ones larger and faster, every bit with a time of its own in prime seconds, so they do not line up
  again (`Weather.tsx`). "In the background of most things": it lies on the sunburst, behind the map, the faces, the cover and
  every word, and is there only while a station plays. Snow in winter from 37.5 degrees north, leaves in autumn and in a southern
  winter, petals in spring, dust or fireflies in summer. This is his exception to "nothing moves at rest that is not live".
- **Quieter** (Miles, 28 Dec 2026): "Overal, its too busy. We want to dial things back and have it more understated and artful. Its
  there for the people who notice the small things. This is what we want to do with all background animations". It replaces the
  three sheets above and "rings pour out" at the top of this section. His answers, of the choices given:
  - Leaves (and snow, petals, dust, fireflies): "Two or three, always", "Tone on tone": small, no outline, a shade deeper than the
    sunburst. The seasons are as they were.
  - Quieter too: the rings, the notes, the route's dashes, the sunburst and the listener's dot. On "The whole page": the signal map, the
    TV, the ON AIR light and the playing key's lamp. The singing face and the ticker stay as they were.
  - Settled by the session, his to overrule: note, ring and dot are one of each and **take turns** on one clock of 12 seconds, so a
    note leaves the face, a ring its city, and the listener's dot answers, as if the sound had come. All the times are in
    `docs/design/tokens.md`, "Motion".
- All of the sky is sums on the page (`sky.ts`): no weather service, and nobody is sent the listener's place. "Reduce motion": no weather, and the
  cover and the map just swap.
- Not done, on purpose: real night crossing the map, with faces that doze. Another session was changing the map that day.
- From the sweep: the faces keep their size in pixels, as the map's chips do, and the show line is the
  strip's short one.
- From the sweep: under "reduce motion" the ticker stands still, and on an upright phone it puts the
  station over its song, so more of the song fits.

## 11. Status (I, #78)

- Order: "Streamers first".
- Feeds: "Always list every feed". Each row opens for its details.
- Then version, YouTube Music, and HTTPS. Since #192 the YouTube Music row is there only when
  there is something to do: it opens the server's own `/youtube/setup` page.
- One button on the screen changes anything: Bring up to date, which asks twice. That rule is
  older than the redesign and stays (`AGENTS.md`, "Status page").
- From the sweep: "as of" stands beside the heading, and is left out while the dashboard cannot be
  reached. A feed's song is title first. Only a feed in trouble has a glowing lamp. Bring up to date
  has the room of its longest words, so it does not change size when it asks twice.

## 12. Saved songs and YouTube Music (J, K, #79, #80)

- The Save key stays on the deck. The list of saved songs lives in More.
- Removing a saved song: "No remove for now".
- From the sweep: the count stands beside the heading, stations go by their short names, and a long
  title takes a second line before it is cut. Saving, syncing and sharing move nothing in a row.
- The set-up screen (screen K) was built and then taken out (#192), to keep More uncluttered. Saved
  songs keeps showing the connection and the Sync key, and when the sign-in has run out it links to
  the server's own `/youtube/setup` page.

## 13. Full screen and HTTPS (L)

- Drawn as today's five Android steps, as a list to tick off.
- **Not being built.** On 21 Dec 2026 Miles said of today's `/https` page: "this whole page is
  likely not needed, since we are going to start working on" the hosted site (#33).
- **Gone** (#390, 25 Dec 2026): the `/https` page, `https://onair.local` and the certificate behind
  them. Miles: "yes, that is fine. its not needed". The full screen app is the public site's.

## 14. Wide screens (M, N, O, #83, #193)

Miles, 23 Dec 2026, from plain wireframes; it replaces screens M and N and the Map or Guide switch.

- **One deck in every layout:** "I like the idea of the "deck" staying the same across all layouts.
  The station buttons, and control buttons are always stacked, and then the thinner right column is
  additional information."
- **Now playing** sits between the station keys and the control keys; on a phone on its side it is at
  the top of the right column.
- **The column is the Guide's** (section 7). The map was "a bit like space filler", and is under More.
- **Last 10 is a key on the deck** ("since the last 10 played is always available with the long press
  andor button"): it swaps the Guide for all ten songs, and the same key brings the Guide back. A long
  press on a station key shows that station's list in the same place. There is no "just played".
- **Last 10 on a phone on its side**, Miles, 23 Dec 2026, of two pictures: "Under now playing". The
  list takes the Guide's place and now playing stays in view, though only one whole song fits.
- **A phone on its side** has the stations in one row that slides sideways, and nothing that scrolls
  the deck up or down.
- Settled by the session that built it, not his words: the header (ON AIR, More, House) stays over
  the deck on its side too; a screen under More takes the whole column there; the page grows to
  1600 px wide; the wide keys are taller (show and third line) only where the window is high enough
  that no station is pushed out of sight.

### How a screen goes, 26 Dec 2026

Screens grew open and were then gone in one frame. Shown the choices, Miles took "Fold back, fast": the opening
backwards in about 0.2 s, with the deck usable at once, over a plain fade and over leaving them as they were.

## 15. Icons

Asked on 22 Dec 2026, after the page was built, once it was clear that it had no icon of its own:

- What the set covers: the app icon, the icons on the page, the Mac menu bar and the link card.
  He did not pick a set of marks for stations whose logo is missing.
- What the app icon is: he picked both "Station key" and "Boombox". So it is a boombox built like a
  station key, and the browser tab, too small for a boombox, is one key with its lamp lit.
- How the page's icons are drawn: "Thick ink outline", like the heart and share icons that were
  already there, with a colour fill only when something is switched on.
- Drawn since the pictures here: on screens A, D and F the Last 10, Guide, Stop and More keys show
  their word alone. They now carry an icon over it, as Save and Share always did.
- **The tab's icon (#254, 23 Dec 2026):** of three drawn (`drawings/254-tab-icons/`) he picked "A,
  the station key". While something plays it is the key in the station's colour with its lamp lit;
  stopped, it was orange with the lamp dark, and the installed app's icon stayed (until #329).
- **No orange when nothing plays (#329, 24 Dec 2026):** shown three pairs
  (`drawings/329-idle-and-app-icons/`), Miles said "you can pick the icon pairs", and the agent that
  drew them took A, "cream key": stopped, the tab is a cream key with its lamp dark; the app is the
  same boombox on a cream burst, its handle no longer red.

## 16. When in doubt (all screens)

- Miles, 22 Dec 2026: "When in doubt, I want us to draw design and UI and UX inspriation from the
  works of Rafaël Rozendaal." What that means in practice is in [`inspiration.md`](inspiration.md).
- Which part of it: "I am most interested in all of the websites and domains he created. Most of this
  was at least 10 years ago. And the creative interactions that aren't explained but become obvious
  to the user rather quickly".
- It is for what this page, the pictures and `tokens.md` leave open. It changes nothing above.
- What the page is for, in his words the same day: "On Air's job is to get the user excited to listen to
  radio stations and explore new music and help open peoples eyes that a human DJ and supported
  independent radio can play music just as well as the megafunded tech company algorithm thats
  filled with AI slop".
- Why it matters to him: "I feel strongly about the idea that the streaming services are playing ai
  music to listeners, instead of real art." And: "I also feel strongly about where the highest paid
  individuals of these streaming companies are investing and donating. Even more so when you compare
  it to the radio."
- And how: "I think a good way to acheive that is through creative UI and UX decisions. Its not supposed
  to feel like every other website. User should have to explore, and they may miss things."

## 17. The lock of the hosted site (#93)

- Miles chose the second of three sketches, "the deck asleep", on 22 Dec 2026: "I like 2, but only if we
  can make sure its a seamless entry after a successful password. I don't want the station buttons
  moving around with a reload and rerender".
- So the sleeping keys are the real keys, in their final places. The password panel lies over the top of
  the tray, takes no room and lifts away. The colours come up first, then the names and songs, which are
  already there when the panel leaves. `npm run check:entry` measures every frame.
- Before the password the server tells the page how many keys there are, their order and their colours,
  and nothing else.
- A login that runs out while someone listens leaves the music on: the panel then names the station and
  has a Stop key, and the key that plays stays lit.
- And the same day: "as a fun added benefit, lets add some "waking up" affects as the user types in
  characters into the password bar, regardless if they are right or wrong." So a key comes up in its
  colour and dozes off, a small screen gleams or the sign glows, by chance. It never goes by which
  character was typed or whether it is right. The full waking is kept for the right password.
- Not his words, settled while building: a sleeping key gives a little under a finger and hands you the
  password field; the ON AIR sign flickers while a password is tried.
- Settled by the session that built #232, not his words: with no answer to draw from, the dark sign
  stays and one line in a panel, where the password would be asked, says the server cannot be reached.
  No key, no timer on screen; it goes when the server is back.

## 18. The public site (#186)

The same page, where there is no house.

- **No House or Phone switch, on either version** (#388). The public site plays on the phone or
  computer it is open on, the Mac's page on the WiiMs only, and nothing takes the switch's room in
  the header. The words about the switch elsewhere in this file are history.

- **Share**, with no song link to give, sends the words and the site's own address. Miles, 22 Dec
  2026: "Yes, and the share text should also mention our app/website. Which is currently known as On
  Air". So the name may change, and is written once (`SITE_NAME`).
- Settled with it by the rules of the page (no dead ends), not his words: the text is
  `"Lariat" by Stephen Malkmus and The Jicks, heard on The Current. Found with On Air: https://...`,
  with the song's link on a line after it once the site has a YouTube key. Share never ends in an
  error there, and a closed share sheet says nothing.
- **No Save key and no Saved songs** until there are accounts (#95), and nothing says they come later.
  The deck's four keys share the width as if there had always been four.
- **Picked for when there are** (Miles, 28 Dec 2026, from [the drawings](drawings/95-saved-and-sign-in/README.md)), and **not to be
  built yet**, neither saving on the device nor signing in:
  - Sign in with Google for everyone, for saved songs only. A saved song opens a Bandcamp search and a YouTube Music search.
  - The deck has five keys, with Save where it is at the house.
  - On the saved list you press a song and its keys come out. A song can be taken off, on the public site only.
  - Signing in has a screen of its own, with a row in More.
  - Drawn that way in every option, and not put to him as questions, so ask before building: Save works with no sign-in and keeps
    the song on that device, and the signed-in screen has a "Sign out everywhere" key beside "Sign out".
- **A computer or a tablet is "this device"** (#212) in the page's words. Settled by the session that built it; a phone keeps every word as Miles settled it.
- **With no server** the public site says "Could not reach On Air.", never "Dashboard".
- **Status** is each station's song feed and guide, and the version. No streamers, presets, YouTube
  Music or HTTPS. More has a Status row where the Mac has the streamers.

## 19. Stick figures on the deck (#277)

- Picked on 25 Dec 2026 from three drawn ideas ([the drawings](drawings/277-stick-figures/README.md)), "I
  like the mix of B and C. But I also want others just walking around randomly, as if its a platformer and they are
  loitering". B is one who points at a station, and only a press on the key tunes; C is a small crew on the strip and the
  Last 10 key.
- Then, the same day, asked how many to build: "Go: fewer figures, Mac page first". So it is the asker, one of the crew
  (the sitter) and two loiterers, on the Mac's page only, with a switch in More, for him to try on his phone at home
  before it goes to the public site. Built that way. The two who jumped on the Last 10
  key were left out: the bottom keys are the busiest place on the deck, and the one on the strip still has something to
  do (it waves when the song changes).
- Asked for on 25 Dec 2026 and drawn in [`npc.html`](drawings/277-stick-figures/README.md): one of them as a character
  with a mind of their own, a map of `z-index` layers, figures on the screensaver, and a character "a mix between the
  little aliens from toy story and minions", "silly little things that bring joy, and make folks wonder if they are doing
  anything or have a mind of their own". They stay On Air's own: nothing is copied from either film.
- Picked the same day: "build the gang on the deck", to be built next, on top of the calm version and on the Mac's page
  first. The things they do together unasked (the stare, the count-in, the tower) come about once a visit; turning to look
  when the station changes always happens. The screensaver and the TV wait for a later round.
- The gang was built as drawn (25 Dec 2026), in place of the calm version and behind the same switch: seven of them
  (`CREW` in `features/figures/cast.ts`), one with headphones who takes over the asking, still at most once a day. One
  unasked thing a visit, somewhere between 40 and 80 seconds in.
- Asked how often the unasked things should happen, on 26 Dec 2026: "a shifting period between 30 and 120 seconds". That
  replaces once a visit: each comes after a new random wait in that range, for as long as the page is in front.
- Miles, 26 Dec 2026: "put the gang on the public site too". The switch between the two pages (`shown.ts`) is gone.
- A chosen exception to the 40 px tap rule: the one with headphones takes a tap in a box of 22 by 28 px, not the 44 px
  square of the drawing, and only while standing on a station key or the strip: never in mid-air, behind the keys or on
  a bottom key. It is not a control (a tap only makes them jump and wave), and every pixel more would be a pixel of a key.
- How they get out of a finger's way, 26 Dec 2026: "Duck and pop up", over fading or staying. They sink behind the ledge
  they stand on, out of sight in 0.09 s (Last 10's paper starts to rise then), and come up near where they were once the
  deck is still, one after another. One that is called off in the air drops to the nearest ledge.
- Then, the same day, about the scroll: "I don't like that we loose the little guys when scrolling. It makes that feel
  less like little npc characters that live in the website". So they ride along on their keys, arms up, and those on the
  strip and on Last 10 carry on with what they were doing. One carried out of sight pops up on the nearest ledge that
  shows. A tap leaves them standing, too, and goes down with them. They still duck when a key is held, for its paper,
  under a taped cover, and when the deck itself changes shape.
- Stop is never under one of them: no ledge is on it and no move crosses it.
- **Then far fewer** (Miles, 28 Dec 2026): "We need to reduce the occorance of the little guys. We added way too much. They
  should be special and rare." And on how they look: "I want it to look like a great video game level. The shadows and
  placements are just off a bit". That replaces the gang, the things it did together and the 30 to 120 seconds above.
  Built that way, the numbers being the session's and his to change: one at a time, for less than half a minute; the
  first 60 to 150 seconds after the page opens, the next 6 to 15 minutes after that, also when the page is opened again
  in between; nobody while nothing plays, and nobody on the bottom keys or behind the station keys, where only a chin
  showed. Still true from before: at most one question a day, riding along with a scroll, ducking for the paper, the
  small tap box of the one with headphones, and the switch in More, which now brings one at once when it is turned on.
- Where they stand, the same day: on the lit face of a ledge and not on its outline, no taller than the room under the
  words of the key above, never right under the key that is down (there is no room), and seated only between the cover and
  the plate on the strip. A shadow belongs to the ledge, not to the figure.

## 20. Your local NPR station (#38)

- Of three drawings ([`drawings/38-local-npr/`](drawings/38-local-npr/README.md)) Miles picked **A, the foot key**
  (26 Dec 2026): "I like the idea of just adding a new and special station key, that is dynamic to the listener's
  location. It would be the last station key added at the bottom of the list."
- On its size, the same day: "for now, perhaps we can do one local station per DMA? Or just by state? Trying to put some
  constraints on the idea so it doesn't creep the scope too much."
- Settled before (19 Dec 2026): one local NPR station, not a list to choose from.
- Not his words, recommended to him and his to change: **one station for each state and DC**, named for the state ("NPR
  for Colorado") since it may be far from the listener, with its own city on the card; the key is **white** (no station
  colour, since nobody picked the station); where the station is already a key nothing changes; it is on the public site
  only; and the stations come from a list of On Air's own, not from NPR's finder: the finder still answers, but `api.npr.org/robots.txt` says `Disallow: /` to every program,
  and we choose to honour it.

## 21. What each station sounds like (#275)

- Of four drawings ([`drawings/275-sound-map/`](drawings/275-sound-map/README.md)) Miles picked **B, the two knobs**
  (28 Dec 2026), as offered: "Turn two knobs and three faces step out of the speaker. Feels like a radio and never
  crowds, but you never see all the stations at once."
- Asked separately, the same day: "Go: Mac page first", as offered: "Built on your home page, where you feel the knobs
  on your phone and correct the hand-picked places. The public site gets it when you say so."
- As drawn: a screen of its own called "Round the back", opened from More; a cup of tea to boilermaker knob, a familiar
  to unknown knob ("Know the tune" to "What is this?"), a Music or Talk switch and three faces. A programme that sounds
  different from its station counts for the hour it is on. Only the labelled Play key changes the station.
- The places are hand-picked opinion, his to correct.

## 22. Even out loud stations (#247)

- Offered three ways to hear stations turned down to one level (a private address, on for everyone, or off), Miles
  answered (29 Dec 2026): "lets make it a toggle in the more menu".
- Asked again once it was live, the next day (30 Dec 2026): "On by default. Everyone starts with it on and can still
  turn it off in More".
- Not his words, his to change: the words "Even out loud stations"; on the public site only,
  where the page does the playing; not shown where the browser ignores a page's volume (iPhone).

## 23. Road trip (#437)

- Of the ways to drive ([`drawings/437-road-trip/`](drawings/437-road-trip/README.md)) Miles picked **A, dive and rise,
  with the finger leading the car** (30 Dec 2026), after driving the rough version: "for driving, just did the demo. I
  like "drive" and finger leads the car". No key there says Drive, so it is read as Dive.
- The other ways (stay close, the lens, held to the road, one highway as a dial) stay as drawings that were not picked.
- **The go to build it** (31 Dec 2026): "yes, build away. I told you what I liked". It is `web/src/features/road/`, at `#/road`, with
  the drawing's own numbers for how it feels.
- **A bike, not a car** (31 Dec 2026): "Lets change the driving car to a riding bike. kill cars. everything else stays the same,
  just don't make it driving a car. Make it riding a bike", and "Ride, not drive". So the page never says car or drive, in its
  words, to a screen reader or in the code. The rider is seen from the side (from above a bike is only a line), looks left
  or right, tips up or down the way it goes, and its light points exactly there. The drawings keep the car they were picked with.
- **Where it starts** (1 Jan 2027, after riding it): "Bike rides pretty good. But it shouldn't always start just where my finger
  presses. Bike should start as current station or home". So the feel stays as it is. Each time the ride is opened the bike stands at
  the station that plays; with nothing on, at home, the same place the signal map draws; where home is not known or not in the lower
  48, at Chapel Hill. A touch dives in where the bike stands and never moves it, and after coming up it goes on from where it is. Home
  that comes late moves it only while nobody has touched anything, and a station tuned on the way does not move it.
- **Read from that, not his words:** a tap on a face rides there by itself from the whole country too, or the West would be a long lean
  away. At the speed he liked, New York to Seattle would take 25 seconds, so on a long way the bike starts high over the country and
  comes down as it nears: about 5 seconds, at the same speed on the glass. The speed under the finger is untouched. It turns as often
  as it must to go round the Great Lakes and the Gulf, and the key says where it is going. From a very few places (the north of lower
  Michigan to Billings, the coast by Tampa to California) a turn is too tight and it still leaps over the water, and lands close up.
- **Proposed while building, his to change:** with nobody in reach the key says "Ride to" the nearest and the bike goes by itself, so there is no dead end and a way for
  whoever cannot drag (`inspiration.md`, lesson 8). A tap on a face rides there and never tunes. There is no strip: the
  dark line on the card has what the station in reach plays, and the one that is on has a ring on the map and its key held down.
  Close up only, a wide window sees further than a phone, and there the card stands in the corner.
- **The way in: B, a "Road trip" key beside Screensaver on the signal map**, with the rider on it (Miles, 31 Dec 2026, of three that were
  drawn; the builder's pick was a bike with no word on it). Where the map is too narrow for both, it stands under Screensaver and
  the map grows by its height, so no face moves for it. Its back key says "Back to the map", as each screen's leads to where its key is.
- **Still open:** whether the new start is right, and whether the long ride is. It goes live only when he has tried them and says yes.

## 24. The welcome letter (#562, #571)

- Three welcomes were drawn (`drawings/562-welcome`). **Miles chose C, the letter, and only that** (30 Dec 2026): "Lets just
  build C for now. Its much less work", and "I rather us nail one, versus spread us thin". So there is no second one, nothing is
  compared and nothing is counted. He liked that "the little stick man does something funny".
- **Settled with it:** a page on Last 10's paper rises out of the strip once, for somebody who has never been here; every
  key that shows plays while it does. A little figure crosses out a polite sentence and writes the true one in red.
  On the public site's deck only, never on the Mac's page or a TV. "What is this?" in More brings it back.
- **Proposed while building, his to change:** a first row of keys stays clear on most phones; at 320 px wide, or on a small phone once a
  station plays, the letter covers part of it. On a page zoomed to 175% and more it covers the keys until it is put away, and its
  creature may stay away. On its side the letter lies over the empty strip and makes room for it once a station plays; in a wide
  window it waits below while the column shows another screen; with "Little figures" off it comes without its creature, the words already right. Both links lead to More until
  the stations page (#572) and the changes page (#573) are there.
- **The words** (`features/welcome/words.ts`): Miles approved them on 31 Dec 2026, what is crossed out too, with this headline:
  "Radio was already on. I made it a front door." His reason: "we didn't make a radio, we are simply providing a more pleasant
  front door", so nothing says that On Air made a radio. Nothing names spite either ("too on the nose"): what the creature
  crosses out is the only edge. It is not signed and names no company. The page's description for search engines has the same
  plain sentence.

## How it is being built

Miles's answers on 21 Dec 2026, when asked how to plan the build:

| Question | His choice |
| --- | --- |
| Where the new page is built | "As the hosted site's front end" |
| Stack | "Vite + React + TypeScript" |
| How far it reaches into #33 | "Front end only, on today's API" |
| Does the Mac get it too | "Yes, the Mac serves it too" |
| How it replaces today's page | "Side by side, then swap" |
| One file or many | "Split into small files" |
| How the issues carry the designs | "Add them to the repo first" |
| Previews of each pull request | "Decide hosting first". Decided the same day in #65: Cloudflare Pages, with previews limited to Miles (#88) |
| How the built page reaches the Mac | "Committed by the release" (#68) |

And on how to work: "I want to build with multiple agents at the same time. All work will be
done in fresh sessions. Chunk it up by components and pages."

## Still open

Nothing. The seven questions that stood here were put to Miles on 21 Dec 2026, and his answers
are in the sections above (3, 4, 6, 9, 10, 12 and "How it is being built") and on each issue.
Three more were asked the same day, before the deck pieces started (sample count labels, the
listener's place on the map, the long-press hint); those answers are in sections 3, 4, 6 and 9.

### Lettering, 24 Dec 2026 (#242)

- **Miles picked "B, and the pen is for people."** Round letters are every word you press, display
  letters are what the radio reports, in ordinary small letters and never under 17 px (15 at first, below), and a person
  who stands by name is handwritten. The styles and their jobs are in [`tokens.md`](tokens.md#type).
- **Then, on the pictures: handwriting is only for people's names and the Last 10** (and Saved
  songs, the same kind of written list). The note in the bottle, the line about holding a station
  key, and every other notice on paper are in plain letters.
- **Display letters are 17 px, not 15** (Miles, 24 Dec 2026, from his Pixel). He found them too small and picked 17 from 15,
  17 and 18 on that phone. At 18 the city names on its keys are cut. The keys are 8 px taller for it: his phone shows as
  many whole stations as before, some other heights a row less, and more long titles are shortened (Last 10 has them whole).

### On a TV, 24 Dec 2026 (#334)

- **Miles: Stop silences the TV and the screen stays**, and tapping Cast again lets go of the TV. The control will live in More only.
- **The TV shows the screensaver as it is**, less its way back, with the outer tenth of the screen left to the sunburst (a TV
  may cut its edges off) and three times the drift. Where the screensaver says "Tap a face", a TV says what to do on the phone.
  A station that is paused or would not start keeps its name plate, and its face does not sing.
- **The key in More goes down at the tap and comes up when the TV is let go** (proposed, 25 Dec 2026): down is "casting, or trying to". Its
  name never changes and the line under it does, so there is no second control and no dialog of ours. On the strip "On Den TV"
  stands where the city does, and the quality plate makes room for it.
- **The Cast button is in the header too, beside More** (proposed, 30 Dec 2026, for the launch). It goes against "in More only" above, because Google's
  terms do: the button at the top level, on every page with something to cast, in Google's own drawing (`docs/casting.md`). So its icon is the one that is
  not ours. It begins a cast, and during one leads to the row in More, which stays the one place that lets go. The map and the guide have it at their head, small, where they cover the deck.
- **The TV's volume is a fader under that row** (proposed, 30 Dec 2026, #395), there only while a TV plays. Google asks for one.
  Where the TV does not turn (its sound goes to a stereo), a line about its own remote stands there instead.
