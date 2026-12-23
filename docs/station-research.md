# Station research: US FM radio where people pick the music

What we know about the stations On Air plays and the ones it could play, and the background on
independent radio that explains them. Gathered on 22 Dec 2026. **This is not a lineup.** Miles
decides that; `onair/stations.py` is the lineup.

To add a station after deciding, follow `.agents/skills/add-station/SKILL.md`.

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
| Freeform | The DJ picks everything | WFMU, WPRB, KFJC, WXYC, KXLU, KDVS |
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

All **measured**, over https, except KALX. "Loudness" is LUFS: closer to zero is louder. "DJ picks" repeats the
evidence in the notes below. The last column is for Miles.

### In the lineup today

| Slot | Station | City | Stream | Loudness | DJ picks | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | KUTX 98.9 | Austin | 192k MP3 | -14.4 | Nearly half | |
| 2 | KEXP 90.3 | Seattle | 160k AAC | -13.2 | All, about half from a rotation list | |
| 3 | KCRW Eclectic24 | Los Angeles | 256k AAC | -14.2 | Not confirmed; web-only | |
| 4 | The Current 89.3 | Minneapolis | 128k AAC | -12.9 | Some | |
| 5 | WXPN 88.5 | Philadelphia | 128k MP3 | -12.3 | Not confirmed | |
| 6 | WFUV 90.7 | New York | 128k MP3 | -12.8 | Not confirmed | |
| 7 | WYEP 91.3 | Pittsburgh | 128k MP3 | -15.4 | Not confirmed | |
| 8 | WWOZ 90.7 | New Orleans | 128k MP3 | -12.8 | Not confirmed; volunteer hosts | |
| 9 | WBGO 88.3 | Newark | 128k MP3 | -13.2 | Not confirmed | |
| 10 | WNCU 90.7 | Durham | 128k MP3 | -11.4 | Not confirmed | |
| 11 | WQXR 105.9 | New York | 128k MP3 | -15.6 | Not confirmed | |
| 12 | WUNC 91.5 | Chapel Hill | 128k AAC | -15.7 | No: news and talk | |
| 13 | 104.5 Dave FM | Helena | 64k HE-AAC | -11.2 | Not confirmed; commercial hits | |

### Candidates

| Station | City | Stream | Loudness | DJ picks | Decision |
| --- | --- | --- | --- | --- | --- |
| WFMU 91.1 | Jersey City | 256k AAC | -19.0 | Everything | |
| WPRB 103.3 | Princeton | 96k AAC | -10.7 | Freeform | |
| KFJC 89.7 | Los Altos Hills | 192k AAC (320k is shaky in Chrome) | -20.3 (the 320k) | Freeform | |
| WXYC 89.3 | Chapel Hill | 128k MP3 | -18.2 | Freeform | |
| XRAY 91.1 and 107.1 | Portland | 256k MP3 | -27.1 | DJ-run shows | |
| WMSE 91.7 | Milwaukee | 128k MP3 | -10.2 | Mostly, within a format | |
| KXLU 88.9 | Los Angeles | 320k MP3 | -20.0 | Freeform | |
| KALX 90.7 | Berkeley | up to FLAC, not tested | | Freeform | |
| KMHD 89.1 | Portland | 256k AAC | -14.8 | Hosts programme music | |
| WKCR 89.9 | New York | 160k MP3 | -23.8 | Not confirmed | |
| KDVS 90.3 | Davis | 128k AAC | -19.4 | Freeform | |
| WREK 91.1 | Atlanta | 320k MP3 | -24.6 | Not confirmed | |
| KVRX 91.7 | Austin | 192k MP3 | -12.1 | Not confirmed; student-run | |
| WTUL 91.5 | New Orleans | 160k MP3 | -14.4 | Not confirmed | |
| WZBC 90.3 | Newton | 128k MP3 | -12.8 | Not confirmed | |
| WHUP 104.7 | Hillsborough | 192k MP3 | -21.1 | Not confirmed; volunteers | |
| WNXP 91.1 | Nashville | 96k MP3 | -12.9 | "Handpicked", by whom not confirmed | |
| KXT 91.7 | Dallas | 128k MP3 | -14.1 | Not confirmed | |
| KCRW 89.9 (the FM signal) | Santa Monica | 256k AAC | -18.1 | Not confirmed; much news and talk | |
| WFMT 98.7 | Chicago | 256k AAC | -13.6 | Not confirmed | |
| WUSC 90.5 | Columbia SC | 128k HE-AAC (1 minute only) | -10.7 | Not confirmed; student-run | |

