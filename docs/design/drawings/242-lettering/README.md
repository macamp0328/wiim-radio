# The three kinds of lettering (#242)

> **Where it stands:** **Picked: C** (Miles, 24 Dec 2026), and built the same day; the display letters went from 15 to 17 px that evening, once he had read them on his phone. The page as built is in [`tokens.md`, "Type"](../../tokens.md#type). The sizes and line numbers below were measured on 22 Dec 2026 and have moved.
>
> Issue [#242](https://github.com/macamp0328/wiim-radio/issues/242). To touch the options, open [`page.html`](page.html) from a checkout in a browser: GitHub shows only its code. "Touch" below means the buttons there.

What is on the page now, what each kind of lettering could stand for, and three ways to go. Nothing is built.

The words are not final. The jobs I give each kind of lettering, and the names of the styles, are my working words. What they stand for is yours to say.

## What is there now

I measured every piece of text on 16 screens and states of the page, at four window sizes. Three things stand out.

### 1. The same key has two kinds of lettering

Last 10 and Screensaver are in display letters on the deck and in round letters on the Map. Save and Stop look like a readout, but they are printed on plastic.

<img src="img/01-deck.webp" width="640" alt="On the deck.">

*On the deck*

<img src="img/02-map.webp" width="640" alt="Last 10 on the Map.">

*Last 10 on the Map*

<img src="img/03-map.webp" width="640" alt="Screensaver on the Map.">

*Screensaver on the Map*

### 2. Whole sentences are in capitals

On the phone, 33 of the 52 places that use display letters are in capitals, sentences too. Capitals have no shape to read by.

<img src="img/04-more.webp" width="640" alt="More, today.">

*More, today*

<img src="img/05-status.webp" width="640" alt="Status, today.">

*Status, today*

### 3. Display letters are smaller than their number says

Compare each line with ordinary Arial beside it, set so the small letters are the same height. Twelve places use 13 or 14 px: the city on each key, a DJ in the Guide, the word on every bottom key.

- Minneapolis 1:43Minneapolis 1:43 - 13 px here. Its small letters are as tall as Arial at 10.0 px.
- Minneapolis 1:43Minneapolis 1:43 - 14 px here. Its small letters are as tall as Arial at 10.8 px.
- Minneapolis 1:43Minneapolis 1:43 - 15 px here. Its small letters are as tall as Arial at 11.6 px.
- Minneapolis 1:43Minneapolis 1:43 - 16 px here. Its small letters are as tall as Arial at 12.3 px.
- Minneapolis 1:43Minneapolis 1:43 - 17 px here. Its small letters are as tall as Arial at 13.1 px.

This is a measure of the letters, not of your eyes. Look at this list on your phone: the smallest line you read without trying is the floor to choose. I propose 15.

### In numbers

| Kinds of lettering | 3, and the phone's own for the two notes on the screensaver |
| --- | --- |
| Sizes on the phone | 18, from 9 to 41.5 px |
| Different settings on the phone (kind, size, weight, line, capitals) | 61, and 80 with the wide windows |
| Places in the code that set them | 154, in 17 files |

Every place, with its size and its line of code

104 entries, drawn at their real size (30 px at most). The line of code is the first place that sets it; "inherits" takes it from what it sits in. File names start in web/src.

- 1994 - Boom Bap feat. Rapsody - Bagel Fat One, 41.5 px, line 1. .saver-title features/screensaver/screensaver.css:396, On: screensaver
- 7:37 AM - Bagel Fat One, 30 px, line 1. .saver-clock features/screensaver/screensaver.css:81, On: screensaver
- O - Bagel Fat One, 27 px, line 1. .light-letters inherits, On: Last 10, deck, guide, map, more and more
- More - Bagel Fat One, 26 px, line 1. .screen-title theme/parts.css:334, On: guide, map, more, public site, saved and more
- Open - Bagel Fat One, 20 px, line 1. .lock-go features/auth/auth.css:206, On: password
- Password - Bagel Fat One, 20 px, line 1.32. .lock-label features/auth/auth.css:174, On: password
- The Current - Bagel Fat One, 19 px, line 1.32. .saver-name features/screensaver/screensaver.css:382, On: screensaver
- Screensaver - Bagel Fat One, 17 px, line 1. .link-row-title theme/parts.css:401, On: more, public site
- Last 10 - Bagel Fat One, 17 px, line 1. .map-last10 features/map/map.css:292, On: map
- Living room - Bagel Fat One, 17 px, line 1.32. .more-streamer-name features/more/more.css:40, On: more
- Back to the map - Bagel Fat One, 17 px, line 1. .saver-back features/screensaver/screensaver.css:612, On: screensaver
- Back to the deck - Bagel Fat One, 17 px, line 1. .screen-back theme/parts.css:378, On: guide, map, more, public site, saved and more
- Streamers - Bagel Fat One, 17 px, line 1. .status-head features/status/status.css:34, On: status, status with a problem
- The Current - Bagel Fat One, 17 px, line 1.4. .strip-name features/strip/strip.css:132, On: Last 10, deck, guide, map, more and more
- WYEP 91.3 - Bagel Fat One, 17 px, line 1.32. .tune-name features/tuning/tuning.css:439, On: switching
- Tap a show for more - Bagel Fat One, 16 px, line 1.15. .guide-plate-head features/guide/guide.css:379, On: guide
- Screensaver - Bagel Fat One, 16 px, line 1. .map-saver features/map/map.css:242, On: deck, map
- Open the status page - Bagel Fat One, 16 px, line 1. .more-status-key features/more/more.css:63, On: more
- Living room - Bagel Fat One, 16 px, line 1.1. .status-name features/status/status.css:81, On: status, status with a problem
- 1994 - Boom Bap feat. Rapsody - Bagel Fat One, 16 px, line 1.32. .strip-title features/strip/strip.css:163, On: Last 10, deck, guide, map, more and more
- Connected to YouTube Music - Bagel Fat One, 15 px, line 1.1. .saved-status-name features/saved/saved.css:33, On: saved
- Bring up to date - Bagel Fat One, 15 px, line 1.05. .status-either inherits, On: status with a problem
- Saved songs - Bagel Fat One, 15 px, line 1.32. .status-link-title inherits, On: status, status with a problem
- KUTX - Bagel Fat One, 15 px, line 1. .stkey-name features/keys/keys.css:361, On: Last 10, deck, guide, map, more and more
- MAP - Bagel Fat One, 15 px, line 1. .wide-key features/wide/wide.css:46, On: deck
- 2 of 12 presets are behind the lineup. - Bagel Fat One, 14 px, line 1.1. .status-box-title features/status/status.css:124, On: status with a problem
- The new page has a place to be built (we - Bagel Fat One, 14 px, line 1.15. .status-title features/status/status.css:236, On: status, status with a problem
- This - Bagel Fat One, 14 px, line 1. .strip-phone features/strip/strip.css:262, On: no speakers
- Laurie Gallardo - Bagel Fat One, 13 px, line 1.1. .guide-title features/guide/guide.css:305, On: guide
- KUTX - Bagel Fat One, 13 px, line 1. .guide-tune features/guide/guide.css:194, On: guide
- TC - Bagel Fat One, 13 px, line 1. .map-chip-face features/map/map.css:191, On: map
- Sync pending (1) - Bagel Fat One, 13 px, line 1. .saved-key-sync features/saved/saved.css:67, On: saved
- Also on air - Bagel Fat One, 13 px, line 1. .saver-also features/screensaver/screensaver.css:512, On: screensaver
- KUTX 98.9 - Bagel Fat One, 13 px, line 1.32. .status-feed-name features/status/status.css:196, On: status, status with a problem
- KCRW Eclectic24 - Bagel Fat One, 13 px, line 1. .stkey-name features/keys/keys.css:361, On: Last 10, deck, guide, map, more and more
- UTX - Bagel Fat One, 10 px, line 1. .map-chip-face features/map/map.css:191, On: deck, map
- ? - Bagel Fat One, 9 px, line 1. .stkey-mark features/keys/keys.css:332, On: password
- HOUSE - VT323, 18 px, line 1. .player-key features/player/player.css:32, On: Last 10, deck, guide, map, more and more
- MINNEAPOLIS - VT323, 18 px, line 1.1, capitals. .saver-city features/screensaver/screensaver.css:387, On: screensaver
- KUTX - VT323, 18 px, line 1.1, capitals. .saver-entry inherits, On: screensaver
- Wyclef Jean - VT323, 18 px, line 1.16. .strip-artist features/strip/strip.css:172, On: Last 10, deck, guide, map, more and more
- NO SPEAKERS ARE ON - VT323, 18 px, line 1.16, capitals. .strip-quiet features/strip/strip.css:247, On: no speakers
- playing - VT323, 17 px, line 1.1. .more-streamer-state features/more/more.css:49, On: more
- NEXT, USUALLY AT 8:08 AM: THE CURRENT MU - VT323, 17 px, line 1.1, capitals. .saver-next inherits, On: screensaver
- THE CURRENT MUSIC UNTIL 8:08 AM - VT323, 17 px, line 1.1, capitals. .saver-show inherits, On: screensaver
- ZACH MCCORMICK IS CHOOSING THE MUSIC - VT323, 17 px, line 1.1, capitals. .saver-who inherits, On: screensaver
- NOW 7:37 - VT323, 16 px, line 1.1, capitals. .guide-corner inherits, On: guide
- 6 AM - VT323, 16 px, line 1.1. .guide-hour inherits, On: guide
- Times are your device's own (America/New - VT323, 16 px, line 1.1. .guide-plate-text features/guide/guide.css:410, On: guide
- YOUR HOUSE - VT323, 16 px, line normal, capitals. .map-label features/map/map.css:158, On: deck, map
- MINNEAPOLIS TO YOUR HOUSE, OVER THE INTE - VT323, 16 px, line 1.1, capitals. .map-words features/map/map.css:276, On: deck, map
- 3 OF 3 STREAMERS ARE ON - VT323, 16 px, line 1.1, capitals. .more-note features/more/more.css:67, On: more
- STREAMERS - VT323, 16 px, line 1.1, capitals. .more-streamers-title features/more/more.css:16, On: more
- ON AIR, LATE EVENINGS - VT323, 16 px, line 1.16, capitals. .saved-playlist inherits, On: saved
- 1 WAITING TO REACH THE PLAYLIST. - VT323, 16 px, line 1.1, capitals. .saved-said inherits, On: saved
- WED, DEC 23 - VT323, 16 px, line 1.1, capitals. .saver-clock features/screensaver/screensaver.css:81, On: screensaver
- ROUND THE BACK - VT323, 16 px, line 1.1, capitals. .screen-aside theme/parts.css:339, On: guide, map, more, public site, saved and more
- PRESET 3 PLAYS KCRW ECLECTIC24; THE LINE - VT323, 16 px, line 1.12, capitals. .status-box inherits, On: status with a problem
- THE ONE THING ON THIS SCREEN THAT CHANGE - VT323, 16 px, line 1.12, capitals. .status-either inherits, On: status with a problem
- HOT BLOODED, NEW CONSTELLATIONS - VT323, 16 px, line 1.16, capitals. .status-feed-said inherits, On: status, status with a problem
- 3 - VT323, 16 px, line 1.12, capitals. .status-head features/status/status.css:34, On: status, status with a problem
- IN LINEUP ORDER. TAP ONE FOR ITS DETAILS - VT323, 16 px, line 1.12, capitals. .status-panel inherits, On: status, status with a problem
- LEADS THE HOUSE · PLAYING THE CURRENT - VT323, 16 px, line 1.12, capitals. .status-streamer inherits, On: status, status with a problem
- YOUR HOUSE - VT323, 15 px, line normal, capitals. .(map label) inherits, On: screensaver
- THE SONG, A CLOCK AND FACES, FULL SCREEN - VT323, 15 px, line 1, capitals. .link-row-sub theme/parts.css:407, On: more, public site
- SAVE ON ANY SONG PUTS IT HERE AND ON THE - VT323, 15 px, line 1.1, capitals. .saved-foot features/saved/saved.css:241, On: saved
- 12 S - VT323, 15 px, line 1.12, capitals. .status-feed-age features/status/status.css:215, On: status, status with a problem
- 192.0.2.10 - VT323, 15 px, line 1.12, capitals. .status-ip features/status/status.css:88, On: status, status with a problem
- 3 SAVED - VT323, 15 px, line 1, capitals. .status-link-aside features/status/status.css:263, On: status, status with a problem
- Hot Blooded - VT323, 15 px, line 1. .stkey-main inherits, On: Last 10, deck, guide, map, more and more
- New Constellations - VT323, 15 px, line 1. .stkey-sub inherits, On: Last 10, deck, guide, map, more and more
- Minneapolis - VT323, 15 px, line 1.16. .strip-city features/strip/strip.css:141, On: Last 10, deck, guide, map, more and more
- The Current Music until 8:08 AM - VT323, 15 px, line 1.4. .strip-foot features/strip/strip.css:235, On: Last 10, deck, guide, map, more and more
- NOTHING PLAYING - VT323, 15 px, line 1, capitals. .strip-idle features/strip/strip.css:271, On: password, public site, stopped
- Pittsburgh - VT323, 15 px, line 1.16. .tune-city features/tuning/tuning.css:448, On: switching
- GATHERING THE STREAMERS ... - VT323, 15 px, line 1.16, capitals. .tune-foot features/tuning/tuning.css:558, On: switching
- TUNING THE HOUSE TO - VT323, 15 px, line 1, capitals. .tune-lead features/tuning/tuning.css:431, On: switching
- SAVE - VT323, 14 px, line 1. .bk-deck features/status/status.css:133, On: Last 10, deck, guide, map, more and more
- GUIDE - VT323, 14 px, line 1. .bk-guide features/status/status.css:133, On: Last 10, deck, guide, map, more and more
- LAST 10 - VT323, 14 px, line 1. .bk-last10 features/status/status.css:133, On: Last 10, deck, guide, map, more and more
- STOP - VT323, 14 px, line 1. .bk-stop features/status/status.css:133, On: Last 10, deck, guide, map, more and more
- Cheryl Waters - VT323, 14 px, line 1. .guide-sub features/guide/guide.css:322, On: guide
- MORE - VT323, 14 px, line 1. .more-key features/status/status.css:133, On: Last 10, deck, guide, map, more and more
- Austin - VT323, 14 px, line 1. .stkey-city inherits, On: Last 10, deck, guide, map, more and more
- Laurie Gallardo - VT323, 14 px, line 1.16. .stkey-show features/keys/keys.css:405, On: deck
- SCREENSAVER - VT323, 14 px, line 1, capitals. .strip-key features/strip/strip.css:311, On: Last 10, deck, guide, map, more and more
- 1:43 / 3:55 - VT323, 14 px, line 1. .strip-time features/strip/strip.css:202, On: Last 10, deck, guide, map, more and more
- PENDING SYNC - VT323, 13 px, line 1, capitals. .saved-badge features/saved/saved.css:138, On: saved
- 128K AAC - VT323, 13 px, line 1, capitals. .strip-plate features/strip/strip.css:154, On: Last 10, deck, guide, map, more and more
- 88 - VT323, 13 px, line 1. .tune-mark inherits, On: switching
- Wyclef Jean - Caveat, 38 px, 700, line 1.05. .saver-hand features/screensaver/screensaver.css:447, On: screensaver
- The Current: the last 10 - Caveat, 26 px, 700, line 1.1. .last10-head features/last10/last10.css:16, On: Last 10
- Saved, from every station - Caveat, 24 px, 700, line 1.2. .paper-title features/wide/wide.css:146, On: saved
- The Current: just played - Caveat, 22 px, 700, line 1.2. .paper-title features/wide/wide.css:146, On: deck
- Static on the Porch - Caveat, 20 px, 700, line 1.2. .last10-title features/last10/last10.css:114, On: Last 10, deck
- Night Bus to Marfa - Caveat, 20 px, 700, line 1.2. .saved-title features/saved/saved.css:121, On: saved
- Hold any station key to see its last 10. - Caveat, 17 px, 600, line 1.15. .last10-hint features/last10/last10.css:159, On: Last 10
- 7:32 - Caveat, 17 px, 600, line 1. .last10-when features/last10/last10.css:90, On: Last 10, deck
- Juniper & Tin - Caveat, 16 px, 600, line 1.2. .last10-artist inherits, On: Last 10, deck
- (saved) - Caveat, 16 px, 600, line 1.2. .last10-saved inherits, On: Last 10
- TODAY - Caveat, 16 px, 600, line 1, capitals. .saved-when features/saved/saved.css:97, On: saved
- Dolores Vance · KUTX - Caveat, 16 px, 600, line 1.1. .saved-who features/saved/saved.css:167, On: saved
- ♪ - system-ui, 28 px, line 1. .saver-note features/screensaver/screensaver.css:298, On: screensaver
- ♫ - system-ui, 22 px, line 1. .saver-note features/screensaver/screensaver.css:298, On: screensaver

## What each could stand for

You keep all three. Each has a voice of its own, and today they mostly stick to it already.

| Round | Moulded on the radio. The lettering a factory puts on a toy or a boombox. Names and everything you press. Not for sentences. |
| --- | --- |
| Display | The radio's little screen. What is coming in, and what it knows: songs, times, places, state. Not for anything you press. |
| Pen | A person. Somebody listened and wrote it down. Paper now; in C, people too. Not for the machine's own messages. |

## A. Names only (the most reduced)

Every size used today gets a name by its job, and the odd ones are written down as exceptions. You would see no difference, so there is no picture.

- **Gains:** No risk to the look you like. A new screen stops inventing sizes, and a test catches it if it does.
- **Costs:** The same key keeps two kinds of lettering, sentences stay in capitals, and the small text stays small. It gives names to a muddle: 27 pairs of kind and size on the phone alone, so about twice the names B needs, or more.
- **Size:** One pull request, medium: many files, no visible change.

## B. One voice each

Every word you press is in round letters. Display letters are never under 15 px, and sentences are in ordinary small letters. Ten styles in all.

<img src="img/06-today.webp" width="260" alt="Today."> <img src="img/07-b-the-keys-at-the-bottom-more-house-and.webp" width="260" alt="B: the keys at the bottom, More, House and Device.">

*Today / B: the keys at the bottom, More, House and Device*

<img src="img/08-today.webp" width="260" alt="Today."> <img src="img/09-b.webp" width="260" alt="B.">

*Today / B*

<img src="img/10-today.webp" width="260" alt="Today."> <img src="img/11-b.webp" width="260" alt="B.">

*Today / B*

- **Gains:** A key looks like a key everywhere. More and Status are much easier to read. The city on every key is a little bigger.
- **Costs:** House and Device become smaller words (13 px) to fit their switch, and fill it to the edge. On a wide window the show on a key is cut a letter or two sooner. Status gets a little longer. The page loses some of its terminal look.
- **Size:** Three pull requests: A's with ten styles (medium), the keys (small), the display letters (small).

## C. B, and the pen is for people (my pick)

As B. Then wherever a person's name stands by itself, it is handwritten: the artist on air, the DJ in the Guide, who is choosing the music. The screensaver already does it for the artist.

<img src="img/06-today.webp" width="260" alt="Today."> <img src="img/12-c-wyclef-jean-under-the-song.webp" width="260" alt="C: Wyclef Jean, under the song.">

*Today / C: Wyclef Jean, under the song*

<img src="img/13-today.webp" width="260" alt="Today."> <img src="img/14-c-the-djs.webp" width="260" alt="C: the DJs.">

*Today / C: the DJs*

<img src="img/15-today.webp" width="260" alt="Today."> <img src="img/16-c-who-is-choosing-the-music.webp" width="260" alt="C: who is choosing the music.">

*Today / C: who is choosing the music*

- **Gains:** It says what On Air is for without a word: a person picked this. It gives the pen a reason, and three kinds of lettering a reason to be three.
- **Costs:** Handwriting is harder to read when small, so a DJ in the Guide is about as small as it can go. It stays off the dark song boxes, so an artist there is still in display letters. Where a station puts the DJ in the show's title ("Laurie Gallardo"), it stays round. A band is not always a person. On a short phone (390 by 664) the bigger line on the screensaver pushes out the last one, what is next.
- **Size:** B's three, and one more, small.

## On a wide window

<img src="img/17-today-1440-px-wide.webp" width="800" alt="Today, 1440 px wide.">

*Today, 1440 px wide*

<img src="img/18-b-1440-px-wide.webp" width="800" alt="B, 1440 px wide.">

*B, 1440 px wide*

<img src="img/19-c-1440-px-wide.webp" width="800" alt="C, 1440 px wide.">

*C, 1440 px wide*

## The styles, for B and C

Each with its real size. Colour is left out: one style is used on many colours, and #228 decides those. Weight is part of the style, since only the pen has two.

### Round letters: what is moulded on the radio

- ON AIR - sign 27 px, line 1. The light, and nothing else.
- Signal map - heading 26 px, line 1. The top of a screen.
- The Current - name 17 px, line 1.32. A station, the song on air, a row, a wide key.
- KUTX - key 15 px, line 1. A name on a station key, a medium key.
- Last 10 - key-small 13 px, line 1.15. A word on a small key, a show in the Guide.

### Display letters: what the radio reports

- Where the stations are - talk 17 px, line 1.16. A sentence, never in capitals.
- Hot Blooded 1:43 / 3:55 - readout 15 px, line 1. The song boxes, times, cities, tags. The smallest it may be.

### Pen: what a person wrote

- Saved, from every station - paper-title 24 px, line 1.2, weight 700. The top of a sheet of paper.
- Static on the Porch - paper-song 20 px, line 1.2, weight 700. A song on paper.
- Juniper & Tin - paper-note 17 px, line 1.2, weight 600. An artist, a time or a hint on paper. In C, a DJ in the Guide.
- Wyclef Jean - person 21 px, line 1.0, weight 600. C only: the artist on air.

### Written down as exceptions

- The three letters that stand in for a logo (8 to 13 px): a mark, not a word.
- A long station name that shrinks to fit its key (down to 9 px).
- The screensaver, which grows with the window.
- The two music notes on the screensaver.
- The password, 26 px.

## With your other drawings

<img src="img/20-c-with-stop-and-strings.webp" width="260" alt="C with #237 A and #194 A."> <img src="img/21-c-with-the-colours.webp" width="260" alt="C with #228 A."> <img src="img/22-c-with-support.webp" width="260" alt="C with #173 A."> <img src="img/23-c-with-the-faces.webp" width="260" alt="C with #195 B.">

*C with #237 A and #194 A / C with #228 A / C with #173 A / C with #195 B*

- Stop (#237 A): fits. Its word changes with the other keys.
- Colours (#228 A): fits, and helps: the thicker letters show better on the dark Stop key.
- Support (#173 A): fits. It is in pen, on paper.
- Strings (#194 A): no clash. The line under the map loses its capitals.
- Faces (#195 B): no clash. The bigger line about the DJ is below the map.
- Last 10 on the switch (#241 C): fits. That switch is already in round letters, but in capitals, while House and Device would not be. Choose one for both.
- Sleeves (#239 B): no clash that I know of. I did not draw them together.

If you pick any of those, build this one first or last, not in between: it touches nearly every style file.

## Why C

B mends what is wrong. C is the part people may notice without knowing why. If you want only the mending, take B: C can come later as its own small step.

I did not draw a fourth kind of lettering or swap one out. The three look good together, and the trouble is in how they are used.
