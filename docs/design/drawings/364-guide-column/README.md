# The Guide column on a wide window (#364)

> **Where it stands:** drawn on 24 Dec 2026, **not picked**. None of this is built.
>
> Issue [#364](https://github.com/macamp0328/wiim-radio/issues/364). Miles: "Its a lot of screenrealestate,
> but pretty boring looking. it looks like an afterthought. Lets get it closer to the real guide component,
> and make other improvments on the way."

Each option is drawn in the real desktop page, in the column that is there now. The show names are real ones
recorded from the stations; the longer words about a show are sample words, and the sleeve is made up. To draw every case, WWOZ is
shown tuning, The Current is playing, and KEXP was given nothing next. WFMT and 104.5 Dave FM have no
schedule.

[`page.html`](page.html) switches between the three with a small panel at the bottom right. Open it from a
checkout in a window at least 900 px wide. It plays nothing.

<img src="img/options.webp" width="900" alt="The three options side by side: each in the whole desktop page, as a column at full size, and on a phone on its side">

## In all three

- Station names are the full Guide's small coloured keys. Press one to tune; the lamp is red while it plays
  and amber while tuning.
- A station with no schedule shows the song on air, which is real, in place of its own name repeated.
- A station with nothing next leaves no blank line.
- "Full guide" stays. On a phone on its side two stations show, and only the keys and "Full guide" can be
  pressed there.

## A. Keys and times (my pick)

The show on now as a block in the station's colour, with when it ends, who is on, and a bar for how much has
gone. What is next is under it. Press the block and the full Guide's words about it open below.

- **Pressed:** a key tunes, a block opens or closes, "Full guide".
- **Gains:** looks like the Guide, reads like a list, and every word is whole without learning a timeline.
- **Costs:** about 10 of the 17 show at 1440 by 900; the rest are a scroll away
  ([scrolled](img/a-scrolled.webp)).
- **Section 7 of the decisions:** keeps "the timeline is not squeezed into the column". Only "a line each"
  changes.

## B. The next three hours

The full Guide's own parts, cut to three hours that fit: hours, the red now line, show blocks, and the box
at the foot with its Play key. No sideways scroll.

- **Pressed:** a key tunes, a show fills the box, Play, "Full guide".
- **Gains:** the closest to the real Guide, and you see at a glance what changes soon.
- **Costs:** short shows are narrow and their names get cut; less room for 340 px windows; the box takes a
  fifth of the column.
- **Section 7:** **overturns** "the timeline is not squeezed into the column".

## C. One line each (the most reduced)

A key, the show's name, and a bar. Times, the next show and the words are behind a press.

- **Pressed:** a key tunes, a name opens its row, "Full guide".
- **Gains:** the most stations at once (about 16 at 1440 by 900), and very calm.
- **Costs:** no times until you press, so it says less than today's list about what is next.
- **Section 7:** keeps the timeline out of the column.

## Every picture

| | 1440 by 900 | 1180 by 820 |
| --- | --- | --- |
| A | [picture](img/a-1440.webp) | [picture](img/a-1180.webp) |
| B | [picture](img/b-1440.webp) | [picture](img/b-1180.webp) |
| C | [picture](img/c-1440.webp) | [picture](img/c-1180.webp) |

A small phone on its side, 568 by 320, all three: [picture](img/small-on-its-side.webp).
