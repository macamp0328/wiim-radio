# A station's colour means that station (#228)

> **Where it stands:** **A. Built** (Miles, 23 Dec 2026). The rule is in [`tokens.md`](../../tokens.md), "Only the stations have colour". These pictures show the thirteen stations and the layout of that day.
>
> Issue [#228](https://github.com/macamp0328/wiim-radio/issues/228). To touch the options, open [`page.html`](page.html) from a checkout in a browser: GitHub shows only its code. "Touch" below means the buttons there.

Something has to move: the page's own colours (A or B), or the stations' (C). First the worst case, KUTX and the Stop key, with KUTX on.

<img src="img/01-today.webp" width="468" alt="Today">

*Today*

<img src="img/02-a.webp" width="468" alt="A">

*A*

<img src="img/03-a-in-ink.webp" width="468" alt="A in ink">

*A in ink*

<img src="img/04-b.webp" width="468" alt="B (the same Stop as A)">

*B (the same Stop as A)*

<img src="img/05-c.webp" width="468" alt="C">

*C*

Touch opens the real page in those colours. It plays nothing. Try KUTX, then the red, orange and pink stations. In every option, the route and ring on the map take the playing station's colour, because there they stand for the station. Stop is on every screen, as in option A of #237, to show it in the same colour.

## Today

<img src="img/06-today.webp" width="260" alt="Before: KUTX on."> <img src="img/07-today-the-map.webp" width="260" alt="The Map: a red route from The Current, which is green."> <img src="img/08-today-last-10.webp" width="260" alt="Last 10.">

*Before: KUTX on / The Map: a red route from The Current, which is green / Last 10*

## A. Only the stations have colour (the most reduced) (my pick)

The page's keys turn cream. Stop alone keeps a colour, a dark red no station can have. The chosen side of a switch is white and pressed in.

<img src="img/09-kutx-on.webp" width="260" alt="After: KUTX on."> <img src="img/10-the-map.webp" width="260" alt="The Map."> <img src="img/11-more.webp" width="260" alt="More."> <img src="img/12-last-10.webp" width="260" alt="Last 10.">

*After: KUTX on / The Map / More / Last 10*

- **Gains:** Any colour you see is a station. The keys look brighter for it. No station changes, and no new one can ever clash.
- **Costs:** The page loses its orange Back, teal Guide and pink Screensaver, so those must be found by word and icon. You liked it colourful: "Colors and roundess is fun". A saved heart is dark, not pink.

## B. The page goes dark, the stations stay bright

Every page key keeps its colour in a deep version: dark red Stop, brown Back, bottle green Guide, plum Screensaver.

<img src="img/13-kutx-on.webp" width="260" alt="After: KUTX on."> <img src="img/14-the-map.webp" width="260" alt="The Map."> <img src="img/15-more.webp" width="260" alt="More."> <img src="img/16-last-10.webp" width="260" alt="Last 10.">

*After: KUTX on / The Map / More / Last 10*

- **Gains:** Each key keeps a colour of its own. It also cannot clash with any station.
- **Costs:** It is heavier, and the big brown Back is the least cheerful thing on the page. It looks less like the boombox you chose.

## C. The stations move

Stop stays as it is. Five stations are too near it and take new colours: KUTX, Dave FM, KEXP, WQXR and WUNC. The other page keys turn cream as in A, because they clash with other stations.

<img src="img/17-kutx-on.webp" width="260" alt="After: KUTX on."> <img src="img/18-the-map.webp" width="260" alt="The Map."> <img src="img/19-more.webp" width="260" alt="More."> <img src="img/20-last-10.webp" width="260" alt="Last 10.">

*After: KUTX on / The Map / More / Last 10*

- **Gains:** The Stop key you know.
- **Costs:** No station can be red, orange or rose any more. KUTX goes yellow-green and KEXP green. The rest crowd together, so there is little room for new ones. Keeping all of today's page colours is not possible at all: no colour is left for any station.

## How close is too close

I measured the distance between two colours counting hue, lightness and strength together (OKLab distance, times 100). About 2 is the least an eye can see. Each page colour is measured against every part of a station: its key, the edge, the side and its light.

The rule I propose: a page colour on a key or any other filled part is at least 15 from every part of a station of any hue, or it is a neutral (strength under 0.07: the creams, the tray, ink).

Testing against any hue, not only today's, means a new station can never break it. 15 is my judgement: it is where a dark red and KUTX stop looking related.

Not counted: lamps, words on the dark readouts and the keyboard's focus ring. They are small, and they mean the same thing on every station. If you want those counted too, the red lamp and green words would have to change.

| Today: page colour, then its nearest station |  |  |  |
| --- | --- | --- | --- |
|  | Stop | KUTX, light | 1.7 |
|  | Stop, side | KUTX, key side | 5.3 |
|  | Back, HOUSE, MAP | KEXP, key | 4.8 |
|  | Back, side | KEXP, key edge | 3.6 |
|  | Saved | WQXR, key | 3.6 |
|  | Guide | WFUV, key | 5.1 |
|  | Screensaver, side | WNCU, key side | 4.4 |
|  | Screensaver | WNCU, key | 7.2 |
|  | Route on the map | KUTX, light | 6.7 |

All of them fail. Stop is almost exactly the colour of KUTX's ON AIR light.

| The new ones, against any station there could be |  |  |
| --- | --- | --- |
|  | A, B: Stop | 20.8 |
|  | A, B: Stop, side | 35.1 |
|  | A in ink: Stop | 27.1 |
|  | B: Back | 17.5 |
|  | B: Guide | 19.0 |
|  | B: Screensaver, Saved | 17.8 |

## Room for 15 to 20 stations?

Yes, with A or B. The page then uses none of the stations' range, so stations only have to keep clear of each other. The closest two today are 15 degrees of hue apart. Keeping that gap, 8 more fit without moving anyone, which makes 21. The dashed ones are free:

Neighbours that close are only about 3.4 apart, so they look related, as KUTX and Dave FM do now. The name and logo tell those apart. With C there would be about 17 places if every station were spaced out again, and none of them red.

## Why A

It is the rule itself, made visible: colour is the stations. It also leaves the most room. If it feels too plain, B is the way to keep colour on the page.
