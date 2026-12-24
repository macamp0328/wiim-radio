# The Guide column on a wide window (#364)

> **Where it stands:** drawn again without keys on 24 Dec 2026. Miles picked **A, named blocks**, and it
> was built. Seen live it "just looks like the station switch again", so the same day he asked for the
> three hour range, and **B, three hours** is what is built now (`docs/design/decisions.md`, section 7).
>
> Issue [#364](https://github.com/macamp0328/wiim-radio/issues/364). Miles: "Its a lot of screenrealestate,
> but pretty boring looking. it looks like an afterthought. Lets get it closer to the real guide component,
> and make other improvments on the way."

A first round drew **A. Keys and times**, **B. The next three hours** and **C. One line each**, each with a
station key in every row. Miles, on seeing them: "keys arent' needed, because the station buttons are
visible". Those pictures are left out. In the round below nothing in the column tunes and nothing looks
like a key.

Each option is drawn in the real desktop page, in the column that is there now. The show names are real ones
recorded from the stations; the longer words about a show are sample words, and the sleeve is made up. To
draw every case, WWOZ is shown tuning, The Current is playing, and KEXP was given nothing next. WFMT and
104.5 Dave FM have no schedule.

[`page.html`](page.html) switches between the three with a small panel at the bottom right. Open it from a
checkout in a window at least 900 px wide. It plays nothing.

<img src="img/options.webp" width="900" alt="The three options side by side: each in the whole desktop page, as a column, with one show pressed, and on a phone on its side">

A small phone on its side, 568 by 320: [picture](img/small-on-its-side.webp).

## In all three

- The station's name is plain lettering. The one heard says **ON AIR** under its name and wears its colour's
  ring; the one tuning says **TUNING** with a dashed edge.
- All 17 stations show at 1440 by 900 without scrolling (about 16 at 1180 by 820).
- A show can be pressed to read about it. "Full guide" stays: it opens the timeline and tunes nothing.
- A station with no schedule shows the song on air. A station with nothing next leaves no gap.
- On a phone on its side two stations show.

## A. Named blocks (picked first)

One block in the station's colour for each: the name, the show on now, when it ends and what is next.

- **Gains:** the most said for the room, in the Guide's colours.
- **Costs:** a full column of colour beside the coloured keys, the busiest of the three next to the deck
  after B. Long show names end in three dots.
- **Section 7 of the decisions:** keeps "the timeline is not squeezed into the column".

## B. Three hours (built)

The full Guide's timeline, cut to three hours that fit, with the names as lettering. Press a show and its
words lie over the foot of the column until you press it again.

- **Gains:** the closest to the real Guide; you see what changes soon.
- **Costs:** short shows get cut names, more so at 340 px.
- **Section 7:** **overturns** it.

## C. One line each (the most reduced)

The name, the show, and a bar for how much has gone. A thin edge of the station's colour.

- **Gains:** the calmest; the keys beside it keep the colour.
- **Costs:** no times and nothing about what is next until you press.
- **Section 7:** keeps the timeline out of the column, but **changes** it: section 7 has each station
  with who is on now and what is next, and here what is next shows only after a press.
