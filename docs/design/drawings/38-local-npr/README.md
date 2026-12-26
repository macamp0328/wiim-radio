# Your local NPR station (#38)

> **Where it stands:** Miles picked **A, the foot key**, on 26 Dec 2026, to be built. What was settled is in
> [`decisions.md`](../../decisions.md), section 20. The stations come from **a list of our own**, not from NPR's finder,
> and there is **one for each state**, not one for each city (cut down the same day; "What was chosen", at the end).
>
> Issue [#38](https://github.com/macamp0328/wiim-radio/issues/38). Settled before this: **one** local NPR station, not a
> list. Radio the listener chooses stays the point, so it never plays by itself.

On the public site, a visitor in Denver would find one more station: the NPR station of the place their connection comes
from. It is found by rule, not picked by hand, and it should not look as if it were.

The pictures are the real page on sample songs, with each option put in by a script. Songs and listeners are made up.
KCFR, its city and its frequency are real, as NPR's finder gave them. None of the three needs a new gesture or motion
(each is a plain press on something that looks as the page already does), so there is no page to touch.

## The three options

**The pictures are from before the cut to one station a state.** They say "NPR near Denver" and put an "NPR near you" tag
on WUNC; neither is planned now ("What was chosen", at the end).

| | Where | Gains | Costs |
|---|---|---|---|
| **A. The foot key** (my pick) | One wide key after the last station, at the foot of the tray. No other key moves. | A station is a key, so it is tuned like the others. Found by anyone who scrolls, and missed by some. Wide shape says it is not one of the 18. | You have to scroll to it. The most to build. |
| **B. By your dot** | One more face on the signal map, beside your glowing dot. | The most "explore": your own town's station is where you are. The deck does not change. | Two taps away (More, Signal map), so most will never see it. Once it plays, no key on the deck is down. The map is crowded. |
| **C. One row in More** (the most reduced) | A row under Signal map. | The least to build and to get wrong. | In the engine room, where nobody looks for a station. Once it plays, no key on the deck is down. |

Where the local station is already a key (Durham), C's picture still has its row, which would play the WUNC key: a row
that says where to find it. "Change nothing" below would mean no row there.

The first touch test ([`inspiration.md`](../../inspiration.md)):

| | Before a touch | At once | A second touch | Found in about 5 s | Left alone |
|---|---|---|---|---|---|
| A | It is a key | Goes down | As every key | Only if you scroll; the row peeking in is the hint | Comes to rest as the keys do |
| B | A face among faces, named in the line under the map | Tunes | As every face | No: the map has to be found first | Fine |
| C | A row with a play mark | Plays | Same | No: More has to be opened first | Fine |

### A. The foot key

<img src="img/a-427.webp" width="900" alt="A at 427 px: the wide key at the end of the tray in Denver, the same after a tap, Durham with a tag on WUNC, and no answer">
<img src="img/a-390.webp" width="900" alt="A at 390 px, the same four cases">
<img src="img/a-wide.webp" width="900" alt="A in a wide window, the same four cases">

### B. By your dot

<img src="img/b-427.webp" width="900" alt="B at 427 px: a white face by the dot on the signal map in Denver, after a tap, Durham, and no answer">
<img src="img/b-390.webp" width="900" alt="B at 390 px, the same four cases">
<img src="img/b-wide.webp" width="900" alt="B in a wide window, the same four cases">

### C. One row in More

<img src="img/c-427.webp" width="900" alt="C at 427 px: the row in More in Denver, the deck after a tap, Durham, and no answer">
<img src="img/c-390.webp" width="900" alt="C at 390 px, the same four cases">
<img src="img/c-wide.webp" width="900" alt="C in a wide window, the same four cases">

### Its colour

"A colour you see means that station" (`decisions.md`, section 1), and the 18 stations leave one gap on the colour wheel,
at teal (hues 180 to 185). So: **white** (no colour, because nobody picked it; my pick, and what the pictures use), or that
**teal** for every local station, which spends the last hue.

<img src="img/colour.webp" width="700" alt="The local key in white and in teal, both playing">

### What the card can say

In the first build: call letters, frequency, "NPR for Colorado", the station's own name ("CPR News") and its city. **No songs and no
programme names**, so Save and Share are faded and its Last 10 is empty. NPR's finder gives no id for the song or
programme readers On Air has (WUNC's stream id, tried, is refused by Composer and unknown to Cadence). Most of these
stations are news and talk anyway.

## The plan

### NPR's station finder (tried 26 Dec 2026, 24 places)

`https://api.npr.org/stationfinder/v3/stations?lat=..&lon=..` still answers with no key and no account.

- **Which is the main station:** the first one whose `eligibility.localization` is `"Show everywhere"`. The others are
  marked `"Exclude from news contexts"` (music stations) or `"Exclude everywhere"`. The rule gave the station you would
  expect in every place that had an answer. The first of the whole list did too, but the mark is the safer test.
- **The order** is not by distance (in Durham, Chapel Hill comes before Durham's own WNCU). NPR documents none that I
  could read.

| Place | Stations listed | The rule picks |
|---|---|---|
| Durham | 3 | WUNC 91.5 |
| New York, Newark | 7, 8 | WNYC 93.9 |
| Los Angeles | 3 | KPCC 89.3 (LAist) |
| Denver | 6 | KCFR 90.1 (CPR News) |
| Chicago | 3 | WBEZ 91.5 |
| Austin | 3 | KUT 90.5 (not KUTX, which is in the lineup) |
| Boston, Washington, San Francisco, Seattle | 3 to 5 | WBUR, WAMU, KQED, KUOW |
| Minneapolis, Atlanta, Miami, Phoenix, Honolulu, Boise | 1 to 5 | KNOW, WABE, WLRN, KJZZ, KHPR, KBSX |
| Fargo | 3 | KCCD 90.3 (MPR News) |
| Eureka, Nevada | 1 | KWPR (Nevada Public Radio) |
| Jordan, Montana; Bettles, Alaska; San Juan; London | 0 | nothing |

**Not used.** NPR's developer site, where the finder's terms are said to be (`dev.npr.org`), no longer has an address,
npr.org's terms page did not answer, and `https://api.npr.org/robots.txt` says `Disallow: /` to every program. So On Air
asks the finder nothing, neither from its server nor to make a list. The table above is what one look on 26 Dec 2026
showed, and no more than that.

**A list of our own** instead: a file in the repo with **one station for each state and DC** (51 rows at most): the main
news NPR station or statewide network; where a state has several, the one of its largest city, unless a statewide network
covers more. Made from the stations' own sites and other public sources whose `robots.txt` allows it, and each entry says
where it came from and when it was checked. A state whose stream does not pass has no key for now. No visit asks anybody
which station it is. The cost is that the list goes stale, so a command run by hand says which streams no longer answer.

### The visitor's state

Enough, and **nobody has to be asked**. Cloudflare's proxy already sends the server the visitor's city
(`web/functions/api/[[path]].ts`, `hosted/api.py`); it will send the state the same way (`request.cf.regionCode`, in the USA
only).

- It is the state of the connection, not of the person, and on mobile data or a VPN it can be wrong. So the words are
  "NPR for Colorado", never "your station": the state, not the city, because the station may be far from the visitor.
  Its own city stands on the card.
- **What anyone else sees:** nothing. The state is kept nowhere and logged nowhere, and the station is chosen from our own
  list. No logo or script of NPR's or the station's is loaded (the key draws the call letters). After a press, the station
  sees the listener, as every station does.
- Outside the USA, or with no state known, there is no key.

### The streams

All but one of those looked at are https from end to end. Each needs checking, because what NPR lists is not always the
station's best. Best listed stream, measured from its audio:

| 192k MP3 | 128k | 96k | 64k | 32k MP3 |
|---|---|---|---|---|
| KPCC | KUT, WBEZ, KJZZ, KCCD, KNOW | WNYC, KUOW (MP3), KBSX (HE-AAC) | KCFR, WABE, WLRN, KHPR, KWPR (AAC), WBUR (AAC) | KQED |

- WAMU's MP3 is a `.pls` file, which a browser cannot play; its other stream is 48k HE-AAC.
- The WUNC stream NPR lists sends Safari to plain http, which an https page may not play (the lineup's own address is fixed
  for this).
- Many open with an advert, as some of the lineup do.

The rule for the list: a station's best direct stream that plays in Chrome on Android and stays on https all the way, its
bitrate measured from the audio. A station with none is left out.

### The other cases

- **Already a station on the deck** (WUNC, North Carolina): no second key. Match by call sign, never by city: KUT is not
  KUTX.
- **No station for the state:** nothing is shown and the page is today's.
- **The Mac:** public site only. At home the answer is WUNC, which is on the deck, and the house speakers would need
  much more work for a station that is not in the lineup.
- **Stop and coming back:** as any station. It waits one tap away and never starts by itself.

### The work

| Piece | What |
|---|---|
| 1 | The list, one row a state, and the state sent on from Cloudflare. |
| 2 | The page: the foot key, and a station that is not in the lineup for Stop, the strip, the media controls, the screensaver, coming back and casting; and the listener count, under one name with no place. With no point of its own it is on no map. |
| 3 | A command that says which streams on the list no longer answer, run by hand. |

**Later, not now:** one station for each TV market (DMA), which Cloudflare also gives as `metroCode`, so that a big state
could have rows of its own.

**No change to `hosted/template.yaml`.**

NPR's finder also gives each station's donation page. That is near [#173](https://github.com/macamp0328/wiim-radio/issues/173),
which is Miles's own to build, so none is drawn.

## What was chosen

Miles, 26 Dec 2026: "I like the idea of just adding a new and special station key, that is dynamic to the listener's
location. It would be the last station key added at the bottom of the list." That is **A**.

He chose the place. Then, the same day, on the size of it: "for now, perhaps we can do one local station per DMA? Or
just by state? Trying to put some constraints on the idea so it doesn't creep the scope too much." We go **by state**.

The rest is what was recommended to him, and he may still change any of it:

- **White**, not teal.
- **One station for each state and DC**, named for the state ("NPR for Colorado").
- **Where it is already a key** (WUNC in North Carolina), nothing changes.
- **The public site only**, not the Mac.
- **A list of our own**, not NPR's finder.

## As built

One station for each state (the scope above). The built page, with sample songs and a visitor's state put in by a
script: [427 px](built/built-427.webp), [390 px](built/built-390.webp), [a wide window](built/built-wide.webp),
the longest names at [390 px](built/long-390.webp) and [320 px](built/long-320.webp),
[a phone on its side](built/side.webp), and [the rest of the page](built/extra.webp) (320 px, bigger keys, the
signal map, the screensaver, Last 10, the Guide).
