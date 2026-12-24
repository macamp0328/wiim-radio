# Button sounds: takes to choose from (#190)

> **Where it stands:** Miles picked on 24 Dec 2026, and it is on the deck: **Stop 1**, **ON AIR 4** and
> **Key 1** ([#190](https://github.com/macamp0328/wiim-radio/issues/190)). His words: "stop:
> recordings / on air: number 4, two taps / station key: recordings".
>
> The listening page and the takes he did not pick are gone; this is the record of what there was to
> choose from. What plays now is in `web/src/theme/sounds/`, and `#/bench/theme-sounds` presses it.

The session that made the takes could not hear them: recordings were picked by their descriptions
and cut by their waveforms, and synth takes were written to a description. "REC" is a real
recording, "synth" is made by the browser (Web Audio).

| Name | Kind | What it is |
| --- | --- | --- |
| Stop 1 | REC | A car stereo's tape deck, not a Walkman |
| Stop 2, 3, 4 | synth | A heavy key; the key and the motor running down; tape whining to a halt |
| ON AIR 1 | REC | A real microphone knocked as its stand is set up, not finger taps |
| ON AIR 2, 3, 4 | synth | One thump; a thump through a PA with feedback; two taps |
| Key 1 | REC | Buttons and a switch on a games console (3 takes) |
| Key 2, 3, 4 | synth | A dry click; a tape deck's piano key; a click with a spring |

<img src="img/page.webp" width="300" alt="The page: a button for each candidate, marked recording or synth">

## Where the recordings are from

Each licence was read from the source's own record (the Commons API and the archive.org item).

| Candidate | Source | Author | Licence |
| --- | --- | --- | --- |
| Stop 1 | [Car stereo tapedeck](https://commons.wikimedia.org/wiki/File:Car_stereo_tapedeck.ogg) | stephan (PDsounds) | Public domain |
| ON AIR 1 | [Fixing mic stand](https://commons.wikimedia.org/wiki/File:Fixing_mic_stand.ogg) | ezwa (PDsounds) | Public domain |
| Key 1 | [Physical PlayStation 2 sound effects](https://archive.org/details/ps2-sound-effects) | the uploader, not named, who says they recorded them | CC0 |

## The freesound ones were never here

The recordings listed on #190 are on freesound, which asks for a sign-in to download. The session's
permission check also refused it a script that would have fetched the public previews, and
freesound's `robots.txt` turns ClaudeBot away. (The session had run one round of searches there
before reading it.) BigSoundBank and OpenGameArt ask AI tools not to fetch their sounds, so none
came from there.
