# When in doubt: Rafaël Rozendaal

Miles, 22 Dec 2026: "When in doubt, I want us to draw design and UI and UX inspriation from the works
of Rafaël Rozendaal." And, on which part of it: "I am most interested in all of the websites and
domains he created. Most of this was at least 10 years ago. And the creative interactions that aren't
explained but become obvious to the user rather quickly".

**In one line:** make one thing, let it look like what it does, answer the first touch at once, and
let that answer teach the rest. No instructions.

## When it applies

It settles doubt. It does not reopen what is settled. In this order:

1. What Miles says now.
2. [`decisions.md`](decisions.md), then the [`screens/`](screens) and [`tokens.md`](tokens.md).
3. The standing rules in [`AGENTS.md`](../../AGENTS.md): tap targets, contrast, reduce motion.
4. **This page**, for whatever those leave open.
5. Your own taste.

The boombox stays a boombox. Rozendaal mostly works flat, and nobody should flatten the keys in his
name. We take how his pages behave, not how they look.

- **A small gap** (an empty state, an easing, how a key answers): settle it with this page and say so
  in the pull request in one line: what was open, which lesson, what you did.
- **A new screen, piece or gesture:** start here, then let Miles choose by eye. Make one of the options
  the most reduced one that still works, and give him something to touch, not only a picture.
- **A change to the agreed look:** ask. This page is never the reason to make one.

## The websites

Rafaël Rozendaal (born 1980) is a Dutch-Brazilian artist in New York. From 2001 to 2019 he made about a
hundred websites, most of them with the programmer Reinier Feijen. Each is a single page at its own
address, filling the window: no menu, no caption, no help, no "click here". The address is the title,
and often the only hint there is. About half answer to your hand, and hardly any even change the cursor.

