# Road trip: ride across the country (#437)

> **It is a bike you ride, not a car you drive** (Miles, 31 Dec 2026): "Lets change the driving car to a riding bike. kill cars. everything
> else stays the same, just don't make it driving a car. Make it riding a bike", and "Ride, not drive". The page has a bike. What is
> drawn below still has the car, because it is the record of what he picked from.

> **Where it stands:** **A, dive and rise, with the finger leading the car, is picked** (Miles, 30 Dec 2026, after driving the rough
> version), and he gave the go to build it on 31 Dec 2026: "yes, build away. I told you what I liked". It is in `web/src/features/road/`, at
> `#/road`. The other ways stay as drawings that were not picked. The way in is **B, a key on the signal map** (Miles, 31 Dec 2026; just below).
> He rode it on 1 Jan 2027 ("Bike rides pretty good"), and since then the bike starts at the station that plays or at home, never under
> the finger, as it does in the drawings below. His words are in
> [`decisions.md`](../../decisions.md), section 23. Issue [#437](https://github.com/macamp0328/wiim-radio/issues/437), and where the map data comes from is in
> [`docs/road-trip-research.md`](../../../road-trip-research.md).

**To drive it:** open [`page.html`](page.html). The dark bar at the top belongs to the drawing: it switches between the ways of
driving, and between two ways of using your finger. It opens at Chapel Hill, with the whole lower 48 there. New York is north-east.

**It is silent, and driving never changes what is on.** Only the labelled key at the foot does. Roads, rivers, lakes, coast, state
lines and towns are where they really are. The faces are the page's own.

## The way in

**B is picked** (Miles, 31 Dec 2026): a "Road trip" key beside Screensaver on the signal map, with the rider on it. It is built. Where the
map is narrower than on his phone (a window under about 405 px, a phone on its side) it stands under Screensaver, because beside it it would
lie on WUNC and its line. The three that were drawn, on the real page at 427 px:

<img src="img/way-in-a-427.webp" width="260" alt="The signal map with a small rider on a bike standing on it below the Gulf coast, with no word on it."> <img src="img/way-in-b-427.webp" width="260" alt="The signal map with two keys at its foot: Screensaver and Road trip."> <img src="img/way-in-c-427.webp" width="260" alt="More, with a row Road trip, Ride from station to station, under Signal map.">

- **A. A bike stands on the signal map.** It has no word on it. Tap it and you are on it. Some people will find it and some will miss it.
- **B. A key beside Screensaver on the map.** Everybody who opens the map sees what it is. On a small phone the map has little room for it.
- **C. A row in More, under Signal map.** The plainest, and the farthest from the map it belongs to. More grows by a row.

**What was proposed was A**, and Miles chose the one everybody sees. The case for A: the map is already the country, and a rider on it looks like what it does (`inspiration.md`, lessons 1 and 3: it looks
like what it does, and a part of it shows). It leaves the map as it is, and On Air wants people to explore. It would have said "Road trip" to a
screen reader and on a mouse held over it.

## The same in every way

- **You see who is near.** Each station's signal is a pool of its colour, as wide as it really reaches. Its face comes up out of
  the ground as you near it and grows, and sings once you are inside. The key names who a tap would tune.
- **Where stations crowd:** the nearest is on the big key and the next two on small ones beside it. WXYC sits inside WUNC on one
  mast: WXYC, the smaller, has the big key until you leave its pool, then WUNC takes over. In New York, WFMU and WKCR swap as you
  move the 8 miles between them.
- **Where there is nobody:** up to three faces look in from the edge of the screen, each with its miles. Aim at one.
- **The sea:** the car goes about 25 miles out, then slides along the coast. A touch on Canada or the ocean brings you to the
  nearest land.

## The ways of driving

### A. Dive and rise

<img src="img/dive-1-open-427.webp" width="210" alt="The whole country with every station's face at its city and a small car at Chapel Hill."> <img src="img/dive-2-down-427.webp" width="210" alt="Close up at Chapel Hill: WXYC, WUNC and WNCU stand in their pools, WYEP and WXPN look in from the top edge."> <img src="img/dive-3-philadelphia-427.webp" width="210" alt="Philadelphia: WXPN's bell stands over its green pool and the key says Tune WXPN 88.5."> <img src="img/dive-4-new-york-427.webp" width="210" alt="New York: WKCR on the big key and WFMU on the small one."> <img src="img/dive-5-empty-west-427.webp" width="210" alt="The empty plains: The Drop, WNXP and KUTX look in from the edges with their miles.">

Touch the country and you dive in there. Lean your finger and the car drives that way, faster the further you lean. Let go, and a
moment later you ease back out to the whole country, the car where you left it.

- **First touch:** anywhere on the country answers at once with roads and a face or two. The second touch is easy to guess.
- **You gain:** no back button, no small map, and the empty West is one hop. You always know where you are. Chapel Hill to
  Philadelphia took about 4 seconds at full lean, and New York 1 more.
- **It costs:** nothing on the first screen says it is about roads until you touch it. If you lift your finger too long you are
  back out, and must dive again. On the whole country a fingertip (44 pixels) covers about 300 miles.

### B. Stay close

<img src="img/close-427.webp" width="210" alt="The same close view at Chapel Hill, with a small map of the country in the corner.">

You stay down among the roads and pull the land under the car, as on any map app; a flick carries on. A small map in the corner
hops you elsewhere.

- **First touch:** the land comes with your finger at once.
- **You gain:** it is the most exact, and every phone user knows it already. New York is 3 or 4 pulls away.
- **It costs:** it feels the most like every other map. The car goes the opposite way to your finger. You lose sight of the
  country, so it needs the small map: one more thing on the screen, and fiddly.

### C. The lens (the most reduced)

<img src="img/lens-427.webp" width="210" alt="The whole country with a round magnifying glass over Philadelphia, showing its roads, the car and WXPN.">

The country stays still. Your finger is the car, with a round glass above it showing the true roads there.

- **First touch:** a magnifying glass explains itself.
- **You gain:** one picture, nothing to get lost in, and the quickest look round the whole country.
- **It costs:** it is not driving. One pixel of finger is about 7 miles, so roads rush past and a small station is easily missed.

### D. Held to the road

<img src="img/road-427.webp" width="210" alt="The car on Interstate 85, heading for Richmond.">

Lean your finger and the car takes whichever real road best goes that way. It can be done: the roads join up (numbers below).

- **First touch:** the car turns and follows a bend you did not steer, and you see that it knows the roads.
- **You gain:** it is the most like a road trip. You come into Richmond on Interstate 85, because that is how one does.
- **It costs:** you steer less, and it chooses for you. At the edge of a bay it turns round and finds a way about it, which can
  look as if it disobeys. It needs the small map too, and is the most to build.

### E. One highway as a radio dial (a picture only)

<img src="img/dial-427.webp" width="300" alt="The road from Chapel Hill to New York pulled straight as a dial, the needle in WXPN's green band at mile 389; the whole road under it is mostly empty.">

The road from Chapel Hill to New York pulled straight, with stations at their true mile. It looks like a radio and works with one
thumb. But the whole line, drawn under it, shows the trouble: about 370 of the 495 miles have nobody on them, and it leaves out
the country.

## My pick

**A, dive and rise, with the finger leading the car.** It is the only one that answers both the crowded East and the empty West
with nothing added to the screen, and it does not feel like a map app. If you like the pull of real roads in D, the two go
together: dive in, and be held to the road while you are down.

**You picked the same** on 30 Dec 2026: "for driving, just did the demo. I like "drive" and finger leads the car". No key is called Drive, so it is read as Dive, the
first one. Still to hear from you: whether it was smooth, and whether it comes back up too soon. Every such number is at the top
of [`source/app.js`](source/app.js), under `FEEL`.

## What was measured

**Do the roads join?** As they come, no: Natural Earth cuts them at state lines and does not quite join them again. The largest
joined piece holds 8% of the length. Closing every loose end that lies within 300 m of another road fixes it:

| | Miles | In one joined piece | Pieces |
| --- | --- | --- | --- |
| Interstates alone | 45,900 | 99.7% | 6 |
| With US highways | 178,700 | 99.9% | 13 |
| With the larger state roads (all that is drawn) | 208,100 | 99.9% | 30 |

1,867 ends were closed: half were 7 m apart or less, 90% within 110 m, the longest 295 m. Shortest ways over the result, by
interstate where there is one: **Chapel Hill to New York 494 miles, to Los Angeles 2,519.** I know those drives as about 490 to 500
and about 2,550, from memory and not looked up. Interstate 40 comes to 2,552 miles in this data; its signed length is about
2,556, also from memory. Leaning straight at the next station, the car got there on 15 trips of 15, Chapel Hill to Los Angeles
among them, and never took more than 2 ms to choose a road.

**Are the lines true?** Of every point checked, half lie within 48 to 68 m of the line drawn, and the worst is 381 m off. A pixel
close up is 470 m. That is against the sources; how true those are is in the research.

**How large?** The land is 366 kB gzipped (roads 252, rivers and lakes 69, coast and state lines 45). The whole page is 1.1 MB, 440 kB
gzipped. Hills are left out.

**How smooth?** Headless Chrome on a Mac at 427 px and full sharpness, the processor slowed 4 times, over the roads round
Philadelphia and New York:

| | Driving | Diving and rising |
| --- | --- | --- |
| With the graphics chip, as phones draw | 60 frames a second, slowest 17 ms | 60, slowest 17 ms |
| In software only | 22, slowest 50 ms | 39, slowest 100 ms |

The chip there is a Mac's, and it was not slowed, so **only a real phone settles this**. If yours is not smooth: first leave out the
small roads while the land moves (`light` in `FEEL` does it for the dive), then slide a ready picture and draw again at rest.

## Good to know

- **Why it must go close.** On the whole country 125 miles is about 18 pixels, so a small station's reach is one or two. Up there the
  pools are drawn no smaller than a dot; close up they are true to scale.
- **Reach is the page's own** (`web/src/features/screensaver/air.ts`). It disagrees with the research on some: WXPN 26 miles against
  34, WFMT 34 against 43. Neither was changed. The Drop has no figure there, so it has the research's 7 miles.
- **Pools are round and stand on the city, not the mast.** Real ones are lopsided, and masts are often out of town.
- **"Reduce motion":** no coasting, no easing in or out, no hop.
- **Not done:** frames a second on a real phone, screen readers beyond names and arrow keys, wide windows, Alaska and Hawaii.

At 390 px: [A, open](img/dive-1-open-390.webp), [down](img/dive-2-down-390.webp), [Philadelphia](img/dive-3-philadelphia-390.webp),
[New York](img/dive-4-new-york-390.webp), [the empty West](img/dive-5-empty-west-390.webp); [B](img/close-390.webp);
[C](img/lens-390.webp); [D](img/road-390.webp); [E](img/dial-390.webp).

## Making it again

From the top of the repository, after `npm ci` in `web/`. The map downloads (about 170 MB unpacked, listed in the research) are not kept
here; without them `build.mjs` takes the roads out of the page that is there.

```sh
python3 -I docs/design/drawings/437-road-trip/source/pack.py <downloads> <packed.json>   # packs, and checks its own error
python3 -I docs/design/drawings/437-road-trip/source/joins.py <downloads>                # do the roads join
node docs/design/drawings/437-road-trip/source/build.mjs [packed.json]                   # makes page.html
node docs/design/drawings/437-road-trip/source/check.mjs [folder]                        # drives every way by touch; takes the pictures
node docs/design/drawings/437-road-trip/source/roads-try.mjs                             # 15 trips held to the road
node docs/design/drawings/437-road-trip/source/pace.mjs                                  # frames a second
python3 -I docs/design/drawings/437-road-trip/source/to_app.py <packed.json>             # the same land for the page: web/src/features/road/land.txt
cd web && node ../docs/design/drawings/437-road-trip/source/ways.mjs                     # the three ways in, on the real page
cd web && node ../docs/design/drawings/437-road-trip/source/one-file.mjs <out.html>      # the real screen in one silent file with sample songs, to try on a phone
```

`smooth.html`, `smooth.mjs` and `try-smooth.mjs` made the first page you were sent, the one that only says "Smooth" or "Not smooth".
Map data: Natural Earth and the US Census Bureau, public domain.
