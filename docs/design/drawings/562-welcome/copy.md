# Welcome words (#562)

> **Where it stands: approved by Miles on 31 Dec 2026.** The welcome is set C, the letter, under a headline of his own. Part 7
> is what he decided, and the one small question still open (Dave FM). The letter is built in
> [pull request 583](https://github.com/macamp0328/wiim-radio/pull/583), which on 31 Dec 2026 still has the draft's headline and
> needs this one before it merges. Sets A and B stay as the record of what was offered.

The words for the welcome module, the two pages behind it and the privacy line. The pictures are drawn separately.

**The brief said 17 stations. There are 18** (`onair/stations.py`; The Drop joined on 24 Dec 2026), and in the USA one
more key, white, for the state's public radio. Everything here says eighteen. When it is built, the number should come
from the lineup and never be typed: the lineup changes.

## 1. The voice

**What On Air is.** A front door to the stations, not a radio it made. Miles, 31 Dec 2026: "we didn't make a radio, we are
simply providing a more pleasant front door". The stations made the radio, long before. No line may claim it.

**Who is speaking.** The person who made the front door. One person, with a grudge. Not a brand, not a team, never
"we're excited". The letter (set C) says "I"; the other two say nothing about who is talking.

**The register.** Dry and certain. It states the thing and stops. The grudge is worn lightly: one jab, at the top, and
then the radio. The README already does this: "Radio was already on." All the edge in that line is in the word
"already".

**The edge is shown, never said.** No line names the spite: Miles finds that "too on the nose" (31 Dec 2026). In the letter it
shows in one place, the creature's correction.

**Aim it at:** streaming companies, algorithms that choose for you, AI slop, and where the money goes.

**Never at:** listeners (including those who pay for streaming, which is most people a friend sends), stations, DJs,
or anyone's taste. If a line could make a visitor feel caught, it is aimed wrong.

**How it is written**
- Short sentences, mostly under ten words. One idea each.
- No exclamation marks. A joke that needs one is not finished.
- No em dashes (`dev.py check` holds that). A full stop does the job.
- No questions to the visitor ("Tired of playlists?"). That is an advert's voice.

| Use | Avoid |
| --- | --- |
| radio, station, key, record, DJ, people, live | platform, content, experience, curated, discover |
| touch, press | click, explore, get started, dive in |
| paid for by the people who listen | support creators, community-powered |
| free, no account | sign up free, no credit card needed |
| this phone, this device (`deviceWord()`) | your phone, when it may be a laptop |
| `SITE_NAME`, where the name is needed | "On Air" typed into a sentence |

**"Press a key"** means the keyboard to someone at a laptop, so say "press a station" or "touch one". **"Guide"** is
already the key for what is on tonight, so the stations page cannot be called the guide.

### What the words may claim

Miles's rule for this page is that anything about a company or a person is his to write and is checked first
(`docs/design/inspiration.md`). The same care for our own claims:

| Safe to say | Not safe, and why |
| --- | --- |
| A front door to radio | "I made a radio": the stations did |
| Eighteen live stations | "Plays everywhere": some stations choose where they can be heard |
| Most are paid for by the people who listen | "All": Dave FM sells adverts, WXYC runs mainly on a student fee |
| Some DJs bring their own records (WWOZ, WMSE) | "Every song is picked by a person": we can show it around the clock for three (`docs/who-picks-the-music.md`) |
| Free, no account | "No ads": none of ours, but some stations play one |
| Streaming was a solution in search of a problem (an opinion) | "No AI music here": nobody has checked all 18 stations |

### Naming a company

**For.** A name is funnier than a category, and clearer: On Air streams too, so "streaming" can be read as the
technology. Miles does not mind his view of Spotify being public.

**Against.** It puts their name on our first screen. Many visitors use it, and a jab at the company lands near the
customer. `/privacy` lists Spotify among the places our record covers come from. And a name invites a fact, which then
has to be right and stay right.

| | Not named | Named |
| --- | --- | --- |
| The opinion | Streaming was a solution in search of a problem. | Spotify was a solution in search of a problem. |
| The money | Send it some money, not me. | Send it what you send Spotify. |

**Decided: no company is named** (Miles, 31 Dec 2026). The joke works without it.

Facts to open and date before anyone leans on them (seen in search results only, 30 Dec 2026): Deezer said more than [half of new uploads](https://newsroom-deezer.com/2026/07/ai-music-exceeds-50-percent-daily-uploads-deezer/) were fully AI-made at the peak in June 2026, though only [1 to 3 percent of listening](https://alternativeto.net/news/2026/4/deezer-says-44-of-daily-uploads-are-ai-generated-but-only-represent-1-3-of-streams/) (April); and musicians left Spotify over its founder's [defence investments](https://www.npr.org/2025/09/09/nx-s1-5522297/musicians-leaving-spotify-protest-hotline-tnt-king-gizzard-and-the-lizard-wizard) (NPR, September 2025).

### The figure and the words

They share the joke by not mentioning each other. The words stay straight-faced and the figure is the silly one: no
caption, no speech bubble, no name. Take either away and the other should still work. In the letter the figure corrects
one sentence, so that sentence has to read whole once it is corrected, for anyone who missed the act.

## 2. Three sets of words

**C was chosen on 30 Dec 2026.** A and B are kept as they were offered, with the acts guessed before the drawing. Both talk as
if On Air were the radio (B is a tag on one), so do not lift a line from them without checking it against part 1.

Word counts leave out buttons and links. Reading times are at four words a second.

### Set A: the most reduced (the deck, one line, one touch)

**Headline:** Radio was already on.\
**Body:** Eighteen live stations. Free. Touch one.

*10 words in all, 6 in the body. About 3 seconds.*

- **Dismiss:** no button and no words. The first touch anywhere clears it. A touch on a station also plays that station, so nobody has to touch twice. For a screen reader and the keyboard there is a real button, "Close", and Escape works.
- **Links:** "Which stations" and "What changed"
- **Alt text, figure still:** "A small stick creature leaning on a station key."
- **Screen reader line, figure moving:** "A small stick creature pushes a station key with its whole body. The key does not move."
- **In the next ten seconds:** they touch a station, because nothing else is asked of them.

| Other headlines | Other bodies |
| --- | --- |
| This is a radio. | Eighteen live stations. No account. Touch one. |
| Still on. | Live radio. Touch a station. |
| Nobody asked for streaming. | Eighteen stations, playing now. Touch one. |

### Set B: a thing tied to the boombox (a tag, a sticker, a slip, the readout)

The voice of a handwritten tag on a radio in a junk shop.

**Headline:** Still works.\
**Body:**\
Eighteen live radio stations. Press one. No account, no bill.\
Most are paid for by the people who listen.\
Some DJs bring their own records.

*27 words in all, 25 in the body. About 7 seconds.*

- **Dismiss:** the thing itself: pull the tag off, peel the sticker. No words on it. A touch on a station also takes it off, and plays. Spoken name of the control: "Take the tag off" ("Peel the sticker off").
- **Links:** "What it picks up" (the stations) and "Repairs" (the change log). A radio picks up stations and gets repaired, so the two links are part of the joke and still say where they go.
- **Alt text, figure still:** "A small stick creature hanging from the tag's string."
- **Screen reader line, figure moving:** "A small stick creature swings on the tag's string, loses its grip and climbs back up."
- **In the next ten seconds:** they pull the tag, because it looks pullable, and press a station under it.
- **If it is the readout,** only the headline and "Eighteen live stations. Press one." fit. The rest goes to the stations page.

| Other headlines | Other bodies |
| --- | --- |
| Old idea. Works fine. | Eighteen live stations. Does not learn what you like. Press one. Free. |
| Found in good working order. | Radio. Eighteen live stations, free. Press one. If it gets you, send it some money. |
| One careful owner. | Eighteen live stations. Nothing to sign up for or cancel. Press one. |

### Set C: a short letter (chosen, and approved 31 Dec 2026)

**Headline:** Radio was already on. I made it a front door.\
**Body:**\
Streaming was a solution in search of a problem.\
Eighteen live stations. Touch one. Free, no account. Some DJs bring their own records.\
Most are paid for by the people who listen. If one gets you, send it some money, not me.

*52 words in all, 42 in the body. About 13 seconds. The creature crosses out 3 more, below.*

The headline is Miles's. It is 10 words where the brief asked for under 8. The draft's was "I made a radio out of spite.":
nobody here made a radio, and it said the spite out loud.

- **Dismiss:** a button, "Fair enough". It is what the reader would say, and it promises nothing it does not do: it closes the letter and plays nothing. As drawn, a touch on a station plays it and the letter stays.
- **Links:** "The stations" and "What changed"
- **Signed:** no. The letter says "I" and leaves it there.
- **Alt text, figure still:** "A small stick creature with a pen stands on the edge of the letter. It has crossed out 'we all needed' and written 'in search of a problem' in red."
- **Screen reader line, figure moving:** "A small stick creature jumps down on to the letter with a pen. It crosses out 'we all needed', writes 'in search of a problem' in red, and sits on the edge, pleased."
- **In the next ten seconds:** they laugh, close it and touch a station, and remember where the money goes.

Not used:

| Other headlines | Other bodies |
| --- | --- |
| Radio did not need fixing. | Streaming was a solution in search of a problem. Radio was already on. Eighteen live stations, free, no account. Touch one. |
| A short complaint, with music. | A computer can guess what you like. Some of these DJs will play you what you don't, yet. Eighteen live stations. Touch one. |

#### What the creature crosses out

The headline is calm, and line two is polite. Then the creature corrects it, and that is where the edge shows. The
polite half has to be something a person would really write: if it is already a joke, there is nothing to correct.
b is the one. a and c are the record.

| | As first written | As corrected (**bold** is the red ink) |
| --- | --- | --- |
| **a.** Cool | Radio is making a comeback. | Radio ~~is making a comeback.~~ **was already on.** |
| **b.** Warm **(approved)** | Streaming was a solution we all needed. | Streaming was a solution ~~we all needed.~~ **in search of a problem.** |
| **c.** Hot | Streaming has been good for music. | Streaming ~~has been good for music.~~ **filled up with AI slop.** |

- **a** was the driest, and blamed nobody. The headline now says its red half.
- **b** ends as the README's own first line, and changes the least: the same "solution", with a different end.
- **c** is a claim about companies, and its source was never opened (part 1). It also hints that there is no AI music here, which nobody has checked.
- **Not "a marvel of our age",** the drawing's stand-in: it is mocking before the creature arrives.
- The crossed-out half has to stay on one line at 360 px.

### For whoever builds it

- The crossed-out words are for eyes only. Many screen readers do not say that text is struck out, so they would read "a solution we all needed. in search of a problem." Hide the crossed-out half from them, give them the corrected sentence, and let the creature's line tell the joke.
- The figures on the deck are hidden from screen readers. Here the figure is part of the joke, so it is said **once**, after the body, as the text of an image: never as a live announcement. The act plays once, and so does its line.
- With "reduce motion" on, use the still picture and its alt text.
- Both links must leave the station playing.

## 3. The five-second test

What a visitor who knows nothing knows. About 20 words get read in five seconds, so **late** means it is there, but
after that. **Hinted** means they would have to work it out. **Gap** means it is not said.

| They know... | A | B | C |
| --- | --- | --- | --- |
| What this is | yes, "radio" | yes | yes, from the headline |
| It is live | yes | yes | late |
| A touch plays | hinted, "Touch one" | hinted, "Press one" | hinted, and late |
| People pick the music | **gap** | late, and only "some DJs" | late, and only "some DJs" |
| It is free | yes | yes, "no bill" | late |
| No account | **gap** | yes | late |
| Listeners pay for it | **gap** | yes, just | late |
| There is a grudge | hinted, "already" | hinted, "still" | shown, by the creature |

- **No set says "touch it and it plays".** The deck does: the key goes down and the sound starts. If testers hesitate, "Touch one, it plays." is two more words for A.
- **A's gaps are its price.** The keys behind it fill some, with real songs and shows. For "no account", use its first other body.
- **"People pick the music" is late and careful in every set.** Said strongly it would be the most exciting line on the page, and not true of all 18. The stations page is where to tell it properly.
- **C is the slow one.** It earns its time with the creature or not at all. The creature also holds the eye on line two for about five seconds, so "Touch one" comes later still. The keys above the letter have to say it meanwhile.

## 4. The stations page

**Title:** The stations, and why these

**Introduction** (100 words):

> A computer did not pick these. A person did. The rule was a real signal on a real tower, DJs who choose the
> music, and a stream that sounds good. Where a station sends more than one, you get the best that plays in
> every browser. Some stations bend the rule and are here anyway.
>
> Most are paid for by the people who listen. One runs mainly on a student fee, and one only on adverts.
>
> The list changes. Stations come and go, and none of them paid to be here. If one gets you, send it some money.

It rests on Miles's own criteria of 22 Dec 2026 (`docs/station-research.md`). "Some stations bend the rule" has to
stay: WUNC is mostly talk, and for seven stations nobody has said who picks the music.

### The order

| Order | For | Against |
| --- | --- | --- |
| The deck's | Matches the keys | Means nothing to a newcomer; it is the order of the Mac's presets |
| By city | Easy to look up | For people who already know what they want; the map does it better |
| By time of day | Lively | Wrong an hour later, and the Guide does it |
| **By mood** | Answers "which one is for me" | The groups are opinion |

**Recommended: by mood,** in four groups, in the deck's order inside each. Someone who likes one station finds its
neighbours, which is the point of the site. A station's name opens its story, with its own site
and, where we have one, its giving page (none yet for WKCR, WXYC and Dave FM).

### The list

The lines are as they stand in `web/src/stories/lines.ts`. **Instead** is offered where a line does not work as a
catalogue entry. The stories stay as they are.

**Anything can happen**
- **WFMU 91.1**, Jersey City. Anything at all, picked by whoever is on. The wildest station on the dial.
- **WXYC 89.3**, Chapel Hill. Student DJs in Chapel Hill putting unlike records side by side.
  - *Instead* (the city is said twice): Student DJs putting records together that have never met.
- **KXLU 88.9**, Los Angeles. Freeform college radio: punk, noise and indie, and weekends of salsa.
- **WMSE 91.7**, Milwaukee. Volunteers with their own records: free jazz, big band, salsa, punk and more.
  - *Instead* ("and more" says nothing): Volunteers with their own records. Free jazz on Tuesday, big band and salsa on Sunday.
- **KALX 90.7**, Berkeley. Freeform from Berkeley: a new DJ every few hours, anything beside anything.

**New records**
- **KUTX 98.9**, Austin. Austin's own bands beside new records, partly picked by the hosts.
  - *Instead* ("partly" sounds like an apology): Austin's own bands beside new records. The host picks close to half.
- **KEXP 90.3**, Seattle. New music and live sessions from Seattle, with a DJ on at all hours.
- **The Current**, Minneapolis. Indie with plenty of Minnesota, from hosts working with a shared playlist.
  - *Instead* (the playlist belongs in the story): Indie from everywhere, with Minnesota's own bands in the ordinary run of the day.
- **WYEP 91.3**, Pittsburgh. Rock and songwriters by day; blues, bluegrass, dub and vinyl after.
  - *Instead* (it stops short): Rock and songwriters by day. Blues, bluegrass, dub and an all-vinyl show on evenings and weekends.
- **WXPN 88.5**, Philadelphia. Songwriters, roots and rock, long interviews, and the home of World Cafe.
- **WNXP 91.1**, Nashville. New indie, soul and hip-hop, with Nashville's own artists in the mix.

**Jazz, and where it came from**
- **WWOZ 90.7**, New Orleans. New Orleans around the clock: jazz, blues, R&B, Cajun and zydeco, picked by volunteers.
- **WKCR 89.9**, New York. Columbia's students: deep jazz, whole days for one musician, and more.
  - *Instead* (the best part is buried): Columbia's students. Deep jazz, and sometimes a whole day of one musician.
- **WNCU 90.7**, Durham. Jazz from a Black university's station, with gospel and reggae on Sunday.

**One of each**
- **WFMT 98.7**, Chicago. Chicago classical since 1951, with opera, Saturday folk and old Studs Terkel.
  - *Instead* (not everyone knows the name): Classical since 1951, with opera, folk on Saturday night and Studs Terkel's old interviews.
- **WUNC 91.5**, Chapel Hill. NPR and North Carolina news and talk, with folk music on weekend nights.
- **104.5 Dave FM**, Helena. A commercial station in Montana playing hits from roughly the 1970s on.
  - *Instead* (it reads like a warning): Hits from the 1970s on, from a small city in Montana. It runs on adverts. Kept for comparison.
- **The Drop 104.7**, Denver. Hip-hop and R&B from Denver public media, with no commercials.

**Last line, only where that key is on the deck** (so not outside the USA, and not in North Carolina, where WUNC has a key already): The white key at the end is public radio for the state you seem to be in.

"Kept for comparison" is Miles's own reason for Dave FM (23 Dec 2026), but it is a mild joke at a station's expense,
so it waits for his yes (part 7).

## 5. The change log page

**Title:** What changed

**Introduction** (33 words):

> This front door gets repaired in the open, most days. Below is what you might notice. The rest was
> plumbing, and it is [all on GitHub](https://github.com/macamp0328/wiim-radio/blob/main/CHANGELOG.md), including the
> parts where it broke first.

**The rule for choosing.** An entry goes on if a stranger on the public site could **see it, hear it or use it**
today. So does anything that changes what is kept about them, or says what On Air stands for. When a later version
changed the same thing, only the latest is shown. The rest stays in `CHANGELOG.md`.

The twenty versions up to the draft (v224 to v243), by that rule:

| Version | On the page? |
| --- | --- |
| v243 AI training programs turned away | Yes: what it stands for. One entry with v241 |
| v242 Casting to a TV | **Not yet:** it works only on registered TVs until it is published with Google |
| v241 The privacy page | Yes: what is kept |
| v239 KALX's songs are back | Yes, in a line |
| v238 Loud stations play softer | Yes. It replaces v228 |
| v237 Open to every country | Yes |
| v235 A key shows the programme when songs fail | Yes, in a line |
| v240, v236, v234 to v229, v227 to v224 | No: scores, the Mac, saved songs, small repairs to a card |

So five entries from twenty versions. From before those: the state's public radio key (v200, v215), the rare little
figures (v210) and the quieter screensaver (v222).

Since the draft (v244 to v251), by the same rule: **yes** to v251 (a station that will not play says so on every screen), v250
(songs show sooner, with their names whole), v247 (WFMT's story links to its giving page) and v244 (opening the site no longer
asks other companies for station logos). **Not yet** to v249 and v246 (casting). **No** to v248 and v245.

**Two entries, as the page would show them**

> **30 December 2026**\
> **Loud stations play softer**\
> Some stations shout. Now they come in nearer the level of the rest, so changing station is less of a jump.
> (Not on an iPhone: it does not let a page set the volume.) Want the shouting back? Turn off "Even out loud
> stations" in More.
>
> **30 December 2026**\
> **Open to every country**\
> It was the USA only for the first week. Now anyone can listen. Some stations choose where they can be
> heard, so if one says "Not reaching you", try another.

**Which version this is.** One line under the introduction, from the version the site is running:

> This is version 243, from 30 December 2026.

The date leads each entry and the number is left off: nobody outside cares that it was v238. The line gives the newest
version even when it is not on the list, so the page never looks abandoned. For whoever builds it: a "For listeners:
..." line in the changelog fragment would save writing a second log by hand.

## 6. The privacy line

In "What stays on your device" of `web/hosted/privacy.html`, one phrase goes in (in bold here only):

> Which stations you have played and which was the last, **that you have seen the welcome,** the name of a TV
> you cast to, when a little figure last dropped by, and how you set the page: key size, sounds, and the like.

Only the letter is built and nothing is compared, so the page needs no line about counting, unless something is counted
after all. The date at the foot of the page changes with it.

## 7. What Miles decided

All on 31 Dec 2026, except the second.

| Question | Decided |
| --- | --- |
| How sharp, and what is crossed out? | Warm: Streaming was a solution ~~we all needed.~~ **in search of a problem.** |
| Which set? | C, the letter (30 Dec 2026) |
| May a line name the spite? | No. It is shown, by the creature, and never said |
| The headline? | His own: "Radio was already on. I made it a front door." |
| Name a company? | No |
| What does the button say? | "Fair enough", as set C has it |
| Does the letter say "I"? | Yes |
| Is it signed? | No |
| The two links? | "The stations" and "What changed" |

**Still open:** may the stations page say that Dave FM is "kept for comparison"? Until he says yes, that line ends at "It
runs on adverts."
