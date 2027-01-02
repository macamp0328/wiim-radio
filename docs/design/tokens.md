# On Air redesign: the values

The colours, type, shapes and timings the sketches use, gathered from
[`source/phone.dc.html`](source/phone.dc.html). Where this page is silent, the source has the
exact number. Line numbers below are in that file.

In the page every value here has one home, [`web/src/theme/tokens.css`](../../web/src/theme/tokens.css),
and `web/src/theme/tokens.test.ts` keeps the deck and the shared parts to it. Where the page
departs from the sketch on purpose, this page gives the page's value and says why.

## Colours

| Name | Value | Where |
| --- | --- | --- |
| Faceplate | `#efe2c4` with a speckle: `radial-gradient(#dccba3 1px, transparent 1.2px) 0 0 / 9px 9px`. The speckle fades into the plain colour over 64 px at the top and the foot, except where the page reaches behind a phone's bar (`--faceplate-paint`, #189) | The whole page |
| Ink | `#2a1a2e` | Every outline and all type on cream |
| Tray | `#d9c79f` | The well the station keys sit in |
| Panel | `#f7f0df`, with an inset shadow | The strip, sheets and screens |
| Paper | `#fbf4dc` | The handwritten Last 10 sheet |
| Cream key | `#fff8e6`, pressed side `#b9a77f` | Every plain page key |
| White well | `#fffdf6` | Logo squares |
| Dark well | `#11150f` | Song boxes and readouts |
| Readout green | `#b6ff4a` | Song titles in a dark well |
| Readout teal | `#7fe0d4` | Artists in a dark well |
| Readout cream | `#ffd9b0` | A programme in a dark well, where a song would be green |
| Readout sand | `#c9b8a4` | The line under a programme |
| Red | `#6b1a1f`, side `#33090d` | Stop, and nothing else. Faded, it is laid at 18 per cent |
| Sign, unlit | `#3d2c36`, rim `#56424d`, letters `#8b7681` | The ON AIR light when dark. The sketch's letters (`#6b5661`) were 1.9 to 1 on the plate; these are 3 to 1 |
| LED | green `#35d46a`, amber `#ffb347`, red `#ff3b1f`, off `#6a5560` | Lamps, the Guide's line at now, a lit window |
| Soft ink | `#4a3a2e` | Small type that is not quite ink: the show line, hints |
| Faded ink | `#5a4a55` | Type on a key that cannot be pressed now |
| Faded well | `#45443a` | The song box of such a key |
| Groove | `#ece2c4` | An empty progress bar |
| Pale notes | amber `#f8e3b9`, red `#ffd0c4`, green `#c9efcf` | A note that something needs a look, failed, or is well |
| Saved | white `#fffdf6`, heart ink | A latched Save key |
| Handwritten times | `#7d2316` | Times and short notes on paper |
| Focus | `#1f5fff` | The ring round what the keyboard is on (the sketches draw none) |

### Only the stations have colour

Miles's pick (#228): a colour you see means that station. A colour of the page's own is one of two
things:

- **a neutral**: OKLab chroma under 0.07 (the creams, the tray, ink);
- **or far from every station there could be**: OKLab distance times 100 of at least 15 from the
  key face, lip, side and light of a station of any hue, at lightness 0.55 to 0.9.

