# The screensaver's faces and hats on the map (#365)

> **Where it stands:** Miles picked **B, face and letters**, with the face on air singing (24 Dec 2026),
> and it is built. The room each station has on the map is the old chips', not the drawing's wider one.
>
> Issue [#365](https://github.com/macamp0328/wiim-radio/issues/365). Miles: "I want the screensaver faces
> and hats used on the map screen too".

The real map and the real faces and hats, with all 17 stations, sample songs, and made-up listener counts,
hats and two stations that cannot play. [`page.html`](page.html) is the thing to touch: it switches between
the options and between a playing face that sings and one that stays still, and it plays nothing. Its
station logos may show as letters.

All 17 stations have a face of their own (#302). New York has only two stations near it now (WKCR, and WFMU
in Jersey City). The crowded spot today is North Carolina: WXYC, WUNC and WNCU.

<img src="img/options-427.webp" width="900" alt="The three options side by side at 427 px: faces alone, faces with letters, and plain shapes that get a face when playing, each with its six states">

*427 px wide, about his phone*

<img src="img/options-390.webp" width="900" alt="The same three options at 390 px">

*390 px wide*

## Size

<img src="img/sizes.webp" width="900" alt="All 17 faces at 28, 32, 36 and 46 pixels">

At 28 px, a chip today, the outlines still differ, but eyes and mouths are specks and a hat is tiny. The
options draw 36 px (32 where letters go under it, 31 for the plain shapes) and 46 px on air. Every tap box
stays 40 px.

## The states

- **Playing:** bigger, in a white disc ringed in the station's colour.
- **Tuning:** bigger, in a dashed ink ring that turns. The screensaver uses the same solid ring for both;
  the map needs them apart.
- **Cannot play:** grey and faded.
- **Hat and listener count:** as today, on the face.

## A. Just the face (my pick)

No letters. The shape and the colour say which station, as on the screensaver.

- **Gains:** the biggest faces and the calmest map. It is the screensaver he asked for.
- **Costs:** someone new cannot tell which face is which without tapping it, and a tap tunes. The keys stay
  the labelled way to tune.

## B. Face and letters

The letters in a small tag under each face.

- **Gains:** you can choose a station by reading, as today.
- **Costs:** smaller faces, 17 tags to read, and faces pushed further from their cities. At 390 px a tag can
  hide under the playing face. Beside the face instead of under it would need twice the width, so it is not
  drawn.

## C. Shapes wake up (the most reduced)

At rest each station is only its head's shape in its colour. The one tuning or playing grows and gets its
face.

- **Gains:** the quietest map, and a tap has something to show.
- **Costs:** it is not really the screensaver's faces until you play one, and a plain box or hexagon says
  less than the same with a face.

## The playing face: still or singing

**Sings (my pick):** it breathes, dances and moves its mouth as on the screensaver. It is the one live thing
on the map. **Stays still:** open eyes, closed mouth, ring only. Under "reduce motion" both are still
(checked in Chrome: no animation runs on any face).
