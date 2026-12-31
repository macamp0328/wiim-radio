---
name: add-station
description: Change the station lineup. Add, swap, move, remove or bring back a station, with its measured stream, songs, schedule, traits, colour and tests.
---

# Change the Station Lineup

The stations change from time to time (Miles, 23 Dec 2026), so every change is one of the jobs below, done the same way each time. **Miles decides which stations come and go.** A new one is a US station with an FM signal of its own.

| Job | Do |
| :--- | :--- |
| Add a station | "Add", then "Finish" |
| Swap one for another | "Remove" the old one, "Add" the new one in its slot, then "Finish" |
| Take one out | "Remove", then "Finish" |
| Bring one back | "Bring back", then "Finish" |
| Move one, or change the order | "Move", then "Finish" |
| Give one another name | "Another name": read it first |

**Two rules that keep people's songs right**

- **A slot is a place. A name is a station.** Songs, totals, guides and saved songs are kept by the station's `name`. So a slot changes hands freely, and a name in `onair/stations.py` is never reworded.
- **A station that leaves is never deleted.** Its whole entry goes to `SHELF` in `onair/stations.py`, and its readers, tests and drawn head stay.

**Be a guest.** What a station publishes may be read without writing to it first (Miles, 23 Dec 2026), gently: read "Be a good guest" in `docs/agents/engine.md`, and look at the site's `robots.txt` first. Where a site refuses programs, stop and say so. Never work around a block, a login or a browser challenge. Spinitron's pages may be read all the same, 10 seconds apart, unless it refuses the request (same section).

## Before you start

1. A worktree and a branch, as in `AGENTS.md`.
2. Read the station's entry in `docs/station-research.md`: it may have the stream, the song source and the background. Measure again all the same.
3. `python3 -m onair.traits` prints the lineup and every trait. Look which slot is free or which one changes.
4. No slot given? Ask Miles: slots 1 to 12 are the presets on the streamers, 13 and up are on the page only. "What it balances" in `docs/station-research.md` has the rules of the order: no two neighbours of one style or one region, an easy station after a challenging one, small jumps in loudness.

## Add

