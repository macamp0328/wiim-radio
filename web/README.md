# web/: the On Air front end

The On Air page (epic [#61](https://github.com/macamp0328/wiim-radio/issues/61)), built with
Vite, React and TypeScript. It is what the Mac serves at `http://onair.local/`, from the build the
release commits in `house/static/next/`, and the hosted site's front end
([#33](https://github.com/macamp0328/wiim-radio/issues/33)). The design is
in [`docs/design/`](../docs/design/README.md); where it is silent, use
[`inspiration.md`](../docs/design/inspiration.md). The rules for working here are in
[`AGENTS.md`](../AGENTS.md) and [`docs/agents/web.md`](../docs/agents/web.md).

## The five-minute start

Needs the Node in [`.node-version`](../.node-version).

```sh
cd web
npm ci                  # install exactly what package-lock.json says
npm run dev             # the page on sample data at http://localhost:5173/ , no server needed
npm run check           # types, lint, unit tests, both builds: run this before every push
```

Open `http://localhost:5173/#/bench/all` to see every piece in each of its states.

| Command | What it does |
| --- | --- |
| `npm run dev` | The dev server on **sample data**. Nothing else needs to run. Pick a set with `?sample=stopped` (see "The data layer"). |
| `npm run dev:trial` | The dev server with `/api` sent to a trial dashboard (never the live one): start `python3 dashboard.py --trial`, then `ONAIR_TRIAL_URL=http://127.0.0.1:<port> npm run dev:trial` with the port it prints. Anything but a loopback address with a port is refused. `python3 -m hosted.local` in place of the dashboard shows the page as the hosted site (see [`hosted/README.md`](../hosted/README.md)). |
| `npm run check` | `tsc` (strict), Biome (lint and format), Vitest, the build, then `try:hosted`. About 4 seconds. |
| `npm run format` | Lets Biome fix formatting and import order. |
| `npm run check:overflow` | With `npm run dev` running: opens every route (read from `src/shell/routes.ts` and the bench pages, so a new one is covered) in headless Chrome as a 390 px phone and fails if the page is ever wider than the phone. Needs Chrome and the pinned Node (`.node-version`; it reads `routes.ts` directly, which needs Node's type stripping); not part of `check`. An optional third argument saves a 390 px screenshot of the deck. |
| `npm run check:design` | Is it pixel perfect? Builds the page, opens every screen and every bench state at each phone and window size in headless Chrome and measures them. About a minute, nothing to start first. See "The design check". Not part of `check`. |
| `npm run shots:tray` | Pictures of the whole tray in two or three sets of colours, for Miles to choose from. Reads the stations from a running trial: `-- --port=<port> A "B: WFMU=244/0.67"`. |
| `npm run check:hold` | Is the paper that comes out of a key one piece of paper? Builds the page, puts a finger on its keys in headless Chrome at five sizes and watches every frame: no key moves, the film never jumps, only a tap tunes, focus goes where it should, and with the processor slowed down 4 times the browser still plays it. Under a minute; words after `--` pick some of it (`-- 427 scroll`). `-- --film` records it to `.shots/` instead (needs `ffmpeg`). Not part of `check`. |
| `npm run check:motion` | Does anything jump, blink or stay behind when a motion is interrupted? Builds the page, plays the unhappy paths in headless Chrome at five sizes and reads the moving parts on every frame. Under a minute; words after `--` pick some of it. It also puts a jump, a blink and things left behind into the page, and fails if it misses one. A new motion adds a scene to `scripts/motion-check.mjs`. Not part of `check`. |
| `npm run check:road` | Does the road trip ride well? Builds the page and rides with a finger from Chapel Hill to New York in headless Chrome, then with one tap to Seattle: where it starts, who comes up, how long the long way takes, that riding tunes nothing, that nothing is drawn at rest, the keyboard and "reduce motion"; then how many frames a second it draws with the processor slowed down 4 times (at least 50, on this computer's graphics chip). About a minute; `-- --shots` keeps pictures in `.shots/road/`. Not part of `check`. |
| `npm run icons` | Draws the home-screen, tab, link-card and menu bar pictures again from `web/icons/` with Chrome (or `CHROME=/path/to/chrome`). Only after changing a drawing; not part of `check` or the release. |
| `npm test` | Vitest alone. |
| `npm run try:hosted` | `build:hosted` into `node_modules/.tmp/`, so that a change that breaks only the public site's build fails before the merge and not at the deploy (#500). Under a second. |
| `npm run build:hosted` | The public site's build, in `hosted/build/page/`: with the lock's dark start (`VITE_ONAIR_HOSTED=1`) Cloudflare's files from `web/hosted/` (headers, routes, the page for a wrong address, robots.txt and its like, the privacy page) and the site's full address (`site.json`) in the link card. The Mac's build has none of those. A second pass (`--mode tv`) adds the TV's page, `tv.html` (see "The TV's page"). |
| `npm run build` | Static files in `web/dist/`, with relative links, so the same build works at `/` or under any folder. |

`python3 dev.py check` (repo root) runs `npm ci` for you when `web/node_modules` is missing or does not match `package-lock.json`, then
`npm run check`, and says it skipped the `web/` checks only when Node is not installed. It also refuses an
em dash anywhere in `web/src`.

## Layout

```text
src/shell/       the frame: header, screen stack, wide-layout slots; mounts every feature
src/theme/       tokens, fonts, shared parts (keys, panels, lights)                  -> #66
src/api/         types, client, store, sample data (see "The data layer")            -> #67
src/features/    one folder per piece (below)
functions/       the public site's proxy, a Cloudflare Pages Function (hosted/README.md, "The proxy")
hosted/          files only the public site's build has: _headers, _routes.json, 404.html, robots.txt and its like, the privacy page
src/tv/          the page a TV opens when somebody casts to it (see "The TV's page")     -> #334
src/bench/       a page that shows one piece at a time, in each of its states
```

Features, each a folder `src/features/<name>/` and each built by one session:

| Folder | Piece | Issue |
| --- | --- | --- |
| `light` | The ON AIR light | #69 |
| `keys` | Station keys and the tray | #70 |
| `strip` | The now-playing strip | #71 |
| `player` | The sound on this phone (the public site) | #72 |
| `bottom-keys` | The keys along the bottom | #73 |
| `last10` | Last 10, with Save and Share | #74 |
| `guide` | The Guide | #75 |
| `more` | More, round the back | #76 |
| `map` | Signal map | #77 |
| `status` | Status | #78 |
| `saved` | Saved songs | #79 |
| `tuning` | Tuning in | #81 |
| `screensaver` | Screensaver | #82 |
| `wide` | Wide screens | #83 |
| `auth` | The lock of the hosted site | #93 |
| `figures` | Little figures on the deck | #277 |
| `knobs` | Round the back: two knobs that bring out three stations | #275 |
| `changes` | What changed, for a listener. The release writes its list, `entries.json`, from the `For listeners:` words of a fragment ([`changelog.d/README.md`](../changelog.d/README.md)); its version line is from `build.json` (`loadBuild()`). `ChangesRow` is the row in More, with a dot by `changes-seen` in `localStorage` | #573 |
| `welcome` | The welcome letter, for a first visit to the public site | #571 |
| `road` | The road trip: a bike on the true roads of the lower 48 | #437 |

Every feature folder holds, at least: `index.tsx` (its default export, which the shell mounts at
this fixed path), `bench.tsx` (its bench page) and `*.test.tsx` (its tests). A stub draws a
labelled box until its session replaces it.

## Routes

Hash routes, so no server needs route rules and the phone's Back button works. The shell declares
all of them now; a feature never edits `src/shell`.

| Address | Shows |
| --- | --- |
| `#/` | The deck: light, keys, strip, player, bottom keys, with the tuning and wide slots |
| `#/more` | More |
| `#/status` | Status |
| `#/saved` | Saved songs |
| `#/map` | Signal map |
| `#/guide` | The Guide |
| `#/road` | The road trip (its key is on the signal map) |
| `#/screensaver` | Screensaver |
| `#/knobs` | Round the back: the two knobs (the Mac's page only) |
| `#/changes` | What changed |
| `#/last10` | Last 10 of the playing station |
| `#/last10/<slot>` | Last 10 of the station in that slot (the feature gets it as its `slot` prop) |
| `#/bench`, `#/bench/<id>`, `#/bench/all` | The bench: the list, one piece, every piece |

An address nobody declared shows the deck. `#/youtube`, the set-up screen that was taken out
(#192), still opens Saved songs for an old bookmark. The list lives in `src/shell/routes.ts`.

## Casting to a TV

What Google's terms ask of all this, and how the app is published: [`docs/casting.md`](../docs/casting.md). Read it before changing the button, its
icon, the volume or what a TV shows.

"Cast to a TV" is a key in More (#334, `src/features/more/CastRow.tsx`), on the public site only and in browsers that have
Cast. Until the app is published with Google, only the TVs registered in its Cast console can open it: anybody else's list has
no TV of theirs in it. The app's id is `cast` in `site.json`; it is public.

The key stays down from the tap until the TV is let go, and the line under it says how it is. The strip says "On (the TV's
name)" while the TV has the sound, a toast tells of a change to whoever is on another screen, and the lock's panel has
"Let go". Google's Cast button (`CastButton.tsx`) is in the header beside More, and at the head of each screen that `casts` (`shell/screens.ts`) and
covers the deck: it begins a cast, and during one leads to the row. Under the row is the TV's volume (`CastVolume.tsx`, #395): what the TV
says, whoever turned it, and a line about the TV's own remote where a phone cannot change it, also where the TV only claims it can. The states are `castMachine.ts`'s; `castWords.ts` has every sentence.

## The TV's page

`/tv` on the public site (`tv.html`, `src/tv/`, #334) is what a TV opens when somebody casts On Air to it: the
screensaver, with the phone as the remote. Any browser that is not a Cast device is sent
to the front page before Google is asked for anything. The Mac's build has no such page.

| File | What it does |
| --- | --- |
| `link.ts` | Google's receiver script behind a small interface, and a pretend one |
| `desk.ts` | Takes in what the phones want, has the store play it, and tells them how it is. The rules of the messages are in `src/api/castMessages.ts`, which both ends import |
| `speaker.ts` | The TV's speaker: `stream.ts` where a page may read the station's stream, `audio.ts` where not |
| `stream.ts` | One player for good. The page reads the stream itself, and when a line goes quiet it joins a new one to it. StreamTheWorld is asked from the first byte (`Range`), or it ends after 2 seconds (#495); a TV that may not ask so and is cut goes to `audio.ts` |
| `splice.ts` | Finds the byte where the old line ended in what the new one brings. Nothing is encoded again |
| `audio.ts` | For stations that forbid reading (WFMU, KALX): at the first sign of a stream running dry it starts a silent spare, which takes over, with a small hop |
| `words.ts` | What the screen says when nothing sounds |
| `Guard.tsx` | Catches a failure while the screen is drawn, so that the plain card takes its place and the screen is never empty |
| `together.test.ts` | A real phone store and a real TV desk over a line that loses, delays and reorders |

The store is the ordinary one with a memory for nothing, so the TV never starts a station by itself. With no phone and
no sound the page closes itself after 30 minutes, or after 5 if no phone ever spoke to it. To see its looks: `#/bench/screensaver`, "On a TV".

**Old TVs** (#482). A second generation Chromecast has Chrome 90, which cannot draw the screensaver. The page asks the browser what
it can do (`features/screensaver/needs.ts`, never its version) and, when something is missing, draws `PlainCard.tsx`: station, song
and cover, still but for the burn-in steps. The same card takes over when drawing the screensaver fails on any TV. So everything the
TV's page runs, except drawing the screensaver, may use only what Chrome 90 has: `PlainCard.tsx` and `plain.css`, and also the store,
`desk.ts`, the speaker and `stream.ts`, which an old TV runs all along. `--mode tv` builds for Chrome 90, which rewrites newer syntax
but adds no missing method such as `.at()`, and the card's fallback does not catch an error from a timer or a promise. `vite.tv.test.ts`
reads our own code on the built page for such methods, all but the screensaver's drawing, and loads the whole page with them taken
away, since the top of every module runs before the choice. A package's method that is only used later goes unchecked.
The diary (`python3 -m tools.cast_trail <address>`) says which of the two a TV got and why. The bench cannot show the card (it is sized
by the whole window): look at it in a hosted build, at 1280x720.

## The slots: what the shell mounts, and from where

The shell owns the frame and mounts every piece by a fixed export. A feature keeps its export
names and draws only what goes inside its slot; it never edits `src/shell`.

| Slot | Where | Export it mounts |
| --- | --- | --- |
| Light | header, left | `features/light` default |
| More key | header, right | `features/more` **named `MoreKey`** (a `<KeyLink depth="low" href="#/more">`) |
| Tray of station keys | deck, fills the height and scrolls inside | `features/keys` default (draws its own `<Panel tone="tray">`) |
| Strip | deck, under the tray | `features/strip` default. The square at its start is a box (`CoverBox.tsx`, #239) that turns between the station's logo and the song's cover; `cover.ts` says when. A tap tapes the cover up over the page (`Tape.tsx`), clear of the bottom keys and, but on a very small phone on its side, of the strip |
| Bottom keys | deck, last row | `features/bottom-keys` default |
| Engine layer | a layer over the whole deck, taps pass through it | `features/player` default (This phone audio) and `features/tuning` default (the tuning-in show). Each sets `pointer-events: auto` on what must take taps |
| Lock | over the top of the tray, only while a hosted site wants its password | `features/auth` default (gets `lock`), and `useLock()`, which the shell calls (see "The lock") |
| Stacked screen | `#/more`, `#/map`, `#/guide`, `#/road`, `#/status`, `#/saved`, `#/screensaver`, `#/knobs` cover the deck on a phone | the feature's default, drawn inside the shell's `ScreenFrame` (heading, scrolling body, back crumb) |
| Sheet | `#/last10`, `#/last10/<slot>` lie over the screen they were opened from (the deck, the map), on any width | `features/last10` default (gets `slot`), drawn inside the shell's `Sheet`. Start with your own heading; the close key sits at the sheet's top right and the first child leaves 44 px for it |
| Column | wide layout only (900 px and up, or a phone on its side from 560 px): `<aside>` to the right of the deck | `features/wide` default, as `<Wide screen renderScreen />`: with no `screen` it is three hours of the Guide (`features/guide/GuideList.tsx`); else `renderScreen(name)` draws the screen the address names, framed as on a phone. `#/guide` and `#/road` cover the whole window instead (as does `#/map` under 700 px wide), and `#/last10` lies over the column (shell.css) |
| Screensaver watch | nowhere: it draws nothing | `features/screensaver` **named `ScreensaverWatch`** (from `watchers` in `features.tsx`): after 5 idle minutes, while something plays, it goes to `#/screensaver`, though never on a phone (`isPhone` in `src/api/device.ts`) |
| Little figures | a layer over the deck, and one among the keys that scrolls with them; only one with headphones takes a tap | `features/figures` default (#277). It decides by itself whether one may come; when is in `engine.ts` (`FIRST_MS`, `NEXT_MS`), what they come for in `cast.ts` (`ODDS`). To see one at once: turn them off and on in More, or `localStorage.setItem('figures-due', '0')` and reload. Its drawing code is a chunk of its own (`Stage.tsx`). `FiguresRow` is the row in More. It reads the deck as drawn (`world.ts`); the one among the keys is an `li` it adds to the tray's list of keys itself, not React, for as long as somebody is there, and a landing lets a key give a little |
| The welcome letter | a layer over the deck, public site only, that takes no tap beside its paper | `features/welcome` default (#571). It decides by itself whether to come: `seen.ts`, one line `welcome-closed` in `localStorage`. Every word is in `words.ts`. To see it: **What is this?** in More, or clear the site's storage and reload. It finds its place by the deck as drawn (`lay.ts`: `.shell-strip`, `.shell-tray`, `.shell-side`). `WelcomeRow` is the row in More. Its creature is a chunk of its own (`act.ts`), made of the little figures' `Actor`, and it books their next visit (`noteVisit`) |
| Toast | one place under the header | none: raise it with `useOnAir().actions.toast(message, kind)` (see "One toast") |

Whatever covers the deck gets the same Stop key over it (`CornerStop`, `features/bottom-keys`,
mounted by the shell), in the deck's own corner on an upright phone; the back keys end short of it
(`data-stop` in `shell.css`). A new covering screen needs nothing, unless its way back is not
`.screen-back`.

The deck is the same in every layout: keys over the strip over the bottom keys. A wide window
only adds a thinner column beside it (`shell.css`), so nothing is mounted again when the window
changes width, and the tray reads `--keys-across` and the gaps from the shell (four keys in a row,
five from 1020 px). On a phone on its side (560 px wide or more, 480 high or less) the deck's boxes
step aside (`display: contents`): the strip heads the column, the stations are one row that slides
sideways, and the deck never scrolls up or down. Beside the column the strip is one height in every state;
an upright phone's folds when nothing plays, and no key moves either way.

A feature never needs to edit `src/shell/Shell.test.tsx`: it finds the pieces by their `data-slot` wrappers (direct children of the header, the deck and the engine layer), never by a stub, so a built piece passes where a stub did. If you think you must edit that test, the test is wrong: say so in your pull request.

How a stacked screen is framed (its heading, its small text, where its back crumb goes) is a
table in `src/shell/screens.ts`. Today: More, Signal map, Guide go back to the deck; Status and Saved
songs go back to More; the Screensaver is bare (the frame draws nothing round it: it has its own way back).

The shell also looks after the keyboard and the Back button (`src/shell/useScreenNav.ts`), so a
feature does nothing for it: a screen takes focus when it opens, whatever opened it gets focus back,
Escape does what the back crumb does, and closing goes one step Back where that is where it leads.
On a wide window the More key stays down while More is open, and pressing it again closes More: the
shell closes for any link in it with `aria-expanded="true"`.
On the Screensaver, Tab and the arrow keys move between the faces, the back key and Stop, Enter or Space
presses the one in focus, and any other key leaves.

Focus the page moves after a touch or a mouse press draws no ring, and after a key press it does
(`src/theme/focusRing.ts`; Safari would otherwise ring it either way). A sheet, a screen and the
screensaver never draw one round themselves.

## The look: `src/theme/`

Import from `../../theme`. Values are in `docs/design/tokens.md`; the bench page
`#/bench/theme` shows every part in every state, and is the reference. Never write a raw border width or
colour: the tokens are in `tokens.css`, and `pixel.ts` keeps borders even on a phone's own pixels.
`stationMark()` gives the letters that stand in for a missing logo.

| Part | Props | Notes |
| --- | --- | --- |
| `Key` | `tone` (`cream`; `red` is Stop's alone; `white` a latched Save; `ink` a key asking again), `station` (a `{hue, lightness}` look), `depth` (`deep` station key, `tall` default, `low` More key, `flat` list-row icon key), `latched`, `stack` (icon over label), `flush`, plus any button prop | A real `<button>`. Raised, held down while pressed, latched down (12 px for `deep`, 9 px for `tall`), pale but readable when `disabled`. `::before` is its press area. A boolean `latched` also sets `aria-pressed`. Keys draw their own 3 px outline and neighbours never share one. |
| `KeyLink` | the same without `latched`, and `href` | The same key as an `<a>` |
| `Panel` | `tone` (`panel` `strip` `tray`), `as` | The inset panel |
| `Well`, `Readout` | `tone` (`dark` `white`), (`green` `teal`, and `cream` `sand` for a programme) | The black readout box and its kinds of type; the white logo square |
| `Led` | `tone` (`green` `amber` `red` `off`), `size`, `blink`, `label` | Pair a lamp with text; give `label` only when it is the sole word |
| `Paper`, `PaperRow` | `title` | The handwritten sheet and a ruled line |
| `ScreenFrame` | `title`, `aside`, `backHref`, `backLabel`, `bare` | The shell draws it; features rarely need it |
| `ScreenAside` | children | Small text beside the screen's own heading, from inside the screen ("9 saved"). For words that change; fixed ones are `aside` in `shell/screens.ts` |
| `usePicture(src)` | returns `ready`, `failed`, `img` (props for the `<img>`) | Keeps what is drawn under a logo until the logo can be painted, so its square is never blank |
| `LinkRow` | `title`, `sub`, `href` | The row that leads to another screen (More) |
| `Sheet` | `label`, `onClose` | The shell draws it round Last 10. Your content scrolls inside it; the close key stays at the top right. While it is open on a phone the deck is `inert`, so Tab stays in the sheet; on a wide window it lies in the column and the deck stays in use (`aria-modal` is false) |
| `Toast` | `message`, `tone` (`ok` `warn` `error`) | Only the plate. The shell draws the data layer's one toast with it (see "One toast") |
| `HeartIcon`, `ShareIcon`, `Last10Icon`, `GuideIcon`, `StopIcon`, `MoreIcon`, `MapIcon`, `StatusIcon`, `NoteIcon`, `PhoneIcon`, `PlayIcon`, `CloseIcon`, `ChevronIcon`, `BackIcon` | `size`; `filled` on the heart | The icon set: one ink line on a 24 by 24 grid (see "Icons"). Decoration only: the key they sit in carries the name |
| `stationStyle(look)` / `stationColours(look)` | a station's `look` as it comes (the data layer's `Look`), or `null` for neutral cream | Put `style={stationStyle(station.look)}` on an element and use `var(--st-face)`, `--st-lip`, `--st-side`, `--st-deep`, `--st-neon`, `--st-glow`, `--st-halo`, `--st-rim`, `--st-sign` and `--st-wash` below it. Never a list of station names. |
| `useReducedMotion()`, `useMediaQuery(q)` | | For script-driven motion; CSS needs nothing |

**Fonts** are vendored, not fetched: the latin subset of Bagel Fat One, VT323 and Caveat (600, 700)
as `.woff2` files in `src/theme/fonts/`, each beside its SIL Open Font License text (copied from
the `@fontsource` packages, version 5.3.1). They are vendored rather than added as three
dependencies so that `package.json` stays short and the files and licences are visible in the
repository. Nothing asks an outside host for anything at run time (a test guards this).
Bagel Fat One and VT323 are built into the style sheet (`?inline` in `fonts.css`) and the page waits
for them, so nothing is ever drawn in another font first; the handwriting is fetched after the deck.

**Icons.** The page's own icons are drawn in `src/theme/icons.tsx`; use one of those before drawing
another, and add a new one there so the set stays one hand. The pictures that must be files (home
screen, browser tab, link card, Mac menu bar) are drawn in `web/icons/` and rendered with
`npm run icons` into `web/public/` and `house/static/menubar/`. Commit the source and the
pictures together. The app icon is a boombox built like a station key; the browser tab, where a
boombox is too small to read, is one key with its lamp lit.

**Motion** honours "reduce motion" in one place: `src/theme/motion.css` cuts every animation and
transition when the device asks, and the shell keeps `<html data-motion="reduce|full">` in step.
**One toast.** The page has exactly one, and it lives in the data layer: raise it with
`const { actions } = useOnAir(); actions.toast('Link copied', 'ok')` (kinds `ok`, `warn`, `error`;
the store clears it after a few seconds). The shell's `ToastHost` (a polite live region under the
header) draws it with the theme's `Toast` plate. The theme has no toast provider or hook of its
own: it was removed so there is one way, not two.

**A station that will not play** (`features/player/gone.ts`: which way it failed, and every place's
words for it) is said on the paper over the deck. The paper lies under any screen that covers the deck,
so there the toast says it, once for each failure and never on a try the page makes by itself. The
map's sentence and the screensaver's large words go on saying it when the toast has gone.

While the paper is up the tray has room at its foot (`features/keys/room.ts`), so the last stations
scroll clear of it. The room goes when that moves no key: at once, or when the listener has scrolled out
of it. The dial needs none, its needle being above the paper, and the one row of a phone on its side has
none: there Escape clears the way, or Stop. Escape puts the paper away until the next failure, or the
next try somebody asks for; the stream goes on being tried.

**What has the keyboard hands it on when it goes**, with `preventScroll`, and only if it had it: the
strip's Play and its picture to each other (`useHandOn` in `features/strip/CoverBox.tsx`), Last 10's Try
again to the heading, and the paper to the station's key if that is in sight, else to Stop.

**No sideways scroll.** Nothing a slot holds may widen the page: the shell's boxes can all shrink
(`min-width: 0`) and the frame clips what still does not fit (`overflow-x: clip`). A unit test
guards those rules; `npm run check:overflow` measures the real page in Chrome at 390 px on every
route. Take review screenshots with it (`node scripts/overflow-check.mjs <url> 390 shot.png`), not
with headless Chrome's own `--screenshot --window-size`, which cannot go under about 500 px wide
and crops the page instead.

A feature writes no `prefers-reduced-motion` rule of its own; if it moves things from script, it
asks `useReducedMotion()`.

## The data layer (`src/api`)

One typed client and one store for today's API. A feature reads the store and never fetches by
itself:

```tsx
import { useOnAir } from '../../api';

const { stations, playing, mode, inHouse, actions } = useOnAir();
```

`useOnAir()` needs nothing mounted above it. It returns the stations (each with `playing`,
`tuning`, `canPlay`, `listeners`, `songSaved` and its `look`), what is playing, the mode (`house` on
the Mac's page, `phone` on the public site: nobody chooses it), a switch underway, the streamers, the saved count, a toast
and the `actions` (`play`, `stop`, `save`, `share`, `syncSaved`, `loadHistory(slot)`,
`loadGuide`, `loadStatus`, `loadSaved`, `applyPresets`). The page is "in the
house" when `/api/now` has a `devices` key: ask `inHouse`, never the address bar. To hide or
reword something the public site does not have, ask `publicSite` instead (see "The public site"). Measure song
progress with `useServerClock()` and `songProgress(station, now)`, which use the server's clock.
`src/api/index.ts` lists everything exported.

**This phone** (`phone.slot`, `phone.status`) is `loading`, `playing`, `paused` or `error`. A paused
station stays latched and on the lock screen, and Play (in the strip, in the square the station's
picture leaves) joins the live stream again: that is what a lock-screen pause, a call or unplugged earphones do (`actions.pausePhone`, `resumePhone`,
`stopPhone` act on the phone; on the Mac's page none of them makes a sound). A stream that drops or goes quiet is tried again
with growing waits, about three minutes of them in all (`RETRY_MS` in `store.ts`), and `phone.lost`
says the signal is gone. Until the sound is back `phone.catching` is set, and the station's row stays `playing` with
`catchingUp` (not `tuning`, which is for what somebody pressed); a TV's row does the same. `useCatchingUp()` (`features/tuning`)
says when that has gone on long enough to show. Silence plays meanwhile (`bridge()` in `audio.ts`): with nothing playing,
Chrome takes the player off the lock screen and Android cuts the locked browser off the network, so
no try would get through. While the phone or the house plays, the store goes on asking for news
with the page hidden. Chrome drops a paused player from the lock screen after about a minute; the
page keeps it.

**A newer version** (`src/shell/useFreshPage.ts`, #304). A page left open keeps its code, so when
it comes back into view (or out of the back and forward cache) it asks for `index.html` past the
cache, at most every 3 minutes, and reloads if that names other script or style files than it
started with. It reads the files' names, not `build.json`'s commit, which moves for deploys that
leave the page alone. It never reloads with sound on this phone, within an hour of a pause (a `ready` station is none), over a
dialog or sheet, typed words, a key at work, a request that changes something or the share sheet
(`src/api/changing.ts`), or once the person has touched the page. It loads for a build once
(`sessionStorage`; refused storage means never), and any failure means nothing happens. A new
dialog has `role="dialog"` or is a `<dialog>`, and a new key that works for a while says
`aria-busy`: that is what holds the reload off.

**The tab's title** (and an installed app window's) says what is heard: "Song · Artist · Station",
else the programme or show and the station, else `SITE_NAME`
(`features/player/tabTitle.ts`). The tab's icon goes by the same rule: the station's colour with
the lamp lit, else cream with it dark (`tabIcon.ts`). In a hidden tab with nothing playing the store does not ask, so
music started from somewhere else shows once the tab is looked at again. A browser may slow a
hidden tab's asking to once a minute.

**Coming back** (#297, `api/comeback.ts`). The store keeps this phone's station in `localStorage` under `last`, by
name, with whether it was sounding (`on`), held (`paused`) or `stopped`. On the first answer a
visible page gets, on the public site and past the lock, it takes the station up. It is held first,
`phone.status: 'paused'` with `ready: true`, and the stream is asked for: a refusal leaves it so,
with no error and no tuning-in, and lets go of the stream, so that nothing nobody hears is
downloaded. It is only held, never asked for, after a pause, after
`useFreshPage`'s own reload (`api/reload.ts`), under a `#/last10/<slot>` address, or while another
tab of the site sounds (asked over a `BroadcastChannel`, which plain http has too). A station that left the lineup is forgotten. The strip's
`Last:` line says a stopped one (`onAir.last`). **Draw "playing" with `sounds(station)`**, not
`station.playing`: a `ready` station is latched and must not look or read as playing.

**Casting to a TV** (#334). The phone's half is built and nothing shows it yet: no page is given a
way to a TV, so `actions.castTap()` does nothing and no request goes to Google. The parts, in
`src/api`:

- `castMachine.ts`: every state, event and wait, as one pure function. Its tests have a row for every
  event in every state; a new event does not compile without one.
- `castMessages.ts`: what the phone and the TV say to each other, and what the TV must do with it.
  Both ends import it.
- `castSender.ts`: Google's script behind a small interface, and `createSampleSender()`, which a bench
  state or a test hands to `createSampleStore({ cast: { sender, tabStorage: null } })`. **One line to the TV at a time:**
  beside a second one, Chrome on Android brings the page none of the TV's answers. It also takes every `null` out of a
  message to the TV, so nothing may hang on one arriving.
- `casting.ts`: the timers, the messages said again until answered, and the tab's own note for a reload.

While the TV has the sound, `place` is `tv`, and `playing`, `tuning` and `canStop` are the TV's.
**Ask `place` where the sound is**, not `mode`, which only says which version the page is. `phone` is always this
device's own speaker. `heldQuiet(onAir)` says that the station is paused, here or on the TV, and
`soundWord(place)` is the word after "your". The page never reloads itself in the middle of a cast,
and one opened after a cast starts no sound.

**Sample data in dev, the real server in a build.** `npm run dev` and every test run on recorded,
scrubbed sample sets through the same client: nothing needs a server and nothing reaches a speaker.
`npm run dev:trial` and a production build send the same calls to same-origin `/api`. The built page
never loads the sample data: only the bench does, from its own chunk. Pick the set
in dev with a query parameter, no code change: `http://localhost:5173/?sample=stopped`.

| `?sample=` | The house is |
| --- | --- |
| `house` (default) | Playing The Current on every streamer. Followers say "stop" and "Unknown" for themselves, as real ones do: ask `stateOf()` |
| `phone` | The public site, playing KEXP on this phone |
| `stopped` | Nothing playing |
| `switching` | Changing to WYEP (the tuning-in state) |
| `stale` | Two feeds failed lately and show their last good answer |
| `down` | Two feeds are down: WNCU says "Feed unavailable", KXLU (refused by Spinitron) its programme |
| `mini-off` | One Mini switched off at its outlet |
| `no-speakers` | Every streamer switched off at its outlet (the strip says "No speakers are on") |
| `needs-look` | One streamer with presets behind, one with a changed firmware |
| `no-youtube` | YouTube Music not connected |
| `padded` | Eighteen stations, so the tray scrolls |
| `hosted` | The public site as it answers today: no streamers (it plays on this phone), no YouTube key, nothing saved |
| `locked` | A hosted server that wants its password: any word opens it but `wrong` |
| `no-place` | Playing, with no place known for the listener: `listener` is `null` (the maps draw no glowing dot and no route) |

**Where the listener is** (`useOnAir().listener`, a `Place | null`) is the city the Mac's public
address resolves to, to one decimal place (#106), or `null` when it is not known or switched off.
Every set but `no-place` has `SAMPLE_PLACE`, a made-up city where the sketches draw the house
(screen G), which is off the coast: a real one is a city, so it can sit on top of a station's pin.
A trial dashboard never looks it up, so under `dev:trial` it is `null` unless the trial's
`--data-dir` holds a `config.json` with a place written by hand (see the root README).

**In a bench state or a test**, wrap the piece in `<OnAirSample set="...">`. Actions act on the
sample (a key latches, Save fills the list) and never touch the network:

```tsx
// bench.tsx: one state per look of the piece
{ name: 'Stopped', render: () => <OnAirSample set="stopped"><Keys /></OnAirSample> }

// a test
render(<OnAirSample set="padded"><Keys /></OnAirSample>);
```

A test that wants to look at what the sample server was asked, or the pretend speaker, makes the
store itself: `const s = createSampleStore({ set: 'hosted' })` (it has `s.store`, `s.server.calls`
and `s.audio.log`) and mounts it with `<OnAirProvider store={s.store}>`.

Listener counts are drawn only when the server sends them: the public site does (#98,
`hosted/README.md`, "Listener counts"), the Mac does not. Without them the store holds sample
numbers (`sampleListeners(slot)`), which nothing draws; `listenersAreSample` says which it is. Fixtures in `src/api/fixtures/` were recorded from
`python3 dashboard.py --trial`, then scrubbed (streamer names and addresses invented, no playlist
links); they pass `python3 dev.py secrets`.

## The public site

The same page serves Miles's Mac and the public site (`hosted/`). The public one has no house, no
saved songs (accounts are #95) and, at launch, no YouTube key. Nothing there talks as if it had them,
offers them, or says they come later:

- **`useOnAir().publicSite`** is the one thing to ask. It is true once a server answers with no
  streamers, while the lock is up (the Mac never asks for a password) and, before either, in a build
  made with `VITE_ONAIR_HOSTED=1`. `!inHouse` is not the same: it is also true before the first
  answer, on the Mac too.
- **Share** sends the song, the station, the site's name and the page's own address, with the song's
  link too when `/api/share` gives one. It never ends in an error, and with no key it asks the server
  nothing, so the share sheet opens on the tap. The words are `publicShare` in `src/api/share.ts`.
- **The name** is `SITE_NAME` in `src/api/site.ts`. Code takes it from there. The plain files
  (`index.html`, the manifest, the icons and the link card) write it out, and `name.test.ts` fails when
  one differs. After a change of name, also run `npm run icons` to draw the link card again.
- **With no server**, say `UNREACHABLE` (`Could not reach On Air.`); the Mac keeps its words about the
  dashboard.
- **The list of saved songs** (`/api/saved`) is never asked for.
- **No Save:** `SaveButton` draws nothing, so the deck has four keys and a Last 10 line only Share.
  More has no Saved songs row, and `#/saved` shows the deck.
- **Status** shows the station feeds and the version. More has a plain Status row in place of the
  streamers.

## Words for the device

Never write "phone" for the thing the page is on: `deviceWord()` (`src/api/device.ts`) gives `phone`
on a phone and `device` on a computer or a tablet, as in "this device".
The mode is still called `phone` in the code. A test's browser reads as a phone unless it says
otherwise with `stubMedia`.

## The bench

`src/bench/` finds pages by itself with `import.meta.glob`, over `src/features/*/bench.tsx` and
`src/theme/**/bench.tsx`. There is no list to edit. A page default-exports `defineBench({ title,
states: [{ name, render }] })`, one state per look of the piece ("Playing", "Stopped", "Tuning in").
Each state is drawn in a frame as wide as it will really be: 390 px by default, or
`width: 'wide'` (1180) or `'fit'`. States sit side by side, so `#/bench/all` shows many at once.

A piece that reads the shared data (`useOnAir()`) is shown against a named sample set. Give a
state a `sample` (one of `SAMPLE_SET_NAMES`: `house`, `stopped`, `padded`, ...) and the bench wraps
it in the data layer's `<OnAirSample set=...>` for you; a state that names none reads `house`:

```tsx
defineBench({
  title: 'strip',
  states: [
    { name: 'Playing', render: () => <Strip /> },
    { name: 'Stopped', sample: 'stopped', render: () => <Strip /> },
  ],
});
```

A page can pass its own `provide(children, sample)` to wrap differently, and a state can wrap
itself, since `render` returns any node. The default lives in `src/bench/provide.tsx`.

The bench builds with the page (in its own chunk), so a preview can show every state.

## The lock

A hosted site answers 401 until it is given its password, unless Miles has opened it (`hosted/README.md`, "The door"). `useOnAir().locked` is then
true, and the page shows the deck asleep (`?sample=locked`). The Mac never answers 401, so its page never
has any of this but the words for a server that is away (below).

- **The sleeping keys are the real ones.** The 401 brings each key's slot and colours (never its place on the map or time zone, which would name it), and the store
  makes blank rows of them, so the tray lays itself out as it will stay. The first real answer fills the
  same elements in. `locked: false` and the songs come in one update.
- **The look is one number.** `useLock()` gives a phase, the shell writes it as `data-lock`, and
  `auth.css` runs `--sleep` from 1 to 0. None of its rules may change a size or a place.
- **Typing stirs it** (`stir.ts`): one sleeping key, its small screen or the sign for a character, the whole
  deck once for a password filled in whole, and a little lighter the more there is in the field. It is told
  only how long the password is. At most one stir every 340 ms, so nothing flashes 3 times in a second, and
  none with "reduce motion", where only the deck's colour changes. It sets `--warm`, `--stir` and `--gleam`,
  past React.
- **A hosted build** is made with `npm run build:hosted` (`VITE_ONAIR_HOSTED=1`). Until its first answer it shows only
  the dark sign, so someone who is let in already sees no lock, and nobody sees a deck that then locks.
  The Mac's build is made without it.
- **A server that gives nothing to draw** (#232): where the password would be asked, the page says
  `UNREACHABLE` ("Dashboard server not reachable." on the Mac), once an ask has failed or none has been
  answered for 8 seconds (`SLOW_MS`), so a slow start says nothing. A hosted build stays on the dark sign
  meanwhile. The store asks again after 3, 6 and 12 seconds, then every 30, and at once when the device is
  back online; the deck or the lock then comes by itself. A page that already has its keys keeps them, and
  what it plays goes on.
- **`npm run check:entry`** opens that build in headless Chrome and writes down the box of every station key and bottom key on
  every painted frame from the first character typed until the lock is gone: six sizes, a quick and a slow server, a scrolled tray, reduced
  motion, a wrong password first, a password filled in at once, and someone already let in. It fails if a key moves, is not the same
  element, or is awake without its song, or if the bottom keys are not as many asleep as awake. It also
  plants five faults and fails if it misses one. It also opens a server that is away at first: the words,
  then the deck by itself, with the sign where it was.

## The design check

`npm run check:design` looks at what a person looking at the layout misses. It builds the page, serves
**the build** (not the dev server: the built stylesheet's order differs) with the sample sets answering
`/api`, and opens every route, every sample set and every bench state in headless Chrome, at the
phone sizes 427x817 (Miles's Pixel 11 Pro with Chrome's bar showing, at both of its resolutions),
360x640, 360x800, 384x832, 412x780, 412x790 (a Pixel 9), 412x915 and 320x568, at 412x915 zoomed to 130% (so 317 px wide), at 390x844
zoomed to 150%, 175% and 200% (260, 223 and 195 px wide; every screen but the Mac's knobs, in three sample sets, and the sign-in page), at 897x295
(Miles's phone on its side), 915x412, at 568x320 and 667x375 (small phones on their side; with the
bigger station keys too), and at 1180x820, 1440x900 and 1920x1080. The public site's deck is looked at once more at every size as a first visitor sees it, with the welcome letter on it; every other look, here and in `check:hold` and `check:motion`, is of somebody who has had it. Nothing leaves the machine and nothing reaches a speaker. The clock always says 10:48 PM,
so it gives the same answer at any hour. Run it before a pull request that changes how anything looks.

| It says | It means |
| --- | --- |
| `LETTERS CUT` | A box that hides its overflow slices through the letters. It measures the ink, not the line, and also tries `Égjpqy,` in the same place: the next song may have the tails and accents that the sample does not. |
| `SHORTENED` | Text that does not fit is hidden, and nobody said that was meant (see the marker below). |
| `SPILLS OUT` | Letters run out of the box they sit on, or over the wall of the key (its border, not its outer edge) they sit in. |
| `SMALL PICTURE`, `LARGE PICTURE`, `STRETCHED` | A picture under 85% of its frame both ways, bigger than its frame, or out of shape. Station logos are stood in for by square, wide and tall ones. |
| `TAP TARGET` | Under 40 by 40 px. |
| `CONTRAST` | Text under 4.5:1, or 3:1 from 24 px (18.66 px bold). Every colour of a gradient counts. |
| `OPENS UNSEEN` | A screen that opens with its top out of view, so that a press seems to do nothing. |
| `OFF SCREEN`, `GESTURE BAR`, `COVERED` | Out of reach, under Android's gesture bar (24 px) when scrolled to the end, or under something else. |
| `CUT EDGE` | A tray that scrolls ends in the middle of a line of text or on the foot of a key, so it looks cut off and not as if more is below. Whole screens and sheets are left out: there the words decide where the edge falls. |
| `MOVES` | Something fixed changed size or place: when the song changed, when Save, Share, Sync or Bring up to date was pressed, or between two states of the house (`FIXED_PARTS`). A key that sinks when pressed is no move. |
| `GROWS` | A panel that stood there from the start takes another size when the first answer comes. |
| `FILLS IN`, `LATE FONTS`, `LATE LOGOS` | What jumps on a slow first load, one line for each screen. |

It exits 1 on a new fault. Faults that were there before are in `scripts/design-check/known-faults.mjs`,
each with its owner: fix one and take its line out. That file also holds the few things that are meant.

**The marker.** Text that may be shortened says so beside the rule that hides it:

```css
.saved-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  --may-cut: ellipsis; /* one line of a song's title: the whole of it is in Last 10 */
}
```

It lets whole lines go, and lets a line end in an ellipsis. It never excuses letters cut in half.
Use `--may-cut: moving` for words that travel through a window (a ticker), and `--may-cut: scrolls` on a box
that is meant to scroll sideways. The marker is not inherited: put it on the box that hides.

A paper that lies over the page until it is put away says `--may-cover: letter` (the welcome letter): what is under it is then
not `COVERED`. Words of its own still are, when something of its own lies over them.

| Option (after `--`) | |
| --- | --- |
| `--only=status,saved` | Only these screens and bench pages (`deck` is `#/`) |
| `--size=360x640` | Only this size: a few seconds with `--only`, for while you work |
| `--shots` | Also a contact sheet for each size in `.shots/design/`, with every state on it. Look at it |
| `--port=9360` | On a real Android phone or an emulator instead (below) |
| `--known` | The known faults too, with their numbers and places |
| `--values` | Every colour and type size in a stylesheet that is not a token, by file and line. A report, not a fault. A line (or the one above it) with a comment saying `not a token: why` is left out |

**On a phone.** Android draws letters a little differently (a line that just fits on the Mac can lose a
tail there), so after a change to type it is worth a run there: about two minutes, or a few seconds with `--only`. It uses the phone's own size and one tab,
which it closes again, and still only sample data. Leave the phone on, with Chrome in front:

```sh
adb reverse tcp:5183 tcp:5183                                  # the phone reaches the page
adb forward tcp:9360 localabstract:chrome_devtools_remote      # the check reaches the phone's Chrome
npm run check:design -- --port=9360
```

Port 5183 on the Mac must be free. An emulator can stand in for Miles's phone: `adb shell wm size 1280x2856`
and `adb shell wm density 480` (or `960x2142` and `360`), and `wm size reset` and `wm density reset` after. Android's own text size (Settings, Display) does not reach a page in
Chrome 133: at 1.3 every box measured the same as at 1.0.

It also checks itself: every full or partial run first puts nine faults back into the page and
stops if it does not find each of them.

**A run that is killed** (a timeout, a stopped session, even `kill -9`) leaves no browser behind. Every
script that starts its own Chrome gets it from `tempProfile()` in `scripts/design-check/chrome.mjs`,
which keeps a small shell beside it: when the script ends, however it ends, that shell closes what was
started with that one profile folder and removes the folder. A new script that starts Chrome uses it too.

## Rules that hold here

- **One feature folder per session.** Edit only `src/features/<yours>/`, its bench page and its
  tests. A change to `src/shell`, `src/theme` or `src/api` is small, and is named at the top of the
  pull request, because other sessions are building on them at the same moment.
- Dependencies are exact versions (`.npmrc` has `save-exact`), and the list stays short. A new one
  goes under "Open questions" in the pull request.
- Words on screen have no em dashes. Tap targets are 40 px or more at 390 px wide. Motion stops
  under "reduce motion", and nothing animates at rest unless it is live.
- Build on sample data or a trial dashboard. Never the live dashboard, and nothing here starts,
  stops or regroups playback or writes presets.
- `web/.shots/` is where review screenshots go. It is not committed.
