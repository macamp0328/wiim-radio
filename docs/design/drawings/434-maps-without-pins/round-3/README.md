# The maps, drawn again (#434)

> **Where it stands:** round three drawn 25 Dec 2026. Miles picked **towers for the screensaver** and **atlas pins for the
> signal map** (and for the screensaver if towers do not work out). Nothing is built.
>
> Issue [#434](https://github.com/macamp0328/wiim-radio/issues/434). Earlier rounds: [`round-1/`](../round-1),
> [`round-2/`](../round-2/README.md). Driving the map is its own epic, [#437](https://github.com/macamp0328/wiim-radio/issues/437).

His words on round two: "I like the towers for the screen saver, but lets add some variety in them", "lets triple check the map
and details are accurate. thats a classic thing ai would mess up", "atlas pins work for the map and backup if towers don't for
whatever reason".

[`page.html`](page.html) is the thing to touch: 18 stations, sample data, no sound. [`source/`](source) drew it.

<img src="img/phone.webp" width="427" alt="Towers over atlas pins on a phone, The Current playing to Atlanta">
<img src="img/towers-denver.webp" width="700" alt="The towers on a wide screen, heard from Denver">

## Is the map right?

Rounds one and two were typed by hand: up to 16 miles out on state lines, 36 on rivers, with some mountains where there are none.
This one is made by [`source/build_map.py`](source/build_map.py) from public domain data: US Census Bureau state borders
(`cb_2023_us_state_5m`) and Natural Earth lakes, rivers and mountain ranges. The script checks its own result and stops if it strays.

| Checked against the source | Half within | 95% within | Worst |
|---|---|---|---|
| State lines, 9,728 points | 0.4 mi | 1.7 mi | 2.6 mi |
| Coast and outer border, 6,226 points | 0.7 mi | 4.5 mi | 20 mi (narrow inlets are closed on purpose) |

Distances between the station cities are within 1% of the globe's. By hand: which rivers and lakes to show, and where the
Appalachians stop in the west (Natural Earth's outline runs on to Nashville and Mississippi).

<img src="img/map-check.webp" width="900" alt="The bare map with every state, river, lake, range and station city named">

## The towers

The pool under a tower is the reach of its FM signal: the FCC's 60 dBu distance from the licensed power and antenna height, 13 km
(KXLU) to 81 km (WUNC). It is drawn round the station's city, not the mast. Heights are not to scale.

- **From the FCC's records:** WXYC and WUNC share one mast, so they share one here. WFMT's and WKCR's antennas are at the
  coordinates of downtown skyscrapers (Willis Tower and 4 Times Square, by name from general knowledge). Dave FM's is 646 m above
  the land around it: a mountain.
- **Guesses, to check before building:** which of the others are lattice, wired mast, hill or rooftop. WWOZ on a roof is the
  least sure. The Drop's height is not on file, so its hill and its 20 km are guesses too.

## Still open

- The East is still a crowd: masts cross and some faces hide other stations' towers.
- At 320 px both maps get muddled (faces pushed far from their towns). 390 px and up is fine.
- The strings (#194) are in neither map. Listeners abroad and listener counts are not drawn.