**1. The stream.** Find the best direct `https` address the station gives (its "listen" page, or the player's network requests). Then:

```bash
python3 -m tools.try_station <stream-url> --slot <N>
```

About 46 seconds. A good answer: both browsers ok, codec and bitrate counted from the audio, and a list of free hues. Never trust the address's name or its `icy-br` header. At equal bitrate take AAC over MP3, and lossless over either.

- **Not ok in a browser** (sent to plain `http`, or a format one of them lacks): give the entry a `web_url`, the same sound at an address that is ok in both, and a `web_quality` if its format differs. `url` stays the best one for the streamers.
- **Python cannot connect, browsers can:** `hosted.check_site --streams` offers the older ciphers that browsers do, so run that before you call it broken. Never switch the certificate check off.
- `--wiim` plays it on the streamer, muted. Do that only for a brief that allows it, and not while Miles is using the system.

**Opening clips.** Step 1 looks once. For what the station does to new listeners, count over five rounds (nine hours, about 10 short connections; run it in the background), then record `opens_with_advert` from what it says and delete the recordings, which are never committed. A `yes` or `sometimes` on a station read from its stream (`icy`) holds its looks until the advert is over, so ask Miles first.

```bash
caffeinate -i python3 -m tools.opening_clips record <scratch>/clips "<name>"
python3 -m tools.opening_clips compare <scratch>/clips
```

**2. The songs.** Use a reader that exists, in this order:

| Look for | Feed | `feed_arg` |
| :--- | :--- | :--- |
| `data-stream-channel-id` in the station's page | `cadence` (and `bundles=("npr_cadence",)`) | the channel id |
| An NPR Composer widget | `composer` | the UCS id in the widget |
| Song titles in the stream (step 1 prints them) | `icy`, with `stream_text_order` for the layout | none |
| `https://spinitron.com/<CALL>` with songs on it | `spinitron` | the call sign |
| The station's own feed (look at what its playlist page asks for) | write one, below | |

There is no reader for TuneGenie: its `robots.txt` asks programs to stay away. Watch the source for an hour and note what it says for a song, for talk, for a break and for an advert: a sentence taken for a song goes into the song log.

A new reader is a pure `parse_x` and a thin `fetch_x` in `onair/nowplaying.py`, a line in `FEEDS`, and tests in `tests/test_parsers.py` with answers the station really gave, one of them damaged. Add it to `SELDOM` unless it is an API made for programs, and to `SPACED` where stations share the site.

**3. The programme guide.** The same platform as the songs if it has one (`cadence`, `composer`, `spinitron` with the `spinitron` trait), else a feed or a schedule page of the station's, else `one_programme`. A new reader goes in `GUIDES` in `onair/schedule.py`, with tests in `tests/test_schedule.py`.

**4. The entry** in `STATIONS`, at its place in slot order. Copy one with the same `feed` and change every field:

- **`name`**: call sign and frequency (`WPRB 103.3`), for good.
- **`logo`**: a square PNG or JPEG of 150 px or more (300 or more is better) of the station's current logo, over `https`. Look in its page's source for `apple-touch-icon` and `icon`; never guess an address. The icon of the station's own phone app is a good source too (`https://itunes.apple.com/search?term=<call sign>&entity=software` gives its address; take it only where the app's publisher, `sellerName`, is the station or its licensee, or the station's own site links the app, since a search also turns up other people's apps); that address may change when the app is updated, which `--check` would note. `python3 dashboard.py --check` notes a logo that does not load or is not such a picture, without failing. To measure one before it goes in, and to look at it (`<scratch>` is a folder outside the repository):

  ```bash
  curl -sfL -o <scratch>/logo <logo-url> && sips -g format -g pixelWidth -g pixelHeight <scratch>/logo
  ```

  A good answer is `png` or `jpeg` and two equal numbers. Nothing at all means the address is wrong. Where the site has nothing better, take its best and say so in the pull request.
- **`web_logo`**: needed where `logo` is on a company's server and not the station's own (TuneIn, Apple, SecureNet), so that no listener's browser meets that company before anything plays (#556; `tests/test_logos.py` fails without it for those three). Make a small copy of the same picture, square, 192 to 512 px, a few kB, and state it as `web_logo="logos/<call-sign>.webp"`. `logo` stays as it is: the presets hold it.

  ```bash
  magick <scratch>/logo -resize '300x300>' -strip <scratch>/logo.png && cwebp -q 85 <scratch>/logo.png -o web/public/logos/<call-sign>.webp
  ```