He has said that on a computer interaction usually has a goal, and that he wanted to
[isolate the interaction itself](https://www.rightclicksave.com/article/an-artist-s-life-part-1-rafael-rozendaal-grows-up-on-the-internet-interview).
That makes these pages a clean place to study how a thing explains itself.

| Site | What is there | What your hand finds out |
| --- | --- | --- |
| [colorflip.com](https://www.colorflip.com) (2008) | One flat colour | Come near a corner and it lifts to meet you. Pull, and the page turns to the next colour. |
| [openthiswindow.com](https://www.openthiswindow.com) (2012) | A view behind glass | Drag and the pane slides. The birds get louder the wider it is open. It stays where you leave it. |
| [biglongnow.com](https://www.biglongnow.com) (2006) | A door. The bell rings. | Drag it open. Let go and it swings on, and slams as loud as it was thrown. |
| [leduchamp.com](https://www.leduchamp.com) (2008) | A bicycle wheel on a stool | Flick it. It ticks and coasts for a long time. Rest the pointer on it and it brakes. |
| [coldvoid.com](https://www.coldvoid.com) (2008) | A cobweb | Pull a thread and the web follows. Pull too far and it snaps. |
| [brokenself.com](https://www.brokenself.com) (2007) | Nothing: a white page | Press, and it cracks where you pressed. Press again and it all falls down. |
| [intotime.com](https://www.intotime.com) (2010) | A slow fade between two colours | Tap and that part splits in two. Tap a part too small to split and it joins up again. |
| [floatbounce.com](https://www.floatbounce.com) (2016) | A turning field of two colours | Every tap adds a ball, where you tapped. |
| [beefchickenpork.com](https://www.beefchickenpork.com) (2009) | Two colours, and a sliver of a shape at the edge | The sliver makes you pull. Crossing the middle, the shape swaps colours. |
| [trashloop.com](https://www.trashloop.com) (2015) | A bin and a ball of paper | Throw it in. A few seconds later the bin spits it back out. |
| [deepblackhole.com](https://www.deepblackhole.com) (2010) | A rock beside a hole | You know at once. Drop it in and wait 10 seconds for the bottom. It is still gone when you return. |
| [pleasetouchme.com](https://www.pleasetouchme.com) (2005) | A blue hand | Each finger bends under yours, and slowly straightens after 5 seconds. |
| [almostcalm.com](https://www.almostcalm.com) (2012) | A circle, turning by itself | It turns with your pointer and coasts. After 4 seconds alone it drifts again. |
| [lookingatsomething.com](https://www.lookingatsomething.com) (2013) | A clear sky | Move, and it rains. Where you are sets how hard and at what slant. |
| [nosquito.biz](https://www.nosquito.biz) (2005) | A black page | Your pointer is the mosquito: it buzzes when you move, louder when faster, silent when still. |
| [whywashesad.com](https://www.whywashesad.com) (2002) | Clouds drifting in | Touch one and it pops. |
| [tothewater.com](https://www.tothewater.com) (2010) | A glass of water | Reach for it and it jumps away. |
| [popcornpainting.com](https://www.popcornpainting.com) (2008) | Popcorn, popping | A tap stops it. Another starts it. |
| [onandoff.org](https://www.onandoff.org) (2003) | A light switch | It clicks on, it clicks off. It controls nothing, and you do it again. |
| [papertoilet.com](https://www.papertoilet.com) (2006) | A toilet roll | It unrolls, with weight. It remembers how much is left. |

Many others simply go on by themselves: [pinkyellowblue.com](https://www.pinkyellowblue.com), a circle
and a square drifting; [likethisforever.com](https://www.likethisforever.com), a rose that never stops
opening. All are listed at [newrafael.com/internet](https://www.newrafael.com/internet).

## How they explain themselves

Eight ways, all without a word. When a control or a gesture needs explaining, try these before you
write the explanation.

### 1. It looks like what it does

A door opens, a wheel spins, a rock by a hole goes in the hole. The hand already knows. Our keys have
this: they are deep, so they go down.

*Would someone know what to do with this if every word were gone?*

### 2. It leans towards you

Color Flip starts lifting its corner while you are still a third of the page away. You have not done
anything yet and it has shown you what it can do. On a phone there is no hover, so the lean has to
come at the start of the press, or from the thing itself while it waits.

*What does it do just before you use it?*

### 3. A part of it shows

Beef Chicken Pork leaves 3 per cent of a shape in view at the edge. That is enough. Miles chose the same
for our tray: "Scroll, but no rail", with the row that peeks in as the hint.

*Is there a sliver of what comes next?*

### 4. The first touch always works

There is no wrong place to press. Wherever you tap, something happens there, at that spot, at once. Trying
costs nothing, so people try.

*What happens on the most likely wrong tap? Is it an answer, or silence?*

### 5. The answer shows the rule

One tap splits the page in two, so you know what the next tap will do. Same touch, same kind of answer,
bigger touch, bigger answer. After two tries you can predict it, and then you can play.

*After one try, can they guess what a second will do?*

### 6. Weight does the talking

The long coast of the wheel says "flick me harder". The strain in the web says "I will break". Friction,
give, overshoot and rest carry more than a label can. Things that are held follow the finger exactly;
things that are let go carry on and settle.

*Does it move like something, or does it only change state?*

### 7. Sound and picture are one event

The window's birds and the door's slam are made by the movement, in proportion. We have the best case
there is: the sound is the radio. When it starts, stops or changes, the picture should do it in the same
moment.

*Does what you see happen when what you hear does?*

### 8. No dead end, and it remembers

The paper comes back, the fingers straighten, the small pieces rejoin. A person can always go on, and
never needs a reset. What they did deliberately is kept: the window stays open, the roll stays used.

*Can they get stuck? Does it forget something they chose?*

## The first touch test

For any new piece, before Miles sees it. Take the words away (or ask someone who has not seen it), and
touch it.

1. **Before a touch:** can you tell where to put your finger?
2. **At once:** does it answer under the finger, in the same instant, even if a streamer takes seconds?
3. **After one touch:** do you know what a second will do?
4. **Within about five seconds:** have you found what it is for?
5. **Left alone:** does it come back to a good state by itself?

If it fails, change the thing before you add a hint. If it still needs a hint, one short line.

## On Air has a job

On Air can be as playful and as beautiful as his sites. It also has a job, and Miles named it (22 Dec
2026): "get the user excited to listen to radio stations and explore new music", and "help open peoples
eyes that a human DJ and supported independent radio can play music just as well as the megafunded
tech company algorithm thats filled with AI slop". How it gets there, in his words: "through creative UI
and UX decisions. Its not supposed to feel like every other website. User should have to explore, and
they may miss things."

Two things he feels strongly about sit under that. Streaming services play AI music to listeners
"instead of real art". And the money: where the highest paid people at those companies invest and donate
it, "even more so when you compare it to the radio", which its listeners keep on air.

- **Do not reach for the usual website.** If a piece would look and behave the same on any other site,
  that is a reason to think again, not a safe choice.
- **Leave things to find, and let them be missed.** Something only some people discover is a success. Do
  not add a tour, a tooltip or a badge to make sure that everyone sees it.
- **Point it at the radio.** The best thing a touch can uncover is a song, a show, a DJ or a station the
  listener did not know. Delight that leads nowhere comes second.
- **When two designs are equally good,** take the one that makes someone want to try another station.
- **Let the people show.** A person chose this record. Where a feed says who is on air or which show it
  is, give that room. Where it does not, say nothing: never make a DJ up.
- **Make the case by showing it.** The page wins people over with real music, picked by real people. These
  views are the reason for the work, not words for the screen: anything on the page about a company or a
  person is Miles's to write, and has to be checked first.

And it has to work for someone who just wants the radio on:

- **The basics are plain.** Tuning, Stop, Save and the choice of House or This phone are labelled, and
  never only behind a found gesture. Everything else may be there to find, as the long press for a
  station's Last 10 already is ([decisions.md](decisions.md), section 3).
- **Playing about must not change the music.** People are listening in other rooms. Idle poking may move,
  bend or light a thing. Only a clear press on a labelled key tunes or stops.
- **Every control has a name** for a screen reader, and a way in from the keyboard, even when nothing is
  written on the screen.
- **Nothing pretends.** Play may be random. Anything that reads as information may not: Miles turned down
  level bars as "all a bit fake".
- **No strobing.** Some of the sites flash hard. Nothing here flashes more than three times a second, and
  reduce motion stops it all.
- **Not his pictures.** Do not copy a site, a palette, his code or a title, and keep his images out of this
  repository. His name does not go on the page.

## And the look, when that is the doubt

- **One thing.** Each site is about one thing you can name in a word: door, wheel, web. Take away before
  you add.
- **Few colours, full strength.** Often two to seven, in big clear areas. Here the station's hue is the
  strong one, and the rest stays cream and ink. Nothing from outside `tokens.css`.
- **Motion like a fountain:** always moving, never going anywhere, never quite repeating. Good for the
  screensaver. What is not live stays still.
- **Fill the space like a gas.** That comparison is his. Compose for every size, from proportions.
- **Drawn by code, and small.** The whole of Into Time is about 5 KB.
- **Numbers you can turn.** Each site keeps its feel (speed, friction, colours, delays) in one short
  settings file, so it can be tuned until it is right. Name ours in `tokens.css` or at the top of the
  feature's file, so that Miles can say "slower" and one number changes.

## Worked examples

These show how to reason. None is approved work: an issue still has to be picked by Miles.

| The doubt | The easy answer | With this page |
| --- | --- | --- |
| Nobody finds the long press that opens a station's Last 10 | A tooltip, or a coach mark on first visit | While a finger rests on a key, a paper edge starts to slide out from under it. Let go early and it slips back; hold and it comes. An ordinary slow tap shows you it is there (2, 3, 5) |
| A faded Stop, or a key that cannot be pressed now | It does nothing | It still gives a little and comes back up, so the tap was felt (4, 6). A faded Stop also still sends, as settled in [decisions.md](decisions.md), section 6 |
| Closing the Last 10 sheet | A close key only | The close key stays, and the paper can also be pulled down: it follows the finger and springs back if you change your mind (1, 6, 8) |
| Waiting for a streamer to follow | A spinner | The key is already down and the light already warming; it settles when the sound is there (4, 7) |
| The ON AIR sign gets tapped, because it looks like a switch | Nothing, or a menu | A tube flickers and steadies. It does not stop the radio (1, 4, and "Playing about") |
| The screensaver's faces | A label saying "tap a station" | The face nearest your finger looks at it (2) |
| An empty Last 10 | An icon, a heading, two sentences and a Retry key | The empty paper and one handwritten line ("One thing") |

## What this rests on

Checked on 22 Dec 2026. The published code of about 90 of the sites was fetched and scanned for what each
one listens for, and the settings of about 60 were read. 56 were opened in a real browser with a
scripted mouse that hovered, held, dragged and clicked, with a picture taken at each step; the sound was
off. What the table says comes from those pictures or from the code. Four things to know:
Paper Toilet turned the script away, so its line rests on its settings file and his interviews; sounds
are from the code, not heard; how the sites behave under a real finger was not tried; and several have been
rebuilt since they were first made, so timings are today's. The lessons, the test and everything about our
page are our reading, not his words.

Later he made series as NFTs, filled a wall at MoMA (2024 to 2025), and turned mostly to painting. Those
are not what Miles pointed at.

- His texts: [Formal characteristics of the browser](https://www.newrafael.com/texts/formal-characteristics-of-the-browser)
- [Right Click Save](https://www.rightclicksave.com/article/an-artist-s-life-part-1-rafael-rozendaal-grows-up-on-the-internet-interview) (2026): interaction for its own sake, On And Off, Please Touch Me
- [SFAQ, with Austin Lee](https://www.newrafael.com/texts/austin-lee-interview-rafael-rozendaal-for-sfaq-magazine) (2014): the fountain, the gas, addresses as titles
- [Complex](http://www.complex.com/style/2014/02/rafael-rozendaal-interview) (2014): using less, reducing to the core
- [Pau Waelder](https://www.pauwaelder.com/rafael-rozendaal-la-web-como-libertad-definitiva/) (2013): the values he tunes until a work feels ready
