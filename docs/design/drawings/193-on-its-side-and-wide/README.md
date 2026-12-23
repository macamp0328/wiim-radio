# A phone on its side, and a wide window (#193)

> **Where it stands:** Settled and built (pull request 271), but **not as drawn on this page**. From the wireframes below Miles chose one deck everywhere, on 23 Dec 2026: `../../decisions.md` has it.
>
> Issue [#193](https://github.com/macamp0328/wiim-radio/issues/193). To touch the options, open [`page.html`](page.html) from a checkout in a browser: GitHub shows only its code. "Touch" below means the buttons there.

Two choices, and they do not depend on each other: one for the phone on its side (897 by 295), one for the desktop (1440 and 1920 wide). Nothing is built.

A Touch key opens the real page with made-up songs. It plays nothing. Hold your phone upright: the page lies down by itself, so turn your head, or the phone.

No new words. Every word here is on the page today. There is nothing for you to write.

## The phone on its side, today

<img src="img/01-today-the-right-half-scrolls-on-past-the.webp" width="800" alt="Today. The right half scrolls on past the keys.">

*Today. The right half scrolls on past the keys*

<img src="img/02-further-down-on-the-right-the-map-which.webp" width="800" alt="Further down on the right: the map, which does not fit.">

*Further down on the right: the map, which does not fit*

You said the right side is too busy and should not scroll. Its first screen fits already. What spoils it is the map, the Guide and "just played", stacked under it. Only three stations are whole.

## A. Side A: stop at the keys (the most reduced)

The right half ends at the bottom keys. Nothing is under them. The Guide key comes back, as on the upright phone. The stations still scroll, on the left.

<img src="img/03-side-a.webp" width="800" alt="Side A.">

*Side A*

- **Gains:** What you asked for, with the least change. You already know where everything is.
- **Costs:** Still three whole stations out of 13, and three cut ones. The page is still two halves side by side, not a radio.
- **Size:** One pull request, small. The full-window screens below are one more, medium.

## B. Side B: one row of stations (my pick)

The stations stand in one row along the bottom, like the preset buttons on a boombox. Everything else sits above them. Slide the row to the side for more. Nothing scrolls up or down.

<img src="img/04-side-b-with-the-browser-s-bar-showing.webp" width="800" alt="Side B, with the browser's bar showing.">

*Side B, with the browser's bar showing*

<img src="img/05-side-b-with-more-height-897-by-412-when.webp" width="800" alt="Side B with more height (897 by 412), when the bar is gone: taller keys, bigger songs, and the show is back.">

*Side B with more height (897 by 412), when the bar is gone: taller keys, bigger songs, and the show is back*

- **Gains:** Six whole stations at once, not three. It looks like a radio lying in front of you. Stop is twice as wide.
- **Costs:** It takes two slides to reach the 13th station. The keys are a little narrower, so a long song loses its end sooner. At 295 high the line with the show ("The Current Music until 9:06") has no room; it comes back when there is more height. Below about 780 wide the song on air is cut short.
- **Size:** One pull request, medium. The full-window screens below are one more, medium.

## The other screens, on its side

The same for Side A and Side B. A screen takes the whole window, not half of it. Its heading, the way back and Stop share one line at the top.

<img src="img/06-the-guide-the-hours-on-the-left-the-show.webp" width="800" alt="The Guide: the hours on the left, the show you tap on the right.">

*The Guide: the hours on the left, the show you tap on the right*

<img src="img/07-the-map-whole-with-the-song-beside-it.webp" width="800" alt="The map, whole, with the song beside it.">

*The map, whole, with the song beside it*

<img src="img/08-more-in-two-columns.webp" width="800" alt="More, in two columns.">

*More, in two columns*

<img src="img/09-last-10-still-slides-up-over-the-deck.webp" width="800" alt="Last 10 still slides up over the deck.">

*Last 10 still slides up over the deck*

- The Screensaver key is left off the map here: it would cover your house. It is on the deck and in More.
- The Map is reached through More, as on the upright phone.
- Status and Saved songs work, but are only stretched. They could use a second column.
- The screensaver is unchanged. It already has a layout for this.

## The desktop, today

<img src="img/10-today-1440-by-900.webp" width="800" alt="Today, 1440 by 900.">

*Today, 1440 by 900*

<img src="img/11-today-1920-by-1080.webp" width="800" alt="Today, 1920 by 1080.">

*Today, 1920 by 1080*

The page stops at 1180 px. At 1920 that leaves 740 px of bare counter, and about half the tray is empty.

## A. Desk A: the same page, let out (the most reduced)

The page grows to 1680 px. The station keys grow until their three rows fill the tray. The map is wider, and "just played" lists as many songs as fit.

<img src="img/12-desk-a-1440-by-900.webp" width="800" alt="Desk A, 1440 by 900.">

*Desk A, 1440 by 900*

<img src="img/13-desk-a-1920-by-1080.webp" width="800" alt="Desk A, 1920 by 1080.">

*Desk A, 1920 by 1080*

- **Gains:** Everything stays where it is, only bigger. Stations can be read from across the room. It answers "should the keys grow": yes.
- **Costs:** The bigger keys mostly show more black: there is no more to say in them. Two places stay empty, for 13 stations. It still shows the map or the Guide, not both. On a window lower than 860 px the keys stay as they are today, so part of the tray stays bare there.
- **Size:** One pull request, small to medium.

## B. Desk B: everything out (my pick)

The stations stand in two rows of seven. The Guide lies under them, where the bare tray was. The map is always on the right. The Map or Guide switch is gone, because there is nothing to switch. The page grows to 1760 px.

<img src="img/14-desk-b-1440-by-900.webp" width="800" alt="Desk B, 1440 by 900.">

*Desk B, 1440 by 900*

<img src="img/15-desk-b-1920-by-1080.webp" width="800" alt="Desk B, 1920 by 1080.">

*Desk B, 1920 by 1080*

- **Gains:** The tray is full. What each station plays now and who comes on next are in view together, for all of them: people see a day of radio made by people without looking for it. One key and one step fewer.
- **Costs:** A busier page, with three places to choose a station. The keys do not grow. A 15th station starts a third row, and the Guide gives up about 170 px for it. On a low window (720 px high) the Guide shows four stations, then scrolls. The box beside the Guide is nearly empty until you tap a show.
- **Size:** Two pull requests: the layout (medium), then the Guide's side-by-side form (small). Under 1200 px wide or 700 high the page stays as it is today, with its switch.

## Why these two

Side B because turning the phone should give you something, and here it gives you a radio. Desk B because the bare tray is a gap that needs something in it, and the Guide is the best thing you have: it shows the people.

If you want less, take Side A and Desk A. You can also mix them.

### And the station keys on a wide screen?

You said "idk". Desk A makes them bigger; Desk B leaves them and fills the space instead. I would leave them: at 290 px high they have nothing more to say.

### Not drawn

- On its side: a switch on the right for song, map or Guide. It needs a fourth row of keys, and 295 px has room for three.
- Desktop: one very large map. A map that wide needs more height than there is under the stations.

## With your other drawings

<img src="img/16-side-b-with-242-c-194-a-and-173-a.webp" width="800" alt="Side B with #242 C, #194 A and #173 A.">

*Side B with #242 C, #194 A and #173 A*

<img src="img/17-desk-b-with-242-c-194-a-and-173-a.webp" width="800" alt="Desk B with #242 C, #194 A and #173 A.">

*Desk B with #242 C, #194 A and #173 A*

- Last 10 on the switch (#241 C): clashes with Desk B. #241 C puts Last 10 on the Map or Guide switch, and Desk B takes that switch away. With Desk B, take #241 A instead: the full Last 10 in the paper under the map. With Desk A, #241 C fits as drawn. Choose this one first.
- Stop on every screen (#237 A): fits, but on its side Stop has to move. There it stands at the right end of the top line, as drawn above, not where the deck has it.
- Sleeves (#239 B): not drawn together. Side B at 295 high has no spare room in the song panel, so check it there.
- Colours (#228 A): no clash that I know of. Not drawn together here.
- Faces (#195 B): nothing here touches the screensaver.
- Support (#173 A): fits. It lives in Last 10, which still opens over the deck.
- Strings (#194 A): fits. The bigger map helps: more room round your house. On its side the map is small, so pulling a string there needs a try on a real phone.
- Lettering (#242 C): drawn above, and fits. Build it before or after this, not in between.
- The Screensaver key over your house (#266): on both desktop drawings the map is wide enough that the key no longer covers the words.

## What I did not check

- A real phone. The sizes are your Pixel's, in Chrome on this Mac. The notch and rounded corners are not in the drawings.
- A tablet, or a window between 900 and 1200 px wide. Both keep today's page.
- The password screen, no speakers on, nothing playing, and the tuning-in show, in the new layouts.
- The order the Tab key goes in, and a screen reader. In Desk B the Guide would be read after the bottom keys.

## The pictures

<img src="img/wireframes-1.webp" width="260" alt="Wireframes, round 1: where now playing sits. Miles took B for the upright phone and the desktop, C for a phone on its side">

*Wireframes, round 1: where now playing sits. Miles took B for the upright phone and the desktop, C for a phone on its side*

<img src="img/wireframes-2.webp" width="260" alt="Wireframes, round 2: where the ten songs go. Miles took 2, a key">

*Wireframes, round 2: where the ten songs go. Miles took 2, a key*

<img src="img/last-10-on-its-side.webp" width="800" alt="Last 10 on a phone on its side, two ways. Miles took 'Under now playing'">

*Last 10 on a phone on its side, two ways. Miles took "Under now playing"*

<img src="img/built-desktop.webp" width="800" alt="As built: desktop">

*As built: desktop*

<img src="img/built-desktop-last-10.webp" width="800" alt="As built: desktop, Last 10 open">

*As built: desktop, Last 10 open*

<img src="img/built-on-its-side.webp" width="800" alt="As built: a phone on its side">

*As built: a phone on its side*
