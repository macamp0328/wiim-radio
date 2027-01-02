# Station research: US FM radio where people pick the music

What we know about the stations On Air plays and the ones it could play, and the background on
independent radio that explains them. Gathered on 22 Dec 2026, with Miles's decisions of the day after.
**`onair/stations.py` is the lineup**; nothing here is live until it is there.

To change the lineup after deciding, follow `.agents/skills/add-station/SKILL.md`.

**To put a station in this record:** give it a line in "Candidates", with the city, the stream, the loudness and the decision,
and a note with who picks the music, the stream's address, where its songs are, and a link for each claim. Every fact gets a
mark from the table below and, if measured, a date. `python3 -m tools.try_station <stream-url>` measures the codec, the
bitrate, the loudness and how it plays in browsers in 46 seconds. The figures of 22 Dec come from ten-minute runs ("How the
streams were tested"), so they say more about stability. A station that leaves the lineup keeps its note.

## What a station has to be

Miles's criteria, 22 Dec 2026:

1. **A US station with an FM signal.** Web-only channels do not count.
2. **The DJ picks the music.** This is the key one.
3. **The stream sounds good and is stable.** 128 kbps is fine.
4. **It works on the web and on phones**, not only on the WiiM streamers.

## How sure each fact is

| Mark | Means |
| --- | --- |
| **Measured** | Tested on 22 Dec 2026, also in real browsers (see "How the streams were tested") |
| **Station** | The station says so about itself: a claim, not independent proof |
| **Source** | Someone else says so; the link is given |
| **Not confirmed** | Nobody has checked. It does not mean "no" |

## What Miles decided, 23 Dec 2026

**17 stations.** 9 of the 13 of 22 Dec stay, 4 go and 8 come in (#257). "New" and "Going" below are against those 13.

| Think of it as | What it is for | Station | Change |
| --- | --- | --- | --- |
| Austin | Eclectic, lots of local bands | KUTX | stays |
| Seattle | New music and live sessions | KEXP | stays |
| Minneapolis | Polished indie, and session videos on YouTube | The Current | stays |
| Philadelphia | Songwriters, home of World Cafe | WXPN | stays |
| Pittsburgh | Easy indie by day, dub and all-vinyl shows | WYEP | stays |
| Nashville | Indie with Nashville bands | WNXP | **new** |
| Jersey City | Anything goes, the wildest | WFMU | **new** |
| Chapel Hill | UNC students, anything goes | WXYC | **new** |
| Los Angeles | College: punk and indie, salsa at weekends | KXLU | **new** |
| Milwaukee | Record collectors, a new theme every few hours | WMSE | **new** |
| Berkeley | Dreamy indie, soul, electronic, folk | KALX | **new** |
| New Orleans | Brass, blues and funk | WWOZ | stays |
| New York | Deep jazz, hours on one artist | WKCR | **new** |
| Durham | Jazz from NCCU | WNCU | stays |
| Chicago | Classical | WFMT | **new** |
| Chapel Hill news | NPR | WUNC | stays |
| Helena | Variety hits: the odd one out, the station in the car when Miles visits Helena | 104.5 Dave FM | stays |

**Going:** KCRW Eclectic24 (web-only), WFUV (too close to WXPN and WYEP), WBGO (one jazz station too many), WQXR (WFMT
covers classical). Their entries are kept (`SHELF` in `onair/stations.py`), since a station may come back. **Considered and left out:** KCRW's FM signal (too much talk), KFJC,
and the rest of the table below.

His rules: **all 8 go in, and what a station publishes about its songs and shows may be read without writing to it first**
(On Air makes no money). That goes for WKCR, WNXP and WFMT too, where nobody has confirmed who picks the music. It replaces
"ask the station first", which this page used to say. What stays is to be a good guest, and never to work around a refusal:
see "Be a good guest" in `docs/agents/engine.md`. Volume jumps can wait.

**Call letters are hard to tell apart**: Miles kept mixing them up while choosing. The table above is how he could tell the
stations apart, so the city and a few words may serve listeners better than the letters.

### The order (agreed 23 Dec 2026)

Mixed on purpose, not grouped by style: moving along it should feel like turning a dial.

| Slot | Station | Slot | Station |
| --- | --- | --- | --- |
| 1 | KUTX, Austin | 10 | KXLU, Los Angeles |
| 2 | WFMU, Jersey City | 11 | WYEP, Pittsburgh |
| 3 | KEXP, Seattle | 12 | WNCU, Durham |
| 4 | WWOZ, New Orleans | 13 | 104.5 Dave FM, Helena |
| 5 | WFMT, Chicago | 14 | WMSE, Milwaukee |
| 6 | WXYC, Chapel Hill | 15 | WXPN, Philadelphia |
| 7 | The Current, Minneapolis | 16 | KALX, Berkeley |
| 8 | WKCR, New York | 17 | WNXP, Nashville |
| 9 | WUNC, Chapel Hill news | | |

What it balances, for whoever adds or moves a station later:

- **Style:** no two neighbours share one, and the first six stations cover five.
- **Easy and adventurous:** a challenging station is always followed by an easier one.
- **Place:** never the same region twice in a row, and the three North Carolina stations are spread out (6, 9, 12).
- **Loudness:** jumps are kept small where possible. Every station in the lineup was measured several times on
  28 and 29 Dec 2026: the levels and the biggest jumps are in `docs/station-loudness.md`.
- **WiiM:** slots 1 to 12 are the presets and work as a loop, 12 back to 1. All 8 new stations
  were played on a WiiM Pro on 23 Dec 2026, KALX's FLAC and WMSE among them, and all 8 work.

The key colours used to run through the rainbow in slot order. This order mixes them, which suits a shuffled dial.

**Who picks the music, hour by hour,** for all 17, is in [`who-picks-the-music.md`](who-picks-the-music.md)
(24 Dec 2026, #274).

### Added on 24 Dec 2026: The Drop, slot 18 (#347)

Miles asked for more hip-hop, R&B and rap, which none of the 17 mainly plays. **The Drop 104.7, Denver**, joins at the
end, on the page only, so no preset changes. He wants to hear more about the others before choosing a second:
see "Hip-hop, R&B and rap" below. **There is one free colour left after it** (hues 180 to 185): a second station fits, and a
third needs others recoloured.

## The radio field in short

### "Independent" is not an official word

The FCC licenses stations as commercial or noncommercial. It does not define "independent".
[88.1 to 91.9 FM is reserved for noncommercial stations](https://www.ecfr.gov/current/title-47/chapter-I/subchapter-C/part-73/subpart-D),
though [noncommercial stations may also be higher up the dial](https://www.fcc.gov/node/29492).
In practice the word means one of three things, and they do not always go together:

| Meaning | The question | Example |
| --- | --- | --- |
| Ownership | Is it outside the big chains (iHeart, Audacy, Cumulus)? | Radio Woodstock: commercial, but locally owned |
| Funding | Do listeners pay for it, rather than advertisers? | KEXP, WFMU |
| Programming | Do the DJs choose the music? | WFMU, KFJC |

For On Air the third matters most, and it is the hardest to see from outside. A university can own
the licence of a station whose DJs are free, and a listener-supported station can run a playlist.

### How much the DJ really picks

| Level | How it works | Stations with evidence |
| --- | --- | --- |
| Freeform | The DJ picks everything | WFMU, WPRB, KFJC, WXYC, KXLU, KALX, KDVS |
| Shows by volunteers or hosts | The DJ picks within the show's style | WMSE, XRAY |
| Mixed | Some songs are scheduled, the host picks the rest | KUTX (nearly half), KEXP (about half comes from a rotation list the DJ chooses from), The Current |
| Playlist | A music director or a computer picks | Most commercial stations |

"AAA" (adult album alternative) is the format of KUTX, The Current, WXPN, WFUV, WYEP and WNXP. These
stations usually have real hosts and some scheduled songs, so expect "mixed" until shown otherwise.

### Why 2025 and 2026 matter

- **Federal money ended in 2025**, and the Corporation for Public Broadcasting (CPB) then wound down.
  Stations lost very different amounts, so a station's money is part of whether it will last.
- **KDHX in St. Louis is gone.** It stopped in October 2025 after bankruptcy, and
  [88.1 there is now a worship music station, KLJT](https://en.wikipedia.org/wiki/KLJT). Old lists still name it.
- **The chains cut local hosts too.** In June 2026 iHeart let go
  [KBCO's morning host of 28 years](https://www.radioworld.com/news-and-business/headlines/sweeping-cuts-ongoing-at-iheartmedia).
- **Lightning 100 (WRLT) in Nashville**, a well-liked independent commercial station, is
  [being sold and will turn country](https://en.wikipedia.org/wiki/WRLT). Do not add it.

## Every stream, side by side

All **measured**, over https (KALX and the other seven new ones again on 23 Dec). "Loudness" is LUFS: closer to zero is louder. "DJ picks" repeats the
evidence in the notes below. The last column is what Miles decided.

### In the lineup on 22 Dec 2026

| Slot | Station | City | Stream | Loudness | DJ picks | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | KUTX 98.9 | Austin | 192k MP3 | -14.4 | Nearly half | Keep |
| 2 | KEXP 90.3 | Seattle | 160k AAC | -13.2 | All, about half from a rotation list | Keep |
| 3 | KCRW Eclectic24 | Los Angeles | 256k AAC | -14.2 | Not confirmed; web-only | Drop |
| 4 | The Current 89.3 | Minneapolis | 128k AAC | -12.9 | Some | Keep |
| 5 | WXPN 88.5 | Philadelphia | 128k MP3 | -12.3 | Not confirmed | Keep |
| 6 | WFUV 90.7 | New York | 128k MP3 | -12.8 | Not confirmed | Drop |
| 7 | WYEP 91.3 | Pittsburgh | 128k MP3 | -15.4 | Not confirmed | Keep |
| 8 | WWOZ 90.7 | New Orleans | 128k MP3 | -12.8 | Not confirmed; volunteer hosts | Keep |
| 9 | WBGO 88.3 | Newark | 128k MP3 | -13.2 | Not confirmed | Drop |
| 10 | WNCU 90.7 | Durham | 128k MP3 | -11.4 | Not confirmed | Keep |
| 11 | WQXR 105.9 | New York | 128k MP3 | -15.6 | Not confirmed | Drop |
| 12 | WUNC 91.5 | Chapel Hill | 128k AAC | -15.7 | No: news and talk | Keep |
| 13 | 104.5 Dave FM | Helena | 64k HE-AAC | -11.2 | Not confirmed; commercial hits | Keep |

### Candidates

| Station | City | Stream | Loudness | DJ picks | Decision |
| --- | --- | --- | --- | --- | --- |
| WFMU 91.1 | Jersey City | 256k AAC | -19.0 | Everything | Add |
| WPRB 103.3 | Princeton | 96k AAC | -10.7 | Freeform | Skip |
| KFJC 89.7 | Los Altos Hills | 192k AAC (320k is shaky in Chrome) | -20.3 (the 320k) | Freeform | Skip |
| WXYC 89.3 | Chapel Hill | 128k MP3 | -18.2 | Freeform | Add |
| XRAY 91.1 and 107.1 | Portland | 256k MP3 | -27.1 | DJ-run shows | Skip |
| WMSE 91.7 | Milwaukee | 128k MP3 | -10.2 | Mostly, within a format | Add |
| KXLU 88.9 | Los Angeles | 320k MP3 | -20.0 | Freeform | Add |
| KALX 90.7 | Berkeley | FLAC, about 425k (320k AAC on the page) | | Freeform | Add |
| KMHD 89.1 | Portland | 256k AAC | -14.8 | Hosts programme music | Skip |
| WKCR 89.9 | New York | 160k MP3 | -23.8 | Not confirmed | Add |
| KDVS 90.3 | Davis | 128k AAC | -19.4 | Freeform | Skip |
| WREK 91.1 | Atlanta | 320k MP3 | -24.6 | Not confirmed | Skip |
| KVRX 91.7 | Austin | 192k MP3 | -12.1 | Not confirmed; student-run | Skip |
| WTUL 91.5 | New Orleans | 160k MP3 | -14.4 | Not confirmed | Skip |
| WZBC 90.3 | Newton | 128k MP3 | -12.8 | Not confirmed | Skip |
| WHUP 104.7 | Hillsborough | 192k MP3 | -21.1 | Not confirmed; volunteers | Skip |
| WNXP 91.1 | Nashville | 96k AAC | -14.3 | "Handpicked" by local hosts, how much not confirmed | Add |
| KXT 91.7 | Dallas | 128k MP3 | -14.1 | Not confirmed | Skip |
| KCRW 89.9 (the FM signal) | Santa Monica | 256k AAC | -18.1 | Named DJs, but music for only 52 of 168 hours | Skip |
| WFMT 98.7 | Chicago | 256k AAC | -13.6 | Not confirmed | Add |
| WUSC 90.5 | Columbia SC | 128k HE-AAC (1 minute only) | -10.7 | Not confirmed; student-run | Skip |

### Hip-hop, R&B and rap (24 Dec 2026, #347)

Measured on 24 Dec 2026 with `tools.try_station`: one short sample each, on Christmas Eve, so a song heard says little.
All play over https in both browsers and none opened with a clip.

| Station | City | Stream | Loudness | DJ picks | Decision |
| --- | --- | --- | --- | --- | --- |
| The Drop 104.7 | Denver | 128k AAC | -14.7 | Not confirmed; named hosts, plays requests | **Add** |
| WNSB Hot 91.1 | Norfolk | 128k MP3 | -14.5, -16.5 | Not confirmed; a turntablist hosts mornings | Open |
| WHPK 88.5 | Chicago | 256k MP3 | -12.7 | Everything, by its own account; rap is one of its seven formats | Open |
| KPOO 89.5 | San Francisco | 128k MP3 | -20.0 | Not confirmed; all volunteers | Open; mostly soul, blues and gospel |
| KNUM-LP 96.7, The Numberz | Portland | 128k MP3 | -15.9 | Not confirmed; "curated by Black Portland" | Open; its text says "Radiologik", an automation program |
| KMOJ 89.9 | Minneapolis | 64k AAC, 32 kHz | -13.7 | Not confirmed | Open; low bitrate |
| WARY 88.1 | Valhalla NY | 192k AAC | -8.3 | Not confirmed; student-run | Open; a pop song when heard, and very loud |
| WJSU 88.5 | Jackson MS | 128k MP3 | -24.3 | Not confirmed | Open; what it plays was not settled |
| KTSU 90.9 | Houston | 64k HE-AAC | -12.5 | Not confirmed | Smooth jazz when heard; its hip-hop is on HD2 and HD3 |
| KCEP 88.1, Power 88 | Las Vegas | **32k** HE-AAC | -9.8 | Not confirmed; mix show DJs | The right music, but the poorest sound measured |

## A week of real songs

Every song these stations logged from 16 to 22 November 2026, read from their own playlists. November, so no Christmas
music. *Repeats* is the share of plays that were songs heard more than once that week. *Overlap* is the share of plays by
artists also heard that week on KUTX, KEXP, WXPN or WYEP.

| Station | Plays logged | Different artists | Repeats | Overlap | Logged under a person or show |
| --- | --- | --- | --- | --- | --- |
| KUTX | 2,313 | 1,098 | 41% | | |
| KEXP | 2,295 | 1,618 | 14% | | |
| WXPN | 1,908 | 946 | 37% | | |
| WYEP | 2,288 | 935 | 39% | | |
| The Current | 2,398 | 834 | 51% | 77% | not in the log |
| WFUV | 2,201 | 682 | 34% | 86% | not in the log |
| WBGO | 1,338 | 762 | 16% | 11% | not in the log |
| WQXR | 660 | 280 | 0% | 5% | not in the log |
| WXYC | 1,770 | 1,200 | 18% | 23% | 100% |
| KXLU | 2,066 | 1,667 | 9% | 13% | 92% (the rest "KXLU Archives") |
| WMSE | 1,778 | 1,438 | 3% | 26% | 100% |
| WKCR | 1,472 | 474 | 8% | 12% | rarely named |
| KALX | 1,950 | 1,435 | 11% | 28% | 80% (the rest "KALX Overnights") |
| WNXP | 2,414 | 1,048 | 41% | 70% | not in the log |
| KCRW 89.9 (FM) | 758 | 557 | 26% | 41% | every song |
| KDVS | 1,937 | 1,486 | 13% | 29% | 96% (the rest "KDVS DJ") |
| WTUL | 1,953 | 1,339 | 14% | 21% | **70% (the rest "TULbot")** |
| KFJC | 1,112 | 765 | 11% | 9% | 68% of hours (the rest rebroadcasts) |
| XRAY | 632 | 567 | 9% | 15% | show makers named; some reruns |
| WXDU | 2,585 | 1,296 | 39% | 18% | **38% (the rest "Lunokhod 3")** |

How to read it: it is one week, songs a DJ did not log are missing, and "Lunokhod 3", "TULbot" and the like are taken to be
automation from their names and hours, not because the stations said so. The other stations were not measured this way.

What these stations sounded like. Times are Eastern.

- **The Current:** polished indie, pop and 90s favorites, much of it Minnesotan. One song played 19 times.
- **WFUV:** singer-songwriters and 80s and 90s alternative. The Stone Roses 4 times, Big Thief 8.
- **WBGO:** mainstream jazz with a good deal of smooth jazz. Herbie Hancock 9 times.
- **WQXR:** mostly the great names, a named host for each part of the day.
- **WXYC:** anything next to anything, with a shelf of new releases the DJs dip into.
- **KXLU:** student indie by day, then specialists; salsa for much of the weekend. Part Time Punks, Thursday 6 pm.
- **WMSE:** regular weekly shows by record collectors. Squid Inc., Wednesday 1 pm; Dr. Sushi's Free Jazz BBQ, Tuesday 10 am.
- **WKCR:** jazz in depth, hours on one artist. 199 Coleman Hawkins plays around his birthday, 21 November. Late nights are
  rap, R&B and dance.
- **KALX:** dreamy indie, soul, electronic and folk. DJ Slates, Saturday 1 pm, that week. College hosts change:
  the name was not in the calendar for the weeks of 9 November or 7 December (read 25 Dec for its story), and
  On Air's guide gave Saturday 26 December at 1 pm to another DJ (read 26 Dec).
- **WNXP:** indie hits with Nashville bands. Local hosts 7 am to 9 pm Central on weekdays, "Music Mix" overnight.
- **KCRW's FM signal:** excellent when it is music, but songs were logged in only 52 of the week's 168 hours: weekdays noon
  to 3 pm and about 11 pm to 1 am, weekends 3 pm to 3 am. The rest is taken to be mostly news and talk.
- **KDVS:** the most shoegaze and dream pop. The same role as WXYC.
- **WTUL:** new indie and New Orleans bands, with the robot filling gaps in the daytime too.
- **KFJC:** drone, modern composition, soundtracks and free jazz.
- **XRAY:** carefully made themed shows, but **talk shows between them**: only 37 of 82 time slots listed any songs.
- **WXDU:** lovely when a person is on (Local Show, Sunday 4 pm), which is mostly the daytime.

**Where past playlists are**, for anyone measuring again (Spinitron's pages slowly, 10 seconds apart: Miles, #456): `https://api.wxyc.org/flowsheet?limit=200&page=N`;
`https://kfjc.org/api2/playlist/summary?date=YYYY-MM-DD`; `https://api.wxdu.art/api/playlists/recent?start=YYYY-MM-DD`;
`https://spinitron.com/<CALL>/calendar-feed?start=...&end=...` (KXLU, WMSE, KALX, KDVS, WTUL, WKCR), which links to each
playlist; `https://xray.fm/broadcasts/<id>`; `https://tracklist-api.kcrw.com/Simulcast/date/YYYY/M/D?page=N`; and for WNXP
`https://wnxp.tunegenie.com/api/v1/brand/nowplaying/?apiid=m2g_bar&b=wnxp&since=...&until=...`, with a `Referer` of
`https://wnxp.tunegenie.com/onair/`. That site's `robots.txt` asks programs to stay away altogether, so On Air does not
read it: WNXP's songs come from its stream. That stream opens with an advert, and Miles chose on 23 Dec 2026 to keep reading it:
at most one look in half an hour sets the advert off, so each of the two readers (the Mac and the public site) is
counted as at most 48 advert plays a day that nobody hears.

## Who pays for the new stations

Looked at on 23 Dec 2026, for the README's line "Most of them are paid for by the people who listen" (Miles's choice, so that it stays true when
the lineup changes): fifteen of the 17 by this count, and sixteen of 18 with The Drop, both counting WKCR, which is not confirmed (its row).

| Station | Its own words |
| --- | --- |
| WFMU, KXLU, WMSE | Each calls itself listener-supported |
| KALX | The university pays for "our few career staff"; the rest is ["funded by you, our generous listeners"](https://www.kalx.berkeley.edu/donate) |
| WKCR | **Not read:** this row quoted it as saying that it "depends on your contributions", but [its own site](https://www.cc-seas.columbia.edu/wkcr/), where wkcr.org leads, refuses automated readers (HTTP 403, 26 Dec 2026). Open it by hand |
| WNXP | Public radio, and asks for gifts |
| WFMT | Counted, but the least sure: it has had a [listeners' membership](https://en.wikipedia.org/wiki/WFMT) since 1991 and a nonprofit owner, and also a commercial licence and advertisements. Its own site refuses programs, so it was not read; Miles opened [its giving page](https://www.wfmt.com/support-wfmt/) by hand on 30 Dec 2026, and it looked right |
| The Drop (24 Dec) | Part of [Rocky Mountain Public Media](https://www.cbsnews.com/colorado/news/the-drop-1047-radio-station-denver-hip-hop-r-b/), member-supported and commercial free; it thanked its Colorado Gives Day donors |
| WXYC | **Not counted:** ["the Student Activity Fee"](https://wxyc.org/about), with T-shirts and fundraising events beside it |

Of those that stayed, only 104.5 Dave FM is not counted: it is commercial.

## Notes: in the lineup on 22 Dec 2026

**KUTX 98.9, Austin.** Eclectic, with a strong bond to the local scene. Noncommercial; the University of
Texas holds the licence. *DJs:* current songs are scheduled into each hour, and the hosts
[select close to half](https://barrettmedia.com/2026/10/09/how-kutx-turned-connection-into-ratings/).
*Watch:* it lost federal money, and the university
[fired its general manager in 2026](https://www.statesman.com/news/education/article/debbie-hiott-fired-kut-austin-22306604.php).
*Stream:* the station calls its [HLS stream](https://kutx.org/streams/) its best, but that is also at most
192k and not every browser plays HLS by itself.

**KEXP 90.3, Seattle.** Listener-supported nonprofit; new music and live sessions. *DJs:* the station says
its DJs program their own shows, choosing from a rotation list for
[about half of each show](https://www.kexp.org/about/getting-airplay/). It names KCRW, The Current, WXPN and
WFMU as other excellent stations.

**KCRW Eclectic24, Los Angeles.** Sounds good, but it is a web-only channel, so it does not meet the FM rule.
KCRW's FM signal does (256k AAC, `https://streams.kcrw.com/kcrw_aac`), at the price of a lot of news and
talk. *Watch:* KCRW cut staff in 2025, long-serving music hosts among them.

**The Current 89.3, Minneapolis.** Minnesota Public Radio's AAA station, with many local artists. *DJs:*
[a playlist by the music director, filled out by DJ picks](https://www.yourclassical.org/story/2013/03/27/welcome-to-the-music-library);
that is from 2013. *Where:* it says it is [based in "Minneapolis / St. Paul"](https://www.thecurrent.org/about) and gives
480 Cedar Street, St. Paul, for music sent in (read 26 Dec 2026); the studio is in that building, in St. Paul
([Wikipedia](https://en.wikipedia.org/wiki/KCMP), read 25 Dec for its story). On Air's key and map say Minneapolis.
*Watch:* its parent [cut 30 jobs in 2025](https://current.org/2025/08/apmg-cuts-30-staff-amid-state-federal-funding-cuts/).

**WXPN 88.5, Philadelphia.** University of Pennsylvania; makes World Cafe. Safer in taste than KEXP, and
close to WFUV and The Current. *DJs:* it claims ["handcrafted curation"](https://xpn.org/about); how much the hosts
choose is not confirmed.

**WFUV 90.7, New York.** AAA, close to WXPN. *Watch:*
[it cut five positions in September 2025](https://www.insideradio.com/free/wfuv-restructures-after-loss-of-cpb-funding/article_6b892379-5918-4435-bb6d-66d49a7c352a.html).

**WYEP 91.3, Pittsburgh.** AAA by day. The specialty shows are the draw:
[Dubmission](https://www.wyep.org/show/dubmission) (house, techno, dub) and
[The Grooves](https://www.wyep.org/show/the-grooves) (all vinyl). *Watch:*
[a gap of more than $700,000](https://www.wyep.org/station-news/2025-07-26/wyep-members-federal-funding) in its parent's plan.

**WWOZ 90.7, New Orleans.** Community station: jazz, blues, brass bands, zydeco, gospel, and live broadcasts
from Jazz Fest. No other station here sounds like its city as much. Hosts are volunteers.

**WBGO 88.3, Newark.** Jazz, with close ties to the New York scene. *Stream:* it once sent nothing for 7.9
seconds and then caught up. The player did not stop, but a phone with a small buffer might.

**WNCU 90.7, Durham.** North Carolina Central University's jazz station.

**WQXR 105.9, New York.** The only classical station of those 13. WFMT took its place.

**WUNC 91.5, Chapel Hill.** News and talk, so outside the music criteria. It is there as the local NPR station.
*Stream:* **it did not play in WebKit, the engine behind Safari, on any of 7 tries** (5 AAC, 2 MP3), and played every time in
Chrome. The WebKit was the Linux one, which is not quite Safari: check it on a real iPhone (#252).

**104.5 Dave FM, Helena.** Commercial variety hits on
[KIMO's HD2 subchannel, relayed at 104.5](https://en.wikipedia.org/wiki/KIMO); its group is being bought by
Iliad Media. The lowest bitrate here. It does not meet the DJ rule on any evidence we have.

## Notes: candidates with the strongest case

**WFMU 91.1, Jersey City** (and 90.1, Hudson Valley). Listener-supported, and by its own account the longest
running freeform station in the US. *DJs:*
[each DJ controls the programme](https://www.wfmu.org/about/), with no station playlist or rotation. *For On Air:*
the clearest example of what the site argues for. Some hours will be hard listening, by design.
*Stream:* `https://stream0.wfmu.org/freeform-best-available` (256k AAC) is not on WFMU's own list, so it could
go away; the listed one is 128k. *Songs:* in the stream, with the show's name.

**WPRB 103.3, Princeton.** Freeform, students and community DJs, independent of the university in money and
editorially. *DJs:* its [mission](https://wprb.com/about/) talks of connections "beyond algorithms and AI-slop",
which is On Air's own argument. *Stream:* `https://wprb.streamguys1.com/listen.mp3`; the name says MP3 but it is
96k AAC, the lowest of these. *Songs:* in the stream, and at `playlists.wprb.com`.

**KFJC 89.7, Los Altos Hills.** Foothill College; [volunteers, live DJs, freeform](https://kfjc.org/). Often
far out. *Stream:* use `https://netcast.kfjc.org/kfjc-192k-aac` on the web: it played every time. The better
`https://netcast.kfjc.org/kfjc-320k-aac` failed with a decoding error in Chrome on 3 of 7 tries (WebKit played it
every time). Its [own page](https://kfjc.org/listen/) gives http addresses, but https works, and says the 320k
stream has no audio processing, so it is quieter.
*Songs:* `https://kfjc.org/api/playlists/current.php` gives song, artist, show and DJ as JSON.

**WXYC 89.3, Chapel Hill.** UNC's [student-run freeform station](https://wxyc.org/about), about 150 students
and alumni. Says it was the first station to simulcast its signal on the internet, in November 1994.
*Stream:* `https://audio-mp3.ibiblio.org/wxyc.mp3`. *Songs:* `https://api.wxyc.org/flowsheet/latest` gives
song, artist, album and cover art as JSON; its rows can also be other kinds of entry (`entry_type`). It is not a documented public API. On Air asks its
`/flowsheet?limit=1&page=0` once a minute at most.

**XRAY 91.1 and 107.1, Portland.** Community nonprofit; [80+ local DJs](https://xray.fm/about), and openly not an
algorithm. Not all music: see "A week of real songs". *Stream:* `https://listen.xray.fm/stream`. By far the quietest one measured. *Songs:*
`https://xray.fm/api/broadcasting` gives the show, its hosts and the track with its start time (Portland time) as JSON.

**WMSE 91.7, Milwaukee.** Licensed to the Milwaukee School of Engineering.
*DJs:* [volunteers, mostly in three-hour slots, who program as they wish within their format](https://en.wikipedia.org/wiki/WMSE).
Local/Live has put a Milwaukee band on the air every week since 2005. *Stream:*
`https://wmse.streamguys1.com/wmselivemp3` (tested for 4 minutes, not 10). It plays in browsers,
and on a WiiM. Its server speaks only an older key exchange (AES256-GCM-SHA384, TLS 1.2) that Python leaves off its own
list, so `hosted.check_site --streams` offers the ciphers OpenSSL does; the certificate is checked all the same. *Songs:* its Spinitron page (see "Song data" below).

**KXLU 88.9, Los Angeles.** Loyola Marymount University;
[free-form, by students, faculty and volunteers](http://kxlu.com/about/). *Stream:*
`https://kxlu.streamguys1.com/kxlu-hi`. *Songs:* its Spinitron page. *Power:* 3,000 watts, by
[the station](http://kxlu.com/about/) and [LMU Magazine](https://magazine.lmu.edu/articles/diagram-kxlu/);
[Wikipedia](https://en.wikipedia.org/wiki/KXLU) says 2,900 (all read 26 Dec 2026).

**KALX 90.7, Berkeley.** Students and community volunteers, freeform. *Stream:*
[its own page](https://www.kalx.berkeley.edu/media/live-streaming/) lists MP3 and AAC up to 320k, and FLAC, all on
port 8443. Measured on 23 Dec 2026: the FLAC is 16-bit 44.1 kHz in Ogg, about 425 to 500k, and the best AAC is 320k at
48 kHz. The house plays the FLAC and the page the AAC. Some office and guest networks may block the port. *Songs:* its Spinitron page.

**KMHD 89.1, Portland.** Jazz "without boundaries", with soul, funk and hip-hop; owned by Mt. Hood Community
College and run with Oregon Public Broadcasting. *DJs:* an old
[job advert](https://geebo.com/jobs-online/view/id/1342511815-kmhd-host-coordinator-/) gives the hosts the job of
programming music. *Stream:* `https://ais-sa3.cdnstream1.com/2442_128.aac`; the name says 128 but it is 256k, twice
WBGO's. *Songs:* a playlist page; the source behind it is not worked out.

## Notes: hip-hop, R&B and rap

From press, Wikipedia and the stations' own pages on 24 Dec 2026, many seen as search results and not opened. "DJ picks" is
the open question for nearly all of them.

**The Drop 104.7, Denver.** Hip-hop and R&B, commercial free, from Rocky Mountain Public Media, which also runs KUVO Jazz.
Calls itself one of six "urban alternative" public stations in the country. *Signal:* it is KUVO's HD2 channel, on 104.7
through [a translator, K284CI, 250 watts](https://radioinsight.com/headlines/204851/104-7-to-drop-in-denver): the same
arrangement as 104.5 Dave FM. *DJs:* named hosts through the day; it
[plays the songs its listeners ask for](https://www.cbsnews.com/colorado/news/the-drop-1047-radio-station-denver-hip-hop-r-b/).
Who chooses the rest is not said. *Stream:* `https://kuvo.streamguys1.com/kuvohd2-aac-128`; a new listener starts about 10 s behind.
*Songs:* in the stream, `Title-Artist`, with a picture beside it: 19 songs in an hour, all
cut rightly. Between songs it names the station, or the show with its host, which can stand for two minutes,
or, overnight, the show with a long blurb about it. Two shapes are known to be a show: "Show With Host-Host", and "Show-" with a blurb
that says the show's name again, if that name has two words or more. A third has the very shape
of a song ("Radiant Soul Express-DJ Bella Scratch", back five times in 45 minutes on 25 Dec 2026), so it is told by the host's name
(`_SHOW_BY_HOST` in `onair/nowplaying.py`): a host not listed there is still taken for a song. A promo for a show has
that shape too ("Super Soni*Dos-La Molly", 12 times in under 90 minutes on 26 Dec 2026, which looks like one for
La Molly's [Super Sonido](https://www.westword.com/music/super-sonido-celebrates-three-years-on-kuvo-12059516/)): any line
by La Molly is that show (the `show_hosts` trait, #481), on this station only. A recorded show with
its number ("Lake Knight Radio EPISODE 10-Denver DJ School", 26 Dec 2026, from before 9 until after 9:18 Eastern) needs
no list: a word for a show and an episode's number make it one (`_SHOW_EPISODE`). No other rule without a list was
found to be safe: this station plays its current songs again within hours, a recorded show may come only once, and
its site, where a schedule would be, is not read. A song with a hyphen in a name ("You-Lucy Pearl/Q-Tip/Snoop Dogg", 26 Dec 2026) is cut where Apple knows the song (`cut_where_known`, #463).
*Pictures:* they do not tell a
show from a song, since that show had one and a song ("Mashallah") had none. Beside 12 songs, set against Apple's covers on
25 Dec 2026, 5 were the same sleeve; the others were another picture, some perhaps of the artist. So the cover looked up wins and theirs
stands in where there is none. Its site's `robots.txt` turns AI programs away
by name, so nothing is read there and the guide shows one programme around the clock.
Its stream also gives social media names between songs ("@THEDROP303-@SugaBearOnAir", 25 Dec 2026): a line with one on each side is not a song.

**WNSB Hot 91.1, Norfolk.** [Norfolk State University](https://en.wikipedia.org/wiki/WNSB), a historically Black university; urban
alternative since 2019. *DJs:* the morning show is by
[DJ Bee, a turntablist of 25 years](https://wnsbonline.org/2023/01/05/wnsb-launches-new-morning-show-with-dj-bee/).
*Stream:* `https://playerservices.streamtheworld.com/api/livestream-redirect/WNSBFM.mp3`. *Songs:* none found: no text in the
stream and nothing in Triton's feed, so its card would seldom name a song.

**WHPK 88.5, Chicago.** University of Chicago, students and long-time community DJs, who have
["complete artistic and editorial control"](https://whpk.org/about). It says it was the
first station to play hip-hop in Chicago. Rap is a small part of [its week](https://whpk.org/schedule) now: The Essence, one evening, is the show
known to be hip-hop, among jazz, blues, reggae, electronic and more, with empty slots between. *Stream:* `https://whpk-stream.uchicago.edu/stream`. *Songs:* no text in the stream, no Spinitron page.

**KPOO 89.5, San Francisco.** Black-owned, listener-supported,
[run by volunteers](https://sfstandard.com/2023/02/13/kpoo-oldest-black-owned-radio-station-west-coast-san-francisco/). Of the 83
programmes on its Spinitron calendar for 14 to 20 Dec 2026, three were named hip-hop ("Hip Hop For The People"); the rest are mostly soul,
oldies, blues, gospel, salsa and talk. *Stream:* `https://kpoo.streamguys1.com/xstream`. *Songs:* its Spinitron page.

**Not measured:** WHUR 96.3 (Howard University; its stream did not answer), WDKX 103.9 in Rochester (family-owned since 1974,
[among the last independent Black-owned stations](https://thegrio.com/2024/11/02/how-a-black-owned-radio-station-maintained-independence-for-50-years-when-other-media-went-corporate))
and KJLH 102.3 in Los Angeles (Stevie Wonder's). All three are commercial. The sites of WDKX, KMOJ and KTSU refused the page reader.

## Notes: the rest

| Station | What to know | Stream |
| --- | --- | --- |
| WKCR 89.9 | Columbia University; known for jazz. Song and show in the stream. Two silences of 3 s or more in 10 minutes | `https://wkcr.streamguys1.com/live` |
| KDVS 90.3 | UC Davis; calls itself [freeform](https://kdvs.org/about). No song in the stream; Spinitron page | `https://listen.kdvs.org/stream` |
| WREK 91.1 | Georgia Tech students. Very good bitrate, quiet. No song in the stream | `https://streaming.wrek.org/main/320kb.mp3` |
| KVRX 91.7 | UT Austin students, "none of the hits, all of the time". Its page said "KVRX Automation" when we looked, so check how often a person is on | `https://kvrx.org/now_playing/stream` |
| WTUL 91.5 | Tulane. Song in the stream | `https://stream.wtulneworleans.com/` |
| WZBC 90.3 | Boston College. Song in the stream | `https://stream.wzbc.org/wzbc` |
| WHUP 104.7 | Low-power community station in Hillsborough NC | `https://audio-mp3.ibiblio.org/whup-128k` |
| WNXP 91.1 | Nashville Public Radio, since 2020; the nearest in spirit to KUTX. [Local hosts, "handpicked music"](https://wnxp.org/about/). Use the AAC stream: the MP3 beside it is also 96k, is the weaker format, and opened with an advert (see #250). The AAC played in Chrome and WebKit and ran 5 minutes without a stall | `https://wpln.streamguys1.com/wnxpfm.aac` |
| KXT 91.7 | Dallas AAA | `https://kera.streamguys1.com/kxtlive128` |
| WUSC 90.5 | University of South Carolina students, Columbia. Its server answers in an old style (`ICY 200 OK`): browsers played it, but Python's web client refuses it, so the repo's stream check would too | `https://stream.wusc.fm/listen.mp3` |
| WXDU 88.7 | Duke's station, Durham. Its mission gives DJs freedom, but most of its songs were logged by what looks like a robot. 320k MP3, quiet (-24.7), tested for 4 minutes, and it plays in browsers | `https://stream.wxdu.art/wxdu320.mp3` |
| WFMT 98.7 | Chicago classical since 1951, [nonprofit owner](https://en.wikipedia.org/wiki/WFMT); hosts read the advertisements. Twice WQXR's bitrate | `https://wfmt.streamguys1.com/main-source` |

### Could not be tested, or no secure stream found

| Station | Why |
| --- | --- |
| WMBR 88.1, Cambridge (MIT) | On port 8002, same reason. Try `https://wmbr.org:8002/hi` |
| KBOO, WCBN, WRUV, WXNA | No working https stream found; only http ones are listed |

### Looked at and left out

| Station | Why |
| --- | --- |
| WNCW, Spindale NC | Americana and eclectic, but about 48 to 56k |
| KCSM, San Mateo | Its [hosts program their own shows](https://scotscoop.com/behind-a-radio-hosts-microphone/), but only 64k AAC and 96k MP3 streams were listed. Worth another look if a better one turns up |
| HYFIN, Milwaukee | Black music from Radio Milwaukee, but on [88.9 HD2](https://radiomilwaukee.org/discover-music/music-news/how-to-listen-to-hyfin-anytime-anywhere), with the main signal only at night |
| The Vibe, Houston | On [HD2 and HD3](https://radioinsight.com/headlines/289694/ktsu-houston-public-media-partnership-brings-the-vibe-to-kuhf-hd3/), with KTSU's main signal only late in the evening |
| KBCO, Boulder | iHeart; [its DJs mostly do not choose the songs](https://en.wikipedia.org/wiki/KBCO) |
| Radio Woodstock (WDST), WEQX | [Independent](https://radiowoodstock.com/) [commercial](https://en.wikipedia.org/wiki/WEQX) stations that fit; their streams were not tested |
| Radio Paradise, SomaFM, NTS | Web-only |
| FIP, BBC Radio 6 Music | Not in the US |

## What this means for the web player

- **Only https streams play.** The public site's security rule (`media-src https:` in `web/hosted/_headers`)
  blocks http ones, so http addresses from old lists need an https version first.
- **Stations are not equally loud.** The quietest (XRAY, -27.1) and the loudest (WMSE, -10.2) are about 17 dB
  apart. Changing between them can startle someone in headphones. This was one ten-minute sample each. The
  lineup's stations were measured again, several times each, on 28 and 29 Dec 2026: build from
  `docs/station-loudness.md`, not from these figures. The page turns loud stations down (unless the listener turns it off in More),
  by the audio element's volume (#247), which needs nothing from the station but which an iPhone ignores. Doing more than that (turning a
  quiet one up) would need Web Audio, so the station's server would have to allow it (CORS): **WFMU and KFJC do not**.
- **A plain MP3 or AAC stream is the safest choice.** Not every browser plays HLS by itself, and FLAC
  uses far more mobile data.
- **Do not trust names or directories for the bitrate.** WPRB's `.mp3` is AAC, KMHD's `_128` is 256k and WHUP's
  `-128k` is 192k.
- **Some stations start slowly in Chrome**, because they send no head start: WREK 6 seconds, WZBC and WXYC 5,
  WTUL 4. Most others took 1 to 3. The tuning-in motion has to cover that.
- **Song data comes in three kinds**, all tried on 22 Dec 2026. *In the stream:* WFMU, WPRB, WKCR, WTUL, WZBC, WFMT.
  *JSON:* KFJC, WXYC, XRAY. *Spinitron page:* KXLU, WMSE, KALX, KDVS (also WPRB and WZBC): each song on
  `https://spinitron.com/<CALL>` carries a `data-spin` attribute with artist and title, so it can be read as a scraped
  source. Spinitron also has a proper API, for which the station gives the key. WREK, WHUP, KVRX, KXT and
  KMHD: no source worked out yet. WNXP's stream names its songs, after an advert of 12 to 18 seconds; KCRW's is its tracklist API (see "A week of real songs"). WKCR also has a Spinitron page.
- **Song data is read as a guest.** The addresses above are ones we found, not ones the stations promised, so any of them can
  change or be closed. Miles decided on 23 Dec 2026 that nobody has to be written to first. A site that refuses us is
  left alone, never worked around: WFMT's own site turns programs away, and TuneGenie asks them to stay out.

## Do they play outside the USA? (25 Dec 2026, #307)

**No public statement was found that any of the 18 stations, or their stream hosts, blocks or limits listeners
outside the USA. That is not proof that they all play abroad.** Nothing was tried from another country (no VPN,
no proxy, no third party's machine), no stream was tested, and the stations' terms and privacy pages were not
all read. This came from web searches by a session; not every page was opened, so check one before you quote it.

| Station | What is said in public about listeners abroad |
| --- | --- |
| KUTX | [Says it streams worldwide](https://kutx.org/?p=258463) |
| WWOZ | [A 2023 report: stream listeners in more than 195 countries](https://www.wwoz.org/sites/default/files/images/wwoz_2023_local_content_and_service_report.pdf) |
| WXYC | [Has heard from listeners in many countries](https://wxyc.org/about/first) |
| The Current | [Hears from listeners all over the world](https://www.thecurrent.org/feature/2015/01/20/current10-loving-the-current-from-afar) |
| WMSE | [A release says its website serves listeners worldwide](https://urbanmilwaukee.com/?p=404354) |
| WXPN | [A 2021 report: World Cafe reaches the world online](https://backend.xpn.org/app/uploads/2022/10/CPB-FY21-Local-Content-and-Services-Report.pdf) (the programme, not the stream) |
| KEXP | An [international audience online](https://kexp.org/read/2014/9/30/fall-fundraising-drive-you-span-the-globe-with-kexp/) (from a search summary, page not opened) |
| WFMU | [Older press reports listeners abroad](https://www.eweek.com/pt/it-management/making-waves/) |
| WFMT, WKCR | Said to stream worldwide, from search summaries only: not confirmed |
| The Drop (KUVO HD2) | [KUVO speaks of listeners worldwide](https://kuvo.org/about-kuvo); nothing about The Drop itself |
| KALX, WNXP | Offer the stream [beyond FM range](https://kalx.berkeley.edu/faq/who-can-get-kalx/); [countries are not mentioned](https://wpln.org/post/wpln-sister-station-91-one-wnxp-hits-the-airwaves/) |
| WUNC, KXLU, WYEP, WNCU, Dave FM | Nothing found either way |

**The hosts can block, station by station.** StreamGuys (WFMT, KEXP, WWOZ and others)
[offers geo-blocking](https://www.radioworld.com/industry/geofencing-geoblocking). Dave FM's host, SecureNet,
[leaves geo-blocking to the station](https://cir.st/terms-of-service/) and keeps the right to shut out countries
itself, sanctions among the reasons. Nothing found says that either is on by default.

**On the page**, a station that never makes a sound says "Not reaching you", to anyone anywhere (since 30 Dec 2026):
it is likely the listener's location or VPN, or it is just having a bad day. A browser cannot tell which. To learn
which stations are really silent somewhere, ask a listener there.

## How the streams were tested

One connection to each stream at the same time, for 10 minutes, on the evening of 22 Dec 2026, from a cloud
server and not from a phone. WMSE and WXDU were tested later for 4 minutes, WNXP's AAC stream for 5, and WUSC for 1 minute, too short to say anything about drops. The bitrate is the bytes received divided by
the length of the decoded sound. A pretend player started with 3 seconds in hand and noted every time it ran dry.

Then every stream was played for 20 seconds in Chrome 159 and WebKit 27.2, in a page with the public site's own
security rule. All played in both, except KFJC's 320k and WUNC as noted. Each address, redirects included, also passed
the repo's own https rule (`stream` in `hosted/check_site.py`), except WMSE and WUSC as noted.

**Every stream that could be reached had no drops and no stalls in the long test.** That shows they work, not that they are
stable for months. Loudness is the integrated EBU R128 value for those minutes, talk included.

## Still to find out

The open questions and tests are in issue #253; WUNC on an iPhone is #252.

The station facts came from station websites, press and Wikipedia on 22 Dec 2026, and station finances and
staffing change quickly. Check again before quoting any of it in public.
