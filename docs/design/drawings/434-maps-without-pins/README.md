# The maps, drawn again (#434)

> **Where it stands:** built 25 Dec 2026, in `web/src/features/map/` and `web/src/features/screensaver/`. Miles picked **A**
> for the screensaver, atlas pins and **no strings** for the signal map, a glowing dot on both, and then "a few atlas map pins
> to the east coast ... use sparinly": WFMU, WXPN and WNCU stand on pins at sea. What was settled is in
> [`decisions.md`](../../decisions.md), sections 9 and 10. `source/to_app.py` makes the app's `country.ts`.
>
> Issue [#434](https://github.com/macamp0328/wiim-radio/issues/434). Earlier rounds: [`round-1/`](round-1),
> [`round-2/`](round-2/README.md), [`round-3/`](round-3/README.md) (how the map was made and checked, and what is known and
> guessed about each tower). Driving the map is its own epic, [#437](https://github.com/macamp0328/wiim-radio/issues/437).

<img src="img/built-phone.webp" width="700" alt="As built, on a phone: the signal map and the screensaver">
<img src="img/built-wide.webp" width="700" alt="As built, in a wide window">

His words on round three: "Fix the East first"; "perhaps we can drop the radio icon and "you". Lets just make ti a cool glowing
dot that is easy to see?"; "the towers are also a bit too tall".

[`page.html`](page.html) is the thing to touch. [`source/`](source) drew it; [`source/towers.ts`](source/towers.ts) places the
towers and `node check.ts` there counts the tangles.

<img src="img/phone.webp" width="427" alt="Options A and B on a phone, The Current playing to Atlanta">

- **A. Room to stand.** Every station keeps its own tower; only WXYC and WUNC share one, as they really do.
- **B. Neighbours share.** WKCR and WFMU share a tower in New York, and WNCU joins WXYC and WUNC. Tidier, but that sharing is
  made up.

<img src="img/a-new-york.webp" width="700" alt="A, heard from New York">
<img src="img/b-new-york.webp" width="700" alt="B, heard from New York">

Added up over eight listener cities, on a 427 px phone and on a wide screen:

| | Crossed masts | Faces in front of another tower | Average height |
|---|---|---|---|
| Round three | 9 and 1 | 38 and 41 | 53 px and 121 px |
| A | 0 and 0 | 11 and 7 | 40 px and 79 px |
| B | 0 and 0 | 1 and 3 | 36 px and 80 px |

What changed: the country moved left to leave a strip of sea, faces are about a tenth smaller, masts lean at most 23 degrees on
these two screens, and only the crowded towers rise. The dot is amber at rest (white was lost on the pale land) and takes the
station's colour while it plays.

Left open by this round and settled in the building: 320 px phones, listeners abroad and listener counts.
