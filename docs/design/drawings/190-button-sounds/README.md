# Button sounds: takes to choose from (#190)

> **Where it stands:** waiting for Miles's ears, 24 Dec 2026. Nothing is on the deck.
>
> Issue [#190](https://github.com/macamp0328/wiim-radio/issues/190). Open [`page.html`](page.html) on
> a phone: it is one file, and only "Play a station" asks the internet for anything. The same page is
> the bench's `#/bench/theme-button-sounds`.

**Nobody has listened to any of these.** The session that made them cannot hear. Recordings were
picked by their descriptions and cut by their waveforms; synth takes were written to a description.
Every take is levelled by its loudest 30 ms, with a ceiling on its peak.

Answer by name. "REC" is a real recording, "synth" is made by the browser (Web Audio).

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

## The freesound ones are not here

The recordings listed on #190 are on freesound, which asks for a sign-in to download. The session's
permission check also refused it a script that would have fetched the public previews, and
freesound's `robots.txt` turns ClaudeBot away. (The session had run one round of searches there
before reading it.) Their licences are as the issue names them, not re-read. BigSoundBank and
OpenGameArt ask AI tools not to fetch their sounds, so none came from there.

Each sound's section of the page links to them ("More ... recordings to fetch yourself"). A file
downloaded to the phone can be loaded there: it is cut into as many as five takes, levelled like the
rest, and given the next name. It stays on the phone.

## Making the file again

`node scripts/sounds-page.mjs`, in `web/`. The takes and the recipes are in
`web/src/theme/button-sounds/`.
