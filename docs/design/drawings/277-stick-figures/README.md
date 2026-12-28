# Little stick figures that live on the deck (#277)

> **Replaced on 28 Dec 2026:** Miles found them "way too much" and wants them "special and rare". There is one at a time
> now, minutes apart, and no gang. Do not build from this page: what holds is in
> [`decisions.md`](../../decisions.md), section 19. The rest is kept as the record of what was drawn and built before.

> **Where it stands:** Miles picked **the mix of B and C, with loiterers** (25 Dec 2026), and a calm version of it was
> built first. He then asked for them to become characters: one with a mind of their own, a map with layers, more
> actions, the screensaver too, and a gang "mix between the little aliens from toy story and minions", "silly little things
> that bring joy, and make folks wonder if they are doing anything or have a mind of their own", drawn in
> [`npc.html`](npc.html). **The gang was built on the deck**, at home and, since 26 Dec 2026, on the public
> site too. The screensaver and the TV wait for a later round.
>
> Issue [#277](https://github.com/macamp0328/wiim-radio/issues/277). To touch a page, open it from a checkout in a
> browser: GitHub shows only its code. Both are the real page on sample songs and play nothing. [`page.html`](page.html)
> is the mix he picked (its switch also shows A, B and C by themselves).

## What was built, until 28 Dec 2026

<img src="img/16-gang-phone.webp" width="260" alt="The built page on a phone: the gang on the station keys, the strip and by Last 10."> <img src="img/17-gang-desktop.webp" width="520" alt="The built page on a desktop.">

The gang as drawn below, seven of them, with these differences: the screensaver and the TV have none yet; the tap box of
the one with headphones is 22 by 28 px and not 44, and works only while they stand on a station key or the strip; the
one on the strip also waves when the song changes; unasked things come every 30 to 120 seconds (his answer, 26 Dec 2026); no move crosses Stop. **Little
figures** in More turns them off. The first, calmer build is in `img/10-built-phone.webp` and `img/11-built-desktop.webp`.

## The gang (`npc.html`)

The switch at the top is only the sketch's: **Saver** and **TV** show the screensaver, **Map** draws the ledges, and
**Next** makes them do the next thing so that nobody has to wait for it.

<img src="img/10-the-creatures.webp" width="700" alt="Fourteen poses of a big-headed stick creature, one of them with headphones.">

They are our own: the stick figure he picked, with a bigger head, bigger eyes and a sprig of hair that differs from one
to the next. Nothing is copied from either film: no colour of their own, no goggles, no words, no sound.

**One of them wears headphones** (the NPC). They choose what to do, remember where they have been, tire and stretch, and
follow the music: press a key and they go to it. They took over idea B's job, so now and then they jump on a station and
point at it. A tap on them makes them jump and wave, and never tunes.

**Things they do:** walk, climb (jump for an edge, hang, pull up), drop, step behind the keys and peek over, dance,
cartwheel, drum on an edge, stretch, run on the screensaver's ticker to stay where they are, nap after Stop, and now and
then fall on their bottoms when they land.

**Things the gang does together**, which is where the wondering comes from:

<img src="img/11-ooooh.webp" width="260" alt="The deck with the creatures looking about."> <img src="img/12-the-tower.webp" width="260" alt="Three creatures standing on each other's heads on the now-playing strip."> <img src="img/13-it-did-not-last.webp" width="260" alt="The tower has fallen: two sit on their bottoms.">

*A new station: every head turns at once / a tower / it did not last*

- **Ooooh:** when the station changes, all of them turn to it in the same instant, wide-eyed, then hop together.
- **The stare:** for no reason, all stop and look straight out at you. One of them breaks and waves.
- **The count-in:** the one with headphones raises an arm and they move exactly on the beat, except one.
- **The tower:** three stack up, sway and fall.

The last three come unasked, about every half minute in the sketch, and every 30 to 120 seconds as built.

## The map

Real `z-index` layers, not one sheet laid over the page:

| Layer | Where | z |
| --- | --- | --- |
| Behind | a lane behind each row of keys: only heads show in the gaps | 1, under the keys (2) |
| Ledges | the tops of the station keys, scrolling with them | 3 |
| Front | the tray's rim, the strip, Last 10, Save, Share, Guide, and every jump between | over the deck |

CSS 3D (`translateZ` with perspective) was not used: the keys scroll inside a box, and a scrolling box flattens 3D. A
smaller size and the hiding give the depth.

## On the screensaver and the TV

<img src="img/14-screensaver.webp" width="260" alt="The screensaver: creatures on the stations' faces and one on the station's name."> <img src="img/15-tv.webp" width="620" alt="The screensaver on a TV, with creatures on the map and on the ticker.">

The station faces are stepping stones across the country, and two lanes run **behind** the country, so they show only
beyond its coast. They also stand on the station's name plate, the song's first line and the ticker. They sit inside the
part that drifts against burn-in. A touch still leaves the screensaver: there they take no taps.

The TV draws the same screensaver, so **a cast would show them**, larger, with nobody able to touch them. That is where
they would be watched longest. It is not tried on a real TV, and a small TV stick may not keep them smooth.

## What holds, and what it costs

- Stop is never under them. Playing about never changes the music. After Stop everyone drops what they are doing, lies or
  sits down, and nothing moves. A tap on the one with headphones still gets a hop and a wave, and they lie down again. Under reduce motion they sit and stand, and nothing animates.
- Only transform, translate, scale and opacity are animated.
- The one with headphones holds a 44 px square on the deck: a tap aimed just there is lost to the key under it.
- They are small (about 40 px) and seven of them make a busy deck. Each number is one line.
- **For the build:** the two layers inside the tray belong to the keys feature, and the screensaver's to its own, so it is
  more than one feature folder's work.

## The mix: B, C and the loiterers

<img src="img/08-the-mix.webp" width="260" alt="Figures walking along the tops of the station keys and the strip, one asking on WKCR, three of the crew."> <img src="img/09-the-mix-after-stop.webp" width="260" alt="After Stop: the loiterers sit still.">

*Something playing / after Stop, everyone holds still*

- **The asker** of B on one station key: only a press on the key itself tunes.
- **The crew** of C: one sitting on the strip, two jumping on Last 10. A tap on them opens Last 10.
- **The loiterers**, four of them, a size smaller: they walk the top edges of the keys as ledges, jump the gaps between keys, jump down and up a row and onto the strip, and stop to stand, wave or sit. They have **no tap area at all**: a finger goes straight through to the key.
- **Stop** is never covered: no ledge is near it.
- **Nothing moves at rest:** with nothing playing they sit or stand still.
- **Costs:** eight figures make a busy deck. A walker covers a few words of a key for a moment. A new height for the strip, or a scroll, starts them over. The crew still crowd the foot of the strip, and after Stop they stand on its "Last:" line. The numbers (four loiterers, how fast, how big) are each one line to change.

The rest of this page is the round he chose from.

Who they are in all three: plain stick figures in ink, with a cream head and two dots for eyes, about as tall as a station key's logo and name together. A cream edge round the lines keeps them readable on any station's colour. They have no colour of their own, because only the stations have colour. No names, no words, no sound of their own.

<img src="img/00-the-figure.webp" width="427" alt="The figure standing, crouching, jumping, pointing, waving and sitting.">

*Standing, crouching, jumping, asking, waving, sitting*

How they sit in the deck's depth, in all three: they stand on the top edge of a key and cast a shadow on it, the shadow shrinking as they jump. When their weight lands, the real key gives under it. They arrive and leave from **behind** the key.

The hard question is the issue's own: if helping a figure press a station key tunes it, playing about changes the music. Each idea answers it differently.

## A. Featherweight

One figure, too light to press a station key. Now and then they climb up from behind one and jump on it. The key gives a hair and comes back. **Tap the figure** and your finger is the weight they lack: the key goes all the way down, they cheer, **and nothing tunes**. From under the key slides a paper slip with the song that station played before this one. Tap the slip for its Last 10. The key comes up and they duck behind it.

A tap on the key itself is an ordinary press: it tunes, as ever, and they ride the key down.

<img src="img/01-a-jumping.webp" width="260" alt="A figure jumping on the top edge of WKCR's key."> <img src="img/02-a-helped-the-key-goes-down.webp" width="260" alt="Helped: WKCR's key is all the way down."> <img src="img/03-a-the-slip.webp" width="260" alt="A paper slip under WKCR's key reads: Before this, Cartwheel, Bright Machine.">

*Jumping / helped: the key goes down, The Current plays on / the slip*

- **How often:** rare enough to be a find. My proposal: in about one visit in four, once, after a couple of minutes with no touch. They give up after 20 seconds and climb down. (The sketch shows them at once, and again when you ask.)
- **Where:** on a key that is whole on screen, is not the one playing, and shows a song.
- **First touch:** passes. A small person jumping on a key asks for a finger. One tap shows the rule: your finger helps. It leaves by itself.
- **Gains:** your idea as you told it, and it never changes the music. What helping uncovers is a song on a station you were not listening to.
- **Costs:** a press that looks like a tune and is not one may puzzle somebody who wanted that station (the key itself is still right there). While they are there, a square about 48 px around them is theirs, over the foot of the key above, so a tap aimed just there is lost. The slip covers the top of the key below until it goes. The slip needs a history: a station that has none would show none.

## B. The asker (the most reduced)

One figure who wants you to hear something. They jump on a station you have not tried, then crouch and point down at it. They do nothing else. **Tapping them only makes them point again.** If you press the key, it tunes (that is your press on a labelled key, your choice), they ride it down, cheer and go.

<img src="img/04-b-asking.webp" width="260" alt="A figure crouching and pointing down at WKCR's key."> <img src="img/05-b-pressed-and-tuning.webp" width="260" alt="The WKCR key pressed, the strip tuning, the figure riding the key.">

*Asking / the key pressed, so it tunes*

- **How often:** once a day at most, and only for a station this device has never played. When every station has been tried they stay away.
- **First touch:** passes, more weakly. The pointing has to be read. A second touch, on the key, is what "helps".
- **Gains:** the least to build and to get wrong. It points straight at the radio: its whole job is "try this one". No new thing to tap, no slip.
- **Costs:** helping them **does** change what is playing, through the key. They cannot be helped without tuning, so a curious person has to give up their station to see the end. It can read as an advertisement for a station. They also hold a square around them, as in A.

## C. The crew

Three small ones who live on the deck's edges and never go near a station. One sits on the top of the now-playing strip with their legs over it and nods while the radio plays. Two jump on the **Last 10** key, out of turn, never quite getting it down. **Tap one of them** (or the key) and it goes down under all of you: Last 10 opens, which changes nothing you hear.

<img src="img/06-c-the-crew.webp" width="260" alt="Two figures jumping on the Last 10 key and one sitting on the strip."> <img src="img/07-c-helped.webp" width="260" alt="The Last 10 key pushed down with both figures on it.">

*At home / helped: the Last 10 key goes down, then the list opens*

- **How often:** there whenever something plays, sitting still; a jumping bout now and then.
- **First touch:** passes. The key they jump on is labelled, so you know what you are about to get.
- **Gains:** company that is always there, with no trade-off about tuning at all. The sitter gives the deck a bit of life.
- **Costs:** nothing to discover after the first day. The deck has no spare room here: they stand on the words at the foot of the strip and over the peeking row, and three moving things are busier than one.

## The issue's other questions

- **Stop** is never covered in any idea: the figures live on station keys, the strip's top edge or Last 10, and only their own small square takes a touch.
- **Moving at rest:** they move only while something is playing, so they are part of what is live. After Stop they hold still.
- **Reduce motion:** no climbing and no jumping. A figure simply stands (or sits) there, and a tap does the same thing without the movement. The sketch does this.
- **Battery:** nothing runs per frame. Only transform and opacity move, a few elements at a time, and they stop when the page is hidden.
- **Screen readers:** the figures are hidden from them and are not in the Tab order. Nothing is lost: Last 10 and every station have their own keys.
- **Other screens:** they are on the deck only, and duck while the keys are being scrolled.
- **Not drawn:** a phone on its side has one row of keys and no gap above it, so they would need another place there. I would leave them out there to begin with.

## Why I had picked A

It is the idea in your words, and the only one where helping is its own reward and still leaves your station alone. What it uncovers is a song somewhere else on the dial. If you would rather that helping **did** tune, take B: that is the one real choice between them, and it is yours.
