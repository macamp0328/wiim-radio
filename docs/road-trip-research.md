# Road trip: where true roads, scenery and station reach come from (#437)

Research only, 28 Dec 2026. Nothing is built. Every source named here was opened that day; sizes were measured from the files themselves.

## The short answer

It can be true to the place, free, and small. For the whole lower 48, interstates and US highways, rivers, lakes, state lines, towns and hills pack into **about 420 kB** (gzipped), loaded only when somebody opens the road trip. All the page's scripts and styles today are about 330 kB. Each station's real reach is public too, at a few kB for all of them.

**Recommended:**

1. **Roads, rivers, lakes, towns:** [Natural Earth](https://www.naturalearthdata.com/) for the first build. One source, public domain, and its US roads sit close to the Census Bureau's (below).
2. **State lines:** the Census Bureau's [outline files](https://www2.census.gov/geo/tiger/GENZ2025/shp/).
3. **Hills:** NOAA's [ETOPO 2022](https://www.ncei.noaa.gov/products/etopo-global-relief-model), as a few bands of height.
4. **Station reach:** the FCC's [contour service](https://geo.fcc.gov/api/contours/), fetched by a tool when the lineup changes and kept in the repo. It replaces the one 60 mile circle.
5. **Later, only if closer views want it:** the Census Bureau's roads by region, loaded as you get near.
6. **Leave out at first:** land cover. It weighs more than all the roads and water together.

## How close up a small car needs

Assumed, not tested: a phone's 390 px shows 30 to 100 miles. One pixel is then 120 to 400 m. So lines simplified to **300 m** are true to about a pixel at most views, and 100 m covers the closest. Sizes are given at 100 / 300 / 1000 m.

The lines were simplified (Douglas-Peucker), put on a grid of half that size, stored as each point's step from the last, and gzipped. "N. Carolina box" is the region measured: 33.8 to 36.7 north, 75.4 to 84.6 west.

## Roads

| Source | What is in it | Lower 48, gzipped | N. Carolina box |
| --- | --- | --- | --- |
| Census [TIGER/Line 2025](https://www2.census.gov/geo/tiger/TIGER2025/), primary | interstates and other limited-access highways | 262 / 137 / 67 kB | 18 / 9 / 5 kB |
| Census TIGER/Line 2025, primary and secondary | adds US, state and county highways | 2.1 MB / 1.2 MB / 669 kB | 160 / 90 / 48 kB |
| [Natural Earth 1:10m](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/roads/), North America: interstate and federal | interstates and US highways | 256 / 127 / 56 kB | 26 / 13 / 6 kB |
| Natural Earth 1:10m, all US roads | adds state and other roads | 758 / 394 / 193 kB | 51 / 25 / 11 kB |

Downloads: the Census primary file is 37 MB; primary and secondary come a state at a time, 280 MB in all, none over 25 MB. Natural Earth's road files were taken from its authors' [repository](https://github.com/nvkelso/natural-earth-vector).

**Licence.** Census: "Copyright protection is not available for any work of the United States Government... you are free to reproduce census materials as you see fit", with a request to cite the Census Bureau ([TIGER/Line technical documentation](https://www2.census.gov/geo/pdfs/maps-data/data/tiger/tgrshp2025/TGRSHP2025_TechDoc.pdf), 1.2). Natural Earth: [public domain](https://www.naturalearthdata.com/about/terms-of-use/); any use, no permission or credit needed.

**How true.** The same documentation gives no single accuracy figure for its roads: it "varies with the source materials used" (3.3.6). Natural Earth's road page gives its North America data as 1:1,000,000 scale, from XNR Productions, and no date. Measured here: from 4,000 random points on Census interstates to the nearest Natural Earth US road, **half are within 22 m, 90% within 92 m, 99% within 1,050 m**, and 0.4% are more than 2 km off (roads newer than Natural Earth's data would show like this; not checked). That is inside a pixel for nearly every road.

## Scenery

| What | Source | Lower 48, gzipped (100 / 300 / 1000 m) |
| --- | --- | --- |
| Rivers | Natural Earth 1:10m with its North America additions | 147 / 83 / 37 kB |
| Lakes | the same | 54 / 32 / 16 kB |
| State lines | Census outlines, 1:500,000 | 117 / 52 / 19 kB |
| State lines | Census outlines, 1:5,000,000 | 71 / 36 / 14 kB |

| Towns (Natural Earth) | Names and places, gzipped |
| --- | --- |
| all 679 in the lower 48 | 8 kB |
| 414 of 50,000 people and up | 5 kB |
| 175 of 200,000 and up | 2 kB |

The Census [Gazetteer](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/) has every place (32,350, names and points) if small towns are wanted.

**Hills.** Measured from NOAA's global elevation [image service](https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer), which does not say what it is put together from; a build should take ETOPO 2022 itself, whose [user guide](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/docs/1.2%20ETOPO%202022%20User%20Guide.pdf) says it is free for private, academic and commercial use. Its vertical accuracy was still being worked out when that guide was written.

| Spacing of the heights | Seven bands of height | Steps of 100 m |
| --- | --- | --- |
| about 2 to 3 km | 113 kB | 313 kB |
| about 4 to 5 km | 40 kB | 103 kB |
| about 9 to 11 km | 13 kB | 32 kB |

Wide spacing rounds off peaks and narrow valleys.

**Land cover** (forest, farm, desert, city): the [National Land Cover Database](https://www.mrlc.gov/data), made from 30 m satellite pictures; USGS data are [public domain](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits). The 2021 map of the lower 48 drawn at about 2.5 km a pixel is a **527 kB** picture. Its colours are its own and would need redrawing for [the colour rule](design/tokens.md).

## Each station's reach

**Yes, a public source has it.** The FCC's [contour service](https://geo.fcc.gov/api/contours/) returns, for a call sign, the outline of where the station's licensed signal is strong enough to count as its service area (the field strength it is protected to: 60, 57 or 54 dBu by class), as 360 points. It is a prediction from power, height and terrain, not a measurement of what a car radio hears.

All 18 lineup stations came back, and 48 of 49 others on the local list (WAMU did not come back by call sign). Distance from the mast, in miles:

| Station | Average | Nearest to farthest |
| --- | --- | --- |
| KUTX | 24 | 23 to 26 |
| WFMU | 15 | 11 to 17 |
| KEXP | 21 | 12 to 25 |
| WWOZ | 30 | 19 to 35 |
| WFMT | 43 | 43 |
| WXYC | 12 | 6 to 16 |
| The Current (KCMP) | 42 | 40 to 43 |
| WKCR | 24 | 22 to 24 |
| WUNC | 49 | 42 to 52 |
| KXLU | 10 | 8 to 12 |
| WYEP | 28 | 23 to 34 |
| WNCU | 22 | 14 to 32 |
| Dave FM (translator K283BP) | 21 | 15 to 26 |
| WMSE | 11 | 8 to 13 |
| WXPN | 34 | 32 to 36 |
| KALX | 11 | 5 to 17 |
| WNXP | 27 | 24 to 29 |
| The Drop (translator K284CI) | 7 | 1 to 19 |

So one 60 mile circle is too big for every one of them, six times too big for KXLU. All 66 outlines together, simplified to 1 km, are about **4 kB** gzipped. Translators and boosters that carry a station elsewhere were not looked for, beyond the two that are a station's own signal.

The service is free for programs, "subject to your acceptance of the API usage terms". Those terms are on `www.fcc.gov`, which refused the request for its `robots.txt`, so they were **not read**. Read them in a browser before building on this.

## What it would cost

- **Money:** none. Every source is free, and the packed files are plain files the site already knows how to serve. No server, no key.
- **Work:** first the drawing round that #437 asks for. Then a tool (Python's standard library was enough for everything measured here) that turns the downloads into packed files, and the screen itself: drawing the map, the car, the pools.
- **On a phone:** about 420 kB at 300 m (roads 127, rivers 83, lakes 32, state lines 52, towns 8, hills 113), about 0.7 s at 5 Mbit/s. Census roads for a region near you add about 90 kB. **Not measured:** how fast a phone draws it while dragging.

## Not looked at, or not read

- How the car follows a road (free drag or held to it). Whether these lines join up well enough to drive along was not tested.
- Alaska, Hawaii and Puerto Rico: every size here is the lower 48.
- Turned away, so not read: USGS ScienceBase (its `robots.txt` turns Claude away), USGS's elevation servers, `www.fcc.gov` and `www.bts.gov` (they refuse even `robots.txt`), and NOAA's ERDDAP data queries (disallowed to robots).
- The federal highway network files at the Bureau of Transportation Statistics, for the reason above.