## Notes: in the lineup today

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
that is from 2013. *Watch:* its parent [cut 30 jobs in 2025](https://current.org/2025/08/apmg-cuts-30-staff-amid-state-federal-funding-cuts/).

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

**WNCU 90.7, Durham.** NCCU's jazz station, and Miles's local one.

**WQXR 105.9, New York.** The only classical station in the lineup. WFMT is the alternative.

**WUNC 91.5, Chapel Hill.** News and talk, so outside the music criteria. It is there as the local NPR station.
*Stream:* **it did not play in WebKit, the engine behind Safari, on any of 7 tries** (5 AAC, 2 MP3), and played every time in
Chrome. The WebKit was the Linux one, which is not quite Safari: **check it on a real iPhone.**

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
and alumni. Says it was the first station to simulcast its signal on the internet, in November 1994. Local.
*Stream:* `https://audio-mp3.ibiblio.org/wxyc.mp3`. *Songs:* `https://api.wxyc.org/flowsheet/latest` gives
song, artist, album and cover art as JSON; its rows can also be other kinds of entry (`entry_type`). It is not a documented public API: ask them first.

**XRAY 91.1 and 107.1, Portland.** Community nonprofit; [80+ local DJs](https://xray.fm/about), and openly not an
algorithm. *Stream:* `https://listen.xray.fm/stream`. By far the quietest one measured. *Songs:*
`https://xray.fm/api/broadcasting` gives the show, its hosts and the track with its start time (Portland time) as JSON.

**WMSE 91.7, Milwaukee.** Licensed to the Milwaukee School of Engineering.
*DJs:* [volunteers, mostly in three-hour slots, who program as they wish within their format](https://en.wikipedia.org/wiki/WMSE).
Local/Live has put a Milwaukee band on the air every week since 2005. *Stream:*
`https://wmse.streamguys1.com/wmselivemp3` (tested for 4 minutes, not 10). It plays in browsers,
but Python cannot make a secure connection to it, so `python3 -m hosted.check_site --streams` would call it broken,
and a WiiM might refuse it too: try one first. *Songs:* its Spinitron page (see "Song data" below).

**KXLU 88.9, Los Angeles.** Loyola Marymount University;
[free-form, by students, faculty and volunteers](http://kxlu.com/about/). *Stream:*
`https://kxlu.streamguys1.com/kxlu-hi`. *Songs:* its Spinitron page.

**KALX 90.7, Berkeley.** Students and community volunteers, freeform. *Stream:*
[its own page](https://www.kalx.berkeley.edu/media/live-streaming/) lists MP3 and AAC up to 320k, and FLAC, all on
port 8443. **Not tested:** the test machine cannot reach that port. Some office and guest networks may block it
too. *Songs:* its Spinitron page.

**KMHD 89.1, Portland.** Jazz "without boundaries", with soul, funk and hip-hop; owned by Mt. Hood Community
College and run with Oregon Public Broadcasting. *DJs:* an old
[job advert](https://geebo.com/jobs-online/view/id/1342511815-kmhd-host-coordinator-/) gives the hosts the job of
programming music. *Stream:* `https://ais-sa3.cdnstream1.com/2442_128.aac`; the name says 128 but it is 256k, twice
WBGO's. *Songs:* a playlist page; the source behind it is not worked out.

## Notes: the rest

| Station | What to know | Stream |
| --- | --- | --- |
| WKCR 89.9 | Columbia University; known for jazz. Song and show in the stream. Two silences of 3 s or more in 10 minutes | `https://wkcr.streamguys1.com/live` |
| KDVS 90.3 | UC Davis; calls itself [freeform](https://kdvs.org/about). No song in the stream; Spinitron page | `https://listen.kdvs.org/stream` |
| WREK 91.1 | Georgia Tech students. Very good bitrate, quiet. No song in the stream | `https://streaming.wrek.org/main/320kb.mp3` |
| KVRX 91.7 | UT Austin students, "none of the hits, all of the time". Its page said "KVRX Automation" when we looked, so check how often a person is on | `https://kvrx.org/now_playing/stream` |
| WTUL 91.5 | Tulane. Song in the stream | `https://stream.wtulneworleans.com/` |
| WZBC 90.3 | Boston College. Song in the stream | `https://stream.wzbc.org/wzbc` |
| WHUP 104.7 | Low-power community station in Hillsborough, near Durham | `https://audio-mp3.ibiblio.org/whup-128k` |
| WNXP 91.1 | Nashville Public Radio, since 2020; the nearest in spirit to KUTX. [Local hosts, "handpicked music"](https://wnxp.org/about/). 96k MP3 at 32 kHz is the weakest sound of the candidates, and it opened with an advert | `https://wpln.streamguys1.com/wnxpfm.mp3` |
| KXT 91.7 | Dallas AAA | `https://kera.streamguys1.com/kxtlive128` |
| WUSC 90.5 | University of South Carolina students, Columbia. Its server answers in an old style (`ICY 200 OK`): browsers played it, but Python's web client refuses it, so the repo's stream check would too | `https://stream.wusc.fm/listen.mp3` |
| WFMT 98.7 | Chicago classical since 1951, [nonprofit owner](https://en.wikipedia.org/wiki/WFMT); hosts read the advertisements. Twice WQXR's bitrate | `https://wfmt.streamguys1.com/main-source` |

### Could not be tested, or no secure stream found

| Station | Why |
| --- | --- |
| WXDU 88.7, Durham (Duke) | On port 8443, which the test machine cannot reach. Try `https://weeping.wxdu.duke.edu:8443/wxdu128.mp3` |
| WMBR 88.1, Cambridge (MIT) | On port 8002, same reason. Try `https://wmbr.org:8002/hi` |
| KBOO, WCBN, WRUV, WXNA | No working https stream found; only http ones are listed |

### Looked at and left out

| Station | Why |
| --- | --- |
| WNCW, Spindale NC | Americana and eclectic, but about 48 to 56k |
| KCSM, San Mateo | Its [hosts program their own shows](https://scotscoop.com/behind-a-radio-hosts-microphone/), but only 64k AAC and 96k MP3 streams were listed. Worth another look if a better one turns up |
| KBCO, Boulder | iHeart; [its DJs mostly do not choose the songs](https://en.wikipedia.org/wiki/KBCO) |
| Radio Woodstock (WDST), WEQX | [Independent](https://radiowoodstock.com/) [commercial](https://en.wikipedia.org/wiki/WEQX) stations that fit; their streams were not tested |
| Radio Paradise, SomaFM, NTS | Web-only |
| FIP, BBC Radio 6 Music | Not in the US |

## What this means for the web player

- **Only https streams play.** The public site's security rule (`media-src https:` in `web/hosted/_headers`)
  blocks http ones, so http addresses from old lists need an https version first.
- **Stations are not equally loud.** The quietest (XRAY, -27.1) and the loudest (WMSE, -10.2) are about 17 dB
  apart. Changing between them can startle someone in headphones. This was one ten-minute sample each, so
  measure again before building anything. Evening them out in the page needs the station's server to allow it
  (CORS). Most do. **WFMU and KFJC do not**, and an iPhone ignores a page's own volume setting, so those two could not
  be evened out without a relay of our own.
- **A plain MP3 or AAC stream is the safest choice.** Not every browser plays HLS by itself, and FLAC
  uses far more mobile data.
- **Do not trust names or directories for the bitrate.** WPRB's `.mp3` is AAC, KMHD's `_128` is 256k and WHUP's
  `-128k` is 192k.
- **Some stations start slowly in Chrome**, because they send no head start: WREK 6 seconds, WZBC and WXYC 5,
  WTUL 4. Most others took 1 to 3. The tuning-in motion has to cover that.
- **Song data comes in three kinds**, all tried on 22 Dec 2026. *In the stream:* WFMU, WPRB, WKCR, WTUL, WZBC, WFMT.
  *JSON:* KFJC, WXYC, XRAY. *Spinitron page:* KXLU, WMSE, KALX, KDVS (also WPRB and WZBC): each song on
  `https://spinitron.com/<CALL>` carries a `data-spin` attribute with artist and title, so it can be read as a scraped
  source. Spinitron also has a proper API, for which the station gives the key. WREK, WHUP, KVRX, WNXP, KXT and
  KMHD: no source worked out yet.
- **Song data needs asking for.** The addresses above are ones we found, not ones the stations promised.
  A polite email first is right, and is also a way to tell a station that On Air exists.

## How the streams were tested

One connection to each stream at the same time, for 10 minutes, on the evening of 22 Dec 2026, from a cloud
server and not from a phone. WMSE was tested later for 4 minutes. The bitrate is the bytes received divided by
the length of the decoded sound. A pretend player started with 3 seconds in hand and noted every time it ran dry.

Then every stream was played for 20 seconds in Chrome 159 and WebKit 27.2, in a page with the public site's own
security rule. All played in both, except KFJC's 320k and WUNC as noted. Each address, redirects included, also passed
the repo's own https rule (`stream` in `hosted/check_site.py`), except WMSE and WUSC as noted.

**Every stream that could be reached had no drops and no stalls in the long test.** That shows they work, not that they are
stable for months. Loudness is the integrated EBU R128 value for those minutes, talk included.

## Still to find out

- [ ] How much the hosts choose at WXPN, WFUV, WYEP, WWOZ, WBGO, WNCU and WQXR. Asking them is the only sure way.
- [ ] How many hours a day are automated at the student stations, above all at night and in holidays.
- [ ] KALX, WXDU and WMBR, from a home network and from mobile data.
- [ ] WUNC on a real iPhone: it is in the lineup now and may be silent there.
- [ ] A 24-hour test of every finalist, and one on a locked iPhone.
- [ ] Which stations are happy to be played on the site, and to have their song data read.

The station facts came from station websites, press and Wikipedia on 22 Dec 2026, and station finances and
staffing change quickly. Check again before quoting any of it in public.
