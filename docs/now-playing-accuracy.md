# How right "now playing" is, station by station

Measured 23 Dec 2026, 4:55 to 6:16 pm Eastern, for [issue #273](https://github.com/macamp0328/wiim-radio/issues/273), on version 107. Nothing about how songs are read or shown was changed.

## In short

- **Eleven stations can be graded, six cannot.** The six send no titles in their streams, so nothing here says what was actually heard.
- **On the public site most graded stations show the right song for about three quarters of its time.** Most of the rest is lateness: the card changes about half a minute to a minute after the listener hears the change.
- **WNXP is broken on the public site** (4% right, against 75% on the Mac): [#340](https://github.com/macamp0328/wiim-radio/issues/340). Put right since, see below.
- **WXPN is the other way round:** its card names the next song about a minute before the listener hears it.
- **WFMT drops a long work after five minutes** while it is still playing.

## How it worked when this was measured

1. **Each station has one source of song information** (`onair/stations.py`): its own JSON feed or playlist page (KUTX, KEXP, WWOZ, WXYC, The Current, WUNC, WYEP, Dave FM, WXPN, the Spinitron stations), or the titles inside its stream (WFMU, WFMT, WKCR, WNCU, WNXP).
2. **The server asks, not the page.** The public site's poller runs once a minute. The Mac asks every 20 seconds while someone is looking and every 60 seconds otherwise. Stream titles, the Spinitron pages and WXYC's feed are asked at most once a minute, and a Spinitron page once in 3 minutes for some hours after the site has refused us (#489). Programme guides are read again every 30 minutes, or every 6 hours for a weekly pattern.
3. **The page asks the server every 30 seconds.**
4. **A new song shows as soon as the source names it.** A station's `delay` moves only the song's start time, not the moment the title appears.
5. **A song leaves the card** at its start (or when it was first seen) plus its length plus 30 seconds. A missing length is looked up only when the source gives a start time, and 5 minutes is assumed if there is still none. Stream titles carry no start time, so WFMU, WFMT, WKCR, WNCU and WNXP always get the 5 minutes, counted from when the song was first seen. The card then shows the programme, or "Nothing reported right now".
6. **Talk and breaks** show whatever the source says: an "Air break" card, the programme's name, or the last song until it runs out.

## How it was measured

`tools/grade_now_playing.py` stays connected to a station as a listener would, counts the audio frame by frame, and notes each title at the moment a listener on that connection would hear that place in the audio. Meanwhile it asks the public site and the Mac what is on every 10 seconds. It keeps words and times only; the audio is dropped.

```bash
python3 -m tools.grade_now_playing watch --minutes 40 --stations "KUTX,KEXP" --out round.jsonl
python3 -m tools.grade_now_playing report round.jsonl            # --site mac for the Mac
```

- **Right on the page:** the share of a song's time that the right title and artist were up, for a page that last asked 0 to 30 seconds ago.
- **Card changes:** how long after the listener hears a song the server's answer names it. A minus means before. The middle value, then the range of eight in ten. A page adds 0 to 30 seconds more, and times are only good to about 10 seconds.
- **Grade:** from "right on the page". A is 90% or more, B 80, C 65, D 50, F below. Fewer than 5 songs gets no grade.
- **Songs counted:** the first song of each connection, and songs already on the card, are not timed or counted. They still count towards "right on the page".

### What the numbers can and cannot say

- **The stream's titles are taken as true.** No one listened to check them against the sound.
- **"Timing only"** (WFMU, WFMT, WKCR, WNCU, WNXP): On Air reads the very same titles, so a wrong title from the station would pass. Only lateness, gaps and how the line is split are tested.
- **Elsewhere the feed and the stream are separate paths**, often from the same station software. They agreeing does not prove either is right.
- **The Current and WYEP** could fall back on their streams, so part of their check was circular. Since 24 Dec 2026 The Current, WYEP and WMSE are read from both, so for them too a wrong title in the stream would pass.
- **A listener means one who has just connected.** Servers send some seconds of audio at once, and a player that plays all of it stays that far behind. The speakers and each browser may differ.
- **One late afternoon, 40 minutes a station, 7 to 14 songs each** for most. One song shown badly moves a station several points. Christmas programming was on some of them.

## The grades: public site

Six stations were heard from 4:55 to 5:36 pm (KUTX, KEXP, The Current, WYEP, WMSE, WXPN), five from 5:36 to 6:16 pm.

| Station | Grade | Songs counted | Right on the page | Card changes, against the listener | Missed | Wrong song up | Show, break or nothing up | During talk and breaks: song / show / break or nothing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| KUTX 98.9 | C | 14 | 75% | +18 s (-5 to +51) | 0 | 10% | 16% | 55% / 45% / 0% of 6 min |
| WFMU 91.1 | C (timing only) | 7 | 72% | +41 s (+15 to +52) | 0 | 12% | 15% | 10% / 90% / 0% of 9 min |
| KEXP 90.3 | C | 9 | 75% | +29 s (-4 to +35) | 1 | 9% | 16% | 18% / 0% / 82% of 13 min |
| WFMT 98.7 | too few (timing only) | 2 | 34% | +53 s (+52 to +55) | 0 | 0% | 66% | under a minute |
| The Current | C | 8 | 73% | +47 s (+23 to +77) | 0 | 9% | 18% | 45% / 55% / 0% of 7 min |
| WKCR 89.9 | C (timing only) | 7 | 75% | +29 s (+12 to +49) | 0 | 8% | 17% | under a minute |
| WYEP 91.3 | C | 9 | 73% | +42 s (+7 to +54) | 1 | 23% | 4% | under a minute |
| WNCU 90.7 | C (timing only) | 7 | 79% | +36 s (+18 to +67) | 0 | 11% | 10% | under a minute |
| WMSE 91.7 | C | 13 | 75% | +28 s (+1 to +40) | 0 | 13% | 13% | 43% / 57% / 0% of 2 min |
| WXPN 88.5 | C | 9 | 74% | -56 s (-77 to -39) | 0 | 12% | 14% | 59% / 41% / 0% of 4 min |
| WNXP 91.1 | F (timing only) | 9 | 4% | - | 9 | 10% | 86% | under a minute |

## The grades: the Mac's dashboard

The same minutes. The Mac asks its sources more often.

| Station | Grade | Right on the page | Card changes, against the listener | Missed |
| --- | --- | --- | --- | --- |
| KUTX 98.9 | B | 81% | +5 s (-5 to +35) | 0 |
| WFMU 91.1 | C (timing only) | 67% | +73 s (+12 to +87) | 0 |
| KEXP 90.3 | C | 79% | +13 s (+6 to +25) | 0 |
| WFMT 98.7 | too few (timing only) | 54% | +39 s (+22 to +56) | 0 |
| The Current | B | 84% | +26 s (-18 to +42) | 0 |
| WKCR 89.9 | C (timing only) | 74% | +49 s (+19 to +82) | 0 |
| WYEP 91.3 | B | 81% | +18 s (-12 to +44) | 1 |
| WNCU 90.7 | C (timing only) | 80% | +64 s (+15 to +96) | 0 |
| WMSE 91.7 | D | 62% | +47 s (+29 to +72) | 0 |
| WXPN 88.5 | C | 72% | -69 s (-77 to -59) | 0 |
| WNXP 91.1 | C (timing only) | 75% | +37 s (+14 to +67) | 0 |

## Is the title and artist right?

A song not counted as missed appeared on the card with a title and artist matching the stream's words (spelling, punctuation and credits aside). On the public site, leaving WNXP out, two songs counted never did:

- **KEXP,** "Baby Come on Dub": 28 seconds long. The Mac showed it.
- **WYEP,** Lillie Gazer's "Late Night Rodeo": the card showed a Mitski song while the stream named this one. Which was on air is not known.

One wrong name was seen earlier the same day: WNCU showing `12" Version` as the artist ([#320](https://github.com/macamp0328/wiim-radio/issues/320)). No such song came up while measuring.

## The six that cannot be told this way

No title came from these streams in a 25 second listen each at about 4:50 pm, so there is no grade. The table is only what the public card did over the 80 minutes.

| Station | Song / show / break or nothing on the card | Songs on the card | Card shows a song, after the source's start time |
| --- | --- | --- | --- |
| WWOZ 90.7 | 84% / 16% / 0% | 12 | +84 s (+61 to +109) |
| WXYC 89.3 | 4% / 20% / 76% | 1 | +23 s |
| WUNC 91.5 | 0% / 100% / 0% | 0 | - |
| KXLU 88.9 | 68% / 32% / 0% | 21 | +89 s (+74 to +135) |
| 104.5 Dave FM | 77% / 0% / 23% | 17 | +28 s (+13 to +56) |
| KALX 90.7 | 69% / 31% / 0% | 22 | +79 s (+64 to +125) |

WXYC is worth a look by ear: its card had nothing for three quarters of the time.

Ways to grade these, none of them tried and none to be taken without a yes:

| Way | What it could tell | Cost and terms |
| --- | --- | --- |
| Someone listens and notes each change | Everything, for the minutes listened | Free, takes a person |
| [Apple's sound classifier](https://developer.apple.com/documentation/soundanalysis/snclassifysoundrequest.md), on the Mac | Talk or music, so roughly when songs and breaks begin. Not which song | Free, on the device, no account, nothing sent out |
| [ShazamKit](https://developer.apple.com/forums/thread/837008) | Which song, if Shazam knows it | Apple Developer Program (paid yearly), sends a fingerprint to Apple |
| [AcoustID](https://en.wikipedia.org/wiki/AcoustID) | Meant for whole tracks, a poor fit for a live stream | Free for non-commercial use, needs registration |
| [ACRCloud](https://www.acrcloud.com) or AudD | Which song | Account, short free trial, then paid per use, audio or fingerprint sent out |

## What would help, in order of worth

Gains are expected, not measured. Each is a choice for Miles.

1. **Fix WNXP on the public site** ([#340](https://github.com/macamp0328/wiim-radio/issues/340)). It should reach about what the Mac does, F to C. A bug fix.
2. **Keep WFMT's work up while its stream still names it,** instead of dropping it after 5 minutes. Its works run 8 to 16 minutes, so most of the 66% "nothing" would be right. Small, WFMT only.
3. **Hold WXPN's new title back about a minute,** so it arrives with the sound. Removes most of the early naming. Small.
4. **Make everything later than a few seconds less late.** A page that asks more often than every 30 seconds saves 10 seconds or so on average, at more requests to the hosted site. A poller that looks more often than once a minute saves up to half a minute, at more cost and more asking of the stations' feeds. This lifts every late station.
5. **Read titles from the stream** where it carries them and is faster than the feed (KUTX, KEXP, The Current, WYEP, WMSE). Likely the biggest gain, and the biggest change: each look is a connection the station counts as a listener, and this tool could no longer check those stations independently.
6. **Use what WNCU's stream already says** ([#320](https://github.com/macamp0328/wiim-radio/issues/320)): the artist counted from the end of the line, and the song's length in place of the assumed 5 minutes.

### What has been done since

- **WNXP on the public site** (#340). Its stream plays an advert to every listener it does not know, and On Air
  allows one in half an hour. Each new copy of the poller is such a listener, and each one that met the advert
  too soon began the half hour again for itself. The poller was replaced at 17:14, 17:38, 18:04 and 18:35 that
  evening, so the time never came. Now all copies go by one half hour, and a new one waits for the end of it
  before it connects. Expected: about what the Mac has on a day without deploys, and after a deploy nothing for
  up to half an hour. That evening's rounds, played again in a test, went from 8% to 60%. To measure:
  `watch --minutes 40 --stations WNXP`, begun more than half an hour after the last deploy.
- **WNXP again, 25 Dec 2026.** The public site named no song of WNXP's from 13:26, when three deploys in a row began, while
  its stream and the Mac did. Every deploy replaced the poller, because the commit was written in its code: also the
  four between 10:48 and 11:12 that morning, which changed only the page. It now has a bundle of its own and is
  replaced only when its own code changes. A change to `onair/` can still cost up to half an hour.
- **WNXP, the whole cause, 26 Dec 2026.** It is a replaced poller each time, whoever replaces it. The stream knows a listener by
  its address and `User-Agent`, and a new copy of the poller has a new address. If the last advert was under half an hour
  ago, the new copy waits for the rest of that half hour before it connects.
  - *Seen live on 26 Dec.* A deploy replaced the poller at about 09:36. The status page's last good look at WNXP stood at 09:34:59
    until 09:44:16, while the Mac read on. It stood again from 10:05:59 to 10:15:59, with no deploy of the poller in between: AWS had
    made a new copy by itself, which waited until the 09:44 advert was half an hour old. (Had the stream forgotten the old
    copy, the wait would have been a whole half hour from then: `guest.rest`.)
  - *Both runs in the running score fit.* AWS had a new poller at 10:19, 10:30, 10:38 and 10:50 on 24 Dec: no songs until
    10:44, songs until the 10:50 one, none after. On 25 Dec it had one at 13:26, 13:28 and 13:30: none from 13:30 (the last
    song's five minutes) to 13:51. Played again in `hosted/tests/test_adverts.py`, those times give the same zeros. Both
    runs were before 13:57 that day, when the poller got its own bundle, so the 29% says nothing about the time since.
  - *AWS replaces it by itself too.* Songs came back at 13:51, so the half hour had begun at about 13:20: an advert was sat through
    then, two hours after the last deploy. On 26 Dec there was one at about 09:14, two hours after the last deploy too. AWS says it ends every copy
    [after a few hours](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html), however busy. More than
    half an hour after an advert that costs one advert and no song, and sooner the rest of that half hour. All this is worked out
    from the times: the hosted logs were not read.
  - *26 Dec, 09:09 to 09:13, was not this.* The public site was right and the Mac wrong. The stream still named "Idioteque", first
    seen at 08:57, all through the NPR Music Hour, which names no songs. The Mac's dashboard restarted at 09:09:01 and took it for a
    new song. It now looks in its song log first ([#458](https://github.com/macamp0328/wiim-radio/issues/458)). That release left the poller running, as its deploy log says.
  - *The way out: a name.* The server (AdsWizz) takes a `listenerId` in the stream's address and goes by that. Tried from the
    Mac: after one advert and a look each minute for 31 minutes, another `User-Agent` with the same `listenerId` got its title at
    once, twice. Without it, with only the server's own session cookie, it was played an advert. So all copies of the hosted
    poller now give one name, and a new one need not wait once an advert was sat through under it. One advert in half an hour at most
    still holds for all copies together. **Not tried:** another address, since the Mac has one. If the server minds that after
    all, the first new copy sets off an advert, leaves it at once, and all wait half an hour from then. For a day after it new copies
    wait as they did before, and the log says "a new copy was not known by its name".
  - *Expected:* what the Mac has (75% in the first grading), also after a deploy, and no gap when AWS replaces the poller. The
    deploy that brings this in still waits once, up to half an hour. To measure: `watch --minutes 40 --stations WNXP`, begun more than
    half an hour after that deploy and best with another one in the middle, or WNXP's line in the running score after a week.
- **WXPN is not settled: its sound does not run a fixed time behind its feed.** A song was heard 159 to 160 s after
  the feed's start time on 23 Dec (10 songs, 16:55 to 17:36 Eastern) and 32 to 33 s after on 24 Dec (6 songs, 09:26 to
  10:02). Nothing in the feed says which it is. With the 40 s in its `delay`, its card came about a minute early on
  the first day and about a minute late on the second, so holding its titles back by one fixed time is wrong.
- **WFMT's works stay up while the stream names them,** 90 minutes at most. The stream is looked at once a minute, so
  one goes within about a minute of the next title, or 3 minutes after the last look that worked. The other stations
  read from their stream keep the 5 minutes: their songs are shorter, and a title left up while a DJ talks would be
  wrong (WNXP's stream named a 3 minute song for almost 7). Expected: most of the 66% "nothing up" gone. To measure:
  `watch --minutes 40 --stations WFMT`, several rounds, since a round has two or three works.
- **WNCU's artist is counted from the end of the line, and its songs run for the length the stream gives** (#320).
  Expected: no more `12" Version` as an artist, long songs up to their end, and short ones gone sooner. The tool
  reads the line in the same way, so look at the names yourself; the share of time with "nothing up" (10%) is the
  number to watch: `watch --minutes 40 --stations WNCU`.

## What more hours would add

- A morning and a weekend, when different hosts and more talk are on, and no Christmas programming.
- At least 20 songs a station, so one bad song stops moving a grade by a letter. WFMT needs a few hours to reach 5 works.
- The long tail: how often a song is missed altogether. Almost none was in this round, which is too few to call it rare.

## The running score

Since 24 Dec 2026 the measuring goes on by itself, so that a change can be shown to have helped and a station that slips is seen.

- **Every day, by GitHub** (`.github/workflows/accuracy.yml`): each of the 11 stations whose streams name their songs is listened to for 40 minutes, three hours later than the day before. It opens the station's stream, asks its feed, and reads the cards of the public site, not the Mac's.
- **The sheet** is the open issue labelled `accuracy`, rewritten after each run: 7 and 30 days, by time of day, and the shows that do worst. A comment comes only when a station's last 7 days are a full grade below the weeks before, with at least 20 songs on each side.
- **The log** is the branch `accuracy-log`: one line a song with its times and how much of it was right, and no titles.
- **A title left standing** counts for 15 minutes at most, or for the station's `longest_piece`, reconnections and all. Where the stream goes back to old lines, a title nobody saw begin does not count ("When a title stands for longer than a song").
- **WUNC** names no songs. Its card is held against its schedule, which finds a card that is stuck, not a schedule that is wrong.

**Against the sound itself,** for WWOZ, WXYC, KXLU, KALX and Dave FM, on the Mac and by hand:

```bash
python3 -m tools.sound_check --minutes 15 --out sound.jsonl
python3 -m tools.accuracy add sound.jsonl
```

It looks for Apple's 30-second preview of each song in what was heard. A preview that is found proves which song was on. One that is not found proves nothing, and is counted as "cannot tell". On 24 Dec 2026, 40 unrelated pairs of preview and stream never differed in fewer than 41% of their bits, so 36% or less counts as found.

### How far behind live a new listener starts

Each server sends a new listener some seconds at once, and the listener stays that far behind. Three connections to each station on 24 Dec 2026 agreed within 0.4 s. From one Mac on one network:

| Seconds | Stations |
| --- | --- |
| 32 | KUTX, WYEP |
| 10 | KEXP, WWOZ, WFMT, The Current, WXPN |
| 4 | WXYC, WNCU, WMSE |
| 3 | WKCR |
| 2 or less | WFMU, KXLU, KALX |

A title comes in the stream that long before a new listener hears its song. The report's "Where the time goes" has it for every run, beside when the station's feed and the card named the song.

A first try of the sound check that morning (6 minutes, 4 stations) found five songs: two on Dave FM, two on WYEP and one on KEXP. The WYEP and KEXP cards were wrong for one of theirs. That shows the method works and says nothing yet about a score.

## Feed or stream: the one that changed last

On 24 Dec 2026 the stream of WYEP named each song 30 s before a new listener heard it and its feed 31 to 99 s after. KUTX's feed came between 29 s before and 18 s after, and The Current's between 25 s before and 31 s after. So no fixed order is right, even for one station.

The Current, WYEP and WMSE are now asked for both on each look (`titles_from`), and `live.choose` decides:

- Both name the same song: the feed's answer is used, with its album, art and times.
- They differ: the one that changed last is believed, so a source that is stuck loses its say until it moves again. A change to a song the other has already gone on from is a late one and does not count, nor does a song from the feed that leaves the stream's new title under two minutes (below, "When the feed names a song that is not played").
- The stream names no song (a break, a show, the station itself): the feed's answer stands, unless the stream has already gone on from that song.
- A stream not read for three minutes is not used.

KEXP, WXPN and KUTX stay on their feeds, which were not behind their streams by enough to matter. The Mac and the public site use the same rule.

Tried beside the Mac's own dashboard for 40 minutes that morning (10:38 to 11:19 Eastern), both asked equally often and held against the same streams:

| Station | Songs | Right, feed alone | Right, both | Card after the listener hears it, feed alone | Both |
| --- | --- | --- | --- | --- | --- |
| WYEP | 9 | 55% | 88% | 125 s | 15 s |
| The Current | 10 | 83% | 86% | 22 s | 21 s |
| KUTX | 13 | 85% | 82% | 5 s | 11 s |

WYEP's gain is far beyond chance. The others' differences are not, so KUTX was left on its feed, and The Current is read from both because its stream stands in when its web page fails. WMSE was not tried this way: a second copy would have asked Spinitron too often. Its daily score will show it.

## Two looks a minute on the public site

Until 24 Dec 2026 a song could wait up to 60 seconds for the poller and then 30 for the page. The poller now looks twice a minute at the 13 stations that may be asked so often, and the page asks just after new cards are due, so for those 13 the wait is 40 seconds at most and about 20 on average. WXYC, WNXP and the Spinitron stations are still asked once a minute, and can take a little over a minute. Since 29 Dec 2026 WMSE's own stream is looked at twice, though its Spinitron page is not ("WMSE", below).

A feed that fails while its stream stands in for it now shows as failing on the status page. The card stays right.

## The song you hear, not the song that went out

A listener hears a song when it reaches the live end of the stream plus as long as they are behind it. Both parts are now worked out for the seven stations whose streams are read (The Current, WYEP, WMSE, WFMT, WNCU, WFMU, WKCR).

**When it reached the live end.** A short look at a stream does not see the live end: it is told a title some seconds after it came there. Measured on 24 Dec 2026 against an open connection, one to three songs each: 10 s on The Current and WFMT, 28 on WYEP, about 2 on WNCU, WFMU, WKCR and WMSE. It is not always the starting distance: KEXP's was 30 where a listener starts 10 behind, and an hour later new connections there were told nothing at all.

**How far behind this listener is.** Chrome cannot say: its `buffered` is 2.3 seconds on every station. So the page takes the station's starting distance and adds what the player has lost since (time gone by less sound played). Against a relay that counted the sound sent, on six real streams, two of them made to stall, that was at most 2.8 s off. Only Chrome on a Mac was tried.

**What it is worth.** Two recordings, 25 and 35 minutes, put through the card's own code at 20 different look times. Share of song time right, before and after:

| Station | Just connected | 20 s lost to stalls | 40 s lost |
| --- | --- | --- | --- |
| WYEP | 92% to 93% | 89% to 95% | 82% to 96% |
| The Current | 90% to 90% | 96% to 96% | 89% to 96% |
| WNCU | 95% to 95% | 98% to 98% | 93% to 97% |
| WKCR | 96% to 96% | 98% to 98% | 96% to 99% |

So it is for listeners whose connection has fallen behind, and does little for one who has just pressed play. WFMT, WFMU and WMSE were not in the recordings.

**Tried and left out.** Reading the streams of KUTX and WXPN for the time alone: no gain when just connected, and 2 points at most on KUTX when 40 s late.

Learning the gap between a feed's start times and the sound from its last ten songs was left out too, at 1 point at most. That day the gap stood still, at the `delay` that was already set. On 28 Dec it did not, and it is now learnt: "When a feed runs further and further ahead".

The report's figures from 24 Dec 2026 on see a card as a page shows it to a listener who has just connected, with an answer up to 6 seconds old where it was 30. Scores from before that day read a little lower for the same card.

### When the stream's title stands still

On 24 Dec 2026 WYEP's stream named one song from before 2:39 PM until after 4:47 PM, while others played. Two things went wrong, and Miles heard the first on his phone:

- **Cards went over early.** With no title to go by, a card changed as soon as the feed named the next song. That was 16 to 60 s after the feed's start time for most songs, and a new listener heard them about 95 s after it. Now such a card goes by the feed's start time, plus the station's measured `delay`, on WYEP and The Current: the two whose stream and feed are both read and whose delay is known.
- **A wrong song after a restart.** With nothing remembered, the stream was believed. Now a title that nobody here has seen change loses to a feed's song that is in its middle by its own times. This does not cover every restart: until 30 s after a new listener hears the feed's song, the stream's title may well be the song before, and right, so it is still believed, and a stuck one gets on the card and in the log until a later look. The same goes for a stream first seen in the last 30 s of the feed's song, when it may rightly be a song ahead: a stuck one then stays until the feed names the next.

WYEP's `delay` was measured again: 71 to 102 s for 15 songs in the morning by the stream's titles (middle 88), and about 95 to 102 s for 7 songs in the afternoon, by where Apple's previews lay in the sound. It is set to 88, so a card may still be some 15 s off either way.

### When a feed runs further and further ahead

On 28 Dec 2026 WYEP's cards were right 73% of the time from 9:27 to 11:10 AM and 55% from 11:20 to 1:29 PM (public site; the Mac 72% and 52%). Nearly all the rest was the next song, shown a minute or two too soon.

**The cause.** Under the automation, until 10:00, the stream names a song first. From the first live show on, the feed does, and its lead grew through the show. Measured on 49 songs, from the feed's start time to the stream's title:

| Time | Seconds |
| --- | --- |
| 10:15 to 10:21 | 72 to 80 |
| 10:26 to 11:23 | 120 to 155 |
| 11:27 to 11:57 | 137 to 162 |
| 12:04 to 12:27 | 180 to 190 |
| 12:30 to 12:57 | 157 to 168 |
| after 1:00 PM, the automation again | -44 to -81: the stream is first |

The card added the one measured `delay` of 88 s to all of them. It also stopped waiting for the stream's title 90 s after the feed named the song, in case the stream was stuck, and in the show the title came up to 139 s after it.

**Now** the gap of the last three songs is learnt (`live._due`), for an hour at most, and a card waits for that. It is learnt only where the feed named the song first and both came to it from the same song.

| WYEP, replayed with a look every 30 s | Before | After |
| --- | --- | --- |
| 28 Dec, 9:27 to 11:20 AM | 82% | 95% |
| 28 Dec, 11:20 AM to 1:30 PM | 68% | 93% |
| 24 Dec, two recordings of 25 and 35 minutes | 95%, 93% | 95%, 95% |
| 25 Dec, 7:16 to 7:59 AM, with the false songs | 91% | 91% |
| 28 Dec to 1 PM, with the stream's title made to stand still from 10:12, 10:30 or 10:45 | 52%, 51%, 49% | 54%, 57%, 56% |

A replay is kinder than life: it sees the feed once a minute, so the card before the change went over later in it than on the site. What the change is worth has to be seen on the live cards.

**Its two parts.** Waiting longer than 90 s without learning gave 3 points on the first two hours, learning alone gave 17, and both together no more than learning. So only the learning was kept.

With the title stuck the gain is in the first hour, for which what was learnt counts; after that only the measured `delay` is left.

**It must not learn from a mistake.** A stream that stands still for some minutes and gives way while the feed is still on the next song would teach a lead that is none, so one above 150 s is not learnt. Nothing was learnt from the false songs of 25 Dec, nor on the afternoon of 24 Dec when the title was stuck; there the card differs from before for 1.4% of the time, one song just after a start. The Current, the other station this can touch, had its gap where it was measured: 93% before and after over two hours on 28 Dec, and within half a point in three recordings of 24 Dec.

**Live since v217** (28 Dec, 1:47 PM). The two times of day are not the same shows, so this is a sign and no proof:

| WYEP, title right | Before, 10:05 AM to 1:00 PM | After, 1:51 to 8:30 PM |
| --- | --- | --- |
| Public site | 52% of 175 min, 45 songs | 87% of 346 min, 88 songs |
| Mac | 53% | 85% of 381 min, 100 songs |

For ten minutes from 3:02 PM the stream's title stood on "Hope" while the feed named three more songs and the sound changed three times or more. Which was right cannot be told; it is counted against the card.

Not covered: the first song after the feed takes the lead, and the first after a restart, which still go by the measured `delay`.

### When the feed names a song that is not played

On 25 Dec 2026 WYEP was listened to from 7:16 to 8:19 AM, its sound matched against Apple's previews (#416). Until 7:59, under the station's automation, the stream's titles were right: 12 of the songs were found in the sound, 11 of them 26 to 56 s after their title came and one 104 s, which fits a preview taken from some way into a song. The feed was not. It gave start times that slid from about 20 to 56 s after the song began, where they usually come 88 s before, and twice it named another song in the place of the one on: "Christmas Wrapping", which was nowhere in the sound, during "Happy Holidays To You". The card believed it, as the source that had changed last. The song logs of that morning and the evening before show the same pattern.

By the feed's own times such a song follows so soon that the stream's would have been over in under two minutes (`live.SHORTEST`). Then the stream is now believed, if its title was seen to change. In a replay of those 42 minutes the time with a wrong song on the card went from 18% to 9%; recordings of WYEP and The Current from the day before came out the same, and so did the cards after 8:00, when the titles stood still and the feed was right. Any limit from 120 to 150 s did as well.

Not covered: the first song after a restart, when nobody has seen the title change, and a song of under two minutes just as the stream's titles stop, which leaves the card late or not at all. WMSE is left out, since its start times are not measured.

### When a stream goes back to an old line

WKCR's stream names the song and its show. Through BACHFEST, which runs for days, it kept going back to "Again by Fetty Wap on Offbeat": at least 6 times between 6:43 PM on 24 Dec 2026 and 9:47 AM the next day (#415). The sound was not checked, but one song of another show, again and again, is taken for a line its system falls back to. Such a line now leaves the programme on the card and nothing in the song log. It takes three things: the station's `falls_back` trait, the stream having named the guide's show before (so that the two are known to call it the same), and at least 15 minutes to go until that show ends by the guide.

Not covered: the first look after a restart of the Mac's dashboard, and the start of a show before its first right line. If WKCR ever plays another show in the middle of one the guide has, its songs are missed.

### When a title stands for longer than a song

The low scores of 28 Dec 2026 (#379: WKCR 30% over 7 songs, WYEP 61% over 26, WFMU 76% over 49) came from a few very long titles: three of 2394, 2222 and 1200 s on WKCR, one of 2396 s on WYEP, two of 1198 and 557 s on WFMU. They do not mean the same thing.

**WYEP: the measure was wrong, not the card.** On Sunday 27 Dec Folk Alley was on from 6 to 8 AM. It names no songs: WYEP's own list for the day has 36 in the hours before it and none in it. So the stream's title stood on the last song before it, and the card that said "Folk Alley" was marked wrong for 40 minutes. Without that line WYEP is at 92% over 25 songs, all of them at night: its days were not measured yet.

Now a title is taken at its word for 15 minutes, or for as long as the station's `longest_piece`. The rest is left out and the sheet says how much. One that was up before the listening began, and for longer than that, is left out whole. **This makes some scores jump without any card being better:** the lines already in the log read 75% over 4 songs for WKCR, 83% for WFMU and 56% for WNXP, and WKCR's two long BACHFEST titles were real faults of the card.

**WKCR: a host names a whole work by one movement.** "Suite for Cello Solo No. 6: No. 3 Courante" stood from 8:41 to 8:54 for all that was left of the suite, and the card dropped it after five minutes. By the station's own list at Spinitron (505 titles, 24 to 28 Dec) a title of BACHFEST's stood for longer than 5.5 minutes for so much of the time that such a card can have it up for 37% of it. Two things are done:

- *A length where Apple knows one.* It tells a long take from a title left standing: "Elevation" by Pharoah Sanders is 18.0 minutes there and stood for 18, "El Paso City" is 4.2 and stood for 8. A known length never takes a song off before the usual five minutes, since it may be another recording's.
- *Else as long as the stream names it, 15 minutes at most* (`longest_piece`). For 37 titles that stood for 7 minutes or more, the lengths of the work's movements at Apple were added up from the one that was named:

| Limit | Named, and the work still on | Named, and the work over |
| --- | --- | --- |
| 5.5 min | 22% of the time | 4% |
| 10 min | 35% | 10% |
| 15 min | 44% | 16% |
| 20 min | 49% | 22% |
| 30 min | 52% | 33% |

Past 15 minutes more is lost than gained. So few works cannot tell 12, 15 and 20 minutes apart, and 15 is the middle. It is the right work and often not the right movement.

| WKCR's title on the card | Before | After |
| --- | --- | --- |
| The station's list for BACHFEST played as its stream, 94 h | 37% | 64% |
| The same for nine ordinary shows of 12 to 18 Dec, 25 h | 81% | 96% |
| One recording of the stream, 28 Dec 9:26 to 9:57 AM, 3 titles | 54% | 97% |

In that recording the sound was the same flute from 9:26 to 9:40 without a break, then about a minute of talk, then the next work (by its level, its gaps and how far left and right differ, by the second). So the title was still true for all the minutes gained there.

WYEP and WFMU came out the same before and after in that recording. No station without `longest_piece` or `falls_back` is touched. The first two rows say only that the title was up, not that it was right.

**WKCR's old line may carry the show that is on.** "Erfreut euch, ihr Herzen" on BACHFEST came at 7:23, 8:24 and 9:04 AM on 28 Dec and is nowhere in the station's list for those five days, so #415's rule could not see it. Now a song that comes back after two others or more is an old line there (`falls_back`), and the piece before it stays. A real piece came back like that once in 505.

**The first two hours live** (28 Dec, 11:20 AM to 1:29 PM, BACHFEST all through), beside the 9:27 to 11:10 before it. The music was not the same, so this is a sign and no proof:

| WKCR, title right | Before | After |
| --- | --- | --- |
| Public site | 77% of 46 min | 85% of 74 min |
| Mac | 48% of 46 min | 70% of 74 min |

57 and 56 minutes more were left out as titles left standing. The Mac asks once a minute, and five releases came out in that time: each restarts it, and it forgets the old line.

**The old line took turns with the piece.** After a restart, with one title since, the rule above could not tell the two apart, and let both through: eight times in one sonata of 43 minutes, each for a look or two, and each time the 15 minutes began again. The steady connection beside it never got the old line once in four hours, so only some new connections are given it. Now the one of the two that was named less often is the old line. In a replay from such a start the old line was on the card for 15% of the time before and for 2% after, which is its first look. A piece that is really played again after one other, where that one was named in more looks, would be missing until it has caught up: one such pair in the station's lists, 810 titles.

**Not to be put right here.** WKCR's list itself has nothing new for hours at times (1:18 to 5:22 AM on 28 Dec), and its stream may name less than its list: one line from 1:20 to 2:00 AM on 26 Dec, while the list had five. Then the card has the programme. An old line is still shown the first time it comes, and again after a restart of the Mac if ten other songs were logged since. One that has stood for hours then counts as new, for 15 minutes. Should two different old lines come one after the other then, the piece they broke into is itself taken for an old line when it returns, and the second of them stays up until the next title or its time is up.

**One movement's length took the whole work off.** Where Apple knew the one movement a host had named a work by, the card went by that. "Mass in B Minor, BWV 232/Credo/Credo in unum Deum" is 147 s there and stood for 20 minutes of the Mass; the card had it for five and a half. On the evening of 28 Dec that was most of what was wrong: the public site was right for 74% of 160 minutes, with the programme up for nearly all of the rest. A title with a work's number and a part's name after it ("BWV 232/Gloria", "K. 331: I. Andante", `live.A_PART`) now stays like one of unknown length, while it is named and 15 minutes at most, or for its known length if that is longer. The same recording replayed, with Apple's lengths for the titles that stood longest:

| WKCR, title on the card | Before | After |
| --- | --- | --- |
| 28 Dec, 9:27 AM to 8:30 PM, a look each 30 s / 60 s | 81% / 80% | 95% / 93% |
| 3:32 to 8:30 PM of it | 69% / 69% | 95% / 94% |

For the 14 such titles that Apple knew, there was music under 96% of the time gained and talk under the rest. That it was still the same work was not checked. A part named without a number ("Weinen, Klagen (Chorus)") goes as before.

**WKCR's old line since v217:** on the Mac twice in the first hour and a half, for about 90 s each, on the public site not at all, and never taking turns. No piece as long as the morning's sonata came in that time.

**A new connection may be told no title at all.** On 29 Dec 2026, 7:40 to 9:45 AM, WKCR's card went from the piece to "BACHFEST" and back to the same piece 15 times on the public site and 6 on the Mac. In more than 14 hours of the day before, the public site did so 8 times. Short looks at the stream showed why: for a minute or so at a time every new connection was given an empty title, while one opened a minute before still had the piece. On Air makes a new connection for each look, so it took that for nothing playing. An empty title is no news there: open connections were never sent one in 15 hours and 70 titles. So where a stream falls back (`falls_back`), an empty answer now leaves the piece that was on (`live._not_told`), for 15 minutes at most or for its length at Apple if that is longer, and not once the guide has another show on. The status page still tells when the station last named a song itself. Why the station's server does it is not known.

| WKCR, 7:41 to 9:45 AM on 29 Dec, replayed with those spells in | Before | After |
| --- | --- | --- |
| A look each 30 s | 74% | 98% |
| A look each 60 s | 73% | 96% |

The spells were put where the live cards of the two sites had shown them, 22 minutes in all, so this is close to what happened and not exactly it. WFMU came out the same before and after in those two hours, and WKCR, WFMU, WYEP and The Current in all of 28 Dec.

**A line that had stood for hours won the card back.** New connections do not all get the new piece either. On 28 Dec 2026 WKCR's line of 8:55 PM (BWV 162) stood for three hours, and on 29 Dec one of about 1:01 PM (BWV 205) for nearly as long. Other pieces came in between, each told to a new connection for a look or two, and then the old line came again. The rule above goes by which of two was named more often, and that was the old one, by more than an hour of looks. So it was believed, and had another 15 minutes each time. To tell this from an old line that breaks into a long piece only the age is left: the longest title taken for a real piece in these recordings stood for 43 minutes, and these two for 131 and 94 when the next piece came. Now a line first named more than an hour ago (`live.LONG_PAST`) does not come back once another was named. The newer piece keeps the card for its own time, and then the programme has it. And a piece that does come back, as the sonata did, keeps the time at which it began.

| WKCR, the recorded titles as new connections had them | The old line back on the card, before | After | The newer pieces, before | After |
| --- | --- | --- | --- | --- |
| 29 Dec, 2:07 to 3:52 PM, public site | 25 min | 0 min | 6 min | 30 min |
| The same, Mac | 29 min | 0 min | 2 min | 30 min |
| 28 Dec, 10:55 to 11:50 PM, public site | 34 min | 0 min | 2 min | 35 min |

Each newer piece was put in for one look, the least that new connections were told; live, the old line had the card for 13 minutes on the public site and 27 on the Mac that afternoon. That the newer pieces were the ones playing was not checked against the sound. The sonata of 28 Dec comes out the same from a start in the morning. The Mac starts again several times a day, and takes what it knows of old lines from the last ten songs of its log then (`live.remembered`); the public site has it in its table. So after a start in the middle of the sonata the old line does not come at all where it is one of those ten, and else for one look. If the sonata is past its 15 minutes the programme stays, where it used to get another 15. Some of those were true ones and are lost. But "The Art of the Fugue" got such a second time on the Mac at 3:54 PM, just after there was talk, and past 15 minutes a work is over about as often as not (the table of limits above). All cards of WFMU, WYEP and The Current are the same before and after, and WKCR's too wherever no old line came.

Not covered: a real piece of more than an hour that an old line breaks into, with nobody knowing the old line yet. The old line then stays for up to 15 minutes. And between a quarter of an hour and an hour nothing tells the two cases apart: then the programme has the card.

**One open connection is not always the truth.** All these scores hold the card against one connection that stays open. It too can be given an old line, and stand on it for hours while the station plays on: from 8:55 PM to the end on 28 Dec, and for all 105 minutes of the afternoon of 29 Dec, which therefore has no score at all. The 15 minutes for which a title is believed keep most of that out. What got through was a title counted afresh after a reconnection or a break in the looks. With each title counted from when it first came, WKCR's scores of 28 Dec are these: 75% of 432 minutes on the public site (it said 74% of 437) and 64% of 440 on the Mac (it said 64% of 446), and 74% of 160 minutes for the part from 3:32 to 8:30 PM (it said 71% of 165). They are corrected above. No piece that was new to the open connection came on either site's card within the minutes that count. WFMU's and WYEP's scores do not change, nor WKCR's of the morning of 29 Dec. The replays use the same titles and the same 15 minutes.

**The daily measuring does the same since 30 Dec 2026** (#536), with no connection more than before:

- *A title keeps its age over a reconnection.* One that the new connection is told and the last one ended on has been up since it was first heard, so it gets no 15 minutes more. This holds for every station, and from one watch to the next when several are reported together.
- *On a stream that goes back to old lines* (`falls_back`, only WKCR today), a title nobody saw begin is left out, however short. That is what a connection is told as it starts, and nothing says how old it is. It stays out each time it comes back, after other lines too. A watch that starts on an old line no longer counts it as true. The cost: the end of a true piece that was on at the start is lost too, and a watch in which no new title comes has no score.
- *The sheet says so:* the minutes left out this way, and each watch that got no score because of it.

Asking with short new connections beside the open one was not done. They are told the old line at times as well, so one that agrees proves little.

Not covered: an old line that reaches the open connection while it listens is counted as true for its 15 minutes, as any title is.

**Before and after do not compare exactly.** The lines logged before this change stand as they are. In WKCR's, the title up at the start of each watch is counted. For the other stations the two differ only where a title stood for longer than one is believed for, either over a reconnection or after an advert or an empty title at the start of one (such a title no longer counts as seen to begin).

### When a card loses a song that still plays

Three stations' cards let go of a song too soon, or too early for the next one (#567, #568). All three were still so after the names were put right on 30 Dec 2026 (#578). Each was replayed through On Air's own code from the recordings of 30 and 31 Dec. The rule was that no finished song may stay up longer for it.

**WKCR: an old line from another show put the programme up.** Only some new connections are told it, for half a minute or so. Caught on 31 Dec 2026, with a new connection each 30 seconds: at 11:18:24 AM, in the middle of the St. Matthew Passion, one was told "Goldberg Variations Bwv 988, Aria by Calefax Reed Quintet on Afternoon New Music", and the next, half a minute later, the same aria of the Passion as before. The guide had BACHFEST on, so On Air rightly left the line out. But it then took it that nothing was named, and the public card said "BACHFEST" until the next look. This is the one such moment that the listening caught; the losses in the table are known from the cards alone. Now the piece stays.

| WKCR, 30 Dec, 12:20 PM to 31 Dec, 10:55 AM, replayed | Before | After |
| --- | --- | --- |
| The same piece came back: the card had lost it | 17 of 17 times, 930 s in all | 0 |
| Another piece came next: the one before was still up | 0 of 2 | 2 of 2, for 90 and 120 s |

Whether the piece had ended in those two is not known. It stays for three minutes after the stream last named it (`live.STILL_NAMED`), and never past the 15 minutes or the length it had before.

**KUTX: its feed loses the song when the programme changes.** It drops a song by its length, some 20 to 47 seconds before the end by the feed's own times, and that is about right: songs there often end sooner than their length says. But when a new programme begins it names nothing until the next song, though the last one plays on across the hour. That was so at 2 and 9 PM on 30 Dec and at 2 and 10 AM on 31 Dec, with 98 to 190 seconds to come. So a song the feed drops now stays until 45 seconds before its end (`live.DROPPED`). Only by the station's own length: about one card in six comes without one, and a length looked up may be another recording's.

| KUTX, 41 songs, 30 Dec, 12:52 to 3:52 PM, a look each 30 s | Before | From 45 s before the end | To its full length |
| --- | --- | --- | --- |
| Title right | 79.6% | 81.1% | 83.2% |
| Lost more than 20 s early | 3.8 songs | 2.3 | 0 |
| Lost more than a minute early | 1 | 0 | 0 |
| Up more than 20 s after its end | 21.3 songs | 21.5 | 35.5 |
| A song on the card in real breaks | 25% of the time | 25% | 49% |

Holding it to its full length was the idea in the issue. It only trades one fault for the other, so it was left out. In the 19 hours of cards after that, 28 of 178 songs would have stayed longer: 25 of them by 14 seconds or less, and the three on the hour by 58 to 145. None would have run into the start of the next song. In the stream "You are Listening to" with an album's name comes in turns with the song, and is counted as the song here. The grader takes it for its end.

**The Drop: the next song had begun behind the show's name.** Between two songs its stream names the show, often for 4 to 20 seconds. A new connection is told first what was true 14 seconds ago, so a look could find the show when the next song was on already. The server sends those 14 seconds at once. Tried on 31 Dec: four seconds after a change the old title came first and the new one 0.4 s later. Now a look that finds no song reads on through them, for two seconds at most (`nowplaying.READ_ON`).

| The Drop, 32 songs, 30 Dec, 12:53 to 3:52 PM, a look each 30 s | Before | Reads on | The old song waits one look |
| --- | --- | --- | --- |
| Title right | 84.6% | 89.1% | 84.6% |
| The show up while a song plays | 6.6% | 2.1% | 3.1% |
| A wrong song up | 8.8% | 8.8% | 12.2% |
| A song up more than 40 s after its end | 5.2 songs | 5.2 | 18.2 |

Letting the show's line wait was the other idea in the issue. It makes nothing right sooner and keeps finished songs up, so it was left out. A look that finds a song stops there as before, so this costs the station a few seconds of sound between songs and while someone talks. WFMT's looks are 10 seconds behind, so they read on too; that was not measured.

**The other stations** are read as before: none of the three rules reaches them (`falls_back` is WKCR's alone; a start and a length from the station with a measured `delay` and no second source, KUTX's alone; a stream of one's own that is told more than two seconds late, The Drop's and WFMT's).

### WFMU: its DJs play long pieces

WFMU's stream gives no lengths, so each title left the card after five and a half minutes. On 28 Dec 2026 its stream was listened to from 9:27 AM to 8:30 PM. "In C" was up for 47 minutes, all of it one unbroken piece of music by its sound, and Apple knows no length for it. In those 11 hours 24 songs were up for longer than five and a half minutes, 13 of them in the show from 3 to 6 PM.

While its DJs talk the stream mostly says "Your DJ speaks", so a song's title mostly means music. The sound, second by second, under those titles past five and a half minutes (music and talk told apart by gaps and by how far left and right differ):

| Rule | Music kept on the card, of 79 min | Talk kept, of 9 min |
| --- | --- | --- |
| As it was | 0 | 0 |
| 10 minutes at most | 40 min | 5 min |
| 20 minutes | 53 min | 9 min |
| 60 minutes | 79 min | 9 min |
| **60 minutes, and Apple's length where it knows one** | **79 min** | **6 min** |

So WFMU's `longest_piece` is 60: more than its longest piece heard, and no song's title was found standing over talk for more than about five minutes. That is one day. A title left standing overnight would now be up for an hour, not five minutes.

| WFMU's title on the card, replayed | Before | After |
| --- | --- | --- |
| 28 Dec, 9:27 AM to 8:30 PM, a look each 30 s / 60 s | 76% / 73% | 93% / 88% |
| 6:00 to 8:30 PM of it | 71% / 70% | 92% / 87% |

Both are measured with titles taken at their word for an hour. The running score does so too from now on, for WFMU, so its older lines and its new ones differ a little by the measure alone. WYEP and The Current came out the same before and after.

**The evening after** (28 Dec, 8:30 to 11:54 PM) changed nothing about the 60 minutes: seven more songs ran past five and a half minutes, the longest 11 and a half, with 859 s of music under the time past that and 2 s of talk.

**The first two hours live** (since v224; 29 Dec, 7:50 to 9:46 AM). "Garbage Man" ran for 11 minutes and 24 seconds and stayed on both cards to its end. It was mostly a morning show of short songs, though, so only the replay is a fair comparison:

| Title right | WFMU, public site | WFMU, Mac | WKCR, public site | WKCR, Mac |
| --- | --- | --- | --- | --- |
| 28 Dec, 9:27 AM to 11:54 PM, before | 76% of 642 min | 69% of 671 min | 75% of 432 min | 64% of 440 min |
| 29 Dec, live | 89% of 94 min | 72% of 94 min | 77% of 83 min | 70% of 83 min |
| 29 Dec, replayed with the code before / since, a look each 30 s | 86% / 92% | | | |
| The same, a look each 60 s | | 80% / 85% | | |

WKCR's were held down by the empty titles above, whose cure was not live yet. The Mac is behind on WFMU because it looks half as often: its card came 48 s after the title in the middle case, the public site's 17 s.

**What cannot be put right: the card is late.** The stream names a song as it begins, and it is looked at twice a minute for the public site and once a minute on the Mac (`docs/agents/engine.md`). So the card changes about 20 s late on the one and about 45 s, up to 100, on the other. With songs of three or four minutes that is most of what is left. Looking more often is the only cure, and those paces are kept on purpose.

## WNXP: what its 61% was made of

On 29 Dec 2026 WNXP stood at 61% over 60 songs in the running score (#379), with its mornings at 16%, "Thematic Static" at 19% and Jude Mason at 42%. All three are days before the last fix. By the score's log:

| WNXP, public site | Songs | Right | Card names a song, after it is heard |
| --- | --- | --- | --- |
| 24 and 25 Dec, before #476 (26 Dec, 11:17 AM) | 25 | 29% | 24 s, where it did |
| 26 to 29 Dec, since | 35 | 83% | 35 s |

The zeros of the first two days were the public poller, replaced again and again and each time waiting out the advert ("What has been done since"). The host's messages shown as songs (#475) were put right on 28 Dec. So nothing was changed for WNXP this time.

**Listened to again** on 29 Dec, 5:32 to 6:40 PM, one connection, 22 titles. The public card named every one, under the stream's own words. It was right for 84% of the time and changed 33 s after a listener hears the song in the middle case (6 to 52 s for eight in ten). A deploy replaced the poller at about 5:54 PM and no song was lost to it. The Mac, leaving out its restart at 5:50, was right for 71% and took 47 s: it can go longer than a minute between looks (#542).

**What is left is lateness, and it stays.** WNXP's stream is looked at once a minute at most (Miles), so a song waits up to a minute for the next look. With songs of three or four minutes that is nearly all of the missing sixth. The one thing left inside that limit is to stay on the line longer at each look, to catch a title that changes meanwhile. It is not done: it would take much of WNXP's audio all day, for a card some seconds sooner.

## WMSE: late cards, and a card lost while Spinitron said no

On 29 Dec 2026 WMSE stood at 78% over 42 songs (#379). By the score's log, of the 22 points lost about 15 are the card naming a song late, and most of the rest is two songs that left the card while they still played (#544).

**Looked at once a minute.** WMSE's page is on Spinitron, so it waits in line with KXLU (and until 30 Dec 2026 with KALX) and is asked once a minute. Its stream is its own, and streams read beside a feed may be looked at twice (`docs/agents/engine.md`), but the public site looked at it only when it asked for that page. Now it looks at the stream alone again 26 s later. Spinitron is asked no more often.

**Lost while Spinitron refused** (from about 5:17 PM that day, #539). The stream stood in for the page only while it named a song. Between songs it gives the show's name, and such a look counted as failed: the card went stale, and after five minutes to "Feed unavailable", as it did at 6:28 PM just as a song began. A stream that answers now counts as a look: the song stays on the card for its own time, then the programme. The same holds for The Current and WYEP when their feeds fail. This hardly shows in the 78%, which counts only the time songs play.

**Measured** by listening to the stream from 5:32 to 6:40 PM and playing 5:33 to 6:35, all of it refused, through the poller again, from ten starting seconds:

| WMSE, replayed | Title right | Card names a song, after it is heard | Cards stale | "Feed unavailable" |
| --- | --- | --- | --- | --- |
| The code before | 79.7% | 28 s | 114 of 620 | 7 |
| The stream stands in also when it names no song | 79.7% | 28 s | 0 of 620 | 0 |
| And a second look at the stream | 85.7% | 14 s | 0 of 1240 | 0 |

The live public cards were later than the replay of the code before: right for 72% of 5:32 to 6:40, and 43 s after the listener. A replay is kinder than life, so the running score has to show what the second look is worth. The replay leaves Spinitron's page out. Where Spinitron answers, the card still changes mostly with the stream, which in the score's log named songs 29 s before the page did.

## The words themselves

Faults seen in the names on 24 Dec 2026, and what is done about each. Everything else is shown as the station wrote it.

| Seen | Now | Where |
| --- | --- | --- |
| "KXLU 12/24/26, 5:00 AM with KXLU Archives": Spinitron's label for a show without a name | "KXLU Archives", on the card and in the programme guide | `picking.people_show`, `schedule.parse_spinitron` |
| "OVERNIGHTS with KALX Overnights": a host that only says the station and the show again | "OVERNIGHTS" | `picking._people`, by its words, so no list has to know it |
| "Festive Music", "Rotating DJ", "DJ Trainee", "KALX Overnights" as hosts in the programme guide (#405) | Left out, on the card and in both Guides; who picks is still judged on the show as the guide gave it | `picking.people_only`, in `live.on_and_next` and `live.guide_payload` |
| WFMT, "In dulci jubilo - Netherlands Bach Society Cho & Orch/Jos van Veldhoven": the line had a part too many | "In dulci jubilo", the performers beside it | `nowplaying.parse_composer_work` |
| "little sunflower" by "freddie Hubbard" | "Little Sunflower" by "Freddie Hubbard" | `nowplaying.parse_itunes_spelling` |
| KEXP, "Laufey" with an invisible character inside, which made it two words to a search (#423) | Characters that are never drawn are taken out of titles, artists, albums and shows | `nowplaying.visible` |

The spelling from Apple is only for a title all in small letters. A song with a start time and no length is looked up at Apple anyway. Any other, such as one of WWOZ's, which come with their own lengths (this was one), or WFMU's, which have no start time, is asked about only for such a title, and keeps whatever length it has.
