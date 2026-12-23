# On Air redesign: the design reference

Between 19 and 21 Dec 2026 Miles settled a new look for the On Air page over thirteen rounds of
sketches: a boombox in warm cream plastic, deep station keys, an ON AIR light in each station's
own neon colour, a slim now-playing strip, and a More screen that tucks the engine room away.

This folder is that design, kept beside the code so that every agent and reviewer can see it.
Nothing here is shipped code. The build is tracked in the epic,
[#61](https://github.com/macamp0328/wiim-radio/issues/61), one issue per component or page.

| File | What it holds |
| --- | --- |
| [`decisions.md`](decisions.md) | What Miles chose, in his words, grouped by component and page |
| [`tokens.md`](tokens.md) | Colours, type, key and panel shapes, each station's colour and place, and the timing of every motion |
| [`inspiration.md`](inspiration.md) | Where to look when the rest is silent: Rafaël Rozendaal's websites, and how things explain themselves without words |
| [`screens/`](screens) | A picture of every settled screen, A to O |
| [`drawings/`](drawings/README.md) | Options drawn for looks still open, one folder for each issue, and what Miles picked |
| [`source/`](source) | The sketch sources: the exact markup, CSS and keyframes behind the pictures |

The sketches also live on a Design canvas, which only a Claude session with the artifacts
connector can open: <https://claude.ai/artifact/2eYNnYdss3SD1s6nScsECB>. Its top row holds the
same screens A to O and a sheet of the decisions. The rows below it are the earlier rounds, kept
for history only: do not build from them.

## How to use this

1. Find your issue under [#61](https://github.com/macamp0328/wiim-radio/issues/61). It names
   your screens by letter.
2. Look at the pictures, then read your section of `decisions.md`. Where a picture and the
   decisions disagree, the decisions win.
3. Take values from `tokens.md`, and exact CSS from `source/` when a picture is not enough.
4. Build what is drawn. A small gap the design leaves open (an empty state, an easing) is settled
   with [`inspiration.md`](inspiration.md), and the pull request says so in one line. Anything that
   would change the agreed look goes under "Open questions" there, not into a guess.

## What in the pictures is not real

- **Songs, shows and listener counts are samples.** The pink bubbles and "3 in (sample)" are the
  listener count, which Miles kept "as a concept". The built page draws only real counts, which the
  public site has (#98).
- **Five of the eighteen stations are not in the lineup** (KALX, KMHD, KUVO, WMOT, WFMU). They pad the real
  lineup of thirteen to show that the tray scrolls, since the lineup may grow to 15 or 20.
- **Station marks are lettered squares.** The built page shows the station's own remote logo, fetched through the safe-address check, with the drawn lettered mark as the fallback (settled 21 Dec 2026).
- **Streamer addresses, firmware numbers, the commit and the certificate fingerprint are invented.**

## The screens

Phone screens are 390 by 844. Wide screens are 1180 by 820. Pictures are at twice that size.

| | Screen | Picture | Built by |
| --- | --- | --- | --- |
| A | The deck, playing | [`a-deck-playing.jpg`](screens/a-deck-playing.jpg) | #66 (the look), #69 (light), #70 (keys), #71 (strip), #72 (House or This phone), #73 (bottom keys) |
| B | Tuning in | [`b-tuning-in.jpg`](screens/b-tuning-in.jpg), frames in [`b-tuning-in-frames.jpg`](screens/b-tuning-in-frames.jpg) | #81 |
| C | Stopped: the strip folds and the light goes dark | [`c-stopped.jpg`](screens/c-stopped.jpg) | #69, #71 |
| D | Last 10, with Save and Share on every song | [`d-last-10.jpg`](screens/d-last-10.jpg) | #74 |
| E | The Guide | [`e-guide.jpg`](screens/e-guide.jpg) | #75 |
| F | More, round the back | [`f-more.jpg`](screens/f-more.jpg) | #76 |
| G | Signal map | [`g-signal-map.jpg`](screens/g-signal-map.jpg) | #77, with station data from #64 and the listener's place from #106 |
| H | Screensaver | [`h-screensaver.jpg`](screens/h-screensaver.jpg) | #82 |
| I | Status | [`i-status.jpg`](screens/i-status.jpg), scrolled out in full in [`i-status-all-feeds.jpg`](screens/i-status-all-feeds.jpg) | #78 |
| J | Saved songs | [`j-saved-songs.jpg`](screens/j-saved-songs.jpg) | #79 |
| K | YouTube Music set-up | [`k-youtube-music.jpg`](screens/k-youtube-music.jpg) | #80 |
| L | Full screen and HTTPS | [`l-https.jpg`](screens/l-https.jpg) | Not being built (see `decisions.md`, section 13) |
| M | Wide screen: map on the side | [`m-wide-map.jpg`](screens/m-wide-map.jpg) | #83 |
| N | Wide screen: the Guide on the side | [`n-wide-guide.jpg`](screens/n-wide-guide.jpg) | #83 |
| O | Wide screen: screensaver | [`o-wide-screensaver.jpg`](screens/o-wide-screensaver.jpg) | #82, #83 |

<img src="screens/a-deck-playing.jpg" width="260" alt="A. The deck, playing"> <img src="screens/c-stopped.jpg" width="260" alt="C. Stopped"> <img src="screens/d-last-10.jpg" width="260" alt="D. Last 10">

<img src="screens/b-tuning-in-frames.jpg" width="800" alt="B. Tuning in, six moments about a third of a second apart">

<img src="screens/e-guide.jpg" width="260" alt="E. The Guide"> <img src="screens/f-more.jpg" width="260" alt="F. More"> <img src="screens/g-signal-map.jpg" width="260" alt="G. Signal map">

<img src="screens/h-screensaver.jpg" width="260" alt="H. Screensaver"> <img src="screens/i-status.jpg" width="260" alt="I. Status"> <img src="screens/j-saved-songs.jpg" width="260" alt="J. Saved songs">

<img src="screens/k-youtube-music.jpg" width="260" alt="K. YouTube Music set-up"> <img src="screens/l-https.jpg" width="260" alt="L. Full screen and HTTPS">

<img src="screens/m-wide-map.jpg" width="800" alt="M. Wide screen: map on the side">

<img src="screens/n-wide-guide.jpg" width="800" alt="N. Wide screen: the Guide on the side">

<img src="screens/o-wide-screensaver.jpg" width="800" alt="O. Wide screen: screensaver">

## Reading the sketch sources

`source/phone.dc.html` draws every phone screen and `source/wide.dc.html` every wide one. They
are the canvas's own files and do not open in a browser by themselves (they need the canvas's
runtime). Read them as a reference:

- **Lines 12 to 187, the `<style>` block:** every keyframe, by the names used in `tokens.md`.
- **The markup after it:** each piece with its exact sizes, borders, shadows and fonts, written
  as inline styles. `{{ name }}` is a value filled in by the script; `sc-if` shows a piece only
  in some states; `sc-for` repeats one.
- **The script at the end:** the sample data (`ST`, the eighteen stations), and `renderVals`,
  which turns the state into every value. It shows how a colour is derived from a station's hue
  and which animation runs when.
- **The line `state = {...}`:** the state the file starts in. Each screen is the same file
  started differently:

| Screen | Source | Starts with |
| --- | --- | --- |
| A | `phone.dc.html` | the state as written |
| B | `phone.dc.html` | `on: 1, tuning: true, loop: true` |
| C | `phone.dc.html` | `playing: false` |
| D | `phone.dc.html` | `insert: true` |
| E | `phone.dc.html` | `guide: true` |
| F | `phone.dc.html` | `more: true` |
| G | `phone.dc.html` | `map: true` |
| H | `phone.dc.html` | `map: true, saver: true, on: 1` |
| I | `phone.dc.html` | `status: true` |
| J | `phone.dc.html` | `savedScr: true` |
| K | `phone.dc.html` | `yt: true` |
| L | `phone.dc.html` | `https: true` |
| M | `wide.dc.html` | the state as written |
| N | `wide.dc.html` | `side: "guide"` |
| O | `wide.dc.html` | `saver: true, on: 7` |

The sketches are one big file with inline styles because that is how a canvas board is written.
The real page is not built that way: see the epic for its structure.
