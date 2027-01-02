# If On Air left when a station goes to a break

A first reading, from a holiday week, for [issue #35](https://github.com/macamp0328/wiim-radio/issues/35). Miles said go for the log only (30 Dec 2026): **no switch is built, and nothing anyone hears changed.** This is the report on all that was recorded from 30 Dec 2026, 12:52 PM, to 1 Jan 2027, 3 PM Eastern: 50 hours, New Year's Eve and New Year's Day among them.

## The short answer

**Would hopping work?** Half of it does. There is nearly always another station with a song that is just beginning, and the song On Air says is on there is nearly always the one playing. Knowing when to leave is the weak half: it works where a station itself says "no song now", and not where On Air works it out from a song's length.

**On which stations?** Leaving works on **KEXP** (all 13 exits that could be checked were into a real break) and on **KUTX** (all 5 since its card was put right on 31 Dec). **The Drop** and **WFMU** look good since the last change, but on 3 exits and 1. **The Current** was right in 11 of 14, by its songs' lengths, and has not been checked since. On the other 12 stations with songs it was wrong too often, or cannot be told. One can land on nine: KUTX, WFMU, WFMT, The Current, WKCR, WYEP, WNCU, WMSE and The Drop.

**Would I build it?** Not as a switch that moves by itself. Three reasons:

- **The breaks are short.** After a right exit the station's own next song is about a minute and a half away, in the middle case, and in some it is seconds away.
- **Nothing here can tell a DJ from an advert.** A switch would leave both, and people who know music talking about it is what On Air is for.
- **It means a lot of moves:** on KUTX about 15 an hour, there and back.

What these numbers would carry is an **offer**: when KEXP or KUTX says it has no song on, the page could show "a song is just starting on WFMU", and the listener taps it or does not. Whether to build that is for Miles to say.

## How it was measured

`python3 -m tools.hop_watch report <recordings> --scores <files of the branch accuracy-log>` prints the tables behind this page, but for the two "daily listens" columns under "How long real breaks are", which were counted from the accuracy log itself. With `--since` and `--until` it does so for a part of the time. It plays nothing.

- **The recordings** are of the public site's cards, looked at every 10 seconds. A gap of more than a minute starts everything afresh.
- **It leaves** when a card goes from a song to no song and stays so for 20 seconds. A feed that failed is not a break. A programme known to be talk is not one, and after 20 minutes without a song it stops looking. WUNC names no songs and is left out.
- **It lands** on a song that a new listener hears begin 0 to 45 seconds ago, the newest first.
- **One pretend listener starts on each of the 17 stations,** with each habit: comes back or stays, with no shortest stay or with 3 minutes.

**What was really on** comes from the song titles inside the streams, in two lots that are kept apart:

- **The long listen:** 3 hours on 30 Dec (12:52 to 3:52 PM), on KEXP, KUTX, The Current, The Drop and WNCU.
- **The daily listens:** the accuracy check listens to most stations for 40 minutes a day. Its log has when each song began and ended, and no titles. The ones used here ran from the evening of 30 Dec to 1 Jan.

"Cannot tell" is a result. WNCU, WYEP, WKCR and WNXP keep a song's title up while someone talks, so there a break can never be seen to be one. They are left out wherever this page says how many exits were right.

**Each exit has one of these reasons.** They are not worth the same, so they are never added together:

| Why the card had no song | What it means | Exits in the 50 hours |
|---|---|---|
| fact | The station itself said there was no song | 894 |
| length | The song's known length ran out | 1,918 |
| guess | No length was known, so five minutes were taken | 397 |
| unknown | The recording cannot say which | 16 |

**Kept apart:** the recording of 30 Dec, 12:20 to 3:59 PM, has no song lengths, so 218 of its exits are "unknown" (41 were facts and 14 guesses). It is not in any number on this page. Most of its time is in the long listen, which has the lengths. The recordings of 28 and 29 Dec have none either. No table here has them; they are behind one remark only, on WYEP's card of 28 Dec.

**On Air's own rules changed twice while it was recorded:** for all stations on 30 Dec at 6:05 PM, and for WKCR, KUTX and The Drop on 31 Dec between 2:39 and 2:45 PM. What that did:

| | Before 30 Dec, 6:05 PM | Then, until 31 Dec, 2:39 PM | After 31 Dec, 2:45 PM |
|---|---|---|---|
| KUTX: exits an hour, all facts | 10.1 | 8.7 | 8.1 |
| The Drop: exits an hour, facts | 6.1 | 3.6 | 2.4 |
| WKCR: exits, whatever the reason, after which the very same piece came back | 9 of 16 | 12 of 40 | 0 of 44 |
| KUTX, facts: real break, song still on, next song begun | 22, 5, 2 | 4, 3, 0 | 5, 0, 0 |
| The Drop, facts: the same three | 7, 0, 10 | not checked | 3, 0, 0 |

Both changes made the cards truer, so the numbers after them are the ones to go by. They are also the fewest.

## The four questions

### 1. Which stations may it hop between?

**Any station, and not only the same kind of music.** Kinds are the words in each station's own line, such as "Jazz / roots". A place to go at once, and within 45 seconds:

| Why it left | Any station | Same kind of music |
|---|---|---|
| fact | 53%, 89% | 9%, 23% |
| length | 55%, 86% | 10%, 20% |
| guess | 47%, 91% | 14%, 36% |

It was much the same before and after the changes, and through the holiday. WFMU, WFMT, KXLU, Dave FM, WMSE and The Drop never had a place of the same kind at all.

**It can land on only nine stations.** KEXP, WXPN and WNXP may open with an advert. For WWOZ, WXYC, KXLU, Dave FM and KALX nothing says when a new listener hears a song begin.

Was the song on the card the one playing, at the moment it was first on offer?

| Station | The long listen, 30 Dec | The daily listens, since 30 Dec, 6:05 PM |
|---|---|---|
| The Current | 41 of 41 | not listened to |
| WNCU | 35 of 35 | 14 of 14 |
| The Drop | 34 of 36 | 10 of 12 |
| KUTX | 32 of 35 | 18 of 19 |
| WMSE | not listened to | 13 of 13 |
| WYEP | not listened to | 10 of 10 |
| WFMT | not listened to | 9 of 9 |
| WFMU | not listened to | 8 of 8 |
| WKCR | not listened to | 3 of 3 |

So 142 of 147 in the first, and 85 of 88 in the second. WYEP, whose card often named a song too early on 28 Dec, is right now. WMSE and WFMT had never been checked before.

### 2. Does it come back, or stay?

**Both work. The numbers show what each costs; which is nicer is for Miles to say.** Averaged over the 17 pretend listeners:

| Habit, any station | Exits an hour: fact, length, guess | Ways back an hour | Minutes an hour with no song on the card |
|---|---|---|---|
| Never hops | none | none | 15.1 |
| Comes back, no shortest stay | 1.0, 1.9, 0.4 | 3.0 | 5.0 |
| Comes back, 3 minutes at least | 0.9, 1.7, 0.4 | 2.6 | 5.6 |
| Stays, no shortest stay | 0.7, 0.7, 0.1 | none | 3.9 |
| Stays, 3 minutes at least | 0.6, 0.8, 0.1 | none | 4.2 |

- The station one left had a new song on its card 80 seconds after the exit for facts, and 70 for lengths and guesses, in the middle case. One in ten took about 4 minutes or more for facts, 5 for lengths and 6 for guesses.
- Coming back at once therefore cuts off the other station's song after about 90 seconds.
- Staying gives whole songs and few moves, but one soon ends up far from the station one chose.
- With the same kind of music only, there are still 10 to 11 minutes an hour without a song.

The minutes are the card's, not the ear's. A card is often late at both ends of a break, and some stations play songs that they do not name.

### 3. What is the shortest stay?

**Three minutes helps a little, and only for someone who comes back:** see the table above. The price is that one comes home about 70 seconds into a song. For someone who stays it makes no difference.

**It depends far more on the station one starts on.** Coming back with no shortest stay, every move there and back counted, whatever its reason:

| Starting on | Moves an hour | Minutes an hour with no song on the card: never hops, hops |
|---|---|---|
| KXLU | 18.0 | 30.5, 7.2 |
| KUTX | 15.2 | 18.0, 5.5 |
| WMSE | 10.8 | 16.3, 4.9 |
| KEXP | 8.0 | 12.2, 2.8 |
| The Drop | 4.9 | 8.5, 2.0 |
| WFMU | 4.1 | 9.7, 2.2 |
| WYEP | 1.7 | 3.8, 1.0 |
| WNXP | 1.2 | 2.3, 0.9 |

A limit on moves an hour would do more than a shortest stay.

**A longer wait before leaving helped on the older cards, and hardly helps facts on the newer ones.** Each cell has: into a real break, song still on, next song begun.

| Leaving after this long with no song | Fact: long listen | Fact: daily listens | Length: long listen | Length: daily listens |
|---|---|---|---|---|
| 20 seconds | 38, 5, 12 | 17, 3, 0 | 11, 0, 4 | 1, 8, 5 |
| 30 seconds | 38, 3, 8 | 16, 2, 1 | 10, 0, 4 | 5, 2, 6 |
| 40 seconds | 35, 2, 7 | 15, 1, 2 | 10, 0, 1 | 6, 0, 3 |
| 60 seconds | 33, 1, 1 | 12, 1, 3 | 8, 0, 1 | 4, 0, 3 |
| 90 seconds | 27, 0, 4 | 11, 1, 0 | 1, 0, 4 | 4, 0, 0 |

### 4. Does a DJ talking count as a break?

**This cannot be answered from these recordings.** A title shows that no song is on. It does not show whether a person is talking about the music or an advert is playing. Only someone listening can say, or a check of the sound that nobody has built.

What can be said is how far each reason is to be trusted:

- **A station's own word (fact) is good, and better since the cards were put right.** In the daily listens 17 of 20 exits were into a real break. The 3 others were all KUTX before the change of 31 Dec: its song still had 3, 18 and 93 seconds to go. After that change all 12 were right: KUTX 5, KEXP 3, The Drop 3 and WFMU 1.
- **A song's length is not good enough, except on The Current.** The first reading said 11 of 15, and all 11 were The Current, which sends the length of what it plays. In the daily listens it was 1 of 14. WMSE had 12 of those 14, and not one was right: 8 left in the last 12 seconds of the song, or less, and 4 after the next one had begun. WMSE mostly goes straight from song to song, and its lengths are looked up in a catalogue, so its card loses the song at about the moment it ends.
- **A guess could be checked once,** on KEXP. It was wrong: the song had 36 seconds to go.
- **On WKCR, WYEP, WNCU and WNXP** a right exit cannot be seen. Six exits were seen to be wrong in the daily listens, with the next song on already: three by length, three by guess.

## How long real breaks are

Stretches of 20 seconds or more without a song, in the streams.

| Station | Breaks, the long listen | Middle, and the range of the middle eight in ten | Breaks, daily listens, December and 1 Jan | Middle, shortest, longest |
|---|---|---|---|---|
| KUTX | 32 | 95 s (33 to 240) | 47 | 74 s (20 to 247) |
| KEXP | 9 | 131 s (95 to 178) | 20 | 150 s (53 to 271) |
| The Current | 18 | 82 s (25 to 110) | 12 | 52 s (24 to 159) |
| The Drop | 11 | 108 s (25 to 285) | 18 | 96 s (28 to 274) |
| WMSE | not listened to | | 17 | 130 s (22 to 309) |
| WXPN | not listened to | | 16 | 46 s (20 to 91) |
| WFMU | not listened to | | 3 | too few |

After a right exit on a fact, the station's own next song began 94 seconds later in the long listen and 87 seconds later in the daily ones, in the middle case.

## Ten hops read by hand

Ten hops, evenly spread over those of 30 Dec to 1 Jan whose exit could be checked by a daily listen, were read line by line against the recording.

- **The tool's verdict on leaving was right on all ten,** at the second try. At the first it was wrong on one: the new check took the first song of a listen, which was on already when the listening began, for one that had just begun. That was put right, and ten were picked again.
- **Five of the ten left into a real break:** three facts of KEXP and The Drop, one of KUTX, and one length of WMSE. Three left while the song was still on, and two just after the next had begun. One of these two, on KUTX, had been right at 20 seconds: it waited 20 more for a place to go, and by then the next song was on.
- **In two of the five good ones, the station's own next song began within 30 seconds.** They were right, but hardly worth the move.
- **Where it landed** could be checked by ear in only one, and was right. In the other nine the card had a song that began 0 to 41 seconds before, as it should.

On 30 Dec ten others were read from the long listen. The tool was right on all ten, and eight were good hops at both ends.

## What the holiday may have done

- **WYEP** ran a countdown of the greatest songs of all time from 8 PM on 30 Dec to the end, with up to 20 songs an hour and less than 3 minutes an hour without one. An ordinary day most likely has more breaks. As a place to land it looks busier than it may be.
- **The Current** played its Top 89 of 2026 on New Year's Eve and New Year's morning, and party music in between: about 4 minutes an hour without a song. On 31 Dec its card had no song for two hours, 1 to 3 PM, by its guide a part of its holiday music.
- **WKCR** had its Bach festival until midnight on New Year's Eve: long pieces, 5 to 8 an hour. In the six hours after midnight it named 12 an hour. What is said of WKCR here is mostly about Bach.
- **WFMT** had no song on its card for one to two hours at a time, on both evenings and around noon on New Year's Day. Those are most likely long programmes and not breaks.
- **KALX** had New Year's shows on both days. Nothing in its numbers stands out.
- **KEXP, KUTX, WNXP and The Drop** looked much the same through the holiday. That matters most, since the answer above rests on KEXP and KUTX. Whether their hosts talk less than in an ordinary week, nothing here can show.
- **WWOZ and WXYC** name few songs at night, holiday or not. Most likely that is music without a name, and not talk.

## What it cannot say

- **How an ordinary week is.** See above.
- **Much about the newest cards.** All the checks since the last change rest on 24 hours, in which 12 facts could be checked.
- **Whether it is pleasant.** Nobody listened to a hop. How loud the next station is, how long it takes to start, and whether one wants to leave a DJ at all are not in here.
- **The Mac.** These are the public site's cards. The Mac asks more often, so it might leave sooner.

## If something is ever built

These are suggestions, and nothing here is decided.

1. Offer the move, and let the listener make it.
2. Go by a station's own word only, never by a length or a guess. Start with KEXP and KUTX.
3. Offer any of the nine stations one can land on, and let the listener leave some out.
4. Listen first, for an hour or two of an ordinary week, to hear how much of KEXP's and KUTX's breaks is a DJ one would want to stay for.
