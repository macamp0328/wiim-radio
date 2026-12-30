# How loud each station runs

Measured from Monday morning, 28 December 2026, to Tuesday morning, 29 December, for issue #247. Times are US
Eastern. Nothing on the page or in what any station sends was changed while measuring. On 29 Dec Miles chose from these
figures to even the stations out partway: "What was chosen", below.

## The short answer

- **Loudest:** WMSE 91.7 and 104.5 Dave FM, then WNCU, WXPN and KEXP.
- **Quietest:** WKCR 89.9 and WFMU 91.1, well under the rest.
- **Biggest jump:** 11 dB between the middle levels of WMSE and WKCR, about twice as loud to the ear. Between
  two keys side by side it is 9 dB (The Current to WKCR). In the worst single round it was 14 dB.
- **One fixed step per station** would take out about half of a typical jump (3.6 dB down to 1.7 dB). It would
  not take out the worst ones: KALX, and passages of classical music or talk, move too much on their own.

## What was chosen

**Even the stations out partway** (Miles, 29 Dec 2026), with a switch in the More menu ("lets make it a toggle
in the more menu"). With it on, a station louder than **-18 LUFS** is turned down to it by one fixed step, from
its middle level. Nothing is turned up, so WKCR and WFMU play as they are, a little under the rest (3.4 and 2.3
dB). A station with no figure plays as it is, too.

- **More, "Even out loud stations"**, on a page that plays on the device it is open on, so the public site. **On
  for everyone until they turn it off** (Miles, 30 Dec 2026: "On by default. Everyone starts with it on and can
  still turn it off in More"), and the device remembers. Turned while a station plays, it is heard at once.
- By the audio element's volume. The sound is not re-encoded or resampled, no stream address changes, and nothing
  changes on the WiiMs.
- **The Mac's page has no switch:** its keys play on the WiiMs.
- **No switch on an iPhone**, or wherever a page cannot set the volume. It is asked of the browser, not guessed
  from its name: a volume is set and read back half a second later. Reading at once would not do: in the iOS
  Simulator (iOS 27.3, 29 Dec 2026) it read back as set and was full again a few milliseconds later.
- **A cast to a TV is not evened out.** The TV's page has a player of its own.
- The target (`TARGET_LUFS`) and whether it starts on (`EVENED_BY_DEFAULT`) are in `web/src/api/loudness.ts`.
  Each station's figure is its `loudness` trait in `onair/stations.py`.

| Station | Middle level | Turned down by | Volume it plays at |
| --- | --- | --- | --- |
| WMSE 91.7 | -9.9 | 8.1 dB | 0.39 |
| 104.5 Dave FM | -11.2 | 6.8 dB | 0.46 |
| WNCU 90.7 | -11.7 | 6.3 dB | 0.48 |
| WXPN 88.5 | -11.8 | 6.2 dB | 0.49 |
| KEXP 90.3 | -12.6 | 5.4 dB | 0.54 |
| The Current | -12.7 | 5.3 dB | 0.54 |
| WNXP 91.1 | -13.7 | 4.3 dB | 0.61 |
| KUTX 98.9 | -14.0 | 4.0 dB | 0.63 |
| WFMT 98.7 | -14.0 | 4.0 dB | 0.63 |
| KXLU 88.9 | -14.0 | 4.0 dB | 0.63 |
| WYEP 91.3 | -15.6 | 2.4 dB | 0.76 |
| KALX 90.7 | -16.2 | 1.8 dB | 0.81 |
| WUNC 91.5 | -16.4 | 1.6 dB | 0.83 |
| WWOZ 90.7 | -16.7 | 1.3 dB | 0.86 |
| WXYC 89.3 | -17.0 | 1.0 dB | 0.89 |
| The Drop 104.7 | -17.2 | 0.8 dB | 0.91 |
| WFMU 91.1 | -20.3 | none | 1.00 |
| WKCR 89.9 | -21.4 | none | 1.00 |

## Measured with the switch

In Chrome on the public site (30 Dec 2026, about five minutes of every station at once; 15 metered in the page,
WFMU, WNCU and KALX by `tools/loudness.py` with the step worked out), the typical jump between two stations fell
from 3.5 to 2.1 dB, and keys 14 to 18 (WMSE, The Drop) from 6.9 to 0.4 dB. WKCR and KALX ran far under their usual
level then, and nothing turns them up. The step is instant; on quiet classical music a faint tick is possible.

## The table

Figures are integrated loudness in LUFS (ITU-R BS.1770): closer to zero is louder, and 10 dB sounds about twice
as loud. "Middle level" is the median of the station's samples. "Turned down to match" is how far the station
would have to come down, in dB, to sit level with the quietest one. "Highest peak" is the highest sample in
dBFS: 0 is full scale.

| Station | Middle level | Samples: lowest to highest | 10 s stretches, 1 in 10 to 9 in 10 | Highest peak | Turned down to match | Samples |
| --- | --- | --- | --- | --- | --- | --- |
| WMSE 91.7 | -9.9 | -11.4 to -8.3 (3.1) | -11.4 to -8.3 | +0.0 | 11.4 | 6 |
| 104.5 Dave FM | -11.2 | -12.2 to -10.4 (1.9) | -12.6 to -10.2 | +2.1 | 10.2 | 5 |
| WNCU 90.7 | -11.7 | -12.7 to -11.4 (1.3) | -13.3 to -10.6 | +0.0 | 9.7 | 6 |
| WXPN 88.5 | -11.8 | -12.7 to -10.7 (2.0) | -13.2 to -10.6 | +0.0 | 9.6 | 6 |
| KEXP 90.3 | -12.6 | -16.3 to -11.6 (4.6) | -17.5 to -11.3 | +1.4 | 8.7 | 6 |
| The Current | -12.7 | -15.7 to -12.4 (3.4) | -15.6 to -11.5 | -0.2 | 8.7 | 5 |
| WNXP 91.1 | -13.7 | -14.2 to -12.6 (1.6) | -16.2 to -11.7 | -0.6 | 7.7 | 6 |
| KUTX 98.9 | -14.0 | -14.7 to -13.5 (1.2) | -15.6 to -13.0 | -2.3 | 7.3 | 6 |
| WFMT 98.7 | -14.0 | -17.0 to -13.5 (3.5) | -22.0 to -11.9 | -1.0 | 7.3 | 5 |
| KXLU 88.9 | -14.0 | -14.6 to -12.9 (1.7) | -15.0 to -13.1 | -5.1 | 7.3 | 5 |
| WYEP 91.3 | -15.6 | -15.8 to -14.8 (1.1) | -16.5 to -14.4 | -0.7 | 5.8 | 6 |
| KALX 90.7 | -16.2 | -23.6 to -14.8 (8.8) | -28.0 to -14.0 | -2.6 | 5.1 | 5 |
| WUNC 91.5 (mostly talk) | -16.4 | -18.5 to -15.0 (3.5) | -19.0 to -15.3 | -3.0 | 5.0 | 6 |
| WWOZ 90.7 | -16.7 | -18.5 to -13.9 (4.6) | -21.2 to -13.3 | -0.0 | 4.7 | 6 |
| WXYC 89.3 | -17.0 | -17.6 to -15.8 (1.9) | -19.4 to -15.5 | -3.8 | 4.4 | 5 |
| The Drop 104.7 | -17.2 | -17.7 to -16.9 (0.9) | -19.7 to -15.9 | -2.9 | 4.2 | 6 |
| WFMU 91.1 | -20.3 | -23.7 to -19.1 (4.6) | -24.3 to -18.7 | +0.1 | 1.0 | 6 |
| WKCR 89.9 | -21.4 | -22.2 to -20.6 (1.6) | -22.5 to -20.3 | -7.6 | 0.0 | 5 |

## Each round

| Round (began) | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| When | Mon 09:29 | Mon 12:00 | Mon 15:00 | Mon 18:00 | Mon 21:00 | Tue 07:30 |
| KUTX 98.9 | -14.5 | -13.5 | -14.0 | -14.0 | -14.7 | -14.0 |
| WFMU 91.1 | -23.7 | -19.1 | -20.6 | -21.6 | -20.1 | -19.3 |
| KEXP 90.3 | -11.6 | -12.9 | -12.4 | -12.2 | -16.3 | -15.9 |
| WWOZ 90.7 | -18.5 | -17.9 | -15.5 | -18.0 | -13.9 | -15.3 |
| WFMT 98.7 | -14.0 | -17.0 |  | -13.5 | -13.8 | -15.5 |
| WXYC 89.3 | -16.7 | -15.8 |  | -17.6 | -17.2 | -17.0 |
| The Current | -15.7 | -13.6 |  | -12.7 | -12.6 | -12.4 |
| WKCR 89.9 | -21.4 | -22.2 |  | -21.2 | -21.4 | -20.6 |
| WUNC 91.5 | -16.2 | -15.0 | -17.6 | -18.5 | -16.3 | -16.4 |
| KXLU 88.9 | -12.9 |  | -14.6 | -14.5 | -13.7 | -14.0 |
| WYEP 91.3 | -15.7 | -14.8 | -15.8 | -14.8 | -15.6 | -15.5 |
| WNCU 90.7 | -12.7 | -11.4 | -11.6 | -11.8 | -12.2 | -11.6 |
| 104.5 Dave FM | -11.3 | -10.4 |  | -10.5 | -11.2 | -12.2 |
| WMSE 91.7 | -10.0 | -11.4 | -9.8 | -10.4 | -8.3 | -9.9 |
| WXPN 88.5 | -11.9 | -11.9 | -12.7 | -10.9 | -11.6 | -10.7 |
| KALX 90.7 | -20.2 | -23.6 |  | -14.8 | -14.8 | -16.2 |
| WNXP 91.1 | -14.1 | -12.6 | -14.1 | -14.2 | -13.2 | -12.7 |
| The Drop 104.7 | -17.0 | -17.1 | -17.4 | -17.2 | -17.7 | -16.9 |

The gaps are samples that failed. In round 2 KXLU timed out and, asked again 18 minutes later, was not found.
During round 3 this Mac's connection started coming out abroad: four streams then being heard stopped, Dave FM answered 403
(most likely because of where the connection came out) and KALX's address could not be looked up. The samples
that did arrive were kept, since the sound is the same from anywhere.

Only eight samples were taken that way: those of round 3 that began at 15:12 or later. Its first four, and every
other round, were not. In round 6 the Mac was also running tests and restarting the dashboard. Every sample still
held its full six minutes, so none was repeated.

## The jumps

"Keys" is the order of the station keys on the page. "With one fixed step" turns each station down by its own
amount, worked out from the other rounds, so that no sample is judged by a step taken from itself.

| Biggest jump | As sent: middle levels | As sent: any one round | With one fixed step: any one round |
| --- | --- | --- | --- |
| Any two stations | 11.4 dB (WKCR, WMSE) | 13.7 dB (WMSE over WFMU) | 9.6 dB (WNXP over KALX) |
| Neighbours on the keys | 8.7 dB (The Current, WKCR) | 12.0 dB (KEXP over WFMU) | 9.6 dB (WNXP over KALX) |
| Neighbours on the FM dial | 8.7 dB (WKCR, KEXP) | 12.2 dB (WNCU over KALX) | 9.6 dB (WFMU over KALX) |

Changing station is heard over seconds, not minutes, so this compares every 10 seconds of one station with every
10 seconds of another in the same round:

| Changing station | Half of changes are under | 9 in 10 under | 99 in 100 under |
| --- | --- | --- | --- |
| As sent | 3.6 dB | 9.2 dB | 16.8 dB |
| With one fixed step | 1.7 dB | 5.6 dB | 15.0 dB |

## Is one fixed step per station enough?

For most stations, mostly yes. Of 101 samples, 71 were within 1 dB of their station's middle level, 92 within
2 dB and 95 within 3 dB. The other six were two each from KALX and KEXP and one each from WFMU and The Current.

It is not enough for:

- **KALX**, which ran at -23.6 at Monday noon, -14.8 twice that evening and -16.2 the next morning. Its stream
  gave no titles, so what was on is not known. No one step suits them all.
- **Shows that differ.** WFMU read -23.7 during a jazz show and -19.1 during a punk and garage one. KEXP ran
  from -11.6 to -12.9 through Monday's day, at -16.3 at nine that evening and at -15.9 the next morning.
- **Passages within a station.** Classical music on WFMT runs from -30 to -12 within one sample. That is the
  music, and a step does not flatten it. WXYC also had a very quiet passage in one sample.
- **Talk.** WUNC is mostly talk, and its samples lay 3.5 dB apart. The one sample of The Current whose stream text
  showed a host talking about songs was the quietest of its five. The tool cannot tell talk from music, so there is no
  figure here for how far apart the two run on any station.

## Matching them: how much quieter it gets

A page's volume control can only turn a station down. So the common level is a choice: lower it and more
stations match, but everything is quieter.

| Match to | The loudest comes down | Stations left quieter than it | The furthest of those |
| --- | --- | --- | --- |
| -21.4 LUFS (the quietest) | 11.4 dB | 0 | none |
| -20.0 LUFS | 10.1 dB | 2 | 1.4 dB |
| -18.0 LUFS | 8.1 dB | 2 | 3.4 dB |
| -16.0 LUFS | 6.1 dB | 7 | 5.4 dB |

Matching to the quietest brings the typical station down 7 dB, to roughly six tenths as loud to the ear.
Listeners would turn their phone or speaker up to make up for it. Matching to -18 costs less, and leaves only
WKCR and WFMU under, by 3 dB or so.

Turning quiet stations up instead would clip WFMU, which already reaches full scale.

## Where earlier figures differ

`docs/station-research.md` ("Every stream, side by side") has one sample of each, taken on 22 to 24 December:
ten minutes long, except The Drop's, which was a short one, so it is weaker ground than the rest. Most agree
within 1 dB. These do not:

| Station | Earlier | Now (middle) |
| --- | --- | --- |
| KXLU 88.9 | -20.0 | -14.0 |
| WWOZ 90.7 | -12.8 | -16.7 |
| The Drop 104.7 | -14.7 | -17.2 |
| WFMU 91.1 | -19.0 | -20.3 |
| WKCR 89.9 | -23.8 | -21.4 |
| WXYC 89.3 | -18.2 | -17.0 |
| KALX 90.7 | not measured | -16.2 |

KXLU is 6 dB from its earlier figure and WWOZ 4 dB. None of the new samples of KXLU came near the earlier one.
One of WWOZ's came within about 1 dB. A level is only as good as the hours it was taken from.

## How it was measured

- `tools/loudness.py`, using the BS.1770 meter in `tools/try_station.py`, on the stream the public site plays
  (KALX's 320k AAC, not the house's FLAC). Every stream decoded as stereo.
- Round 1 took 3 minutes from each station and rounds 2 to 6 took 6. One connection to a station at a time, four
  stations at once, under the project's own name. No sound was kept.
- The first 5 seconds of each connection were left out, or 45 where a stream can open with an advert or a clip.
- **How long a sample has to be** was checked on 12 minutes each of WFMT, WUNC and KEXP. A stretch of 1 minute
  read up to 3.9 dB from the whole, 3 minutes up to 1.9 dB, and 6 minutes up to 1.1 dB. So later rounds took 6.

To measure again, run a round at several times of day into the same file, then print the tables:

```bash
python3 -m tools.loudness sample ~/loudness.jsonl --seconds 360
```

```bash
python3 -m tools.loudness table ~/loudness.jsonl
```

## What this cannot say

- **It is one day and one more morning, in a holiday week.** WKCR was playing its Bach festival in every sample,
  so its figure is for classical music, not for its usual jazz. Nothing between half past nine at night and half
  past seven in the morning is here, and no weekend.
- **Five or six samples are few.** A station's next show may sit outside the range above.
- **Loudness is not how loud it feels** for every kind of sound: quiet classical passages and speech can feel
  different from what the number says.
- **Peaks are sample peaks**, not true peaks, which can be a little higher.
- **It says nothing about iPhones**, which ignore a page's volume setting. Matching there would mean sending the
  sound through Web Audio, which needs each stream to allow it, and on 23 December WFMU's did not.
