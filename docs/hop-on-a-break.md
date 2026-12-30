# If On Air left when a station goes to a break

A first reading, from a holiday week, for [issue #35](https://github.com/macamp0328/wiim-radio/issues/35). Miles said go for the log only (30 Dec 2026): **no switch is built, and nothing anyone hears changed.** The numbers are from recordings of 28 to 30 Dec 2026. The recorder runs until the evening of 1 Jan 2027, and this page is brought up to date then.

## In short

Each exit has one of four reasons, explained below, and they are not worth the same. So the numbers are given for each reason apart.

- **There is nearly always somewhere to go.** When a station itself said there was no song (a "fact"), another station had a song less than 45 seconds old in 51% of breaks at once, and in 88% within 45 seconds. When a song's length had run out (a "length"), it was 59% and 84%. With only the same kind of music it was 20% at best for facts and 14% for lengths.
- **Landing works.** On the four stations it could land on and that were listened to on 30 Dec, the song on the card was the one playing 142 times out of 147.
- **Leaving is the weak side.** Of the facts that could be checked, 38 of 55 exits were into a real break. Of the lengths, 11 of 15. The others walked out on music: the next song had already begun, or the last one was still on.
- **Waiting a minute instead of 20 seconds puts most of that right:** 33 of 35 for facts and 8 of 9 for lengths. The price is that a good part of the break has been heard by then.
- **Real breaks are short.** After a right exit, the station's next song began 94 seconds later for facts and 50 seconds later for lengths, in the middle case.

## How it was measured

`python3 -m tools.hop_watch report <recordings>` prints the tables behind this page, but for the two columns marked "daily listens", which come from the accuracy log (branch `accuracy-log`). It plays nothing.

- **The recordings** are of the public site's cards, looked at every 10 seconds: 21 hours in pieces, on 28 Dec (9:26 AM to 11:52 PM), 29 Dec (two pieces, 4 hours) and 30 Dec (12:20 to 3:54 PM), Eastern time. A gap of more than a minute starts everything afresh.
- **It leaves** when a card goes from a song to no song and stays so for 20 seconds. A feed that failed is not a break. A programme known to be talk is not one, and after 20 minutes without a song it stops looking. WUNC names no songs and is left out.
- **It lands** on a song that a new listener hears begin 0 to 45 seconds ago, the newest first.
- **One pretend listener starts on each of the 17 stations,** with each habit: comes back or stays, with no shortest stay or with 3 minutes.
- **The truth** is the song titles inside the streams. One listen of 3 hours on 30 Dec (12:52 to 3:52 PM) covered KEXP, KUTX, The Current, The Drop and WNCU. The older recordings have WFMU, WKCR and WYEP.
- **"Cannot tell" is a result.** WNCU, WYEP, WKCR and WNXP keep a song's title up while someone talks, so there a title does not prove that the song is still on.

**Why each exit happened** is kept in four groups. They are not worth the same, so they are never added together:

| Why the card had no song | What it means | 30 Dec, the 3 hours | All 21 hours |
|---|---|---|---|
| fact | The station itself said there was no song | 69 | 203 |
| length | The song's known length ran out | 122 | 122 |
| guess | No length was known, so five minutes were taken | 21 | 35 |
| unknown | The recording cannot say which | 2 | 1,227 |

The unknown ones are there because song lengths were not written down. The recorder that runs through the week has kept them since 3:59 PM on 30 Dec, so the last report will have more of the other three. The numbers below are from the 3 hours that have both lengths and titles, unless they say otherwise.

## The four questions

### 1. Which stations may it hop between?

**Any station, on these numbers, and not only the same kind of music.** Kinds are the words in each station's own line, such as "Jazz / roots".

A place to go at once, and within 45 seconds:

| Why it left | Any station | Same kind of music |
|---|---|---|
| fact, 3 hours | 51%, 88% | 12%, 20% |
| length, 3 hours | 59%, 84% | 10%, 14% |
| guess, 3 hours | 67%, 100% | 19%, 43% |
| unknown, all 21 hours | 60%, 90% | 14%, 27% |

WFMU, WFMT, KXLU, Dave FM, WMSE and The Drop never had a place of the same kind at all.

**It can leave 17 stations but land on only nine:** KUTX, WFMU, WFMT, The Current, WKCR, WYEP, WNCU, WMSE and The Drop. KEXP, WXPN and WNXP may open with an advert. For WWOZ, WXYC, KXLU, Dave FM and KALX nothing says when a new listener hears a song begin.

Was the song on the card the one playing, at the moment it was first on offer?

| Station | Right | Wrong | When |
|---|---|---|---|
| The Current | 41 | 0 | 30 Dec |
| WNCU | 35 | 0 | 30 Dec |
| The Drop | 34 | 2, no song was on | 30 Dec |
| KUTX | 32 | 2 too early, 1 no song | 30 Dec |
| WFMU | 182 | 3, no song was on | 28 and 29 Dec |
| WKCR | 66 | 5, another song | 28 and 29 Dec |
| WYEP | 136 | 54 too early, 12 another song | 28 and 29 Dec |

44 of WYEP's 54 early ones fall between 10 AM and 1 PM on 28 Dec, before its card was put right that day. WYEP has to be listened to again before anyone relies on it. WFMT and WMSE were never checked.

### 2. Does it come back, or stay?

**Both work. The numbers show what each costs; which is nicer is for Miles to say.**

| Habit, any station | Exits an hour: fact, length, guess | Ways back an hour | Minutes an hour with no song on the card |
|---|---|---|---|
| Never hops | none | none | 14.6 |
| Comes back, no shortest stay | 1.2, 2.1, 0.4 | 3.5 | 4.3 |
| Comes back, 3 minutes at least | 0.9, 1.8, 0.4 | 2.9 | 4.7 |
| Stays, no shortest stay | 0.7, 0.5, 0.0 | none | 2.8 |
| Stays, 3 minutes at least | 0.6, 0.6, 0.0 | none | 2.9 |

- The station one left had a new song on its card about a minute after the exit, in the middle case: 70 seconds for facts and guesses, 60 for lengths. About one in ten took 5 minutes or more.
- Coming back at once therefore cuts off the other station's song after about 70 seconds.
- Staying gives whole songs and few moves, but one soon ends up far from the station one chose.
- With the same kind of music only, there are still about 10 minutes an hour without a song: most breaks have nowhere to go.

The minutes are the card's, not the ear's. A card is often late at both ends of a break.

### 3. What is the shortest stay?

**Three minutes helps a little, and only for someone who comes back:** see the table above. The price is that one comes home in the middle of a song, about a minute and a half in. For someone who stays it makes no difference.

It depends far more on the station one starts on. Coming back with no shortest stay, and counting every move there and back whatever its reason, KXLU gave 21 an hour, KUTX 18 and WMSE 14, and WFMU, WYEP and WNXP gave 1 or fewer. A limit on moves an hour would do more than a shortest stay.

**The wait before leaving matters more than the stay after it:**

| Leaving after this long with no song | Fact: real break, song still on, next song begun | Length: the same three | The real break then lasted another |
|---|---|---|---|
| 20 seconds | 38, 5, 12 | 11, 0, 4 | 83 s |
| 30 seconds | 38, 3, 8 | 10, 0, 4 | 76 s |
| 40 seconds | 35, 2, 7 | 10, 0, 1 | 69 s |
| 60 seconds | 33, 1, 1 | 8, 0, 1 | 51 s |
| 90 seconds | 27, 0, 4 | 1, 0, 4 | 55 s |

The last column is the middle case. This table has KUTX, KEXP, The Current and The Drop, whose streams name their breaks. At 90 seconds the breaks are ending, so more exits come too late again.

### 4. Does a DJ talking count as a break?

**This cannot be answered yet.** A title shows that no song is on. It does not show whether a person is talking about the music or an advert is playing. KEXP is the one that says "Air break", and in the breaks read by hand its stream named the host at that time.

What can be said is how far each reason is to be trusted. On those same four stations 38 of 55 facts were right and 11 of 15 lengths. No guess could be checked: the stations that need one were not listened to.

**A station's own word is not safer than a song's length.** By station:

- **KEXP:** all 9 facts were right. It says so itself when there is a break. The one length was wrong.
- **KUTX:** 22 of 29, all facts. Its card lost a song anywhere from 86 seconds before a listener heard it end to 89 seconds after.
- **The Current:** 11 of 14, all lengths, but 50 seconds after the break began.
- **The Drop:** 7 of 17, all facts. Most of its breaks are over in seconds, and the card names the next song late.
- **WKCR:** after 7 of 11 exits the very same piece was back on the card, so most likely it had never stopped. It was 21 of 59 over all the recordings.
- **WNCU:** in 3 of 8 the next song had begun. The other 5 cannot be told.

## How long real breaks are

Stretches of 20 seconds or more without a song, in the streams. The first two columns are from these recordings, the last two from the daily accuracy listens of December.

| Station | Breaks | Middle, and the range of the middle eight in ten | Breaks, daily listens | Middle, shortest, longest |
|---|---|---|---|---|
| KUTX | 32 | 95 s (33 to 240) | 35 | 74 s (20 to 247) |
| KEXP | 9 | 131 s (95 to 178) | 16 | 140 s (53 to 271) |
| The Current | 18 | 82 s (25 to 110) | 12 | 52 s (24 to 159) |
| The Drop | 11 | 108 s (25 to 285) | 14 | 82 s (28 to 274) |
| WFMU | 47 | 70 s (28 to 397) | 2 | too few |
| WMSE | not listened to | | 12 | 142 s (22 to 309) |
| WXPN | not listened to | | 11 | 53 s (23 to 76) |

## Ten hops read by hand

Ten hops from 30 Dec, evenly spread over those that could be checked at both ends, were read line by line against the recording.

- **The tool's verdict was right on all ten.**
- **Eight of the ten hops were good:** out of a real break, into the song on the card. One left with 9 seconds of the song to go. One left when the next song had been on for 15 seconds.
- **In four of the eight good ones, the station's own next song began within 25 seconds of leaving.** They were right, but hardly worth the move.

## What it cannot say

- **It is a holiday week.** WKCR ran its Bach festival, and there was Christmas music. An ordinary week may differ.
- **Nearly all that was checked is from one afternoon,** a Wednesday, on five stations.
- **On Air's own rules changed while it was recorded.** The cards of WFMU, WYEP, WKCR, WMSE and KALX were put right between 28 and 30 Dec. For WFMU, 24 of 69 exits came while the song was still on, nearly all of them about five and a half minutes in, by a rule that has since been changed. Old numbers for these stations make hopping look worse than it is now.
- **Whether it is pleasant.** Nobody listened to a hop. How loud the next station is, how long it takes to start, and whether one wants to leave a DJ at all are not in here.
- **The public site's cards only.** The Mac asks more often, so it might leave sooner.

## If a switch is ever built

These are suggestions, and nothing here is decided.

1. Wait about a minute without a song, not 20 seconds.
2. Allow any station, and let the listener choose which ones.
3. Put a limit on moves an hour.
4. Leave WKCR and The Drop out as places to leave, until their cards are surer.