Not counted, because they are small and mean the same on every station: **lamps** (and a lit window),
**words on the dark readouts** and the **keyboard's focus ring**. Pictures (the faces, the Santa hat,
the Christmas tree) are drawings, not colours of the page, and the tab's and app's icons are cream
when nothing plays (#329). `web/src/theme/colourRule.test.ts` fails when a colour in `tokens.css` breaks the rule, when a
colour that is not counted is used for anything else, or when something but Stop takes the red.

**The one exception, on purpose** (Miles, 23 Dec 2026): the screensaver's sunburst, rings and title
shadow are a rainbow of four hues turned from the playing station's
(`web/src/features/screensaver/words.ts`).

### Shades

Shadows, hollows and quiet lines are the ink laid thin, in four strengths: `--shade-1` to
`--shade-4`, 10, 20, 30 and 40 per cent. The sketches used fourteen values between .09 and .42;
these are the nearest. On something already dark the shade is black at 60 per cent
(`--shade-dark`). Light on plastic is white at 50 or 70 per cent (`--light-1`, `--light-2`).

### What can be read

Type is at least 4.5 to 1 on what it sits on, and big letters, outlines and the focus ring at
least 3 to 1 (WCAG AA), for every hue a station can have. `tokens.test.ts` measures 72 hues.

### Colours made from a station's hue

Every station has one hue, `h`, and a lightness for its neon, `L` (see the table below). The
rest is computed, never listed per station (line 706 on):

| Use | Value |
| --- | --- |
| Key face | `linear-gradient(oklch(0.91 0.09 h), oklch(0.85 0.13 h) 45%, oklch(0.79 0.14 h))` |
| Key lip (the bright edge under the face) | `oklch(0.68 0.15 h)` |
| Key side (the depth) | `oklch(0.56 0.15 h)` |
| Face of a faded key | `linear-gradient(oklch(0.91 0.035 h), oklch(0.86 0.05 h))` |
| Deep (type on a white well) | `oklch(0.45 0.17 h)` |
| Neon (the light, the map rings) | `oklch(L 0.26 h)` |
| Glow | `oklch(L+0.04 0.27 h / .95)` |
| Halo | `oklch(L 0.25 h / .5)` |
| Rim | `oklch(0.96 0.07 h / .9)` |

## Type

Three faces, each with one job ([#242](https://github.com/macamp0328/wiim-radio/issues/242); Miles
picked "B, and the pen is for people" on 24 Dec 2026).

| Face | What it stands for | Used for | Not for |
| --- | --- | --- | --- |
| Round: Bagel Fat One | Lettering moulded on a radio | Names, headings, and every word you press | Sentences |
| Display: VT323 | The radio's little screen | What comes in and what it knows: songs, times, places, state. Ordinary small letters, never under 17 px | Anything you press |
| Pen: Caveat (600, 700) | A person who listened and wrote it down | People's names (the artist on air, the DJ in the Guide, who is choosing the music and the host named with a show) and the written lists of songs: Last 10, and Saved songs on the same paper | Notices, hints, errors, empty lists and stories, even on a paper sheet |

All three are free to bundle (SIL Open Font License). The real page serves them itself and asks
no outside host for anything.

The page is set in named styles (`--type-*` and `--size-*` in `tokens.css`; the bench page "Theme:
the shared parts" shows each one):

| Style | px | Used for |
| --- | --- | --- |
| `sign` | 27 | The ON AIR light |
| `heading` | 26 | The top of a screen or a sheet |
| `title` | 20 | A heading inside a sheet or a box |
| `name` | 17 | A station, the song on air, a row, a wide key |
| `key` | 15 | A name on a station key, a medium key |
| `key-small` | 13 | A word on a small key, a show in the Guide |
| `talk` | 17 | A sentence |
| `readout` | 17 | Song boxes, times, places, tags |
| `paper-title` | 24 | The top of a sheet of paper |
| `paper-song` | 20 | A song on paper |
| `paper-note` | 17 | An artist, a DJ or a time |
| `person` | 21 | The artist on air |

**Handwriting is only for people's names and the Last 10** (Miles, 24 Dec 2026), and Saved songs, the
same kind of list. Every notice on paper is in plain letters. On the Last
10 paper a station's line to choose by and the links under its story are in the pen too, as in the
drawing Miles picked (25 Dec 2026, #321); the story's own words are plain letters. The test lists every
rule that may write in the pen.

`web/src/theme/type.test.ts` fails on a size, a face, a line height or a letter spacing set any other way. Its list of exceptions,
each with its reason: the letters that stand in for a logo, a station key's name, city and song (sized
from the room), the screensaver (it grows with the window) and its two music notes, the A A of the
size key, the password's dots, and lines as high as the bubble or the ruled paper they stand in. A few tags stay in capitals: the quality plate, a saved song's
badge, the Guide's clock and the screensaver's city, date and ticker.

**Line heights.** Text that is cut to its box (an ellipsis, a line clamp) loses its tails and
accents unless its line is tall enough: 1.32 for Bagel Fat One, 1.16 for VT323, 1.2 for Caveat
(`--lh-name-clip`, `--lh-label-clip`, `--lh-hand-clip`). Text that is never cut may sit tighter:
a plain 1 for one line, `--lh-wrap` (1.1) for a few words over two, `--lh-name-wrap` (1.15) for the same in round
letters, `--lh-easy` (1.2) for whole sentences, and `--lh-roomy` (1.4) for a line that lends room to a taller neighbour.

**Room between letters** is the font's own, but for ON AIR (`--ls-sign`, 0.05em) and the song on air
(`--ls-name`, 0.04em), whose round letters run together at that size.

**While a font loads.** Bagel Fat One and VT323 come inside the style sheet, and the page waits the
few milliseconds it takes to read them, so no word is ever drawn in another font first. The
handwriting is fetched once the deck is up. Until it is there the page draws a font the device has,
stretched to the same width and given the same box (`fonts.css`).

**Stand-in letters.** A station with no logo, or whose logo has not come, shows up to three letters
of its name: call letters lose their first (KUTX is UTX), a name in words gives its initials (The
Current is TC, 104.5 Dave FM is DFM). One rule, `stationMark()`, for the keys, the strip and the map.

## Shapes

| Piece | Shape |
| --- | --- |
| Phone screen | 390 by 844, padding 10 px 12 px, 14 px between rows |
| Header | 56 px high: the sign (126 by 44, radius 9, 27 px letters), the More key (42 px high), the switch |
| Station key | 114 px high (46, and four times the display letters), border 3 px ink, radius 14; three columns, 7 px apart and at least 20 px down (see "The row that peeks in") |
| Key at rest | Deep, a station key: a 17 px side, the first 8 px of it the bright lip; the outline round both; a soft shadow under it, `0 27px 12px`; light on the top edge, 3 px; shade at the foot of the face, 4 px |
| Key while pressed | The face goes down 12 px, in 0.07 s (4 px on the low and flat keys) |
| Key latched (playing) | The face stays down 12 px (the sketch: 13, which left the foot of the key 2 px too low), its top 7 px in shade |
| Key faded (cannot be pressed now) | Pale plastic and soft ink, not see-through: with no speakers on the whole deck looks like this, and what each station plays still has to be read |
| Song box | 53 px high on every key: two lines for the song (clamped), one for the artist (ellipsis), 17 px type on 17 px lines. A text with nothing under it (a feed's note, a programme with no host) has all three. 70 px and three lines of song (a key of 131) at the page heights where that keeps the rows close |
| Logo square | 24 px on a key, radius 7; 50 px in the strip, radius 12; border 2 px. The inside corner is 22% of the inside width, the corner an app icon is drawn with, so a logo with corners of its own nests |
| Key lamp | 10 px circle, border 2 px; red with `0 0 10px 3px` glow when playing |
| Listener bubble | 22 px high, cream, border 2 px, at the key's top right corner (the Christmas tree has the top left) |
| Plain keys | Border 3 px, radius 12. The More key has a 9 px side and presses 4 px; the small keys in a list row have a 2 px border, radius 10 and a 5 px side; the bottom keys have a 13 px side and a soft shadow under them |
| Tray | Border 3 px, radius 18; scrolls with no scrollbar; 10 px above the first row, 8 at the sides; a shade 10 px deep at its top edge and 30 px at its foot |
| Bottom keys | 46 px high, five across |
| Tap targets | 40 px or more everywhere, 44 px for Bring up to date |

The single even outline: neighbouring keys never share or double a border. Each key draws its
own 3 px outline and the gap between keys is tray, not ink.

### The Santa hat

On a face, on the screensaver and the signal map (`features/map/SantaHat.tsx`), placed by the middle
of its brim so that another head shape can wear it: each head has its own place, width and tilt for
it, clear of the eyes and mouth. Seven shapes, each leaning left or right, with a smooth, fluffy or holly band, tilted
2 to 18 degrees. Red `#d4182f`, white fur `#fffdf6`, ink outline; the holly is the tree's green. It
takes no taps. Only the bobble on the station on air swings (1 s each way, 16 degrees).

### The screensaver's faces

One head for each station (`features/screensaver/faces/`), drawn in a 100 unit box: the station's
own gradient (the key face's, at its hue), ink outline 2 px, no border or blob behind it. The Drop's
bear alone has colours of its own: it is blue, as Denver's sculpture is, and not the station's
yellow-green (Miles, 25 Dec 2026). On the
screensaver 27 px wide (8% of the map when larger, and the outline 0.6% of it), 32 on air (11.6%)
and 38 tuning, and the one on air has a white and ink ring. On the signal map 32 px, 46 on air or
tuning, over its letters in a tag; on air a white disc ringed in the station's neon, tuning a
dashed ring that turns. The letters are in the small key style and are drawn over every face and
hat; a tag steps along where it would lie on a neighbour's. Only the singing face moves, by its head's own dance (and the
bat's wings, the sun's rays, the bell's clapper, the coffee's steam, the ice's drip, the
clapperboard's stick and the bear's paws). "Reduce motion" and `still`
hold it, and it keeps its open mouth.

### The listener number by a station

On the map and the screensaver: the key's listener bubble made smaller: 17 px on the
screensaver (more on a big one), 15 px on the map, where the same letters stand closer to its edge. On the screensaver at a bottom corner of the face, under the eyes, on the right
corner, or the left where a neighbour, a hat or the edge is in the way (`features/map/counts.ts`).
On the signal map beside the face, level with its middle, or wherever round the face it covers no
name, number, eyes or mouth (`features/map/dressing.ts`). It does not move and takes no taps.

### The row that peeks in

The row cut by the foot of the tray is the only sign that there is more, so the cut is chosen. A key
is cut under its name (34.5 px down; only on short pages, since a key that is down stands 12 px lower), under its city (50.1), or between two lines of its song box (71.2,
88.2, and 105.2 where the box has three lines of song), never through text, an edge or its foot. The rows
move apart by the least that brings one of those to the tray's foot. CSS works it out
(`features/keys/keys.css`) from `--tray-h`, the room the shell says the tray has **while the strip is
open** (`shell/shell.css`). The rows keep that spacing when the strip is shorter, so nothing moves
when a station starts or stops (#189). Where the stations do not all fit, the tray then grows only as
far as its last clean cut, and the rest of the strip's room stays faceplate above the strip. The heights and cuts are worked out from `--size-readout`; the
page heights that choose the extra line of song (media queries) are not, and move by hand with it. **Whoever changes the height of the header, the strip, the bottom keys or a gap changes it there.**

### Bigger keys, on a dial

One key to a row (#346, `features/keys/keys.css`, from "Big keys"). The height of the page picks one of three:

| Page | Key | Name, one line / two | City | Song box | Logo |
| --- | --- | --- | --- | --- | --- |
| under 700 px | 142 px, one every 172 | 30 / 20 px | 20 px | 22 px, one line of song | 44 px |
| from 700 px | 168 px, one every 200 | 30 / 20 px | 20 px | 22 px, two lines | 44 px |
| from 800 px | 196 px, one every 230 | 36 / 26 px | 22 px | 25 px, two lines | 58 px |

At most 760 px wide. The scale is ink: a 24 px line at each station and ten steps between, scrolling with the
keys; the needle stands still at half of `--tray-h`, whatever the strip does (#189). A key leaves the
middle by leaning back (46 degrees at the ends), at 0.8 of its size and 0.78 of its strength, driven by the scroll. A
phone on its side has the dial on its side: under 380 px high the key is 106 px, its name 30 / 24 px, with the
song beside it; from 380 px it is 176 px, its name 36 / 24 px, with the song below. Under 700 px wide (#350)
the tray is too narrow for much of that: under 340 px high the key is 106 px with the song beside a name of
22 / 18 px (city 18, song 20, logo 30); from 340 px it is 142 px with one line of song below; from 370 px it is
the 176 px key. "Reduce motion": a plain list, its peeking row cut as above.

A finger turns it by `turn.ts`: a flick coasts for 320 ms of its speed, eases out (power 2.6, 1.1 s at most) and ends on a
station. It stays at its station when the phone is turned, and lets go of a finger whose hold has brought out Last 10. Each station that comes to the needle flicks it by 15 degrees and gives a 10 ms buzz; the one it stops at grows by 3% and
back in 260 ms. A long title is held 2.4 s a line and rolls on in 360 ms.
While the page is zoomed in with two fingers the dial leaves a finger alone, and it moves the page.

With the bigger keys everything else is larger by `--up`: 1.125, and 1.06 under 340 px wide. The header has its own,
`--up-head`: 1 under 400 px wide and on a phone on its side, where it has no room. A small phone on its side (560 to
699 px wide, #350) keeps `--up` at 1 too: only its keys are bigger. The parts take it as `zoom` (`shell.css`), so a
rule inside them keeps its plain sizes, and a height of theirs that is used outside them is times `--up`. The map's drawing and the
screensaver do not take it.

### A name on a key

15 px on one line where the whole name fits; else two lines of 13 px or less, as large as fits without
a break inside a word (9 px at the least). The size comes from the widths of the letters in
`features/keys/what.ts`, measured from the font. Name and logo share a band 26 px high whatever the
name, so city, lamp and song box stand on one line across a row.

### The playing key

It stays down, its lamp is lit, and it throws its station's light on the tray. The light ends in the
gap between keys (#189, `features/keys/keys.css`): two shadows of the station's glow,
`0 0 4px` spread by the column gap less 5.5 px, and `0 0 6px` spread by the gap less 6.5 px. A blur
throws a faint tail about its own length past the spread, so a change is measured, not judged by
eye. The light lies under the neighbouring keys and never on them, and it does not move.

### The key on a wide window

150 px high: under the city, 17 px, the show on now without its host; and three lines of song. The
show line stays empty where the song box already names the show. Only where the window is 1020 px wide
and 920 high, or 900 wide and 1100 high; a smaller one keeps the phone's key, so no station is pushed
out of sight. Its row is cut 34.5, 69.3, 90.5, 107.5 or 124.5 px down.

### A phone on its side

From 560 px wide and up to 480 px high the deck is on the left and a column of 300 to 400 px on the
right, the strip at its top and the Guide list under it. The stations are one row that slides
sideways, a little over four keys in view. Keys are 114 px high, 131 (three lines of song) from
312 px of page height, and 150 (with the show) from 340.

Under 700 px wide (#350) the column is 248 to 300 px, about three keys are in view and none is
narrower than 87 px, the map covers the whole window, and under 650 px the strip leaves the city and the quality out.

A page zoomed far in is a narrow one. Under 300 px wide the stations stand two to a row and the words of
the bottom keys get smaller with the keys; under 270 px "Nothing playing" takes both lines of the folded
strip, without the station that played last, and the open strip leaves the city and the quality out; under 260 px the back key has two lines; under 230 px the
stations stand one to a row, "Last 10" has two lines, the open strip leaves its times out, a time in Last 10
stands over its song, a key on the stations screen over its station's words, and the ON AIR sign is at 0.6 of its size.

The other screens do the same (#580), all under 300 px. The signal map is laid out as on the smallest
phone and drawn smaller, faces and names together (0.8, 0.66 under 245 px, 0.56 under 210), and its strip
says the show on two lines. The screensaver's map shrinks the same way, and more while a station plays; its
sign, bar and keys are smaller, the city leaves the station's plate, and under 210 px the line about what
comes next goes (the Guide has it). In Saved songs the day and the keys stand over the song, in Status
what a feed says stands under its name, and at the password Open stands under the field.

**The foot of a key never moves.** The side that shows is the depth less how far the face is down,
so a key goes into its place and no neighbour, gap or row shifts.

**Lines stay even.** Phones have 2.625 or 3.5 device pixels to the px. A browser rounds a border
down to whole device pixels but not a shadow, so an outline made of both changes width round a key.
Borders, spreads and depths are rounded the same way (`--border` and friends; `pixel.ts` keeps the
ratio). Never write a border width in raw px.

**Corners nest.** A part inside another takes the outer corner less the gap between them.

## Per-station values

What the sketches use. `h` is the hue, `L` the neon lightness, the pulse is the light's own
gentle motion while that station plays (period in seconds). Latitude and longitude are the
city's. The last five were padding, to draw eighteen.
The lineup changed on 23 Dec 2026 (#257): `onair/stations.py` holds what each station has now, and WFMU and KALX
have other colours there than here.

| Station | City | h | L | Pulse | Period | Lat | Lon | In the lineup |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| KUTX | Austin | 28 | 0.74 | breathe | 3.2 | 30.27 | -97.74 | yes |
| KEXP | Seattle | 58 | 0.78 | beat | 1.4 | 47.61 | -122.33 | yes |
| KCRW | Los Angeles | 88 | 0.85 | shimmer | 5 | 34.05 | -118.24 | left 23 Dec 2026 |
| The Current | Minneapolis | 128 | 0.8 | breathe | 2.6 | 44.98 | -93.27 | yes |
| WXPN | Philadelphia | 165 | 0.78 | breathe | 3.8 | 39.95 | -75.17 | yes |
| WFUV | New York | 195 | 0.78 | shimmer | 4.2 | 40.86 | -73.89 | left 23 Dec 2026 |
| WYEP | Pittsburgh | 225 | 0.7 | beat | 1.9 | 40.44 | -80.00 | yes |
| WWOZ | New Orleans | 262 | 0.64 | swing | 1.7 | 29.95 | -90.07 | yes |
| WBGO | Newark | 295 | 0.64 | swing | 2.3 | 40.74 | -74.17 | left 23 Dec 2026 |
| WNCU | Durham | 325 | 0.68 | swing | 2.9 | 35.99 | -78.90 | yes |
| WQXR | New York | 350 | 0.68 | swell | 7 | 40.71 | -74.00 | left 23 Dec 2026 |
| WUNC | Chapel Hill | 12 | 0.59 | steady | none | 35.91 | -79.06 | yes |
| 104.5 Dave FM | Helena | 43 | 0.78 | beat | 1.6 | 46.59 | -112.04 | yes |
| KALX | Berkeley | 108 | 0.84 | shimmer | 3.6 | 37.87 | -122.27 | padding |
| KMHD | Portland | 146 | 0.8 | swing | 2.1 | 45.52 | -122.68 | padding |
| KUVO | Denver | 210 | 0.74 | swing | 2.6 | 39.74 | -104.99 | padding |
| WMOT | Nashville | 244 | 0.66 | breathe | 3.0 | 36.16 | -86.78 | padding |
| WFMU | Jersey City | 310 | 0.66 | shimmer | 6 | 40.72 | -74.06 | padding |

The pulse follows the music: a slow `breathe` for the indie and roots stations, a quicker `beat`
for the livelier ones, `swing` for jazz, a long `swell` for classical, `shimmer` for the eclectic
ones, and `steady` (no pulse) for news.

On the map the sketches place each chip and face by hand so that close cities do not cover each
other (New York has two stations and Newark and Jersey City sit beside it). The built page does
not: Miles chose "Automatic spreading" on 21 Dec 2026, so the page (#77) spreads colliding chips
by rule and stations carry only their real latitude and longitude.

These values are now station data: the traits `hue`, `lightness`, `pulse`, `pulse_period`,
`latitude`, `longitude` and `time_zone` in `onair/stations.py` (issue #64), sent to the page as
the `look` of each row in `/api/now`. This table stays as the design record.

## Motion

"Playing things move": at rest, only what is live animates. Under "reduce motion" nothing loops.

### At rest, while a station plays

| What | Keyframes | Timing |
| --- | --- | --- |
| The light's pulse | `light-breathe`, `-swell`, `-beat`, `-swing`, `-shimmer` | Twice the station's period, `ease-in-out` (`ease-out` for `beat` and `swing`), forever. The glow of the top of the pulse is drawn once and fades in and out, to half at most; the tube only brightens. Still while a screen covers it |
| The playing key's lamp | `keys-ping` | One faint ring in 2 s, then 4 s of rest |
| The note, on the screensaver | `saver-note` | `--quiet`, 0 to 3 s |
| The ring, on both maps | `saver-rings`, `map-ping` | `--quiet`, 2 to 7 s |
| The listener's dot, on both maps | `you-answer` (`you-glow` with nothing on) | `--quiet`, 7 to 10 s, then all three rest. The dot itself always glows |
| The route's dashes, on both maps | `saver-flow`, `map-flow` | 12 s, linear, forever: about 9 px a second |
| The screensaver's sunburst | `saver-spin` | 600 s a turn. Another station's: this one fades in 0.25 s, and comes back in that colour out of that city |
| Leaves, snow, petals, dust | `saver-fall`, `saver-swing` | Three, in 61, 73 and 89 s a round, the last 12% of it out of sight. Each round in a new place (`Weather.tsx`) |
| The playing face | The sketch's `sbob`, since #195 each head's own dance | 0.5 s to 2.8 s |
| The "Also on air" ticker | `saver-crawl` | 80 s a pass. When a station changes song the words in sight stay where they are |

**One small thing at a time** (Miles, 28 Dec 2026: "more understated and artful"). What moves in the background is one of its
kind (three, for the leaves), slow and faint, and rests in between. The note, the ring and the dot take turns on one clock, the token `--quiet` (12 s):
slower or faster is that one number, and `web/src/theme/quiet.test.ts` keeps their turns in order.

### Tuning in

One sequence of 2.6 seconds in the sketch (line 692, `T`). The real one lasts as long as the
real switch. Each piece has its keyframes in the source under the name given, with an `A` and a
`B` copy so that it can be started again, and an `L` copy for the looping screen B (5.4 s).

| Piece | Keyframes | What happens |
| --- | --- | --- |
| The light | `warm`, `ltr0` to `ltr4`, `pop0` to `pop4`, `spill`, `rays`, `jolt` | The old colour dies, the tubes warm letter by letter, each letter pops, the glow spills and rays burst at lock |
| The strip | `dial`, `needle`, `nlean`, `pip`, `hop`, `shake`, `wash`, `cin`, `fill` | The dial appears, the needle leans, sweeps past, overshoots and locks on the station's pip; the strip washes in the station's colour and the song slides in |
| The key | `lamp`, `aring`, `ring`, `kwob` | The lamp throws amber rings while tuning, the key shivers, then two red rings and a squash at lock |
| The map | `draw`, `hotIn` | The route draws itself from the city to the house, in 1.1 s: before the shortest tuning is over |

A tuning can be cut short, and each cut starts from what is on the screen (26 Dec 2026):

| What | What happens | Timing |
| --- | --- | --- |
| Another key | The card stays, and the needle turns round from where it is, lean and all | at once |
| It fails, or Stop | The needle falls and the words go, then the card. The sign goes out from the brightness it had, the key settles upright | 0.25 s; 0.7 s; 0.15 s |
| The sound stops by itself | No tuning: after 2 s the sign dims to half and the strip's small line says "Catching up" | 0.7 s; 0.3 s |

The frames in [`screens/b-tuning-in-frames.jpg`](screens/b-tuning-in-frames.jpg) are six moments
about a third of a second apart.

The strip's dial is an FM dial from 88 to 108 MHz (#189): each pip, and the needle's lock, sit at
the station's own `look.frequency`, over a scale marked every 4 MHz.
Pips too close to sit side by side stand above and below the line. A server that sends no frequency
gets the pips spaced evenly in the order of the keys, with no scale.

Three presses have a sound (#190, `theme/sounds`): Stop (a tape deck's key, four recorded takes), a
station key (console buttons, three) and the ON AIR sign (two taps on a mic, made in the browser, a
little different each time; the sign jolts on each). The same take never twice running, and only for
a press: a hold, a slide or a scroll past a key is silent. They play beside the radio and never touch
it. More has one switch, "Button sounds", kept on the device and on to begin with. Under reduced
motion they sound and the sign holds still.

### Leaving

What comes in with a motion leaves with one, about twice as fast (Miles, 26 Dec 2026: "Fold back, fast").

| What | In | Out |
| --- | --- | --- |
| A screen, the screensaver too | `grow`, 0.45 s | The same slit backwards, 0.2 s, fading evenly over its last 0.13 s. The deck is in use from the first frame |
| A screen opened from another | `grow` over the old one, which lies still under it until then | |
| A toast | `toastIn`, 0.3 s. New words on one that is up: the plate stays and dips 3 px | `toastOut`, 0.15 s |
| "Signal lost" | `player-rise`, 0.3 s, out of a slot over the bottom keys | `player-sink`, 0.15 s, back into it |
| The welcome letter | 0.62 s, from 0.7 s after the deck, out of the strip or the foot of the column | 0.27 s, from wherever it is. Let go early by a finger, it springs back in 0.26 s |

A new song joins Last 10 at its top: the lines slide down to make room, 0.3 s.

The creature on that letter takes about 5 s, once: up on the edge, a jump to the words, one stroke through them in 0.7 s, the red
words one by one, and back to the edge, where it sits for 9 s. Anything that hides the letter, or breaks its lines elsewhere, ends the act with
the words written. Under "reduce motion" the letter is simply there, all of it written, and gone at once.

A little figure ducks behind its ledge in 0.09 s and comes up in 0.22 s (0.32 s for one that only peeks). Its jumps are
one curve, as of something thrown; caught in the air it drops to the nearest ledge within 0.18 s. Its feet are 5 px down a
ledge's face, past the outline. Its shadow lies on that ledge and never goes up with it: the higher it is, the smaller and
fainter, and over a gap there is none. A scroll moves it with the keys, by the browser itself; 0.16 s after it ends, one
that was carried out of sight comes up on the nearest ledge that shows.

Back in the middle of an opening folds from there, and opening it again in the middle of a fold opens from there.

### On a tap

| What | Keyframes | Timing |
| --- | --- | --- |
| Stop: the light goes out | `off`, then `loff` per letter | 0.7 s, 0.5 s |
| Stop: the strip folds away (not beside the wide column) | `fold` | 0.45 s |
| Play from stopped: the strip rises | `rise` | 0.3 s |
| The box in the strip turns (#239) | `box-turn`, `box-back` | 0.62 s, a hair too far, and settles; smaller by up to 18% on the way |
| The cover goes up (#239) | script (`Tape.tsx`), then `tape-on` per strip | 0.46 s, then three strips 0.12 s apart |
| The cover comes down (#239) | `tape-off`, then script | 0.13 s, then 0.34 s back into the box. Caught on its way up: straight home, with no tape on. While another station is tuned: it falls and fades, since the dial is where the box was |
| The next song's cover, while one is up (#239) | `taped-next` | 0.5 s, fading in under the same tape |
| Save: the heart | `heart`, `puff` | 0.5 s |
| Share: the arrow flies | `fly` | 0.55 s |
| A key is held: the slip comes out | `film.ts` | The 0.5 s of the hold, from 0.09 s on |
| The slip comes out of a key that was pressed | `film.ts` | 0.14 s |
| Last 10 opens: the slip comes free, flies rolled up, unrolls | `film.ts` | 0.17 s, 0.3 s, 0.4 s |
| Last 10 closes: the same backwards | `film.ts` | 1.8 times as fast, about 0.6 s |
| Last 10's paper turns over, to the station's story and back | script (`turn.ts`) | 0.16 s to its edge, then 0.16 s from there. Turned back in the middle, it goes back from where it is |
| A story comes out from under its station, on the stations screen (#572) | a transition of its height | 0.3 s out, 0.15 s back, and it turns round from where it is. Folded in the middle of a story, the words in view stay where they are while its foot comes up |
| The stations are sorted by mood, and back (#572) | script (`useSorted.ts`) | 0.3 s, `ease-out`: each row goes from where it is to its new place, one from far off from just out of sight. The heads of the groups come in 0.3 s and go in 0.15 s |
| Rows arrive on a sheet | `rowIn` | 0.3 s, `ease-out`, one after another |
| Bars and panels grow in | `grow` | 0.45 s, `ease-out` |
| Keys scroll into the tray | `keyIn`, driven by the scroll position where the browser can; done within 32 px, less than ever peeks in at rest. Only a scroll moves them (#236); on a phone on its side there is no such motion | No clock |

The paper of Last 10 (`web/src/features/last10/film.ts`, #169) has no keyframes in the stylesheets.
Each picture is worked out from its time, so it can stop and turn round anywhere, and the browser
gets them as an animation of `transform` and `opacity` only. All its numbers are at the top of that file.
