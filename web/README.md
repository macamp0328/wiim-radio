# web/: the On Air front end

The new On Air page (epic [#61](https://github.com/macamp0328/wiim-radio/issues/61)), built with
Vite, React and TypeScript. It is the hosted site's front end ([#33](https://github.com/macamp0328/wiim-radio/issues/33))
and is served by the Mac too, side by side with today's page until the swap (#85). The design is
in [`docs/design/`](../docs/design/README.md). The rules for working here are in
[`AGENTS.md`](../AGENTS.md).

## The five-minute start

Needs the Node in [`.node-version`](../.node-version).

```sh
cd web
npm ci                  # install exactly what package-lock.json says
npm run dev             # the page on sample data at http://localhost:5173/ , no server needed
npm run check           # types, lint, unit tests, build: run this before every push
```

Open `http://localhost:5173/#/bench/all` to see every piece in each of its states.

| Command | What it does |
| --- | --- |
| `npm run dev` | The dev server on **sample data**. Nothing else needs to run. Pick a set with `?sample=stopped` (see "The data layer"). |
| `npm run dev:trial` | The dev server with `/api` sent to a trial dashboard (never the live one): start `python3 dashboard.py --trial`, then `ONAIR_TRIAL_URL=http://127.0.0.1:<port> npm run dev:trial` with the port it prints. Anything but a loopback address with a port is refused. |
| `npm run check` | `tsc` (strict), Biome (lint and format), Vitest, then the build. About 3 seconds. |
| `npm run format` | Lets Biome fix formatting and import order. |
| `npm test` | Vitest alone. |
| `npm run build` | Static files in `web/dist/`, with relative links, so the same build works at `/next/`, at `/` or anywhere. |

`python3 dev.py check` (repo root) runs `npm ci` for you when `web/node_modules` is missing, then
`npm run check`, and says it skipped the `web/` checks only when Node is not installed. It also refuses an
em dash anywhere in `web/src`.

## Layout

```text
src/shell/       the frame: header, screen stack, wide-layout slots; mounts every feature
src/theme/       tokens, fonts, shared parts (keys, panels, lights)                  -> #66
src/api/         types, client, store, sample data (see "The data layer")            -> #67
src/features/    one folder per piece (below)
src/bench/       a page that shows one piece at a time, in each of its states
```

Features, each a folder `src/features/<name>/` and each built by one session:

| Folder | Piece | Issue |
| --- | --- | --- |
| `light` | The ON AIR light | #69 |
| `keys` | Station keys and the tray | #70 |
| `strip` | The now-playing strip | #71 |
| `player` | House or This phone | #72 |
| `bottom-keys` | The keys along the bottom | #73 |
| `last10` | Last 10, with Save and Share | #74 |
| `guide` | The Guide | #75 |
| `more` | More, round the back | #76 |
| `map` | Signal map | #77 |
| `status` | Status | #78 |
| `saved` | Saved songs | #79 |
| `youtube` | YouTube Music set-up | #80 |
| `tuning` | Tuning in | #81 |
| `screensaver` | Screensaver | #82 |
| `wide` | Wide screens | #83 |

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
| `#/youtube` | YouTube Music set-up |
| `#/map` | Signal map |
| `#/guide` | The Guide |
| `#/screensaver` | Screensaver |
| `#/last10` | Last 10 of the playing station |
| `#/last10/<slot>` | Last 10 of the station in that slot (the feature gets it as its `slot` prop) |
| `#/bench`, `#/bench/<id>`, `#/bench/all` | The bench: the list, one piece, every piece |

An address nobody declared shows the deck. The list lives in `src/shell/routes.ts`.

## The data layer (`src/api`)

One typed client and one store for today's API. A feature reads the store and never fetches by
itself:

```tsx
import { useOnAir } from '../../api';

const { stations, playing, mode, inHouse, actions } = useOnAir();
```

`useOnAir()` needs nothing mounted above it. It returns the stations (each with `playing`,
`tuning`, `canPlay`, `listeners`, `songSaved` and its `look`), what is playing, the mode (House or
This phone, remembered on the device), a switch underway, the streamers, the saved count, a toast
and the `actions` (`play`, `stop`, `setMode`, `save`, `share`, `syncSaved`, `loadHistory(slot)`,
`loadGuide`, `loadStatus`, `loadSaved`, `applyPresets`, `saveYouTubeConfig`). The page is "in the
house" when `/api/now` has a `devices` key: ask `inHouse`, never the address bar. Measure song
progress with `useServerClock()` and `songProgress(station, now)`, which use the server's clock.
`src/api/index.ts` lists everything exported.

**Sample data in dev, the real server in a build.** `npm run dev` and every test run on recorded,
scrubbed sample sets through the same client: nothing needs a server and nothing reaches a speaker.
`npm run dev:trial` and a production build send the same calls to same-origin `/api`. Pick the set
in dev with a query parameter, no code change: `http://localhost:5173/?sample=stopped`.

| `?sample=` | The house is |
| --- | --- |
| `house` (default) | Playing The Current on every streamer |
| `phone` | Playing KEXP on this phone, the house stopped |
| `stopped` | Nothing playing |
| `switching` | Changing to WYEP (the tuning-in state) |
| `stale` | Two feeds failed lately and show their last good answer |
| `down` | One feed says "Feed unavailable" |
| `mini-off` | One Mini switched off at its outlet |
| `needs-look` | One streamer with presets behind, one with a changed firmware |
| `no-youtube` | YouTube Music not connected |
| `padded` | Eighteen stations, so the tray scrolls |
| `hosted` | A hosted server: no streamers, only This phone |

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

Listener counts are **sample numbers** (`sampleListeners(slot)`) until the real feature exists
(#98); `listenersAreSample` says which it is. Fixtures in `src/api/fixtures/` were recorded from
`python3 dashboard.py --trial`, then scrubbed (streamer names and addresses invented, no playlist
links); they pass `python3 dev.py secrets`.

## The bench

`src/bench/` finds pages by itself with `import.meta.glob`, over `src/features/*/bench.tsx` and
`src/theme/**/bench.tsx`. There is no list to edit. A page default-exports `defineBench({ title,
states: [{ name, render }] })`, one state per look of the piece ("Playing", "Stopped", "Tuning in").
The bench builds with the page (in its own chunk), so a preview can show every state.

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
