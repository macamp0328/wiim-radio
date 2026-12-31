# Change log

What changed in On Air, newest first. It is written for the person using it: what you would
notice, not a list of commits.

Each entry is one version that was merged to main, which is also what the Mac runs. Open pull
requests add a small unnumbered fragment file in `changelog.d/` instead of editing this file
directly; on merge to `main`, GitHub Actions (`Auto Release`) assigns the next version number
(`v1`, `v2` and so on), prepends the entry here, removes the fragment, and publishes the matching
GitHub Release. `python3 release.py` checks both and manages releases.

Planned ideas and open tasks live in GitHub Issues, not here.

## v257 (31 Dec 2026): The last screens can be read on a page zoomed far in

- Fixed: at a browser zoom of 150% and more on a phone, the signal map keeps every station's face and name in its frame. The screensaver's clock no longer lies on the ON AIR sign, and the song and who is choosing it fit under the map. At 200% the line about what comes next gives way; the Guide has it.
- Fixed: at the same zoom, Saved songs and Status no longer write a word one letter to a line, and the password field is wide enough to type in (#580).

## v256 (31 Dec 2026): Cards that keep their song

- Fixed: WKCR's card no longer loses its piece for half a minute and then shows the same piece again. An old line from another show, which the station's stream gives now and then, put the show's name there. The piece now stays through it, for three minutes at most (#567).
- Fixed: KUTX's card no longer drops the song that is playing when a new show begins on the hour, up to three minutes before its end (#568).
- Fixed: The Drop's card no longer shows the programme when the next song has already begun behind a few seconds of the show's name (#568).

## v255 (31 Dec 2026): A page for what changed

- New: **What changed**, a screen behind More (`#/changes`): a short list for listeners, newest first, not this file. One line on it says which version the page is and from what day (#573).
- New: a small dot on its row in More while there is something on it that this device has not seen. The privacy page says that this is remembered.
- Changed: a fragment in `changelog.d/` may end with `For listeners:` and a line or two. The release puts them on that page, so nobody writes a second log by hand.

## v254 (31 Dec 2026): A letter for first-time visitors

- New: the first time you open the public site, a handwritten letter comes up out of the strip and says what this is. A small stick creature disagrees with one line, crosses it out and writes a better one in red. Every station key beside it plays meanwhile. Press "Fair enough" or pull it down and it is gone for good (#571).
- New: "What is this?" in More, on the public site, brings the letter back.
- Changed: what a search engine or a shared link says about the site is now the letter's own plain sentence.

## v253 (31 Dec 2026): The last stations are in reach under "Not reaching you", and a page zoomed far in can be read

- Fixed: while the "Not reaching you" paper is up, the last stations can be scrolled clear of it. Nothing moves when it goes. Escape on a keyboard puts it away.
- Fixed: with a keyboard, Play on the now-playing strip and both Try again keys no longer lose your place when they go.
- Fixed: at a browser zoom of 150% and more on a phone, station names were cut to a letter or two. The stations now stand two to a row, then one, and the words on the bottom keys, the back key and "Nothing playing" fit.

## v252 (31 Dec 2026): The page is lighter on the phone, and the first tap answers at once

- Changed: the ON AIR light glows as before, with far less work for the phone while a station plays. That should be kinder to the battery.
- Fixed: the very first tap on a key no longer waits while the browser sets up its sound. In browsers that allow it, such as Chrome on Android, that now happens in a quiet moment after the page has opened. On an iPhone it is as before.
- Fixed: the Guide opens more smoothly. It no longer works out how to write a time again for every show.

## v251 (31 Dec 2026): A station that will not play says so on every screen

- New: when a station fails while the map, the guide, the screensaver or a list of songs covers the deck, a short message says so: "KEXP is not reaching you. Try another station". Before, only the deck said it, underneath. The map and the screensaver go on saying it until you pick another.
- Fixed: coming back to the page on a phone that allows no sound without a tap no longer downloads the station's stream in silence.
- Fixed: an address that was cut short in a message (one that ends in "%") opened an empty page. It now opens the deck, or the list of songs.
- Fixed: "Travel with Rick Steves" and "The Middle with Jeremy Hobson" keep their whole name on the now-playing strip.
- Fixed: an answer from the server that is not a list of stations now says "Could not reach On Air" and is asked for again, where the page stayed empty.

## v250 (30 Dec 2026): Truer names on the cards, and sooner

- Fixed: The Current's names with an & or quotation marks in them are whole again: "Pancho & Lefty", David Bowie's "Heroes". They came out cut short or with codes in them, on the card, in the last 10 and in saved songs. The same goes for its hosts and shows. A talk listed there is no longer given to the artist of the song before it.
- Fixed: if The Current ever changes its page, that can no longer hold up every other station for half a minute.
- Fixed: WNXP, WNCU and The Drop naming themselves in their stream is not taken for a song. And bands with names such as "!!!" and "The The" are no longer dropped on the stations that had this rule already.
- Fixed: codes that some stations send in names, such as "&amp;" for &, and apostrophes that went missing, are put right on every station.
- Fixed: on WKCR an old line from another show, left out all through one show, no longer goes on the card and in the last 10 when the next show begins.
- Changed: on the public site each station's card is written as soon as that station answers. One slow station held back all the others, so a new song could show about 25 seconds late.
- Fixed: a fault of On Air's own table is no longer shown on the status page as a station's fault.
- Fixed: a site that says no just after a round has ended is now left alone as it asked, and not asked again a minute later.

## v249 (30 Dec 2026): Casting: Stop stops the TV, and the phone keeps up with it

- Fixed: **Stop** stops the TV when casting from an Android phone. Chrome on Android drops empty values from messages, so the TV was sent a Stop it could not read (#334).
- Fixed: after a reload, or a while in another app, the phone hears the TV again. It used to stay on "tuning" while the TV had long changed the station, and then lose the TV (#334).

## v248 (30 Dec 2026): Share and Last 10 answer from memory for a few seconds

- Changed: on the public site, Share and Last 10 use what the site read a moment ago, as the cards already do, so they answer sooner and the table is read less. A new song still shows in Last 10 as soon as it is on the card.
- Fixed: when YouTube fails to look a song up, the site leaves that song alone for five minutes. The day's searches are then still there for other songs.
- Changed: `/orchestrate` lists Fable 5.2 for the hard parts of a run.

## v247 (30 Dec 2026): WFMT's story says where to give

- Added: the story of WFMT now ends with a link to the station's own giving page. Miles opened it by hand, along with those of WFMU, WWOZ, WYEP, WMSE, WXPN and The Drop, where On Air's tools could not tell for sure that the page was the right one (#173).

## v246 (30 Dec 2026): Casting: no volume control where it does nothing

- Fixed: on a TV that plays through a stereo, "TV volume" did nothing. After one try it now makes way for a line that says to use the TV's own remote (#395).
- New: the TV's diary (`python3 -m tools.cast_trail`) also notes how many phones it has and what it was asked for, never who, so that a lost cast can be looked into (#334).

## v245 (30 Dec 2026): A slow Wi-Fi no longer shows every speaker as off

- Fixed: when the Mac's Wi-Fi was slow, the house page could say every speaker was off for a few seconds while the music played on. A speaker is now shown as off only after it misses two or three looks in a row (#548). One you really switch off can take one look longer to show as off.

## v244 (30 Dec 2026): Station logos no longer come from other companies

- Changed: the logos of KUTX, WFMU, WKCR, WMSE, KALX, The Drop and Dave FM are the same pictures, now kept by On Air itself. Opening the site no longer makes a listener's browser ask TuneIn, Apple or SecureNet for a logo before anything is played (#556). The speakers' presets keep the artwork they had.

## v243 (30 Dec 2026): AI training programs are turned away

- Changed: Cloudflare now refuses programs that collect pages to train AI, Meta's too, instead of asking them to stay away. An AI
  assistant that a person sent gets in as before, and so do search engines, except that Cloudflare's own list asks Baidu and Huawei's
  Petal Search to stay away. Set at Cloudflare on 30 Dec 2026.
- Fixed: `docs/going-live.md` said to put that setting on Block, which would have taken the site out of Google, Bing and Apple
  search. It now says what is really set, and why not Block.

## v242 (30 Dec 2026): Casting to a TV, ready for everyone

- New: a **Cast** button beside More, and on the signal map and the guide where they cover the deck. Tap it to choose a TV; while a TV plays, it leads to the cast's row in More. Google's terms ask for it there, with Google's own icon (#334).
- New: **TV volume** in More while a TV plays. It follows the TV's own remote too (#395).
- New: a TV shows the boombox and the name while On Air loads, where it was blank.
- Fixed: a TV playing WYEP opened a spare connection to the station every few seconds, and needed none of them (#334).
- New: `docs/casting.md`, the steps to publish casting for everyone, with every answer for Google's form.

## v241 (30 Dec 2026): No ad tech, in writing

- New: the public site has a short privacy page at `/privacy`, linked at the bottom of More. It says what is kept (next to
  nothing), that nothing is sold, and which other companies a listener's browser meets.
- New: a `robots.txt` of our own. It turns away ad companies, data brokers and AI training programs by name. Search engines, and an
  AI assistant that a person sent, are welcome. It is a request: polite programs obey it, others need a setting at Cloudflare.
- New: `ads.txt` and `app-ads.txt` say that nobody may sell adverts in On Air's name, and three small files tell programs
  that visitors' data is not sold, that the pages may not be used for data mining, and where to report a security hole.
- New: `SECURITY.md` tells people who find a hole to report it privately.
- Changed: browsers now remember for a year, not 30 days, to visit the site only over a secure connection.
- New: `python3 -m hosted.check_site` looks at all of these on the live site.

## v240 (30 Dec 2026): The accuracy scores no longer trust an old title

- Fixed: the daily "now playing" check holds each card against one connection to the station, which can be handed an old title and keep it for hours. A title now keeps its age over a reconnection, and on a station known to do this (WKCR) one that was already up when the check connected is not counted (#536).
- New: the score sheet says when a station got no score for that reason, and how many minutes were left out.
- Changed: WKCR's scores from 30 Dec 2026 do not compare exactly with the earlier ones.

## v239 (30 Dec 2026): KALX's songs come from KALX

- Changed: KALX's songs are now read from the station's own site instead of Spinitron, which kept refusing the public site and left the key blank (part of #539).
- Changed: KALX gives no start time there, so its key has no progress bar, and a song leaves it 5 minutes after it was first heard.

## v238 (30 Dec 2026): Loud stations now play softer

- Changed: on the public site "Even out loud stations" is now on to begin with, so loud stations play softer and changing station jumps less. To hear them as they are sent, turn it off in More; a device where you had already turned it off stays off (#247).

## v237 (30 Dec 2026): On Air is for every country, and says so when a station does not reach you

- New: a station that never starts says "Not reaching you" to anyone, not only outside the USA: some stations choose
  where they can be heard, so it is likely your location or your VPN, or it is just having a bad day (#307).
- New: when a station that was playing drops and every try to get it back fails, the page asks whether you just turned
  on a VPN. While it is still trying, you get the antenna joke as before.
- Changed: the public site no longer keeps itself to the USA. The Cloudflare rule that did so is switched off by hand
  once this version is live, and kept for an emergency (`docs/going-live.md`).

## v236 (30 Dec 2026): The try-out pollers wait when the Mac has been refused

- Fixed: the two commands that try the public site's poller on the Mac (`hosted.poller` and
  `hosted.local`) asked Spinitron even while the dashboard there was waiting out its refusal. They now
  wait out what it had been refused when they started. Part of #539.

## v235 (30 Dec 2026): A key shows the programme while its songs cannot be had

- Changed: where a station's songs cannot be read for more than a few minutes (Spinitron refusing us,
  or a broken page), its key, the strip and the screensaver now show the programme that is on, not
  "Feed unavailable". "Feed unavailable" is left for when the schedule names no programme either.
  The status screen still says that the source is failing. Part of #539.

## v234 (30 Dec 2026): Saved songs keep their links

- Fixed: songs saved before the last change showed no link while YouTube could not be asked (an expired sign-in). Their age now counts from when the song was saved, so only a link more than 30 days old is left out (#529).
- Fixed: when an old link is left out, the saved list says so, and signing in again brings it back (#529).

## v233 (30 Dec 2026): Play round the back no longer fades while the speakers switch

- Fixed: on **Round the back**, pressing **Play** washed the key out until the speakers had switched. It now stays as it is, as the station keys do (#275).

## v232 (30 Dec 2026): WMSE's card keeps up with its stream

- Fixed: while Spinitron was turning the public site away, WMSE's card went "stale" (and after five minutes
  "Feed unavailable") whenever the DJ talked, though WMSE's own stream was fine. The card now keeps the song
  for its own time and then shows the programme (#273).
- Changed: the public site reads WMSE's stream twice a minute instead of once, so a new song reaches the card
  sooner. Spinitron is asked no more often than before.

## v231 (30 Dec 2026): YouTube matches are checked again after 30 days

- Changed: a song's YouTube link older than 30 days is checked with YouTube before it is shared, saved or shown in the saved list, as YouTube's rules ask. It costs no search. A video that has gone is looked for again, and a saved song waits to be added with the new one (#529).
- Changed: only the video's id is kept of what YouTube answers, not its title or channel (#529).
- Changed: while YouTube cannot be asked, an old link is left out instead of used (#529).

## v230 (30 Dec 2026): More rows that take two lines

- Fixed: on a narrow phone, a More row whose words take two lines (the Screensaver row's "The song, a clock and faces, full screen") now grows to fit them. Its title no longer sits against the top edge and the second line no longer runs into the bottom, and the space above and below is the same as on a one-line row (#511).
- Changed: a "Cast to a TV" row whose line takes two lines grows the same way, so the rows below it move down while it does.

## v229 (29 Dec 2026): An old title no longer takes WKCR's card back

- Fixed: WKCR's stream sometimes goes back to a title that has stood for an hour or more, just after it named a new piece. The card then went back to it too, for up to 15 minutes each time. Now the new piece keeps the card for its time, and then the show's name comes (#273).

## v228 (29 Dec 2026): Even out loud stations

- New: More on the public site has a switch, "Even out loud stations". Turned on, louder stations play softer, so changing station jumps less. It is off until you turn it on. Not on iPhones, which do not let a page set the volume (#247).

## v227 (29 Dec 2026): WKCR's card no longer drops a piece that is still playing

- Fixed: WKCR's stream at times tells On Air no title for a minute or so while a piece is still on, and the card then went to the show's name and back, 15 times in two hours one morning. Now the piece stays (#273).

## v226 (29 Dec 2026): How loud each station runs

- New: a table of how loud each of the 18 stations runs, how far apart they are, and what matching them would
  take, in `docs/station-loudness.md`, with the tool that measures it (`python3 -m tools.loudness`). Nothing on
  the page changes (part of #247).

## v225 (29 Dec 2026): A check or a trial waits as the dashboard does

- Fixed: while the Mac's dashboard was waiting after Spinitron's "too many requests", `dashboard.py --check`
  and a trial dashboard asked its pages anyway. Both now read the dashboard's list, without changing it, and
  wait too. The check marks what it did not ask `--` with how long is left, and does not count it as a
  failure (#525).

## v224 (29 Dec 2026): Long pieces on WFMU and WKCR stay up while they play

- Fixed: a long piece on WFMU left the card after five and a half minutes while it was still playing ("In C" ran for 47). It now stays while the station still names it, for an hour at most (#273).
- Fixed: WKCR's card dropped a Mass or a cantata when the one movement the host had named would have been over. The title now stays while the station names it, 15 minutes at most (#273).
- Fixed: on WYEP, a song that its list named very far ahead could show too early (#273).

## v223 (28 Dec 2026): The Mac remembers that Spinitron refused it

- Fixed: the Mac's dashboard forgot Spinitron's "too many requests" each time an update restarted it, and asked
  at the full pace again at once. It now keeps that in a small file, `refusals.json`, so a restart keeps the
  wait and the slower pace (#524). Just after a restart in the slower pace, KXLU, WMSE and KALX may show no
  song for up to 3 minutes, until their pages are due.

## v222 (28 Dec 2026): Quieter motion in the background

- Changed: on the screensaver and the TV two or three small leaves drift by, in a soft shade of the station's own colour, where there were about fifteen with dark outlines. Snow, petals, dust and fireflies are as few and as soft; the snow stays white.
- Changed: one small thing happens at a time. On the screensaver a note leaves the singing face, a ring spreads from its city, your dot glows as if it had heard it, and then it is quiet for a moment. The signal map has the ring and the dot. The sunburst and the line to your dot move much more slowly.
- Changed: the ON AIR light's pulse and the playing key's lamp are slower and fainter.

## v221 (28 Dec 2026): A cast no longer stutters on some local stations

- Fixed: casting a local station that comes through StreamTheWorld to a newer TV made it drop out again and again, or stay silent for 12 seconds. The TV now gets the whole stream on one line, as it does for other stations (#495).

## v220 (28 Dec 2026): The public site's build is tried before a merge

- Changed: the checks now build the public site's page too, into a throwaway folder, so a change that would only have failed while the site was being put up fails on the pull request instead (#500).

## v219 (28 Dec 2026): Stopping the scrolling keys only stops them

- Fixed: a finger put down to stop the station keys while they scroll no longer counts as a hold or
  a tap, so it cannot open Last 10 or change the station (#506). This covers small keys, and the
  plain list under "reduce motion". Holding a still key opens Last 10 as before.

## v218 (28 Dec 2026): The status screen says when a site refused us

- Changed: where a feed says a site refused us, it now also says when that was ("14 min ago"), not only how
  long is left, so that an old refusal does not look like it was caused by an update (#496).

## v217 (28 Dec 2026): WYEP's songs no longer turn over a minute early

- Fixed: during WYEP's live shows its own song list runs one to three minutes ahead of the sound, more and more as the day goes on, and the card named the next song too soon. The card now learns how far ahead the list is from its last three songs (#273).
- Fixed: after a restart, an old title from WKCR's stream kept taking turns with a long piece on the card. It now shows once at most (#273).

## v216 (28 Dec 2026): Two knobs round the back

- New: on the Mac's page, More opens "Round the back". Turn two knobs (a cup of tea to a boilermaker, a tune you know to
  "What is this?") or switch to Talk, and three stations step out of the speaker. Only its Play key changes the station.
  Where each station sits is hand-picked opinion (#275). The public site does not have it yet.

## v215 (28 Dec 2026): Your state's public radio: every state and DC now has a key

- New: visitors in Mississippi, North Dakota and New Jersey now get the white key for their
  state's public radio: MPB Think Radio, Prairie Public, and WBGO, the jazz station in Newark
  (#480).
- Changed: Georgia's key plays GPB, the statewide network, in place of WABE, and at a much higher
  quality. Wisconsin's plays WPR News, its statewide network, in place of WUWM, at about the same
  quality.

## v214 (28 Dec 2026): Dragging a window no longer stutters on the maps

- Fixed: while a desktop window is dragged wider or narrower, the signal map and the screensaver's map are now scaled, and laid out anew once it is still (#472). Phones are as before.

## v213 (28 Dec 2026): The screensaver lets the phone sleep when nothing plays

- Changed: with nothing playing for 10 minutes, the screensaver no longer keeps the screen awake. While something plays the screen stays lit, and it is kept awake again when the sound comes back (#469).

## v212 (28 Dec 2026): Spinitron is asked less often once it has refused us

- Changed: after Spinitron says "too many requests", KXLU, WMSE and KALX are each asked about every 3 minutes
  instead of every minute, until 6 hours pass with no refusal. A song on those three may show up to 3 minutes
  late in that time, and a short one may be missed. WMSE's stream is still read every minute (#489).
- Fixed: a second refusal in that time now waits twice as long, and not the same 10 minutes again (#489).

## v211 (28 Dec 2026): WKCR's long pieces stay on the card

- Fixed: WKCR names a whole Bach suite by one movement, and the card dropped it after five minutes. It now stays while the station still names it, for 15 minutes at most, or for the length of the named track where that can be looked up (#273).
- Fixed: an old title that WKCR's stream keeps going back to no longer takes the place of the piece that is on, also when it carries the right show's name.
- Changed: the accuracy scores no longer count a title that a station left standing for much longer than a piece of music usually lasts there. WYEP's card was marked wrong for 40 minutes that way when it was right. Some scores go up from this alone, without the cards being any better.

## v210 (28 Dec 2026): The little figures are rare now

- Changed: the little figures are a rare sight. There is one at a time instead of seven all the time: it turns up, does one thing for less than half a minute, and is gone. The first comes a minute or more after you arrive, the next 6 to 15 minutes later, and none while nothing plays (#277).
- Changed: they stand on the face of a key instead of on its outline, are a little smaller, and no longer cover the words around them. The two on Last 10 and the one behind the keys are gone.
- Changed: their shadows stay on the key when they jump, and get smaller and fainter the higher they are.
- New: one that only peeks over the edge of the strip, and a cartwheel if you are lucky. Turn **Little figures** off and on in More, and one comes to say hello.
- Fixed: a figure that ducked or popped up slid over the station's name for a moment. It goes behind its key now.

## v209 (28 Dec 2026): Casting to an older Chromecast shows the station and song

- Fixed: on an older TV, such as a second generation Chromecast, a cast played its sound and the screen stayed empty. It now shows a plain card with the station, the song and the cover (#482).
- New: if drawing the screen fails on any TV, the same card takes its place and the sound goes on.

## v208 (28 Dec 2026): Last 10 turns all the way over

- Changed: turning the paper of Last 10 over, to a station's story or back, now shows the old side
  turning away before the new one turns in, in the same time as before (#471). Turned back in the
  middle, it goes back from where it is.

## v207 (28 Dec 2026): The daily check no longer fails on a site's browser check

- Fixed: when a station's site shows GitHub's machine a "One moment, please..." page, the daily feed check says it could not look from there instead of failing. A new layout, an empty page or an error still fails, and your dashboards still report a guide as failing if they get that page themselves (#490).

## v206 (28 Dec 2026): Stopping the spinning dial only stops it

- Fixed: with bigger keys, a finger put down to stop the dial while it turns is never a hold, so it
  cannot open the Last 10 of a key nobody chose, and the dial no longer jumps to a station under
  the finger (#470). Holding a still key opens Last 10 as before.

## v205 (28 Dec 2026): WNXP's host messages are no longer shown as songs

- Fixed: a message from a host in WNXP's stream, such as "Celia - Back to encore broadcast of TS", is no longer shown as a song, kept in the last 10 or offered to save or share. The key shows the programme instead (#475).
- A real song by an artist who shares a host's name ("AaRON", "Jude") still shows: Apple is asked whether such a song exists. On the public site this starts within six hours of the update, when the schedule is next read.

## v204 (26 Dec 2026): Opening clips counted for The Drop

- Changed: The Drop 104.7 is now recorded as showing no opening clip or advert to a new listener, counted on 26 December over five rounds (#451). Nothing plays differently.

## v203 (26 Dec 2026): Casting to a TV without the small dropouts

- Fixed: the sound on a TV no longer skips for an instant every minute or three (#334). On Miles's SHIELD a
  station's stream stops arriving again and again (8 times in 10 minutes of KEXP), and the page changed over to a
  second one that was a little ahead or behind. Now the TV's page reads the stream itself, and when it stops it
  opens another and goes on from the very next byte. The sound is exactly what the station sends.
- Changed: a cast station starts with about 4 seconds in hand. KXLU, which sends little ahead, starts about 2
  seconds later for it.
- WFMU and KALX do not let a page read their streams. They keep the old way, so a small skip can still be heard there.
- New: `python3 -m tools.cast_trail <address>` reads what the streams of a running cast did lately.

## v202 (26 Dec 2026): A show on The Drop stays out of the songs

The Drop 104.7: a promo for La Molly's show, Super Sonido, is no longer listed as a song.

## v201 (26 Dec 2026): The little figures ride along when you scroll

- Changed: when you scroll the stations, the little figures stay on their keys and ride along with their arms up. They used to duck away until the scroll was over. Those on the strip and on Last 10 carry on with what they were doing.
- New: one that is carried out of sight pops up on the nearest key you can see.
- Changed: a tap on a station key no longer sends them away: whoever stands on it goes down with it. When you hold the key, they still duck to make room for its last songs.

## v200 (26 Dec 2026): Your local NPR station

- New: on the public site, one white key after the last station plays your state's NPR station, "NPR for Colorado" (#38). It is picked from a list of our own by the state your connection comes from, and it never plays by itself. No key where that station is already on the deck, where we have no stream for the state, or outside the USA.
- New: `python3 -m tools.check_local` says which stations on that list no longer answer.

## v199 (26 Dec 2026): The little figures duck and pop up

- Changed: when you press a station key or scroll, the little figures duck behind the ledge they stand on, and pop up near where they were, one after another. They used to be gone from one frame to the next, and to come back at the places they start from.
- Fixed: a little figure that is called off in the middle of a jump drops to the nearest ledge. It used to be back where it had left from.
- Changed: their jumps are one smooth curve, without the hitch at the top, and one that stands on a key glides along when the key moves.
- Fixed: on the screensaver, the sunburst goes out where it had turned to when a station stops, and at night a cover sent back keeps the shadow of the moon on its way.

## v198 (26 Dec 2026): An old song no longer comes back when the dashboard restarts

- Fixed: after a restart, the Mac's dashboard took a title left standing in a station's stream for a new song and showed it for another five minutes (WNXP, "Idioteque", 26 Dec). It now looks in its song log for when that song was first heard. This is for the stations whose streams give no start times: WNXP, WFMU, WKCR, WNCU, WFMT and The Drop (#458).

## v197 (26 Dec 2026): The screensaver keeps its place

- Fixed: when a station changes song, the words of "Also on air" stay where they are instead of all jumping along the bar.
- Fixed: a cover that is sent back while it is still rising turns round where it is, instead of standing there at full size for a moment.
- Fixed: turning the phone keeps the screensaver as it is. It was built again from nothing.
- Changed: when another station comes on, the sunburst fades, and comes back in the new colour out of the new city. The leaves and the snow go on falling meanwhile.
- Fixed: on both maps the route is drawn to its end before the station comes on, and a station's face on the map grows from its middle.
- Changed: the screensaver draws much less while a station is tuned in, which a TV will like.

## v196 (26 Dec 2026): The deck moves better, and does less

- Changed: the ON AIR sign's pulse looks the same and hardly costs the phone anything (it was drawn again on every frame, for as long as a station played).
- Changed: a new song slides the Last 10 list down instead of jumping it by a line.
- Fixed: with bigger keys, turning the phone keeps the dial at its station. It no longer turns under a finger that has just brought out Last 10, moves at the same speed on every screen, and a long title goes on rolling after a nudge.
- Fixed: tapping the cover twice quickly leaves it in its box. Caught on its way up it goes home without a flash of tape, and when the station changes it falls instead of landing on the dial.
- Fixed: on a wide window, two Last 10 papers at once both keep to the column, and holding the key of the list that is open no longer leaves a slip hanging.
- Fixed: a closing screen keeps the words beside its heading ("3 saved") and fades evenly to the end.

## v195 (26 Dec 2026): Screens fold away instead of vanishing

- Changed: a screen (More, the map, the Guide, Status, the screensaver) folds back the way it opened, in a fifth of a second. The deck can be used at once.
- Fixed: going from More to the map no longer shows the deck for a moment in between.
- Changed: a message under the header leaves with a short motion, and takes new words in place when another one comes.
- Changed: the "Signal lost" paper comes up out of a slot above the bottom keys, and goes back into it.

## v194 (26 Dec 2026): WNXP's songs stay up when the public site is updated

- Fixed: WNXP's card on the public site should no longer fall back to the show's name for up to half an hour after an update, or when Amazon moves the site's song reader to another machine. WNXP's stream plays an advert to every new listener, and each new copy of the reader counted as one. Now they all say they are the same listener (#273). That worked when tried from the Mac; from Amazon's changing addresses it shows only once it is live.
- The limit stays: On Air sits through one of those adverts in half an hour at most.
- The first update that brings this in can still cost WNXP's songs for up to half an hour, once.

## v193 (26 Dec 2026): A hiccup in the sound no longer looks like tuning in

- Changed: when a stream stops by itself for a moment, the song and its cover stay. After two seconds the ON AIR sign dims a little and the strip says "Catching up", until the sound is back. The TV holds its picture too.
- Changed: pressing a second station while the first is tuning keeps the dial, and the needle turns round from where it is.
- Fixed: a station that will not start, or Stop in the middle of tuning, no longer blinks the dial away. The needle falls, and the sign goes out from the brightness it had and in its own colour.
- Fixed: at home, Stop stays down until the speakers have really stopped.
- Fixed: a faded Stop key moves under a finger, and Share stays down while its link is on its way.

## v192 (26 Dec 2026): Songs with a hyphen in a name

- Fixed: on The Drop 104.7 and The Current, a song whose title or artist has a hyphen of its own, such as "You" by Lucy Pearl with Q-Tip, showed as one long title with no artist. On Air now asks Apple which way of splitting the line is a real song (#463).
- Changed: sessions may go on reading Spinitron's pages for research, slowly, though its robots.txt turns AI programs away by name (Miles, 26 Dec 2026, #456).

## v191 (26 Dec 2026): Small motion bugs

- Fixed: on a phone, the Last 10 paper no longer grows by a line as it starts to close.
- Fixed: the key of the station that plays no longer pops up when a little figure lands on it.
- Fixed: the hearts on Save and the arrow on Share play for a tap, and not again when the same song comes back.
- Fixed: "link copied" in Saved songs goes after three seconds, as it does on the Share key.
- Fixed: on a wide window the password panel lifts all the way off the page before it goes.
- Fixed: with bigger keys on a phone on its side, browsers that cannot tie a motion to scrolling no longer show every key turned away and dim.
- New: `npm run check:motion` plays the unhappy paths in a browser and fails when anything jumps, blinks or stays behind.

## v190 (26 Dec 2026): The station stories are on the public site

- New: every station's line to choose by and its story, on the back of its Last 10 paper, are now on impressivelyadequate.com as well as on the Mac's page (#321).

## v189 (26 Dec 2026): The little figures are on the public site

- New: the gang of little figures now lives on the deck of the public site too, not only on the page at home. **Little
  figures**, in More, turns them off (#277).

## v188 (26 Dec 2026): The Drop's numbered shows are shows

- Fixed: a recorded show on The Drop 104.7 that says its episode number, such as "Lake Knight Radio EPISODE 10" by Denver DJ School, now appears as the show on air and stays out of the station's last songs (#410). One already in the list stays until newer songs push it out.

## v187 (26 Dec 2026): The little figures do things together more often

- Changed: instead of once a visit, the gang now does something together every 30 to 120 seconds, a different wait each
  time (#277).

## v186 (26 Dec 2026): The little figures are now a gang

On the page at home, the stick figures on the deck now have big heads and minds of their own. One wears headphones and
goes to the music; they walk, climb, dance, peek from behind the keys and nap after Stop, and every head turns when the
station changes. Now and then they do something together. **Little figures**, in More, still turns them off.

## v185 (26 Dec 2026): Opening clips counted for eight more stations

- Changed: WFMU, WFMT, WXYC, WKCR, KXLU, WMSE, KALX and 104.5 Dave FM are now recorded as showing no opening clip or advert to a new listener, counted on 25 December over five rounds (part of #250). Nothing plays differently.
- New: `python3 -m tools.opening_clips` counts opening clips for a station that is added later.

## v184 (25 Dec 2026): Little figures on the deck, at home

- New: small stick figures now hang about the deck on the Mac's page. Two wander along the tops of the station keys and one sits on the strip (#277).
- New: now and then one of them jumps on a station you have never played and points at it. Only a press on the key tunes.
- New: **Little figures** in More turns them off. They are not on the public site.

## v183 (25 Dec 2026): The bottle is gone from the map

- Changed: the message in a bottle off the Mac's map is gone. It held WFMU's and WWOZ's stories for now; they are on the back of their Last 10 with everyone else's (part of #321).

## v182 (25 Dec 2026): The Drop's shows are no longer taken for songs

- Fixed: "Radiant Soul Express" and "Off The Rails" show as The Drop's shows, with DJ Bella Scratch as the host, and stay out of its Last 10. The stream names them just as it names a song, so On Air goes by the host's name: a host it does not know yet is still taken for an artist. A line already in Last 10 stays until newer songs push it out (part of #410).
- New: when On Air finds no cover of its own for a song on The Drop, the card has the picture the station sends, where there is one.

## v181 (25 Dec 2026): A story for every station

- New: on the Mac's page, all 18 stations have their line to choose by and their story on the back of Last 10. Still not on the public site: read them first, above all WFMT, WKCR, The Drop and Dave FM, which rest on the least (part of #321).

## v180 (25 Dec 2026): Ready for listeners outside the USA

- New: on the public site, someone outside the USA whose station never starts is told "Not reaching you": the page cannot tell why, so try another station. They no longer get the antenna joke (#307).
- New: `docs/going-live.md` says how to open the site to the world in Cloudflare and shut it again, what to check, and when to shut it.
- Changed: the public site notes whether a visitor's country is the USA or not, for that message alone. The country is not stored or logged. The site is not open abroad until Miles switches the rule off.

## v179 (25 Dec 2026): Both maps drawn again

- Changed: the signal map and the screensaver show a real map of the country, with its states, lakes, rivers and mountains,
  made from official map data (#434).
- Changed: on the signal map each station is a dot at its true city with a thin line to its face. The crowded East has its
  faces in a column out at sea, so no line crosses a tangle.
- New: on the screensaver each face stands on a tower like the one it broadcasts from (a wired mast, a skyscraper, a hill, a
  roof), with its colour on the ground as far as its signal reaches. Three of the East are on pins at sea.
- Changed: you are a glowing dot on both maps, in place of the house and "Your house". It takes the station's colour.
- Changed: the strings on the signal map are gone, with the house they were tied to.
- Fixed: on the screensaver a tap between two close faces goes to the nearer one.

## v178 (25 Dec 2026): A station's story, on the back of its Last 10

- New: on the Mac's page, WFMU's and WWOZ's Last 10 start with one line to choose by. Touch it and the paper turns over to the station's story; Back to the songs turns it back. Not on the public site yet (part of #321).

## v177 (25 Dec 2026): The leaves and the snow fall again

- Fixed: on the real screensaver the leaves, snow and petals hung in a row at the top of the screen. Now they fall all the
  way down, also after a phone is turned.

## v176 (25 Dec 2026): The album cover on the screensaver, and on the TV

- New: a new song brings its cover up large on the screensaver, in the map's place, for a little over a minute. Then the map
  is back. A TV you cast to does the same. A song without a cover keeps the map, as before.
- New: the cover comes in from where the sun really is in your sky, or at night the moon when it is out, in its real phase.
- New: the season drifts by while a station plays: snow, petals, leaves or fireflies, never twice in the same way.
- All of it is worked out on the page: your place is sent nowhere.

## v175 (25 Dec 2026): The certificate page and https://onair.local are gone

- Changed: the page on the Mac answers at plain http://onair.local only. The `/https` page, the
  certificate it handed out and https://onair.local are gone (#390).
- Changed: an On Air icon that was added from https://onair.local no longer opens. Remove it, and add
  one from https://impressivelyadequate.com instead: it opens full screen with nothing to set up.
- Changed: if you used https://onair.local, two things now work only on the public site: the
  screensaver keeping the screen awake, and the phone's own Share sheet. On the Mac's page the screen
  sleeps as usual, and Share copies the message.
- Changed: you can remove the On Air certificate from any phone or computer that has it, and delete the
  `certs/` folder on the Mac. The README says where to find the certificate on a phone.
- Changed: Status no longer has a part about HTTPS. Old `https`, `tls` and `trust_proxy` settings in
  `config.json` are ignored. YouTube Music sign-in works as before.

## v174 (25 Dec 2026): The House or Phone switch is gone

- Changed: the two versions of On Air now each play in one place. The page on the Mac plays on the
  speakers in the house, and the public site plays on the phone or computer you open it on. The
  **House** / **Phone** switch at the top is gone from both, and nothing takes its place (#388).
- Changed: to listen on your phone at home, open https://impressivelyadequate.com. The page on the Mac
  never plays a station on the phone or computer it is open on, even if you chose Phone there before.
- Changed: when every speaker is switched off, the strip only says "No speakers are on". The key that
  switched to this phone is gone.

## v173 (25 Dec 2026): WNXP's songs stay up through updates of the page

- Fixed: every update of the public site replaced the program that asks the stations for their songs. WNXP plays an
  advert to each new listener, so the new one had to wait up to half an hour for its songs. An update that changes
  only the page now leaves that program running (#273).

## v172 (25 Dec 2026): Checks that say what went wrong

- Fixed: the check of the public site no longer calls WXYC's schedule wrong when nobody is on air there (#418). A schedule that failed, or another station's empty one, still counts as wrong.
- Changed: when the schedule page of WWOZ, WFMU, KXLU, WMSE or WNXP comes without a schedule in it, the Status screen and the daily feed check say how long that page was and what it was titled, so a redesign can be told from a page that turns programs away (#421).
- Changed: when a version's tests fail, the reason given names the tests, not only their file (#393).

## v171 (25 Dec 2026): The Drop's overnight show is no longer taken for a song

- Fixed: between songs overnight, The Drop's stream gives its show's name and a few lines about it. On Air took that for
  a song called "Urban Alternative Overnights", and now reads it as the show (#410).

## v170 (25 Dec 2026): The Drop's social media names are no longer taken for a song

- Fixed: between songs, The Drop's stream sometimes gives the station's and a DJ's social media names. On Air showed
  that as a song, "@THEDROP303" by "@SugaBearOnAir", and now shows no song instead (#425).

## v169 (25 Dec 2026): Casting: no gap when the TV changes to a fresh stream

- Fixed: the TV watches how much sound it has left, and changes over to a fresh stream before it runs out. It used to wait for a warning that some browsers never give, which left a short silence. (#334)
- Fixed: the TV no longer lets go of its second stream at the very moment the first one goes quiet. (#334)

## v168 (25 Dec 2026): The Drop is Denver's big blue bear

- Changed: The Drop 104.7's face on the signal map and the screensaver is now a blue bear in place of
  the record. It is after "I See What You Mean", Lawrence Argent's sculpture that looks in at Denver's
  convention center: made of flat facets, with its paws up on the glass. It pats the glass when you
  tune in.

## v167 (25 Dec 2026): Casting: fewer gaps on the TV

- Changed: when a station's stream stops arriving at the TV, the TV changes over to a fresh one while the old one can still be heard. It used to wait until the sound had run out. (#334)

## v166 (25 Dec 2026): The Drop has a face of its own

- New: on the signal map and the screensaver, The Drop 104.7 is now a record. Its arm hangs beside it,
  and when you tune in the needle drops and the record turns. It was the last station still wearing
  the little radio creature that new stations get.

## v165 (25 Dec 2026): Casting, after the phone was away

- Fixed: when Chrome comes back from the background, the phone looks for the TV again every few seconds for up to half a minute. It used to ask once, and give up after ten seconds. (#334)
- Fixed: a phone whose line to the TV has gone dead asks for a new one, instead of talking into the old one.

## v164 (25 Dec 2026): WKCR's old line and names with something hidden in them

- Fixed: WKCR's stream keeps going back to an old song from another show. While the programme guide has a show that the stream has named too, such a song no longer goes on the card or in the song log: the programme shows instead (#415).
- Fixed: characters that nobody can see, such as one that KEXP's feed had inside "Laufey", are taken out of song, artist, album and show names, so that searches find them (#423).

## v163 (25 Dec 2026): WYEP's card keeps to the song that is on

- Fixed: WYEP's own feed at times names a song that is not being played, and the card believed it for up to a few minutes. When the stream has just moved to a new title and the feed's song would leave that one less than two minutes, the card and the song log now keep to the stream's (#416).

## v162 (25 Dec 2026): Cast to a TV

- New: More has a "Cast to a TV" key on the public site, in Chrome and browsers like it. The TV shows the screensaver and plays the sound, and the phone is the remote. Until it is published with Google it works only on the TVs registered for trying it. Google is asked for nothing until the key is tapped. (#334)
- New: while a TV plays, the strip says which one, Stop and the station keys work the TV, and tapping the key again lets go of it.
- Changed: the public site's security rule lets the page load Google's Cast script, from three folders and nowhere else.
- Fixed: on a TV, the "Also on air" bar moves a whole number of pixels at every frame, for a steadier scroll.

## v161 (25 Dec 2026): The Drop: hip-hop and R&B from Denver

- New: an eighteenth station, The Drop 104.7 from Denver, playing hip-hop and R&B. It is at the end of the deck and on
  the map, and shows the song that is on (#347).
- It is on the page only, so the presets on the streamers stay as they are.
- Its guide shows one programme around the clock: the station's site turns AI programs away, so its schedule is not read.

## v160 (25 Dec 2026): A page for the TV, ready for casting

- New: the public site has a page made for a TV, at `/tv`: the screensaver, large, with nothing to press. It is the TV's half of casting On Air from a phone. Nothing links to it yet and there is no Cast button; an ordinary browser that goes there is sent to the front page. (#334)
- New: when a station's stream is about to run dry on the TV, a second one is started quietly and takes over, so that the sound need not stop.
- Changed: `python3 -m hosted.check_site` looks at the TV's page too.

## v159 (24 Dec 2026): Larger letters on the radio's little screens

- Changed: cities, songs on the station keys, times, tags and other display letters are larger (17 px, from 15), so they read more easily on a phone. The station keys are a little taller for it, and a long title on a key may be shortened sooner: Last 10 has the whole of it.
- Fixed: on some short phones the rows of station keys no longer stand far apart.

## v158 (24 Dec 2026): WYEP's cards wait for the sound again

- Fixed: when WYEP's stream stops changing its song titles, as it did for hours on 24 Dec 2026, the card no longer goes over to the next song up to a minute or so early. It goes by the start times in WYEP's own feed, which are now measured afresh against the sound. The Current is covered too (#273).
- Changed: when the dashboard starts again in the middle of a song, a title left standing in the stream is no longer put on the card and in the song log. In the first or last moments of a song it still can be.
- Fixed: a stuck title no longer comes back on the card when the feed fails or names no song for a moment.

## v157 (24 Dec 2026): Faces on the signal map

- Changed: the stations on the signal map are now the faces from the screensaver, each over its letters, and the one playing sings (#365).

## v156 (24 Dec 2026): A first try at casting to a TV

- New: `python3 -m tools.try_cast` serves a bare test page for a TV and a page to cast it from. It finds out what a real TV does before casting On Air is built (#334). Nothing on the site or the dashboard has changed.

## v155 (24 Dec 2026): The Guide names only people as hosts

- Fixed: the full Guide and the Guide column no longer give "Festive Music", "Rotating DJ", "DJ Trainee" or "KALX Overnights" as a show's host, as the song cards and screensaver already did not (#405).

## v154 (24 Dec 2026): Three hours in the desktop Guide

- Changed: the Guide beside the keys is now a timeline like the full Guide: about three hours, each
  show a bar as long as it lasts, with the hours on top and a red line at now. A small phone on its
  side shows two hours.
- New: press any show in it, not only the one on now, to read about it. The arrow keys move between
  shows.

## v153 (24 Dec 2026): Easier to read names on the now-playing strip

- Changed: the letters on the song or show line of the now-playing strip have a little more room between them, so a DJ's name reads more easily, on a desktop screen above all.

## v152 (24 Dec 2026): WWOZ's titles in small letters

- Fixed: a song that WWOZ's DJ types all in small letters now takes Apple's capitals too ("little sunflower" is "Little Sunflower"). Apple is asked once for such a song, and WWOZ's own length for it stays (#273).

## v151 (24 Dec 2026): Cleaner song and show names

- Fixed: a show nobody has named no longer shows as a date and time ("KXLU 12/24/26, 5:00 AM with KXLU Archives" is now "KXLU Archives"), and a host that only says the station and the show again is left out (#273).
- Fixed: on WFMT the performers no longer end up in a work's title when its album or label has a dash in it.
- Changed: a song typed all in small letters takes Apple's capitals ("little sunflower" is "Little Sunflower"), where Apple was asked for its length anyway and has every word the same.

## v150 (24 Dec 2026): The Guide beside the keys

- Changed: on a wide window the Guide's column is now a block for each station in its colour, with the show on now, when it ends, what is next and how much has gone. Press one to read about the show (#364).

## v149 (24 Dec 2026): How to begin, in plain letters

- Changed: the screensaver's "Tap a face to bring a station in" is in plain letters, no longer handwriting.

## v148 (24 Dec 2026): Lettering with a job each

- Changed: every word you press is now in the round letters, in ordinary capitals and small letters, on the bottom keys, More, the House switch and the Screensaver key.
- Changed: sentences are no longer in capitals, and the small display text is a little bigger, so More, Status and Saved songs are easier to read.
- New: where a person stands by name, it is handwritten: the artist on air, the DJ in the Guide and who is choosing the music.
- Changed: handwriting is now only for people's names and the lists of songs. Notices and hints on paper are in plain letters.

## v147 (24 Dec 2026): The card changes when you hear the song

- Changed: a card now goes over to the next song when it reaches your own ears, not when the station sends it out. Each station starts you 2 to 32 seconds behind, and every stall adds to that; the page keeps count. For The Current, WYEP, WMSE, WFMT, WNCU, WFMU and WKCR, whose streams say when (#273).
- Changed: the accuracy report sees a card as a listener's page shows it, and says how far off On Air's own times are.

## v146 (24 Dec 2026): Keys you can hear

- New: Stop, the station keys and the ON AIR sign have a sound when you press them, picked by ear. One switch in More, "Button sounds", turns them off (#190).

## v145 (24 Dec 2026): No orange icons when nothing is playing

- Changed: the browser tab's icon is a cream key when nothing is playing, and takes the station's colour while one plays, as before (#329).
- Changed: the app icon is the same boombox on a cream background. An app installed from Chrome on Android keeps the orange one until Chrome offers the new icon and you accept. On an iPhone or a computer, or for a plain home screen shortcut, remove it and add it again if it stays orange.

## v144 (24 Dec 2026): Names cut short on a small phone on its side

- Fixed: on a small phone on its side a long station name was cut short beside the new album cover box, and so was the word on the House switch. Under 650 px wide the strip now leaves out the quality badge there, and both names fit (#350).

## v143 (24 Dec 2026): The screensaver claims less

- Fixed: the screensaver no longer says "Festive Music is choosing the music" (#373).
- Changed: it says a host is choosing the music only where the station or reporting says a person picks. Any other host is named with their show, as in "with Mike Vasilikos", and names that are not a person's are left out.

## v142 (24 Dec 2026): Sharper covers

- Changed: where a station names a very small cover kept by Apple or the Internet Archive, the page asks for the larger copy, and shows the small one if the larger is not there (#341).

## v141 (24 Dec 2026): A killed design check closes its browser

- Fixed: a design check that was stopped partway (a timeout, a stopped session, even `kill -9`) left its hidden Chrome running at full speed. It now closes, with its temporary folder, however the check ends, and another check that is running is left alone. The other scripts that start a hidden Chrome do the same (#380).

## v140 (24 Dec 2026): New songs show sooner on the public site

- Changed: the public site looks twice a minute at the stations that allow it, and an open page asks just after there is something new. On those 12 stations a new song waits 40 seconds at most, where it could be 90 (#273).
- Changed: at home, an open page asks as soon as the dashboard has new answers, about every 20 seconds.
- Fixed: the status page says so when a station's own feed fails and its stream stands in for it.

## v139 (24 Dec 2026): Something new to find

- New: something to stumble on, on the page at home. No hints (#321).

## v138 (24 Dec 2026): Song names from whichever source is first

- Changed: for WYEP, WMSE and The Current, On Air now reads the song from the audio stream as well as from the station's own feed, and shows the one that changed last. WYEP's feed was about two minutes late. In a 40-minute test its card was right 88% of the time instead of 55% (#273).
- Fixed: a song the station has already moved on from no longer comes back when its feed is slow.

## v137 (24 Dec 2026): Small phones on their side

- Fixed: on a small phone on its side the station keys showed only as a slice. From 560 px wide it now gets the sideways layout, with whole keys in one row in both sizes. The map covers the whole window there (#350).

## v136 (24 Dec 2026): The album cover has a home of its own

- Changed: the album cover no longer peeks out from behind the strip. The station's logo in the strip is
  now a small box that turns to the cover when a song has one, and back when the song is over (#239).
- Changed: that square is larger: 82 px on an upright phone (it was 50), 100 px on a wide screen.
- New: tap the cover and it is taped up large over the page. Tap it again, press Escape or, in Chrome
  on Android, go Back, and it returns to the box. Stop stays in reach. A tap on the logo still opens the screensaver.
- Fixed: the letters that stand in for a missing logo in the strip are no longer underlined (#355).

## v135 (24 Dec 2026): Status says who picks the music

- New: on the status page, under More, each station now says whether a person picks the music right now, it is talk, or nobody says. It goes by what the stations and reporting say, and never guesses (#274).

## v134 (24 Dec 2026): See who is changing a file before you start on it

- New: `python3 -m tools.overlaps` lists the files that two or more open pull requests or worktrees are changing. With file names after it, it says who is changing those.
- Changed: the design drawings have no shared list any more. Each folder says where it stands, so two new drawings no longer stop each other's pull requests.

## v133 (24 Dec 2026): Many sessions at once get in each other's way less

- Changed: `python3 dev.py check` takes turns. Two sessions run the slow half at a time on the Mac, and a third waits and says so, because tests that are right timed out when many ran together.
- Fixed: `python3 dev.py worktrees --prune` could remove the folder of a session that had just begun. It now leaves every worktree that a program is running in, or that was worked in during the last day.
- Changed: a merge no longer stops the checks of the merge before it, so the public site does not wait longer when several go in together.
- Fixed: the page's tests no longer run out of time on a busy Mac.

## v132 (24 Dec 2026): No more script error on the public site

- Fixed: every visit to the public site logged an error in the browser's console, because Cloudflare put its own bot detection script into the page and the site's security rules refused it. The page now asks Cloudflare to leave it as it is. The security rules are as strict as before, and nothing has to be changed at Cloudflare (#374).

## v131 (24 Dec 2026): The bigger keys turn like a real dial, and the rest of the page grows with them

- Changed: **Bigger station keys**, under **More**, is now **Bigger keys and text** (#346). With it on, the buttons and words
  on the rest of the page are about an eighth larger too: the top row, the strip, the bottom keys, Last 10, the Guide, More,
  Saved songs and Status. On a narrow phone, and on one on its side, the top row stays as it was.
- Changed: a harder flick now turns the dial past more stations, and it comes to rest on one in a single movement.
- Fixed: the buzz on an Android phone comes as a station reaches the needle, not halfway there.
- New: slide a thumb along the scale beside the bigger keys to run through every station.
- New: a song title too long for its bigger key rolls by, line by line. The needle flicks as stations pass.

## v130 (24 Dec 2026): The More key opens and closes

- Changed: on a wide window the More key stays down while More is open beside the deck, and
  pressing it again closes More. "Back to the deck" is still there (#361).

## v129 (24 Dec 2026): A running score for "now playing"

- New: GitHub listens to each station whose stream names its songs for 40 minutes a day, at an hour that moves from day to day, and keeps a score for every station in one issue labelled `accuracy`. It adds a comment when a station falls a full grade (#273).
- New: `python3 -m tools.sound_check` holds the cards of the other stations against the sound itself, on the Mac, using the 30-second previews in Apple's catalogue. The sound is never written down or sent anywhere.
- New: `python3 -m tools.grade_now_playing report` says where a late card loses its time: the station's feed, our looks at it, or the listener's own distance behind live.

## v128 (24 Dec 2026): Truer titles on WFMT and WNCU

- Fixed: a long work on WFMT left the key after five minutes. It now stays for as long as the station
  still names it, 90 minutes at most (#273).
- Fixed: WNCU could show a song's version ("12" Version") as its artist (#320).
- Changed: WNCU's songs leave the key by the length the station gives, not after five minutes.

## v127 (24 Dec 2026): Eight more faces on the screensaver

- New: the eight stations that joined have faces of their own on the screensaver (#302): an ice cube for WFMU, a Chicago flag star for WFMT, an old computer for WXYC, a bird for WKCR, a clapperboard for KXLU, a frozen custard for WMSE, an acorn for KALX and a guitar for WNXP.

## v126 (24 Dec 2026): WNXP's songs show on the public site again

- Fixed: the public site rarely named WNXP's songs on a day with several updates (#340). The station plays
  an advert to each new listener, On Air allows itself one in half an hour, and every update to the site
  started that half hour again. Now it does not. Right after an update WNXP can still show only its
  programme, for half an hour at most.
- Changed: the public site sets off fewer of those adverts: never two within half an hour just because it
  was updated.
- Changed: when WNXP plays an advert that On Air did not expect, its songs stay away for half an hour, on
  the Mac too. It used to try again after ten minutes, which set off another advert each time.

## v125 (24 Dec 2026): The conductor runs four workers

- Changed: `/orchestrate` may run 4 worker sessions at a time, up from 3 (Miles, 24 Dec 2026).

## v124 (24 Dec 2026): Nobody on air at WXYC is not a fault

- Fixed: the daily check no longer fails when WXYC's feed answers and every show in it is over. It says "nobody on air" and passes. A failed feed, or one with no show that can be read, still fails (#353).

## v123 (24 Dec 2026): Tests that push stay off GitHub

- Fixed: a test of the release's push could try to reach the real `main` where git rewrites GitHub addresses, as in Claude's cloud sessions. The tests that push to GitHub's address read no git settings from outside (#348).

## v122 (24 Dec 2026): Bigger station keys, on a dial

- New: **Bigger station keys**, a switch under **More**, for anyone who finds the station keys hard to read (#346).
  Each station gets the full width, with a larger name, city, song and logo, and they turn like a dial past a needle.
  Each one clicks into place, and an Android phone lets you feel it. The device remembers the choice.
- Turning the dial never changes what is playing. With "reduce motion" on, the bigger keys are a plain list.

## v121 (24 Dec 2026): A larger, brighter Christmas tree

- Changed: the Christmas tree on a station key is half as large again and brighter, with lit bulbs and a glowing star. It still never covers the station's name.

## v120 (23 Dec 2026): A command that tries the keys on muted speakers

- New: `python3 -m tools.try_keys [slot ...]` presses the page's keys on the real speakers without a sound and says of each whether the right station plays. It refuses when something is playing or paused, and puts volume, mute and groups back however it ends. For after a lineup change (#323).

## v119 (23 Dec 2026): Better pictures for KALX and WMSE

- Changed: KALX and WMSE now show the square icon of their own phone apps, on the lock screen and in the WiiM app, in place of a wide strip and a small 128 px picture (#326).

## v118 (23 Dec 2026): The sleeve behind the radio

- New: when we have the sleeve of the song you are hearing, it stands behind the now-playing strip with only its edge showing. Pull it up or tap it to see it large, and touch anywhere to put it back (#239). On a phone on its side it hangs below the strip.
- Changed: while a sleeve is there, a tap on the very top edge of the strip pulls it out. The rest of the strip still opens Last 10.

## v117 (23 Dec 2026): The map's lines are strings

- Added: on the signal map, the line from each station to your house is a string. Brush a finger or
  the mouse across them and they bend and settle; the one on air never quite rests (#194).
- Added: from off the map (abroad, Alaska, Hawaii), your house stands on a small island in the sea, under your city's
  name (#194).
- Fixed: stations' lines and strings keep off "Your house", as for a listener in the north-east
  (#289). In a few places inland one string still crosses it.

## v116 (23 Dec 2026): How right "now playing" is, station by station

- New: `python3 -m tools.grade_now_playing` listens to stations and compares what On Air says is playing with the titles inside their streams, then grades each one (#273).
- New: `docs/now-playing-accuracy.md` has how "now playing" works today, the first grades with their numbers, and what would help. Nothing about songs or the page has changed.

## v115 (23 Dec 2026): Fewer wrong album covers

- Changed: for 104.5 Dave FM, On Air looks the cover up itself first and uses the station's picture only where it finds none. The station once sent a tribute album's sleeve. Its picture can now come up to a minute after the song (#174).
- Fixed: when On Air looks up the cover for a song the station calls a remix, it no longer takes the sleeve of another version. It takes that remix's sleeve or none. A picture the station sends itself still shows.

## v114 (23 Dec 2026): The station check looks at the logos

- New: `python3 dashboard.py --check` notes a station logo that does not load, is not a PNG or JPEG, is not square or is under 150 px. A note does not fail the check (#326).

## v113 (23 Dec 2026): Two fetches may meet

- Fixed: waiting for a deploy no longer fails, and the dashboard no longer reports a problem, because two sessions asked GitHub for the newest version at the same moment. The one that lost tries again a second later, up to twice (#324).

## v112 (23 Dec 2026): Only the stations have colour

- Changed: a colour on the page now means a station (#228). The page's own keys are cream, Stop
  alone is a dark red, the chosen side of a switch is white and pressed in, and a saved heart is
  dark. On the map and the screensaver the route takes the colour of the station that is playing.

## v111 (23 Dec 2026): The right station, the right show

- Fixed: when the stations have just changed, a tap on a page that still shows the old ones no longer starts another station in the house. The page says that the stations have changed and shows the new ones.
- Fixed: WNXP's card no longer keeps the name of a show that has ended while its stream opens with adverts.
- Fixed: on the public site, the two programs that read songs and schedules always leave 10 seconds between them at Spinitron, and a short fault in the site's own table no longer throws away a song that was read.

## v110 (23 Dec 2026): Come back to the station you were listening to

- New: open the page again and the station you last played on this phone or computer starts again.
  Where the browser will not allow sound without a touch, it waits with a Play key (#297).
- After Stop it stays stopped, and the strip says which station was last. Nothing is ever started
  in the house, and the choice is kept only on your own device.

## v109 (23 Dec 2026): What to look at after a lineup change

- New: the written procedure for changing stations now also says what to check once the change is live, from the day the 17 stations went up (#257).

## v108 (23 Dec 2026): The other door has a lock

- New: the public site also has an address of Cloudflare's own, ending in `.pages.dev`, where the request limit and "Only the USA for now" do not count. Once Miles has stored one secret, the stations and songs answer there only to GitHub's check after a deploy (`docs/going-live.md`, step 8, #310).
- Same as before: `impressivelyadequate.com` never needs that secret, and no deploy is taken back because it is missing.

## v107 (23 Dec 2026): The guide and the status page follow a station too

- Fixed: when stations change places while a page is open, the show you tapped in the guide, the feed you opened on the
  status page and a switch the house has begun stay with their station, not with its old key (#257).

## v106 (23 Dec 2026): Shorter rounds on the hosted site

- Changed: the hosted site looks for cover art while it waits its turn at Spinitron, not after, so each round takes less time (#316).

## v105 (23 Dec 2026): The browser tab's icon takes the station's colour

- New: while something plays, the little key in the browser tab turns the station's colour with its lamp lit, for this phone and for the house. Stopped, it is orange with the lamp dark (#254).

## v104 (23 Dec 2026): Seventeen stations

- New: eight stations. WFMU (Jersey City), WFMT (Chicago), WXYC (Chapel Hill), WKCR (New York), KXLU (Los
  Angeles), WMSE (Milwaukee), KALX (Berkeley) and WNXP (Nashville), each with its songs, its colour, its
  place on the map and, except WFMT, its programme guide (#257).
- Changed: the order is mixed on purpose, so moving along the keys feels like turning a dial.
- Changed: KCRW Eclectic24, WFUV, WBGO and WQXR have left. Songs saved from them stay saved,
  and everything measured about them is kept, so any of them can come back.
- Changed: until the presets on the streamers are written again, a preset pressed on a streamer or in the
  WiiM app still starts the old station of that number. The keys on the page play the right one.
- New: KALX plays in lossless FLAC in the house and in AAC in a browser, and the strip says which.
- New: a written procedure for every change to the lineup: add, swap, move, remove or bring back a station.

## v103 (23 Dec 2026): An open page follows its station

- Fixed: when the stations change while a page is open, the page keeps the right key lit for what you hear, even when
  that station moves to another key. The sound does not stop. If the station has left On Air, it stops and says so (#257).
- Fixed: Play on the lock screen after a Stop goes back to the station you had, not to whichever has its key now.

## v102 (23 Dec 2026): Spinitron turns that fit the round

- Fixed: the hosted site no longer starts a request for a song when there is unlikely to be time to keep the answer (#257).

## v101 (23 Dec 2026): A station that leaves keeps its songs

- New: when a station is taken out of the lineup, the songs on file for it are kept for good, on the Mac
  and on the public site. If it is added back one day, its Last 10 goes on from them (#257).
- Same as before: a station on the air keeps a month of songs. Saved songs, sleeves already found and
  YouTube links never depended on the lineup.

## v100 (23 Dec 2026): The guide knows the site is open

- Changed: the guide to running the public site says that it is open without a password, and lists the Cloudflare settings made on 23 Dec 2026: a limit on requests, only the USA for now, no email from this domain, and DNSSEC (#281, #283).

## v99 (23 Dec 2026): A command for trying out a new station

- New: `python3 -m tools.try_station <stream-url>` tells in about a minute what it takes to build a station: whether phones can play it, its codec and bitrate, the text in the stream, whether it opens with a clip, its loudness and the hues still free. With `--wiim` it also plays it on the house streamer, muted, and puts things back (#257).

## v98 (23 Dec 2026): Readers for the songs of eight more stations

- New: On Air can read what WFMU, WKCR, WFMT, WNXP, WXYC, KXLU, WMSE and KALX say they are playing.
  Nothing on the page changes yet: the stations themselves come in with the new lineup (#257).
- New: it is a gentle guest. Each of these sources is asked once a minute at most, Spinitron with 10
  seconds between two requests as it asks, and a site that refuses is left alone for longer each time.
- Changed: WNCU's stream is asked for its song once a minute at most, also while the page is open, and
  On Air says who it is when it reads the text in a stream. It used to call itself VLC.

## v97 (23 Dec 2026): A page left open picks up the newest version

- Fixed: a phone that kept On Air open for days stayed on the old page. Now, when you come back to it
  and this phone isn't playing anything, it quietly loads the newest version (#304). It never
  interrupts music, and you stay on the same screen. Pages opened before this version still need one
  reload by hand.

## v96 (23 Dec 2026): A new top for the README

- Changed: the README now opens with what On Air is, a link to the site and one picture, for someone who has never seen it. Running it at home follows (#282).

## v95 (23 Dec 2026): The site can be opened without its password

- New: `python3 -m hosted.deploy open` lets everyone in without the password, and `python3 -m hosted.deploy shut` asks for it again, the same one as before (#280). Until you run the first, nothing changes: the site stays shut. A later merge keeps it the way you left it.
- Changed: the check after each deploy knows which way the door is meant to be, and takes back a version that leaves it open by mistake. `python3 -m hosted.check_site` asks for no password on an open site.
- Fixed: `python3 -m hosted.autodeploy wait` no longer says that a merge changes nothing when its new page is only slow to arrive (#286).

## v94 (23 Dec 2026): WUNC plays in Safari

- Fixed: WUNC was silent in Safari on the public site, iPhones included. Its host sent Safari on to a plain `http` address, which the page may not play. The page now asks for the same stream at an address that stays on `https`. The sound is unchanged, and so is what the WiiM presets hold (part of #252).
- Changed: `python3 -m hosted.check_site --streams` now asks every station as Safari on iPhone as well as Chrome on Android, at the addresses the page really plays.
- Changed: an `/orchestrate` run may have three workers at a time, up from two.

## v93 (23 Dec 2026): How many listen, and for how long

- New: the public site keeps totals of how much it is listened to (#270): plays begun and how many listen at once, for each station and quarter of an hour, and how many plays last 3 minutes, 30 minutes and 2 hours. Totals only, kept for a year. Nobody is named, and nothing new shows on the page.
- New: `python3 -m hosted.totals` prints them for the last days against the launch goal. It needs your AWS sign-in and only reads.
- Changed: at most 20 listeners are counted from one address at once, so that nobody can make a crowd up. The address itself is never kept.

## v92 (23 Dec 2026): A face of its own for every station

- New: every station has its own face on the screensaver (#195), a thing from its town, such as a
  bat for Austin, a coffee cup for Seattle or a cracked bell for Philadelphia. It sings while its
  station plays. A station nobody has drawn gets a little radio creature.
- Changed: on the screensaver, a face that has to stand far from its city goes out to sea where
  there is room, instead of over another state.
- Fixed: for a listener in the north-east, on a screen 390 px wide or more, New York's faces no
  longer stand on New England and no station's line runs through "Your house". The house may stand
  further out, with a line back to where you are.

## v91 (23 Dec 2026): The design drawings are in the repository

- New: the drawings made for looks that were still open are in `docs/design/drawings/`, with every picture, what each option gains and costs, and what was picked. New drawings are kept there too.

## v90 (23 Dec 2026): Stop on every screen

- New: the red Stop key stays in the same corner over More, Status, Saved songs, the map, the Guide, Last 10 and the screensaver. It stops the sound and leaves you where you are (#237).

## v89 (23 Dec 2026): One deck on every screen

- Changed: the station keys and the control keys are stacked the same way on every screen, with what is playing between them. A phone on its side shows the stations in one row you slide, and the deck never scrolls up or down (#193).
- Changed: a wide screen has a thin Guide list beside the deck instead of the map. The map is under More (#193).
- Changed: one list of a station's recent songs: the Last 10 key, or holding a station key, puts it where the Guide was. "Just played" is gone (#241).

## v88 (23 Dec 2026): Listener numbers on the map, and the Screensaver key off "Your house"

- New: on the public site, the signal map and the screensaver show a small number by each station
  that somebody is listening to (#278).
- Fixed: the Screensaver key on the signal map no longer covers part of "Your house" (#266).

## v87 (23 Dec 2026): Santa hats on the map and the screensaver

- New: a station that wears the Christmas tree on its key now also wears a Santa hat, on the signal
  map and on the screensaver. Every station's hat is different, and the playing one's bobble swings (#279).

## v86 (23 Dec 2026): The Christmas tree makes room

- Changed: the Christmas tree on a station key now sits at the top left, over the edge of the logo, so the number of listeners is always at the top right.

## v85 (23 Dec 2026): Who else is listening

- New: on the website, a station's key shows how many are listening to it right now, counting only phones and browsers that are really playing it. It is a number and nothing else: no address, no account, nothing that follows anyone from one day to the next.

## v84 (23 Dec 2026): Fewer sleeves missed for much played songs

- Fixed: a song with a great many live recordings no longer goes without its sleeve because of which of them MusicBrainz happened to send back.

## v83 (23 Dec 2026): Nights that do not wait for a click

- Changed: when Miles is away, `/orchestrate` merges nothing, because every merge asks him first and holds up everything else until he answers. Finished work waits for him, tested together.
- Changed: each worker gets its whole list before he goes, and every kind of command is tried while he is still there.

## v82 (22 Dec 2026): The antenna joke for every station on the air

- Changed: when the signal is lost, every station that is really on the air now gets the antenna joke, The Current too (#206). KCRW Eclectic24, which is web-only, gets none.

## v81 (22 Dec 2026): The Guide names WBGO's hosts

- New: WBGO's shows in the Guide say who is hosting them, as the cards already did (#198).
- Changed: a card no longer repeats a host the show's name already holds, such as "The Dave Koz Radio Show with Dave Koz".

## v80 (22 Dec 2026): WBGO's song and artist are the right way round

- Fixed: when WBGO's own feed names no song, the card reads it from the stream, which puts the title first. It no longer swaps the two (#221).
- Fixed: a stream that says "Advert - Advert" (seen on WQXR) now shows the programme, not a song called Advert, and nothing goes into the song history.
- Fixed: The Current's back-up reading splits "Title-Artist" into song and artist, and no longer shows the station's own name as a song.

## v79 (22 Dec 2026): Shared links show the picture

- Fixed: a link to the public site names its card picture by full address, so apps that preview links can show it (#225).

## v78 (22 Dec 2026): The browser tab says what is playing

- New: the browser tab, and the window of the installed app, show the song, artist and station while something plays, on this phone or in the house, also while the tab is in the background (#254).

## v77 (22 Dec 2026): The station keys hold still

- Fixed: no station key moves when a station starts or stops. The row peeking in at the foot no longer shrinks for a moment, and at rest it is now full size. Keys still come in as you scroll (#236).

## v76 (22 Dec 2026): More Christmas songs recognised

- Fixed: about a hundred more Christmas songs wear the tree, found by reading what the stations have played this season, and a few songs that only sound like Christmas ones by name no longer do (#249).

## v75 (22 Dec 2026): Only tested changes can reach main

- New: `python3 -m tools.protect`, run twice by Miles with a release in between, makes GitHub itself refuse anything on `main` but a pull request whose checks passed. No approval is needed. `python3 -m tools.protect off` undoes it. (#125)
- Changed: the release job can push with a key of its own, which only it can use. Until the set-up is done, it pushes the way it did.

## v74 (22 Dec 2026): A merge puts itself on the public site

- New: once the set-up is done (`python3 -m hosted.deploy github`, five minutes, once), GitHub puts each merge that changes the public site live by itself, a few minutes after its checks pass. A merge that changes nothing there puts nothing up.
- New: if the live site is not well afterwards, both halves go back to the version before by themselves.
- New: anything that would delete or replace something, touch the song log or change permissions on AWS stops before it starts and waits for Miles.
- New: `https://impressivelyadequate.com/build.json` says which commit is live, and `python3 -m hosted.autodeploy wait` waits for a merge to get there.
- Changed: on `main`, the checks of the page always run, whatever the merge changed.

## v73 (22 Dec 2026): A tree for the Christmas song on now

- Changed: a station wears the Christmas tree as soon as the song on now is Christmas music, however few songs it has played. A station that mostly plays Christmas music still keeps it between songs (#243).
- Fixed: more Christmas songs are recognised, among them the Christmas part of Handel's Messiah and the Hallelujah chorus.

## v72 (22 Dec 2026): A lint failure is found before the push

- New: `python3 dev.py check` runs ruff and actionlint (for the GitHub workflow files) when they are installed, and says how to install them when they are not (#220).
- Changed: ruff also looks for likely bugs, CI lints the workflow files, and each tool's version is pinned in one file that CI and `dev.py` both read.
- Fixed: a test no longer reads the real `deploy.json` (#217), and the release tests pass where git has `safe.bareRepository=explicit` (#214).

## v71 (22 Dec 2026): Hold a station key and its last 10 come out of it

- New: hold a station key and a slip of paper slides out of it, comes free, rolls up, flies over and unrolls as that station's last 10 songs, as one piece of paper. Closing sends it back into its key (#169).
- New: every tap shows a sliver of that paper for a moment, so the hold is there to be found. A phone gives a small buzz when the hold is done.
- Changed: a key let go after 0.3 seconds but before the list opens no longer starts the station, and neither does a finger that slid off the key.
- Fixed: lifting the finger that opened the list could press a Save or Share key that had come to lie under it.

## v70 (22 Dec 2026): The page says when it cannot reach its server

- Fixed: a first visit to the public site while its server does not answer now says "Could not reach On Air." under the dark ON AIR sign, not an empty page, and comes to life by itself when the server is back (#232).
- Fixed: at home, a page that loads with no answer from the Mac says "Dashboard server not reachable." over the empty tray.
- Fixed: on the narrowest phones the ON AIR sign no longer grows a little as the public site loads.

## v69 (22 Dec 2026): The orchestrate runbook learns from its first run

- Changed: `/orchestrate` now says how to take over from another conductor, when a worker can be started, to test two page changes together before merging, and how to go about the public site.

## v68 (22 Dec 2026): The budget alert counts only what On Air uses

- Fixed: in an AWS account with other things in it, the $1 alert went off for those and then said nothing about On Air. It
  now counts only the kinds of service On Air uses. Running `python3 -m hosted.deploy first` again changes the alert
  without asking for the email address (#94).
- New: the going-live list says how to sign in to AWS on a Mac that already has keys for another project.

## v67 (22 Dec 2026): Ready to go live, waiting for the word

- New: everything needed to put On Air at `impressivelyadequate.com` is written and tried on this Mac, and nothing has been created: the go-between from Cloudflare to AWS, a $1 budget alert that comes first, one command to deploy that shows what it will do and asks, and a check to run afterwards (#94).
- New: [docs/going-live.md](docs/going-live.md) is the list to follow, with what each step makes, what it can cost and how to undo it.
- The Mac's page is the same as before.

## v66 (22 Dec 2026): Cover art when the catalogue is busy

- Fixed: MusicBrainz often says it is busy, and three such answers used to leave a song without cover art. On Air now keeps asking, gently, for as long as the song is on, so far more sleeves appear (#174).

## v65 (22 Dec 2026): The page's words fit the computer and the public site

- Changed: on a computer or a tablet the switch says House or Device, and the page says "this device" instead of "this phone". A phone reads as before (#212).
- Fixed: the public site says "Could not reach On Air." on the map and screensaver, instead of talking about a dashboard.

## v64 (22 Dec 2026): The Christmas tree knows more Christmas songs

- Changed: the tree on a station's key now counts carols and songs that never say Christmas, such as "Carol of the Bells", "What Child Is This" and "Little Saint Nick" (#219).
- Changed: a title that is also an ordinary song, such as "River" or "Joy to the World", counts only when the artist or album agrees.
- Fixed: an album by someone called Noel no longer counts as Christmas music.

## v63 (22 Dec 2026): Cover art for stations that send none

- New: when a station names a song but sends no picture, On Air looks the sleeve up in MusicBrainz and the Cover Art Archive and shows it on the lock screen. It shows nothing when it is not sure, and it can take a minute to arrive (#174).
- Fixed: a station sending "RETURN_TO_PROGRAM" between songs no longer shows it as a song.

## v62 (22 Dec 2026): The new page is now On Air

- New: `http://onair.local/` is the new boombox page, and the old pages are gone (#85). Last 10, Save, Share, Guide and Stop are along the bottom. More, at the top, has the screensaver, the signal map, the status page and your saved songs.
- New: on Phone, Pause keeps your station, and a Play key in the strip starts it again.
- New: on Phone, a dropped stream is reconnected by itself, and says the signal is lost only if that does not work.
- New: in the Guide, tapping a station plays it, and tapping a show tells you more about it, with a Play key.
- New: a screensaver with the song, a clock and a face for each station. Tap a face to tune to it.
- Changed: the status page is under More, then Open the status page. `/status` still takes you there, and `/next/` now leads to the front page.
- Changed: the icon on your phone's home screen keeps working, and takes its new picture when Chrome next gets round to it. An icon you added from `/next/` is a separate app, so remove that one.
- Gone: the genre chips (All, Indie, Jazz and the rest).
- Gone: the recent songs that opened inside a card. Hold a station key, or tap Last 10, instead.
- Gone: the row of streamers on the front page. They are under More.
- Gone: the set-up pages in More. YouTube Music set-up is offered from Saved songs and the status page while it is not connected, and the HTTPS page is linked from the status page.
- New: if the page's files on the Mac are ever missing or damaged, it says so in plain words, with how to go back a version.

## v61 (22 Dec 2026): A license, and notices for what the page is built from

- New: On Air is now licensed under the GNU AGPL, version 3.0, and the README says so.
- New: the built page carries `THIRD-PARTY-NOTICES.txt`, with the licenses of the code and fonts inside it.

## v60 (22 Dec 2026): Safer to make the repository public

- New: agents take work only from your own issues and comments (and the station health check), and leave pull requests from forks alone.
- Changed: Claude Code now asks before checking out a pull request, starting a workflow by hand, editing repository settings or fetching a pull request's code.
- Changed: the automatic review refuses pull requests from forks.
- Fixed: a comment by anyone can no longer pass as the automatic review, and a station title can no longer break out of the health check's issue text.
- Removed: the workflow that would have merged Dependabot updates by itself.

## v59 (22 Dec 2026): A shorter guide for coding sessions

- Changed: coding sessions now load a much shorter AGENTS.md and read the detail for one area in docs/agents/ when they need it.
- New: AGENTS.md says where new information goes, so it does not grow back.

## v58 (22 Dec 2026): The hosted site has a password

- New: the hosted site (not live yet) asks for one shared password before it shows anything, and remembers each browser for 30 days (#93). Too many wrong tries from one place have to wait a quarter of an hour.
- New: while it is locked the page shows the deck asleep: the station keys are already in their places, and once the password is right they wake where they are. Typing in the field already stirs them a little, right or wrong.
- New: `python3 -m hosted.auth password` makes the setting for a new password without ever showing or storing it. Changing the password logs everyone out.
- Nothing changes on the Mac dashboard.

## v57 (22 Dec 2026): Each station now carries its FM frequency

- New: the server sends every station's FM frequency, so the tuning dial on the new page's preview can put 88.3 towards the left and 105.9 towards the right, as a car radio would (#189). KCRW Eclectic24 has no frequency of its own, so it uses KCRW's 89.9.

## v56 (22 Dec 2026): The guide keeps what stations say about their programmes

- New: the programme guide now keeps a short description of a show (at most 300 characters) where the station sends one. KEXP, WXPN, WNCU, WQXR, WUNC, WYEP, WBGO and KUTX have them for some or all of their shows (#191).
- Changed: for KEXP and WNCU the guide asks the station one more thing, once a day, to get those descriptions.

## v55 (22 Dec 2026): The hosted site can now answer the page

- New: the hosted backend answers the same questions as the Mac dashboard (stations, now playing, Last 10, Guide, Status and Share), so the new page can run against it (#92). Nothing is on the internet yet.
- New: the hosted site works out the Christmas tree badge for each station, as the Mac does (#183).
- New: `python3 -m hosted.local` tries the hosted backend on this computer.

## v54 (22 Dec 2026): Claude review check no longer goes red on a GitHub hiccup

- Fixed: when GitHub failed to list a pull request's comments, the Claude review check could fail after Claude had already posted its review (#170). It now tries three times, and if GitHub still will not say, it logs that and passes without posting a notice.

## v53 (22 Dec 2026): The hosted site can now watch the stations

- New: the part of the hosted site (#33) that asks every station once a minute what is on, keeps the
  song log, and reads the programme schedules (#91). It follows the same rules as the Mac. Nothing
  is deployed yet, and you will not notice a change at home.
- New: `python3 -m hosted.poller` shows one real round on this computer.

## v52 (22 Dec 2026): A Christmas tree on the stations playing Christmas music

- New: on the new page (at /next/), a station that is playing mostly Christmas music wears a small tree on the corner of its key. It goes up at 6 of its last 10 songs, in late November to early January only.
- New: `/api/now` gives each station a list of badges, with the reason in words, ready for the Last 10 line and the hosted site.
- Changed: where a song's length is looked up, the song log now also keeps Apple's genre for it.

This is part of #34.

## v51 (22 Dec 2026): Claude reviews every push to a pull request

- Changed: Claude now reviews every push to a pull request. Before, it skipped pushes that only changed docs or only merged `main` in, and pushes whose checks failed.
- Changed: the review starts at the same time as the checks, so it arrives sooner.
- Fixed: code could go in without a review when its checks failed, or another push followed quickly, and that next push only merged `main` in.

## v50 (22 Dec 2026): The groundwork for the hosted site

- New: a `hosted/` folder, the start of the radio on the internet (#90, part of #33): how songs,
  the guide and what is on air will be kept, a template for the free AWS services it will run on,
  and tests that need no AWS account. Nothing is on the internet yet, and nothing on the Mac changes.

## v49 (22 Dec 2026): When in doubt, design like Rafaël Rozendaal's websites

- New: `docs/design/inspiration.md` says what agents take from the artist's single-page websites when a design question is open. Its heart is how those pages explain themselves without a word: eight ways, twenty of the sites, a five-step "first touch test" and worked examples.
- Changed: agents settle small design gaps with that page and say so in the pull request. A control that needs explaining is changed before a hint is added. When they draw options for you, one is always the most reduced version. What you have already decided still comes first, playing about never changes the music, and changes to the agreed look are still asked.
- New: the agent guide and the design page now say what On Air is for: getting people excited about radio stations and new music, and showing that human DJs and independent radio can play music as well as any algorithm filled with AI slop: real art, picked by people, on stations their listeners pay for. It should not feel like every other website: people explore, and may miss things. Only the basics (tuning, Stop, Save, House or This phone) must always be plain to see.

## v48 (22 Dec 2026): A station no longer shows a song that has finished

- Fixed: a key no longer offers a song that played a while ago, or hours ago overnight. Within about a minute of the song ending it shows the programme from the guide instead, such as "Overnight Music" (#151).
- Changed: where the guide names no show, the key says "Nothing reported right now". The old song stays in the last 10, and the next song shows as soon as the station reports it.
- Changed: where a length is only looked up, a long take can leave the key while still playing. A song with no length at all is taken to run 5 minutes.

## v47 (22 Dec 2026): The new page loads a little less

- Changed: the new page at `/next/` no longer loads the made-up sample data, so its first load is
  about 12 KB smaller when compressed (#137).
- Fixed: on the new page's test bench of pieces, a station played on This phone no longer stays on
  "Tuning in" for good in the development server (#128).

## v46 (22 Dec 2026): One conversation to run the issue list

- New: `/orchestrate` works through the GitHub issues with cheaper worker sessions. You give go or no-go on each issue and answer every question in one conversation, as multiple choice, with design options drawn.
- Changed: in such a run, a pull request is merged for you once its checks pass and its review is clean. Changes to playback or presets still wait for your yes.
- Changed: agents may test on the real streamers without asking, muted, and put things back afterwards. Say when you are using the system and they hold off. Lasting preset changes still ask first.

## v45 (22 Dec 2026): One code reviewer: Claude Sonnet 5.6, on the membership

- Changed: `Claude PR Review` now names its model, Claude Sonnet 5.6. It named none before, so it used the review action's own default, Sonnet 5.5.
- New: when Claude cannot review a pull request (the membership's limit is used up, say), a comment there says so and how to ask again, and the check still passes, so nobody waits for a review that is not coming.
- Removed: the Gemini reviewer, whose free quota was too small to be useful, and its pay-per-use Claude fallback. Reviews never cost anything beyond the membership.

## v44 (22 Dec 2026): WWOZ keeps up with its songs

- Fixed: WWOZ no longer shows the same song for half an hour (#48). Its website was handing out a
  stored answer for 30 minutes at a time. The dashboard now gets the current one, still asking
  WWOZ for a new answer at most once a minute.
- Changed: WWOZ's last 10 songs now fill in properly. In a 90 minute test the old way caught 4
  songs and the new way 25.

## v43 (22 Dec 2026): On Air gets its own icons

- New: an app icon for the new page: a cream boombox built like a station key, on amber. Add `/next/` to a phone's home screen to see it. The browser tab shows one station key with its lamp lit. Today's page keeps its old icon until the swap (#85).
- New: a picture for when somebody shares a link to the new page.
- Changed: every key on the new page now has an icon from one set, drawn in the same ink line: Last 10, Guide, Stop and More joined Save and Share, and the rows on More, the Map or Guide switch, Close, Back and the arrows match them.
- New: four one-colour pictures of a small radio for the Mac menu bar (all good, worth a look, not serving, working), in place of the 📻 emoji. The menu bar item shows them once its own change, in the `helpers` folder, is merged and Hammerspoon is reloaded.

## v42 (21 Dec 2026): The radio core is ready to share with the hosted site

- Changed: nothing you would notice on the Mac. The part that keeps what every station is playing, how its feed is doing and the programme guide moved out of the dashboard into the shared radio core, so the hosted site can use the same code (#89, part of #33).
- Changed: YouTube lookups, playlist saving and the song log's "is this a new play?" rules can now work from a database as well as from the Mac's own files. The Mac still uses the same files in the same way.

## v41 (21 Dec 2026): The release job keeps its push key away from the new page's build

- Changed: the release job builds the new page with packages from npm, which is other people's code. That build now runs walled off from the rest of the job, as a throwaway user that cannot read the key that can push to `main`, see the checkout, or leave anything behind for a later step to run. The key is also no longer saved on the job's disk. (#107)
- Changed: if that walled-off space cannot be set up, the page is not built at all: the release still goes out, the old build stays, and the job ends red, as with any failed build.

## v40 (21 Dec 2026): The new page loads with less to download

- Changed: the Mac now sends the new page at `/next/` compressed (gzip) to browsers that accept it, so
  the first load after a release is much smaller (part of #137). Today's page, the station data and
  the streams are sent as before.

## v39 (21 Dec 2026): Small tooling fixes from the redesign reviews

- Fixed: `dev.py check` now reinstalls the new page's packages when they no longer match its lockfile, not only when they are missing (part of #108).
- Fixed: in a copy with no `.git` folder, the file scan no longer walks through installed packages (part of #108).
- Changed: the docs and help now say `dev.py check` is offline once `web/` is installed.

## v38 (21 Dec 2026): Let agents commit and push to pull requests without asking

- Changed: Claude Code and Antigravity no longer pause to ask permission before committing, pushing to a feature or pull request branch, or opening and updating pull requests (direct pushes to `main`, force-pushes, and merges still stay blocked or require Miles).
- Changed: Agents are now encouraged to file a GitHub issue whenever in doubt about follow-up work, bugs, or deferred tasks instead of relying on memory.

## v37 (21 Dec 2026): The signal map knows which city you are in

- New: the Mac now works out which city you are listening from, going by its internet address, so the redesigned page's signal map (#77, still to come) can draw the route to you (#106).
- Changed: one new outside request. At start and then once a day the dashboard asks ipwho.is where the house's public address is. Only the city and its position to about 11 km are kept, in memory, and the address is never stored or shown. Anyone who can open the dashboard can see the city.
- New: `"listener_place"` in `config.json` turns it off (`"off"`) or sets the place by hand.

## v36 (21 Dec 2026): Merging main into a pull request no longer trips the built-page guard

- Fixed: the pre-commit hook refused any commit that staged files in `house/static/next/`, and that included a merge of `main`, which brings the release job's own build with it. A merge may now bring in exactly what the other branch holds; a built file added or changed by hand is still refused.

## v35 (21 Dec 2026): The Mac serves the new page at a preview address

- New: the redesigned page (`web/`) is served next to today's page at `http://onair.local/next/` (and `https://onair.local/next/`). Until the first build it says "The new page is not built yet". Today's page at `/` is unchanged.
- New: the release job that stamps this change log also builds `web/` and commits the result in `house/static/next/` whenever `web/` changed, with or without a change log entry, in the same push, so the Mac takes a merge and its build in one restart. If the build fails the release still goes out, the old build stays, and the job ends red.
- Changed: the dashboard now waits up to 90 seconds (it was 60) for the release commit, because the build adds a few seconds to the job. It also waits for the build commit after a merge that only changed `web/`.
- Changed: the update test gate checks that the committed build is whole (every file its entry page names exists and matches its checksum). Pull requests never commit built files; the pre-commit scan refuses them.

## v34 (21 Dec 2026): The boombox look is built as shared parts for the new page

- New: the new page's look now exists as shared parts: cream faceplate, deep 3D keys that latch down, inset panels, lamps, handwritten paper, and the three typefaces (Bagel Fat One, VT323, Caveat) served by the page itself, with no outside font host. Nothing changes on today's dashboard page yet. (#66)
- New: the new page's frame has a slot for every piece (header, deck, sheet, screens, wide side panel), and its bench shows every part in every state at `#/bench/theme`.

## v33 (21 Dec 2026): The new page has one place that talks to the dashboard (web/)

- New: the new On Air page in `web/` now has one typed client and store for the dashboard's
  existing addresses, with recorded sample data so it can be built and tried with no server (#67).
- Changed: nothing you will see yet. Today's page is untouched.

## v32 (21 Dec 2026): The tools for the new page are on their latest versions

- Changed: the pinned Node is now 26.15.1 (was 24.5.0) and the test browser stand-in (jsdom) is on its latest version. If `node --version` on the Mac is older, `brew upgrade node` brings it up to date; the dashboard itself does not use Node.
- Changed: `python3 dev.py check` now installs the new page's packages itself when they are missing and then tests it, instead of skipping those checks. It still skips them when Node is not installed.

## v31 (21 Dec 2026): The new page has a place to be built (web/)

- New: `web/` holds the start of the redesigned On Air page, built with Vite, React and TypeScript. It shows a labelled stub for every piece of the design, each in its own folder, with a bench page that shows each piece in each of its states. Nothing you see on the Mac changes yet: today's page is still the one served (#63, part of #61).
- New: `python3 dev.py check` also runs the new page's checks (types, lint, tests, build) when Node and `web/node_modules` are there, and says it skipped them when they are not. CI runs them as steps of its one job, only for a change under `web/`.
- Changed: `AGENTS.md` now says how `web/` is organised, that each session owns one feature folder, and that a feature's bench page and tests live in its own folder.

## v30 (21 Dec 2026): Each station has its colour, pulse and place as station data

- New: every station states its neon colour, the pulse of its light, and the real latitude, longitude and time zone of its city, as station traits. `python3 -m onair.traits` shows them as new columns.
- New: every station in `/api/now` carries these as one `look` object, ready for the redesigned page's keys, ON AIR light and map. Today's page does not use it yet and looks the same.
- Changed: the add-station runbook has a step to choose a new station's colour and place, and a test fails until a station has a complete look and a colour at least 15 degrees from every other.

## v29 (21 Dec 2026): The redesign's pictures and decisions are in the repo

- New: `docs/design` holds the settled On Air redesign: a picture of every screen, A to O, what Miles decided in his own words, the colours, type and timings, and the sketch sources. Every issue of the redesign epic (#61) points there, so any agent or reviewer can see the design. Nothing on the page changes yet (#62).
- Fixed: the safety check that runs before a commit no longer stops when a picture is being committed. It read every staged file as text and gave up at a JPEG; pictures are now stepped over and the text beside them is still scanned.

## v28 (21 Dec 2026): The HTTPS setup page names a command that works

- Fixed: the HTTPS setup page (`/https`) told you to check the certificate fingerprint with a command that stopped existing when the code moved into packages in v26. It now shows `python3 -m house.tls status`, in both places.
- Fixed: the YouTube setup instructions printed in the terminal pointed at a missing script too. They now say `python3 -m onair.youtube setup --port 8377`.
- New: a test reads every `python3 ...` command mentioned in the pages, the tools' own messages, the README, the agent guides and the GitHub workflows, and fails if one names a script or module that is not there.

## v27 (21 Dec 2026): The quick restart is back

- Fixed: since v26 the dashboard was again waiting for station and streamer reads in flight before it left on a restart, so the page could be away for four seconds or more, not two. The script the menu bar item runs was ending the slow way after the code moved into `house/`. It now ends the quick way again, and a test checks that script itself.

## v26 (21 Dec 2026): Package layout, GitHub Issues backlog, and unified Antigravity + Claude setup

- Changed: reorganized the Python codebase into `onair/` (shared internet-radio core with zero local WiiM or Mac dependencies), `house/` (local Mac server, WiiM streamer control, TLS, service, and `static/` HTML), and `tools/` (`dev.py` and `release.py`), while keeping thin root CLI entrypoints (`dashboard.py`, `service.py`, `wiim_presets.py`, `dev.py`, `release.py`) so Hammerspoon and existing commands continue to work unchanged.
- Changed: migrated all 22 open roadmap items and the real-hardware verification checklist from `ROADMAP.md` into GitHub Issues (`#33` to `#54`) with area, size, and priority labels, added GitHub Issue templates, and removed obsolete files (`ROADMAP.md`, `tests/test_roadmap.py`, `docs/HANDOFF.md`, `Start Dashboard.command`).
- Changed: unified agent documentation and workflows for both Antigravity and Claude Code (`AGENTS.md` as the single source of truth, thin `CLAUDE.md` importing `@AGENTS.md`, shared runbooks in `.agents/skills/` wrapped by `.claude/commands/`, and updated PR review workflows).
- Changed: scoped `dev.py`'s stdlib-only check to `onair/`, `house/`, `tools/`, `tests/`, and root scripts so future hosted internet radio apps (Issue `#33`) can use a modern web stack inside this monorepo.

## v25 (21 Dec 2026): A restart is about half a second quicker

- Changed: asked to exit, the dashboard closes its web and HTTPS ports at once. Each used to take up to half a second to notice, which was most of the 0.66 seconds the old copy took to leave on the real Mac.

## v24 (21 Dec 2026): A merge is running in well under a minute, and CI costs less

- Changed: the Mac now notices a merge within 15 seconds, where it took up to five minutes. It asks GitHub where main is with one small request and fetches nothing until there is news.
- Changed: the Mac's test gate runs the test files side by side: about 11 seconds where it took 38. They are the same tests, and a version that fails them is refused as before. A refusal now names the test file that failed.
- Changed: a merge restarts the dashboard once, not twice. The Mac waits up to a minute for the release commit that follows a merge and takes both together, so the status page shows the right version name from the start.
- Changed: a restart leaves the page unanswered for about two seconds. The old copy no longer waits up to 10 seconds for reads in flight (it still waits for a preset write, a station switch or a line of the song log that is half way through), and the new one serves before it has heard from the streamers.
- New: `python3 service.py wait` asks the dashboard to look at once and reports each step until the Mac is running GitHub's main. The status page says what the updater is doing while it does it.
- New: `python3 runtests.py` runs the offline tests in about 13 seconds, and `python3 dev.py check` takes about 15 seconds where it took 71.
- Changed: CI is one job where there were three, so a push costs one or two billed minutes, not four.
- Changed: the AI reviewers start after the checks pass, and only for a push that brings new code. A push that merges main in, rebases, or changes only docs is not reviewed. `gh workflow run "Claude PR Review" -f pr_number=<number>` reviews one anyway.
- Changed: the Gemini reviewer is behind a switch and is off, because its free quota kept running out and turning the check red. `gh variable set GEMINI_REVIEW --body on` switches it back on.
- Changed: Auto Release no longer downloads Python before it stamps the change log, which was 12 of its 21 seconds.
- Fixed: with the tests side by side, the Mac's gate could refuse a good version because its secret scan saw another test's throwaway certificate keys. The gate now keeps the tests' temporary files beside the copy it tests, not inside it.

## v23 (21 Dec 2026): More than twelve stations, and 104.5 Dave FM

- New: extra stations beyond the twelve WiiM presets. Stations after slot 12 stay off the
  streamers' preset tables (so the Pro's front Preset button still cycles the twelve presets only,
  and preset upkeep checks only those twelve), and pressing Play hands the stream address straight
  to BeatBaton over UPnP with the same whole-house grouping, switch hold, already-playing check,
  Stop, last-10 log, Save/Share, and This device playback. On the page they appear in the same
  flat list right after preset 12, with no preset number. (Roadmap S4.)
- New: 104.5 Dave FM (Helena, Montana) added as the first extra station, with live now-playing
  from its SecureNet Systems XML feed (including commercial break detection and rough song lengths
  for the pie), a "One programme around the clock" row in the programme guide, and a new
  **Variety** filter chip on the page. Its only published stream is 64k AAC (HE-AAC v2 stereo,
  measured at 64 kbps). (Roadmap S7.)

## v22 (21 Dec 2026): Dynamic version assignment on merge with changelog.d/ fragments

- Changed: pull requests no longer edit `CHANGELOG.md` or pick a version number in advance.
  Instead, a PR adds a small unnumbered `.md` fragment in `changelog.d/`, eliminating merge
  conflicts and version collisions across parallel PRs and agent sessions.
- Changed: on merge to `main`, GitHub Actions (`Auto Release`) runs `python3 release.py auto` to
  assign the next sequential version (`vN`), stamp today's date, prepend the entry to
  `CHANGELOG.md`, delete the fragment, push the release commit, and publish the GitHub Release.
- Changed: `ROADMAP.md` finished-item checks now accept `(see CHANGELOG.md)` so roadmap updates in
  PRs never need to guess a version number either.
- New: `python3 release.py check`, `python3 dev.py check`, and the pre-commit hook validate
  `changelog.d/` fragments offline (heading format, no hardcoded version numbers, no `##`
  subheadings, and no em dashes).

## v21 (20 Dec 2026): The programme guide

- New: a **Guide** button in the header opens a TV guide for the lineup: stations down the side,
  hours across the top, from about an hour ago to the end of tomorrow, in your phone's own time.
  Scroll it sideways; the station names and the hours stay put, and a line marks now. Tap a show
  for its host and times, or a station's name to jump to its card. This is roadmap item L8.
- New: a dashed show marked "usually" in the guide is a guess. The Current does not publish what
  is coming, so its later hours are what it had a week before. WFUV lists only its next few
  shows, and KEXP, WXPN, WWOZ and WNCU publish their regular week, so a guest host does not show.
- New: every card says when the show on air ends and what follows, for example "Until 5:00 PM,
  then Roots & Rhythm".
- New: KEXP, WWOZ and WNCU now name the show or DJ on air. They showed nothing before.
- Changed: WXPN shows its programme and hosts where it used to show "Philadelphia".
- Changed: The Current, WXPN and WFUV take their show names from the stations' own schedules and
  no longer from TuneIn, whose listings were out of date.
- Changed: WYEP, WBGO and WUNC no longer write "Until 3:00 PM, then ..." into the show line in
  the station's clock. The new line under it says so in yours.
- New: the status page shows each station's programme schedule under its feed: where it comes
  from, when it was read, and what it cannot show.
- Changed: `python3 dashboard.py --check` and the daily health check on GitHub read all 12
  schedules as well as the 12 feeds, so a schedule that breaks opens an issue the same day.

## v20 (20 Dec 2026): Presets that catch up, and a firmware watch

- New: On Air notices when a streamer's presets are behind the lineup, which is what happens to
  a Mini that was switched off during a change. Its pill on the main page turns amber and says
  "presets behind", and the status page lists what differs. (Roadmap H1.)
- New: **Bring up to date** on the status page puts it right in two taps: it saves the
  streamer's presets as they are, writes the lineup and reads it back. Nothing is written until
  you tap. It is the first thing the status page can change.
- New: each streamer's firmware is remembered and shown on the status page. When one updates
  itself, On Air checks that its presets are still stored the way On Air writes them. If they
  are, there is a note for a week. If they are not, the page says so in red and no presets are
  written to that streamer until it has been looked at. (Roadmap H2.)
- New: `python3 wiim_presets.py find` lists each streamer's firmware, `check` reports a firmware
  change, and `accept` clears a firmware warning after a look by hand.
- Changed: part of the untested list was worked through on the real house, muted: the buttons
  holding on the running dashboard, Play with a room switched off, `restore`, the last 10 songs
  across midnight, and playing on this device in a Mac browser. What only a phone or a pair of
  ears can settle is still owed. (Roadmap T1.)
- Fixed: the Claude reviewer on GitHub gave up on a large pull request before it could post
  its review, and the check failed with nothing said. It now has room to finish (20 turns
  where it had 8).

## v19 (20 Dec 2026): HTTPS, full-screen Android app, and native Share sheet

- New: On Air now serves **https://onair.local** (port 443, falling back to 8443 if busy)
  alongside plain **http://onair.local**, using an automatically generated and auto-renewing
  local certificate (`tls.py`) scoped with X.509 name constraints to `onair.local`, `localhost`,
  and private LAN addresses, so Chrome on Android can install On Air full screen with no address
  bar. Plain HTTP stays open for guests who do not install the local certificate. Roadmap L13.
- New: a phone setup page at **http://onair.local/https** (also linked from the **HTTPS & full
  screen** card on `/status`) to download the local CA certificate (`onair-local-ca.crt`),
  verify its SHA-256 fingerprint against `python3 tls.py status` on the Mac, and walk through
  the one-time Android trust and install steps.
- New: a minimal network-first service worker at `/sw.js` for installed apps (never caches live
  station data, API calls, or audio streams) and native Share sheet support (`navigator.share`)
  when tapping **Share** over HTTPS, falling back to clipboard copy on desktop or plain HTTP.
- New: supplied-certificate (`--tls-cert`/`--tls-key` or `"tls"` in `config.json`) and hosted
  reverse-proxy (`--trust-proxy` or `"trust_proxy": true`) HTTPS modes so the same app and
  OAuth redirect handling work on a hosted R8 website without changes.

## v18 (20 Dec 2026): Matching Gemini and Claude PR review trails

- Changed: renamed the Gemini review workflow and check to `Gemini PR Review` / `Gemini Code Review`
  so it matches `Claude PR Review` / `Claude Code Review` side by side in GitHub Checks.
- Changed: Gemini now posts a fresh review comment on every push (matching Claude) instead of
  editing its first comment in place, so every pull request keeps a clear history of both models'
  reviews across commits.
- Changed: turned `show_full_output` back off on `Claude PR Review` now that authentication is
  verified, and added matching commit-SHA footers to Claude reviews.

## v17 (20 Dec 2026): Single Python version (3.14.3) and pinned tool versions

- Changed: condensed the project from two Python versions (macOS 3.9 and CI 3.13) onto a single
  version, Python 3.14.3, pinned in `.python-version`. The Mac dashboard (`service.py`), local
  checks (`dev.py`), `Start Dashboard.command`, `.ruff.toml`, and every GitHub Actions workflow now
  all target Python 3.14.3.
- Changed: pinned all remaining CI tool versions so builds are reproducible: Node.js `24.5.0` in
  `.node-version`, `ruff==0.17.8`, `ubuntu-24.04` runners across every workflow, and full commit
  SHAs (with version comments) for all GitHub Actions.
- New: offline guardrail tests verify that `.python-version`, `.node-version`, `service.py`,
  `.ruff.toml`, and all GitHub Actions workflows stay pinned and in sync.

## v16 (20 Dec 2026): Claude Pro automatic PR review

- New: added `.github/workflows/claude-review.yml` using `anthropics/claude-code-action` so every
  pull request can also get an automatic second-opinion review powered by a Claude Pro/Max
  membership (`CLAUDE_CODE_OAUTH_TOKEN`, no separate API billing). Skips cleanly until the token
  secret is added, and supports on-demand runs via `workflow_dispatch`.

## v15 (20 Dec 2026): Automatic PR code review

- New: every pull request (except Dependabot bumps) now gets an automatic, low-noise code review
  comment checked against `CLAUDE.md` rules (Python 3.9 stdlib only, hardware safety, sound quality,
  docs, and real bugs). It updates one single sticky comment as new commits are pushed.
- New: runs with a free Google AI Studio `GEMINI_API_KEY` secret (auto-discovering the active Flash
  model if Google rotates model names), or falls back to `ANTHROPIC_API_KEY`. Skips cleanly without
  failing CI if neither secret is configured yet.

## v14 (19 Dec 2026): Parallel agent workflow, secret guards, and GitHub automation

- New: `python3 dashboard.py --trial` starts an isolated local copy on a free port with its own
  temporary data folder, no Bonjour, no auto-join, no auto-update, and no OAuth tokens copied, so
  multiple agent sessions can test changes side by side without touching the live dashboard or real
  listening log.
- New: `python3 dev.py` brings one-command checks (`check`), a secret and forbidden-file scanner
  (`secrets`), a fast `pre-commit` safety hook (`hooks`), and merged worktree cleanup (`worktrees`).
- New: GitHub Actions CI checks every push and pull request on Python 3.9 and 3.13, runs `ruff`
  for Python bugs, validates `dashboard.html` JavaScript syntax, and runs `gitleaks` to catch
  leaked secrets.
- New: pushing a new `CHANGELOG.md` entry to `main` automatically publishes the matching GitHub
  Release, a daily feed-health job opens and closes an issue if any of the 12 station feeds break,
  and Dependabot keeps GitHub Actions up to date automatically.
- Changed: added `AGENTS.md`, hardened `.gitignore`, expanded `.claude/settings.json` with safe
  read-only defaults and secret-file read blocks, and added a `/ship` slash command.

## v13 (19 Dec 2026): The buttons hold until the station is really playing

- Fixed: after switching stations the page showed nothing playing, with Stop greyed out, for a
  few seconds: about 3 on the phone that tapped and 6 on any other. The buttons let go when the
  streamers had been regrouped, which is before BeatBaton has the stream going. They now hold,
  still saying "Switching to ...", until it says the station is playing, so the page goes
  straight from one to the other. A stream that never starts is given 8 seconds. Found in the
  muted test of L12 on the real house.
- Changed: Stop can be pressed while a station is still starting, and the bar at the bottom
  says "Starting..." then, where it used to say "Stopped". That also covers a station started
  from BeatBaton's front button or the WiiM app.

## v12 (19 Dec 2026): The plain address survives a reload of the menu

- Fixed: after Hammerspoon was reloaded, http://onair.local could stop answering, and only the
  address ending in `:8377` worked, until the next restart. It happened when the old copy was
  still asking a station as the new one started. Seen once when v11 was put on the Mac, and once
  before in the log. The dashboard now gives up both of its ports together as it exits.

## v11 (19 Dec 2026): A status page, updates by themselves, go back one version, station traits

- New: a status page for the phone at http://onair.local/status, reached from a small **Status**
  link beside "Updated" at the top of the main page. It shows which version is running and since
  when, how each of the twelve station feeds is doing, which streamers are on, and whether
  YouTube Music is connected. Tap a station for where its information comes from and what is
  worth knowing about it. It refreshes every 30 seconds and changes nothing. (Roadmap R6.)
- New: the Mac updates itself. The dashboard looks at GitHub every five minutes. When there is a
  newer version it runs that version's own tests first, and only if they pass moves onto it and
  restarts. The music carries on. A version whose tests fail is left alone, and the status page
  names it and says why. `"auto_update": false` in `config.json` switches this off. (Roadmap R7.)
- New: **Go back one version** in the 📻 menu, and `python3 service.py back`. It returns to the
  version that ran before the last update and stays there until GitHub has something newer, or
  until you click Update to latest main. It changes this Mac only, never GitHub. The menu item
  itself is a change to the separate `helpers` folder and arrives with that. (Roadmap R2.)
- New: station traits. Every way the stations differ from each other (how far the sound runs
  behind the feed, whether a connection can open with an advert, a feed read from a web page,
  and so on) now has one name and one place, and each station states only where it differs.
  `python3 traits.py` prints the whole grid. Nothing on the main page changes. (Roadmap C1.)
- Changed: **Update to latest main** is now also the way past the safety checks: it takes what
  is on GitHub at once without testing it, and it lifts a hold left by Go back one version.
- Changed: KCRW and WWOZ, whose delay nobody has been able to measure, are now recorded as
  "unknown" instead of 0. Their pies behave as before.
- Changed: the rule for working on the project. Everything is built in a branch and merged
  through a pull request, and nothing is pushed straight to main. Merging is now the deploy.

## v10 (19 Dec 2026): Reliability, playback, YouTube and browser fixes

- Fixed: when a switched-off streamer took several seconds to time out, repeated page refreshes
  could pile up checks behind it and make the online leader appear offline. Each streamer now has
  at most one check in flight at a time, and stalled HTTP connections time out instead of holding
  server threads open.
- Fixed: if the dashboard started at login before Wi-Fi had an address, `onair.local` was never
  announced until a restart. It now keeps watching and announces once Wi-Fi connects, and shuts
  down cleanly without leaving a leftover `dns-sd` process.
- Fixed: tapping Copy in the Share dialog or sharing from the Saved songs list now works over plain
  http (previously the open dialog made the hidden copy element inert).
- Fixed: listening on This device no longer gets stuck showing "buffering" when a live stream fires
  a brief `stalled` event while audio keeps playing, and retrying a failed station reloads cleanly.
- Fixed: a second open phone no longer stays locked on "Switching to ..." for up to 30 seconds after
  a station switch finishes, Stop no longer stays stuck disabled if a request fails, and slow
  out-of-order refreshes cannot overwrite newer state.
- Fixed: saved-song matching on the page now uses the same word rules as the server so distinct
  songs with words like "in", "on" or "of" no longer collide in the UI.
- Fixed: a deleted or private YouTube video (404 `videoNotFound`) no longer wipes the saved playlist
  id, playlist discovery now pages past 50 playlists, the YouTube search cache stays bounded, and
  HTTP errors from YouTube or a booting streamer no longer crash requests.
- Fixed: reloading the song log after a restart no longer drops older songs when a music station
  logged many programmes on the newest day; WXPN feed outages now retry and show the stale card
  instead of an empty playlist; concurrent song-length cache clears no longer drop durations.
- Fixed: cross-origin browser POSTs are rejected, `/oauth/callback` checks OAuth state before
  showing error text, and station artwork URLs are checked before loading.

## v9 (18 Dec 2026): Play on this device, buttons that hold, and save or share a song

- New: switch between **House** and **This device** in the header to listen directly on your
  phone or computer over each station's best stream (no re-encoding), with lock-screen controls.
  Playing on a device leaves the house alone, and Stop controls whichever mode is active.
  Roadmap L11.
- New: switching stations on the house now holds all Play buttons across every open phone and
  shows "Switching to ..." until the switch finishes. Taps during a switch are ignored rather
  than queued, tapping the already-playing station skips restarting the stream when rooms are
  already in sync, and Stop always gets through immediately. Roadmap L12.
- New: one-tap **Save** and **Share** buttons on every station's current song and last-10 list.
  Save adds the song straight to a private "On Air" YouTube Music playlist (and keeps a local
  record in `saved.jsonl` that backfills automatically once Google sign-in is connected at
  `/youtube/setup` or via `python3 youtube.py setup`). Share copies a direct YouTube song link
  with the song, artist and station, refusing uncertain matches and falling back cleanly when a
  browser restricts clipboard access over plain http. Roadmap L4.
- Changed: reading and writing `config.json` is now locked and atomic with `0600` permissions so
  streamer rescans and saved YouTube credentials never overwrite each other.

## v8 (18 Dec 2026): A medley no longer gets the length of its first half

- Fixed: on KEXP, KCRW, WXPN and WFUV a song whose title only began like another one was given
  that other song's length. WXPN's six minute "Brain Damage/Eclipse" got the length of "Brain
  Damage" alone, so its pie filled far too early. The whole title now has to match; if nothing
  matches there is no pie.
- Known gap: on those four stations about 1 song in 6 still shows more time left than there is.
  Measured on 254 songs, the cause is mostly the station fading a song or talking over its end,
  not a wrong match. Picking a different version of the song was tried five ways and did not
  help. The numbers are in README.

## v7 (18 Dec 2026): A change log, and a roadmap that shows what is done

- New: this change log, and a matching release on GitHub for every version, back to the first.
- New: `python3 release.py` checks the change log and publishes it to GitHub.
- Changed: finished ideas stay in the roadmap, marked ✅ in the table and in their own sections,
  with what was built. Before, they were removed once done.
- Changed: two standing rules for anyone working on the project are written down. Keep every
  doc current, and test what was deployed, not only a trial copy.
- Fixed: the roadmap and the handoff notes had not caught up with the pie timing work in v5.

## v6 (18 Dec 2026): Cards keep their height beside an open list

- Fixed: on a laptop or tablet, opening one station's last 10 songs stretched the cards next to
  it into tall, mostly empty boxes. They now keep their own height.

## v5 (18 Dec 2026): Pies that follow the sound

- Changed: the pie beside a song now follows what the house hears. The sound reaches the house
  40 to 75 seconds after a station's website says a song started, so each pie used to run early
  by that much.
- New: eight stations carry a measured delay (KUTX, KEXP, The Current, WXPN, WFUV, WYEP, WBGO,
  WQXR). The figures and how they were measured are in README.
- Changed: the times in a station's last 10 songs are shifted by the same delay.
- Known gap: KCRW and WWOZ could not be measured this way. Their pies probably fill about a
  minute early.

## v4 (18 Dec 2026): The last 10 songs, a home screen icon, better streams and logos

- New: tap a station's song to see the last 10 songs it played, with the time of each. The bar
  at the bottom opens the list for the station the house is on. Roadmap L3.
- New: a song log. Every station is asked once a minute round the clock, and a month of what
  they played is kept.
- New: a home screen icon and the name "On Air" for the phone. On Android it opens in a Chrome
  tab, not full screen. Roadmap L2.
- Fixed: WYEP and WUNC were listed as 56k. Both send 128k; only the stream's own label was
  wrong. Roadmap S1.
- Changed: WUNC plays its 128k AAC stream in place of the 128k MP3.
- Changed: every preset has square logo art for the WiiM app. Eight logos were replaced.
  Roadmap S2.
- New: a roadmap of about thirty ideas, each with a size and what needs deciding first.
- The presets on all three streamers were rewritten for the new stream and logos.

## v3 (18 Dec 2026): It runs by itself

- New: the dashboard starts when you log in and comes back if it stops. The 📻 menu bar item
  hosts it and shows whether it is serving, with Open On Air, Restart, Update to latest main and
  Show log.
- New: pushing to main restarts the dashboard onto the new code. Nothing to do by hand.
- New: `python3 service.py status`, `restart` and `update`.
- New: it notices when macOS is blocking it from the streamers, which would otherwise look like
  every streamer being off.

## v2 (18 Dec 2026): onair.local, switched-off rooms and the song pie

- New: the page is at http://onair.local, with no port number to remember.
- New: a small pie beside each song shows how far through it is.
- Changed: a streamer that is switched off is skipped and named, not waited for. The page stays
  quick with any of them off.
- New: a streamer that starts up outside the group while the house is playing is added to it.
- Fixed: the page catches up at once when you come back to it after the phone was locked.

## v1 (18 Dec 2026): First version

- Twelve public and independent radio stations as presets on the WiiM streamers, each on the
  station's best direct stream.
- The On Air page: what every station is playing right now, on a phone.
- Play starts a station on the whole house in sync, taking over from whatever was playing. Stop
  stops it.
- `wiim_presets.py` finds streamers and shows, checks, writes and restores their presets, with
  a backup before every write.