- **Traits**: only where it differs. `timing` (`none` for a feed with no start times, `length_only` where a stream's `StreamUrl` has a `duration`, and then `delay` is `Seen(NOT_APPLICABLE, ...)`), `longest_piece` (long works with no lengths), `titles_from` (`stream` where the stream names songs before the feed does), `look_lag` (where the stream is read: seconds after a title changed on an open connection that a new one is told it), `starts_behind` (the "starts behind live" that `tools/grade_now_playing.py` reports), `guide`, `feed_zone` (wherever a guide is read), `scraped`, `platform`. What was observed is a `Seen(value, "YYYY-MM-DD", how=...)`. Leave out what nobody measured: it shows as `?`, never as 0.
- **`_look(...)`**: hue, lightness, pulse, seconds, latitude, longitude, zone, frequency, `own_signal`.
  - **hue**: one of the free ones from step 1. 15 degrees from every other, 20 from the keys beside and below it. Any hue is free of the page: only the stations have colour (#228), so there is nothing of the page's to check it against.
  - **lightness**: about 0.6 to 0.85. Take it from a station with a near hue.
  - **pulse**: `breathe` for indie and roots, `beat` livelier, `swing` jazz, `swell` classical, `shimmer` eclectic, `steady` news (with `None` seconds).
  - **place**: the city's real position, never a nudge. The map spreads close cities by itself.
  - **frequency**: looked up, never read from the name.
- **`loudness`** (a trait; the page turns a loud station down by it): measured, never copied. With the entry in `STATIONS`, run this at several times of day (morning, afternoon, evening), each time into the same file, then print the table:

  ```bash
  python3 -m tools.loudness sample <scratch>/loudness.jsonl --only "<name>" --seconds 360
  ```

  ```bash
  python3 -m tools.loudness table <scratch>/loudness.jsonl
  ```

  State the middle level as `Seen(lufs, "YYYY-MM-DD", how=...)`, and add its row to "What was chosen" in `docs/station-loudness.md`. Until then leave it out: the station plays as it is. Where the stream the page plays changes (`url` or `web_url`), and when a station comes back from the shelf, measure it again or take the figure out, or the page keeps an old step.

**Who picks**: give it a line in `RECORDS` in `onair/picking.py` (`NEVER` until something says who chooses); `tests/test_picking.py` asks for one.

**5. What is known**: add its line to `KNOWN` in `tests/test_traits.py`, by hand from what you measured, not copied from the entry. `FACTS` above it names the columns; what nobody measured is `"unknown"`.

## Remove

1. Cut the whole entry out of `STATIONS` and paste it into `SHELF`, with `OFF_AIR` for its slot. Change nothing else in it.
2. Close the gap. Slots 1 to 12 may have none, so another station takes a freed preset slot. Which one is Miles's choice. Above 12, move the rest up.
3. Leave its readers, tests, `KNOWN` line, drawn head and research entry where they are.

Its songs on file are then kept for good, by themselves: on the Mac in `history/kept/` from the next restart, on the public site over some hours (`hosted/shelf.py`). Never delete `history/kept/`. Saved songs stay on the list, and still play and share.

## Bring back

1. Run `python3 -m tools.try_station <its url> --slot <N>`: an address or a format may have changed since.
2. Move its entry from `SHELF` to `STATIONS` and give it a slot. **Keep the name to the letter**: that is how it finds its old songs.
3. If the hue test fails, another station has its colour now: choose a free one.
4. Its reader may have aged. "Finish" shows whether it still answers.

Its Last 10 goes on from the old songs. Those stay for good, and what it plays from then on is kept 31 days, as for every station.

## Move

Change the slot numbers, and put the entries in slot order. Nothing kept about a station moves with it or is lost. The hue rule for neighbours may now fail: choose the order or a hue so that it holds.

## Another name

Avoid it. A reworded `name` counts as a station that left and a new one: its Last 10, its totals and its badge start empty, and the old songs stay under the old name. If the station really has a new name, ask Miles, and say that in the changelog.

## Finish

**1. Checks.** Run all of them. Each stops at what is wrong and names it:

```bash
python3 dev.py check
python3 dashboard.py --check
python3 -m hosted.check_site --streams
```

`--check` has to say `ok` for the station's song or programme and for its schedule, and no `note` for its logo unless the pull request says why. "Nothing reported" now and then is normal between songs; run it again. `-- ... waiting:` means the running dashboard was refused by that site: run it again after the time it names.

**2. Look at it.** `python3 dashboard.py --trial` prints its address. In `/api/now` the station has a `look`, and a song, a programme or a note. Leave it running for the next step, then stop it with Ctrl-C (from a script: `kill <its process id>`, since a program started in the background ignores Ctrl-C).

**3. The colour is Miles's, by eye.** With the trial running, one choice for each colour that could do:

```bash
cd web && npm run shots:tray -- --port=<port> "A" "B: WPRB=205/0.78"
```

The logos in these pictures are stand-ins. Show him `web/.shots/tray/*-phone.png` with your pick. A station that comes back in its old colour, or moves, needs no question unless its hue changed.

**4. The screens.** The sample data in `web/src/api/fixtures/` is a recording, and need not follow the lineup: a swap changes no file in `web/` but for the story (the table below). When the **number** of stations changes, or a city comes in where the map is already full (the north-east, North Carolina), look at the deck, map, guide and screensaver on the trial at 390 px and on a wide window. On the screensaver a new station wears the radio creature until somebody draws its head (`web/src/features/screensaver/faces/heads.tsx`, found by call sign): file an issue for that. It also stands on a plain mast until it has a line in `web/src/features/screensaver/air.ts`: the kind of tower it really broadcasts from, and how far its signal reaches (the FCC's 60 dBu distance), looked up, not guessed.

**5. The words.**

| File | What |
| :--- | :--- |
| `README.md` | the count at the top ("Seventeen stations"). The line under it, "Most of them are paid for by the people who listen", stays as it is for as long as most are: look at a new station's own page and add it to "Who pays for the new stations" in `docs/station-research.md`; its two pictures in `docs/pictures/` (the dev server's `?sample=hosted`, 427 px wide at double size); the two source tables ("Where the now-playing data comes from", "Where the programme guide comes from"), the delay table, and the lists of who gives a length |
| `web/index.html` | only when the number of stations changes: the number in `description` and `og:description`, as a word (`tests/test_stations.py` holds it). The welcome letter counts for itself |
| `docs/station-research.md` | the decision, the order table, and what was measured and how |
| `docs/station-stories/`, `web/src/stories/` | the "about this station" story of a new station, made as `docs/station-stories/README.md` says (#321), or file an issue for it: without one its Last 10 simply has no line. A renamed station is renamed in `lines.ts`, `index.ts` and its story file, or its story is lost. One that leaves keeps its story |
| `web/src/features/stations/words.ts` | the group a new station stands in on the stations screen (#572); without one it joins the last, "One of each". A renamed station is renamed here too |
| `web/src/features/knobs/places.ts` | where a new station sits between the two knobs, with the reason beside it, and any programme of its guide that sounds different (#275). Opinion, Miles's to correct. Without a line the station never steps out there. A renamed station is renamed here; one that leaves may keep its line |
| `docs/who-picks-the-music.md` | a row for a new station (who picks and when, music or talk, sources and the day read), and the counts in its short answer; a station that leaves loses its row |
| `hosted/README.md`, `docs/going-live.md` | only when the number of stations changes: the counts and the free tier sums |
| `changelog.d/<name>.md` | which stations came, went or moved, and that presets are behind until they are written |

**6. The pull request** says what came, went and moved, what was measured, and what the next step means for the streamers.

## After the merge

A merge puts the new lineup on the Mac and on the public site by itself (`docs/agents/shipping.md`). An open page follows its station to its new key without stopping the sound.

**Look at both when it is live**, after `python3 service.py wait` and then `python3 -m hosted.autodeploy wait` (one after the other: two fetches at once make one fail):

1. `/api/now` on `http://onair.local` and on `https://impressivelyadequate.com`: the right number of stations, each with a song, a programme or a note. New ones are blank for about a minute.
2. `/api/guide` on both: every station has a show. On the public site a new station's guide takes about five minutes.
3. `python3 -m hosted.check_site --streams`: "All well".
4. The keys on a real streamer, **muted and put back afterwards**, and only if nothing is playing (`AGENTS.md`, "Secret and hardware safety"). The new stations and one that moved: `python3 -m tools.try_keys <slot> <slot>` does all of this, and says of each key whether the station's own address plays.
5. If a station left: the guide function's log on AWS has `"kept"` with a number above 0 on a run within about 10 minutes of the deploy. The first run may have none: a station is left alone until its last round is 3 minutes old. Reading the logs is fine, changing anything there is not.
6. The number of stations in the GitHub description (`gh repo view --json description`). The words are Miles's: change the number only, and ask him first.
7. Open issues that name a station that came or went: `gh issue list --search "<call sign>"`.

**The presets on the streamers do not change by themselves.** If anything in slots 1 to 12 changed, every streamer is behind: its own Preset button and the WiiM app still start the old station of that number, while the page plays the right one by its address. The status page says so and offers Bring up to date. `python3 wiim_presets.py check all` shows the differences and writes nothing. **Ask Miles before** `python3 wiim_presets.py apply all`, which backs up first; streamers that are switched off are written when they are on again and he says so. Then run `check` on each one written, and press one or two of the new presets as in 4.
