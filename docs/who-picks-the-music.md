# Who picks the music: a person or a playlist, music or talk (#274)

Checked on **24 Dec 2026**. The page uses it in two places: the Status screen says who picks now, and the
screensaver says a host "is choosing the music" only where the answer is a person and the guide's show is no
guess from last week (#373; `live.on_and_next`). A host the guide names that is not a person ("Festive Music",
"Rotating DJ") is listed in the station's record in `onair/picking.py` and kept off the cards and both
Guides (#405). Sketches of how
more could look: [`design/drawings/274-who-picks/`](design/drawings/274-who-picks/README.md).

## The short answer

- **No station in the lineup says that any hour of its FM signal is an unattended playlist.** So there is
  nothing On Air could honestly flag as "playlist" today. What it can do is say when a person is picking.
- **A person picks around the clock** on 3 stations: WFMU, KEXP and WMSE.
- **A person picks for much of the day** on 5 more, with hours where nobody says: KUTX, WWOZ, KXLU, KALX
  and The Current.
- **WXYC** can be told as it happens (its playlist names the DJ), **WNCU** only overnight.
- **WUNC** is mostly talk.
- **Nobody says, for any hour, anything we could stand on:** WFMT, WKCR, WXPN, WYEP, WNXP, 104.5 Dave FM and
  The Drop.

## What counts

| Answer | When |
| --- | --- |
| **Person** | The station, or solid reporting, says the DJs or hosts choose what plays, and the hour is one of theirs. Some choose alongside a rotation list, which is noted |
| **Playlist** | Someone says the hour runs from a playlist with nobody choosing |
| **Unknown** | Everything else. A host's name alone does not say who chose the songs, and a missing name does not say a machine did |

A station that calls itself **freeform** counts: the word means that
[each DJ has control of what plays](https://wfmu.org/freeform.html).

General claims about a station ("handcrafted curation", "hosts curate a music experience") do not count:
they do not say who chooses the songs.

## The 18 stations

Hours are the station's own time, from its regular weekly schedule as On Air's guide reads it
(`onair/schedule.py`). Christmas week moves some of them. "Playlist" is empty everywhere, so it has no column.

| Station | A person picks | Unknown | Music or talk | Sources |
| --- | --- | --- | --- | --- |
| KUTX, Austin | Hosted hours, about 6am to 11pm, alongside scheduled songs | "KUTX Music Mix", about 11pm or midnight to 6 or 7am, and Sunday evening from 9pm | Music | 1, 2 |
| WFMU, Jersey City | All hours | | Music, with a few talk and drama hours (Techtonic Mon 6pm, Joe Frank Thu 6pm, Ask Alan Fri 6pm) | 1, 3 |
| KEXP, Seattle | All hours, about half from a rotation list | | Music | 1, 4 |
| WWOZ, New Orleans | Named shows, nearly all day | "Overnight Music", from 2 or 3am to 6am most nights | Music | 1, 5 |
| WFMT, Chicago | | All hours. It has hosts; nobody says who chooses the pieces | Music | 6 |
| WXYC, Chapel Hill | Whenever a DJ is logged in its playlist | Hours with no DJ logged (on 23 Dec: none from about midnight to 9am) | Music, with short talk breaks | 7 |
| The Current, Minneapolis | Hosted hours, together with the music director's playlist (stated in 2013) | The holiday music mixer, and anything with no host | Music | 1, 8 |
| WKCR, New York | | All hours. Its schedule names shows, no DJs | Mostly music; "News and Arts" Wed 9pm | 1, 9 |
| WUNC, Chapel Hill news | | The music hours: Back Porch Music (Fri and Sat 8pm to midnight, Sun 8 to 10pm, a named host) and American Routes (Sat 6pm) | **Talk** the rest of the week, BBC World News overnight | 1, 10 |
| KXLU, Los Angeles | DJ shows | "KXLU Archives" and "Replay" blocks, mostly between 2 and 6am | Music | 1, 11 |
| WYEP, Pittsburgh | | All hours. Daytime has named hosts; "WYEP Music" in the small hours has none | Music | 1, 12 |
| WNCU, Durham | Jazz Network Overnight (10pm or midnight to 7am): named, rotating hosts who each bring their own taste | The rest. Daytime shows have hosts, and nothing says who chooses | Music; **talk** weekdays 7pm (Democracy Now!) and Sunday 6 to 10pm | 1, 13 |
| 104.5 Dave FM, Helena | | All hours. Nothing about hosts or automation anywhere | Music | 14 |
| WMSE, Milwaukee | All hours | | Music | 1, 15 |
| WXPN, Philadelphia | | All hours. Daytime has named hosts; "WXPN Overnight" is described only as a curated mix from its library | Music; some interview shows | 1, 16 |
| KALX, Berkeley | DJ shows | "Overnights", from about 1 to 3am to 6 or 7am | Music; short campus talk (Tue and Thu 9am) | 1, 17 |
| WNXP, Nashville | | All hours. Daytime has named hosts; "Music Mix" at night has none | Music | 1, 18 |
| The Drop, Denver | | All hours. It has named hosts, some of them DJs; nobody says who chooses the songs | Music | 19 |

## Sources

All read on 24 Dec 2026. "Station" means the station's own words; they are a claim, not proof.

1. The station's schedule, as On Air's guide reads it (the source for each station is in `GUIDES` in `onair/schedule.py`).
2. Reporting: [hosts select close to half](https://barrettmedia.com/2026/10/09/how-kutx-turned-connection-into-ratings/) (read on 22 Dec for `station-research.md`).
3. Station: [each DJ controls the programme, no playlist or rotation](https://wfmu.org/about/).
4. Station: [DJs programme their shows; the music director sets a rotation they pick from](https://www.kexp.org/about/getting-airplay/) (page dated Feb 2025). It does not say whether nights are live.
5. [Volunteers, mostly playing their own collections](https://en.wikipedia.org/wiki/WWOZ). wwoz.org refuses the page reader and was not read.
6. [Hosts listed](https://en.wikipedia.org/wiki/WFMT). wfmt.com refuses automated reading and was not read.
7. Station: [each set is put together by a DJ](https://wxyc.org/programming). The hours come from [its playlist feed](https://api.wxyc.org/flowsheet).
8. Station's parent: [a playlist by the music director, filled out by DJ picks](https://www.yourclassical.org/story/2013/03/27/welcome-to-the-music-library). Old.
9. [Nothing on how playlists are chosen](https://en.wikipedia.org/wiki/WKCR-FM). The station's own site refused.
10. Station: [Back Porch Music and its host](https://www.wunc.org/show/back-porch-music).
11. Station: [on air round the clock, run by students, faculty and volunteers](http://kxlu.com/about/), and its [schedule](https://kxlu.com/schedule/). Freeform per `station-research.md`. "Live round the clock" sits oddly beside the archive blocks.
12. Station: [schedule](https://wyep.org/schedule). Nothing on who chooses.
13. Station: the Jazz Network Overnight page ([show](https://www.wncu.org/onair/jazz-network-overnight/)). It is [WFMT's syndicated jazz service](https://radionetwork.wfmt.com/?p=79) by the same four names (the second page seen in search results, not opened).
14. [KIMO's HD2 channel](https://en.wikipedia.org/wiki/KIMO) and the [station's page](https://1045davefm.com/).
15. [Most DJs programme as they wish](https://en.wikipedia.org/wiki/WMSE); station: [volunteer staff](https://wmse.org/about/).
16. Station: [about](https://xpn.org/about), and the overnight description in its programme list.
17. Station: [KALX broadcasts freeform radio 24 hours a day](https://www.kalx.berkeley.edu/about/philosophy/). The page
    does not say in other words who chooses, and names nobody for the overnight hours. Those hours are from the
    station's calendar, not from a page of its own: its schedule page shows no listings to an automated reader, and
    Spinitron, which holds the calendar, turns AI programs away in its `robots.txt` (both 26 Dec 2026), so it was
    not opened again. From 1am is from the reading of 25 Dec for the station's story; on 26 Dec On Air's own guide had
    "Overnights" from 2am to 6am on Sunday 27 December, and none on Monday the 28th.
18. Station: [local hosts "curate a music experience"](https://wnxp.org/about/), and "handpicked music": general
    claims, so they do not count. Nothing else read says the hosts choose the songs (the Nashville Scene's
    article on the launch refused the request and was not read).
19. Reporting: [it plays the songs its listeners ask for](https://www.cbsnews.com/colorado/news/the-drop-1047-radio-station-denver-hip-hop-r-b/)
    (seen in search results, not opened). Its own site turns AI programs away in its `robots.txt`; its page of shows had been read
    before that was noticed, and names hosts but not who chooses.

## What On Air could tell by itself

| From | It tells | It does not tell |
| --- | --- | --- |
| The guide's schedule | Whose hour it is, where a host is named (some stations put the name in the show's title, so the `host` field alone misses them) | Whether that person chose the songs |
| The titles of unattended-looking hours ("Music Mix", "Overnight Music", "KXLU Archives", "Overnights", "WYEP Music", "WXPN Overnight") | That an hour has nobody named | That it is a playlist |
| WXYC's playlist feed | Which DJ is on, as it happens | What plays between DJs |
| `kind: programme` in the now-playing feeds | The item is not a song | That it is talk: a music show's name is marked the same way |

So **music or talk** cannot be worked out from the feeds. It is a short list of talk programmes by name.
Listening to the audio could tell (#273).

## What would need upkeep by hand

- One record per station in `onair/picking.py` (#372): which hours a person picks and the day checked.
  The sources stay in this document.
- The titles that mean "nobody named", and the titles that are talk, per station. A renamed show falls
  back to unknown, which is the safe way to be wrong.
- Nothing else: hosts and hours keep coming from the guide.

## How to check it again

1. Twice a year (schedules mostly turn over around January and September), read each station's schedule
   with On Air's readers and look for new titles.
2. Open each source above and see that it still says it.
3. An answer older than a year should be treated as unknown until it is read again. A test can fail on
   the date, as a reminder.
4. A station that joins the lineup gets a row here (`add-station` skill).

## Questions only the station can answer

Nobody has been contacted. #253 keeps the older ones.

| Station | Question |
| --- | --- |
| All with hosts and a rotation (KUTX, KEXP, The Current, WXPN, WYEP, WNXP, The Drop, WNCU by day) | How much of an hour does the host choose? |
| KUTX, The Current, WXPN, WYEP, WNXP, WWOZ | Are the night hours live, recorded by a person earlier, or a playlist? Who builds it? |
| KEXP | Are the night shows live or recorded? (Its DJs programme their shows either way.) |
| WXYC, KALX, KXLU | What plays when no DJ is on, and over winter and summer breaks? Are the archive hours whole past shows? |
| WKCR | Do the DJs choose everything? |
| WFMT | Do the hosts choose the pieces, or a programmer? What runs overnight? |
| WUNC | Does the Back Porch Music host choose every track? |
| 104.5 Dave FM | Is anybody picking, at any hour? |
