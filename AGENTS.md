# Agent Guide for wiim-radio (On Air)

This is the single standing guide for all AI coding agents (Antigravity, Claude Code, and automated PR reviewers) working on `wiim-radio`.

`wiim-radio` ("On Air") is a personal music and radio project:
- A shared internet-radio core (`onair/`) for stations, now-playing feeds, programme schedules, song history, saved songs, and YouTube Music sync.
- A local home dashboard and WiiM multi-room audio controller (`house/`) running on Miles's Mac (`http://onair.local` and `https://onair.local`).
- A hosted internet radio website (GitHub Issue #33), being built in `hosted/` alongside the local code. Nothing of it is deployed yet.

**What On Air is for** (Miles, 22 Dec 2026): to get people excited to listen to radio stations and explore new music, and to show them that human DJs and listener-supported independent radio can play music just as well as a big tech company's algorithm "filled with AI slop". He feels strongly that listeners should hear real art made by people, not AI music, and about where the money goes: to listener-supported radio, rather than to streaming companies whose highest paid people invest and donate it in ways he objects to. It gets there through creative UI and UX: it should not feel like every other website, people should have to explore, and they may miss things. When two choices are otherwise equal, take the one that serves that.

`README.md` is the user guide. `CHANGELOG.md` records shipped versions (auto-stamped from `changelog.d/`). Planned features, bugs, and real-hardware testing checklists live in **GitHub Issues** (`gh issue list`), not in markdown roadmap or handoff files.

## Architecture and repo layout

```text
onair/                  Shared internet-radio core (Python 3.14.3 stdlib only; ZERO house/ or Mac deps)
  config.py             Worktree-aware data_dir() and atomic 0600 config.json helpers
  stations.py           Station lineup (slots 1-12 = WiiM presets, slots 13+ = extra stations)
  traits.py             Station traits data model, bundles, and CLI grid (`python3 -m onair.traits`)
  nowplaying.py         Now-playing parsers (`parse_*`) and fetchers (`fetch_*`)
  schedule.py           Programme schedule parsers, fetchers, and in-memory Guide store
  live.py               Now-playing cache, its rules one station at a time (`settle*`, `*_row`, when a song is over), guide payload, feed health
  badges.py             Station badges from the song log (the Christmas tree), sent as `badges` in `/api/now`
  art.py                Cover art for songs whose station sends none (MusicBrainz + Cover Art Archive), looked up off the card's path
  history.py            Rolling 30-day JSONL song log (`history/YYYY-MM-DD.jsonl`); `entry_for` + `is_new_play` are its rules for any store
  saved.py              Deduplicated saved-songs log (`saved.jsonl`)
  place.py              The listener's city for the map, from the public address (ipwho.is; in memory only)
  youtube.py            YouTube Data API v3 search, OAuth 2.0 setup, and playlist sync (files by default, or any `Credentials` + `VideoCache`)
  icon.py               Pure-Python PNG app icon generator

house/                  Local Mac server and WiiM streamer control (Python 3.14.3 stdlib only)
  dashboard.py          HTTP/HTTPS server, device switching, Bonjour, auto-updater
  wiim.py               WiiM HTTPS API, UPnP PlayQueue/AVTransport client, grouping, discovery
  presets.py            WiiM preset management CLI (invoked via root `wiim_presets.py`)
  upkeep.py             Preset drift and firmware change monitor
  tls.py                Local Root CA and leaf cert manager (`python3 -m house.tls`)
  service.py            Hammerspoon/launchd service, bare-copy preflight test gate, rollback
  webbuild.py           What the committed build of the new page is made from, and the check that it is whole
  static/               Single-file local dashboard UI (`dashboard.html`, `status.html`)
  static/menubar/       The Mac menu bar's four pictures, drawn from web/icons/ (`npm run icons`); for helpers' onair.lua, not served
  static/next/          The built new page (web/), written by the release job, served at /next/ (never edited by hand)

hosted/                 Hosted site's backend (epic #33): AWS Lambda + DynamoDB, imports onair/, never house/
  store.py              The one DynamoDB table: key layout, rules, in-memory table and the real one (boto3)
  poller.py             The one-minute station poller and the guide refresher (`python3 -m hosted.poller` runs one real round)
  api.py                Lambda handler: the page's /api/* from the table, behind the proxy's secret and the password gate (auth.py; `python3 -m hosted.auth password` makes its hash)
  local.py              The same API on 127.0.0.1, fed by a real poller, for `npm run dev:trial` (`python3 -m hosted.local`, `--lock` for the password gate)
  package.py            Lambda bundle of hosted/ + onair/ (`python3 -m hosted.package`)
  template.yaml         AWS SAM template, provisioned capacity inside the free tier (arithmetic in hosted/README.md)
  tests/                Offline tests, run by dev.py check and not by the Mac's preflight

tools/                  Repo guardrails and release tooling (Python 3.14.3 stdlib only)
  dev.py                Verification (offline once web/ is installed), secret scanner, worktrees, pre-commit hook
  release.py            CHANGELOG.md and changelog.d/ validator, version stamper, GH releases

dashboard.py            Thin root CLI shim -> house.dashboard
service.py              Thin root CLI shim -> house.service (must stay Python 3.9-parseable)
wiim_presets.py         Thin root CLI shim -> house.presets
dev.py                  Thin root CLI shim -> tools.dev
release.py              Thin root CLI shim -> tools.release
runtests.py             Parallel test runner (one process per test file, ~10s)
tests/                  Offline unittest suite (parallel-safe, must pass in a bare copy with no .git folder)
.agents/skills/         Shared agent runbooks (auto-discovered by Antigravity; wrapped in .claude/commands/)
docs/design/            On Air redesign reference: screens A to O, decisions, values, sketch sources, and inspiration.md for open design questions (epic #61; not shipped code)

web/                    The new On Air page (epic #61): Vite + React + TypeScript, its own toolchain (see "The web/ app")
  src/shell/            the frame: header, screen stack, sheets, wide-layout slots; declares every hash route and mounts every feature
  src/theme/            tokens, fonts, shared parts (keys, panels, lights)
  src/api/              types, client, store, sample data
  src/features/<name>/  one folder per piece: index.tsx (mounted by the shell), bench.tsx (its bench page), *.test.tsx (its tests)
  icons/, public/       drawn sources of the app, tab, link-card and menu bar icons, and the pictures `npm run icons` makes from them
  src/bench/            finds every bench page by itself and shows one piece at a time, in each of its states
```

### Monorepo rules (local vs hosted)

- `onair/`, `house/`, `tools/`, root entrypoints, `tests/`, and `.github/scripts/` are **Python 3.14.3 standard library only** (pinned in `.python-version`), with no pip installs and no build step.
- `onair/` must **never** import from `house/`. It is the reusable radio domain layer shared by both the local dashboard and the hosted site.
- **Single-file pages:** `house/static/dashboard.html` and `house/static/status.html` are single-file HTML/CSS/JS pages with no frameworks, checked with Node (`node --check`, pinned in `.node-version`). That rule still holds for these two pages until the swap to the new page (#85); it does not apply to `web/`.
- **The new page and the hosted site (epic #61, Issue #33):** `web/` is a Vite, React and TypeScript app with its own toolchain (`npm`, Node pinned in `.node-version`), not restricted to stdlib-only Python or single-file HTML. The hosted backend lives in `hosted/` and may use what the Lambda runtime brings (`boto3`, imported only where the real table is made, so tests run without it); keep it lean, with no framework. `dev.py` leaves `web/` and `hosted/` out of its stdlib-only check but keeps them in the secret scan.
- **Nothing in a session creates anything on AWS** (no account, deploy or credentials) until going live (#94) is agreed with Miles.

## The web/ app (epic #61)

`web/` is the new On Air page, built as small feature folders so that many sessions can work at once. `web/README.md` has the five-minute start, the route list and the bench.

- **One feature folder per session.** A session owns exactly one folder, `web/src/features/<name>/`, and edits nothing else. The issue says which one (`light`, `keys`, `strip`, `player`, `bottom-keys`, `last10`, `guide`, `more`, `map`, `status`, `saved`, `youtube`, `tuning`, `screensaver`, `wide`, `auth`).
- **A feature's bench page and tests live inside its own folder:** `index.tsx` (the default export the shell mounts at that fixed path), `bench.tsx` (default-exports `defineBench({ title, states })`, one state per look of the piece) and `*.test.tsx`. The bench finds every `bench.tsx` by itself (`import.meta.glob`), and the shell already mounts every feature and declares every hash route (`#/`, `#/more`, `#/status`, `#/saved`, `#/youtube`, `#/map`, `#/guide`, `#/screensaver`, `#/last10` and `#/last10/<slot>`). So no feature ever edits a registry or `web/src/shell`.
- **Shared folders:** `web/src/shell/`, `web/src/theme/` (tokens, fonts, shared parts; built in #66) and `web/src/api/` (types, client, store, sample data; built in #67) are shared by every session. Change one only when your piece needs it, keep the change small, and name it at the top of the pull request, because other sessions build on it at the same moment.
- **Built files are the release's, never yours.** `Auto Release` builds `web/` and commits the result in `house/static/next/` (with its `build.json` stamp), in the push it already makes; the dashboard serves it at `/next/` (`http://onair.local/next/`) while today's page stays at `/`. A pull request never commits files there (`dev.py secrets --staged` and the pre-commit hook refuse it; the one thing they let through is a merge of `main` bringing in exactly the build `main` holds, so merge `main` in the ordinary way and never with `--no-verify`), and the folder is left out of the em dash and secret scans and of gitleaks. To look at a build on a trial dashboard, copy `web/dist` into `house/static/next/` by hand, and delete it again before committing. `tests/test_next.py` checks the committed build is whole (every file the entry page names exists, every file matches its checksum in `build.json`), and `service.preflight` runs it before the Mac takes an update. If a release's build fails, the release still ships and the old build stays; the job ends red, and the next release builds again.
- **Data:** a feature reads `useOnAir()` from `web/src/api` and never fetches by itself. Bench states and tests wrap the piece in `<OnAirSample set="stopped">` (sample sets named in `web/README.md`); `npm run dev` takes `?sample=<set>`. Sample data is clearly sample: listener counts come from `sampleListeners()` until #98.
- **Commands** (run in `web/`): `npm ci` (install), `npm run dev` (sample data, no server needed), `npm run dev:trial` (sends `/api` to a trial dashboard named in `ONAIR_TRIAL_URL`; never the live dashboard), `npm run check` (types, lint, unit tests, build; about 3 seconds), `npm run check:design` (every screen and bench state measured in headless Chrome for text cut off, things that change size, small tap targets and the like; about 75 seconds; run it for any change to how the page looks, it is not part of `npm run check` or CI), `npm run check:entry` (nothing on the deck moves when the hosted site's lock opens, measured on every frame; under a minute; run it for any change to the keys, the tray, the shell or the lock), `npm run format`. `python3 dev.py check` runs `npm ci` first when `web/node_modules` is missing or does not match `web/package-lock.json` (so it is offline once `web/` is installed), then `npm run check`, and says it skipped the `web/` checks only when there is no Node.
- **Dependencies** are exact versions and the list stays short. A new one needs a reason in the pull request.
- **No changelog fragment before the swap:** a pull request that only changes `web/` (and its docs) adds nothing to `changelog.d/`. The page is a preview until #85, and that pull request writes the fragment for all of it. Reviewers: do not ask for one.
- **Words on screen** have no em dashes (`dev.py check` scans `web/src` and `web/index.html`). Tap targets are 40 px or more at 390 px wide, motion stops under "reduce motion", and nothing animates at rest unless it is live.
- **Screenshots** for review go in `web/.shots/` (git-ignored, like `web/node_modules/` and `web/dist/`, and left out of every scan).
- **CI** runs the `web/` checks as steps of the one job, only when `web/` (or `.node-version`) changed.

## Working with GitHub Issues

- Use `gh issue list` and `gh issue view <n>` to inspect planned work, bugs, and open hardware tests.
- Do not build unrequested issues on your own; features wait until Miles picks them.
- Reference the relevant issue in PR descriptions (`Closes #N` or `Part of #N`).
- **When in doubt, file an issue:** if you notice a follow-up task, deferred work, bug, cleanup, or future idea, file a GitHub issue (`gh issue create` with appropriate `area:*` and `size:*` labels) rather than trying to remember it or leaving it only in chat. Agents do not need permission to file issues.
- When filing new bugs, station requests, or follow-up ideas, use `gh issue create` with appropriate `area:*` and `size:*` labels.

## Shared skills and commands

Project runbooks live once in `.agents/skills/<name>/SKILL.md` (auto-discovered by Antigravity) and are exposed as Claude Code slash commands via thin wrappers in `.claude/commands/`:

- `check` (`/check`): run guardrails (`dev.py check`, offline once `web/` is installed) plus live feed/schedule check (`dashboard.py --check`).
- `dashboard` (`/dashboard`): inspect whether the live Mac dashboard is up, on latest `main`, and seeing streamers.
- `add-station` (`/add-station`): add or swap a station (measure real bitrate, wire feed + schedule + traits).
- `orchestrate` (`/orchestrate`): work through the issues with cheap worker sessions, with Miles's go or no-go and every question in one conversation.
- `ship` (`/ship`): verify, update docs, add `changelog.d/` fragment, push PR, and confirm live deploy after merge.

## Common commands

```sh
python3 dev.py check                     # fast (~15s) checks, offline once web/ is installed: Python 3.14.3, stdlib, JS, changelog, em dashes, secrets, web/, tests
(cd web && npm ci && npm run check)      # the new page: install, then types, lint, unit tests and build (~3s)
python3 dev.py secrets --staged          # scan staged changes for secrets or forbidden local files
python3 dev.py worktrees                 # list git worktrees with clean/dirty and merged status (--prune cleans merged)
python3 dev.py hooks                     # install pre-commit safety hook (leaves service.py deploy hooks untouched)
python3 runtests.py                      # offline test suite in tests/, in parallel (~10s)
python3 runtests.py --also hosted/tests  # the hosted site's tests too (dev.py check does this)
python3 -m hosted.package                # the hosted site's Lambda bundle, in hosted/build/
python3 -m hosted.local                  # the hosted API here, for trying web/ against it (needs internet)
python3 dashboard.py --check             # live check of every station feed and programme schedule (needs internet)
python3 dashboard.py --trial             # isolated trial dashboard on 127.0.0.1 with an ephemeral port (safe in parallel)
python3 service.py status                # live dashboard health: running? latest commit? sees streamers?
python3 service.py wait                  # after a merge: nudge dashboard and wait until latest commit is running
python3 service.py update                # fast-forward main and restart immediately (no tests, lifts holds)
python3 service.py back                  # roll back local main one update and hold there
python3 release.py                       # changelog versions, pending fragments, and GitHub Release status
python3 -m onair.traits                  # print station traits grid and observation notes
python3 -m onair.youtube status          # YouTube Music connection and pending saved songs
python3 -m house.tls status              # HTTPS certificate mode, expiry, SANs, and CA fingerprint
python3 wiim_presets.py find             # sweep LAN for streamers (also lists remembered offline ones)
python3 wiim_presets.py check all        # read-only: compare reachable streamers against onair/stations.py
python3 wiim_presets.py apply all        # back up, then write presets to reachable streamers (ask Miles first)
python3 wiim_presets.py accept <name>    # trust a streamer after inspecting a firmware preset-table change
```

## Working safely in parallel

Multiple agents (Antigravity and Claude Code) often run concurrently on this repo:

1. **Always isolate work in a git worktree on a branch.** Never edit in the main checkout: Hammerspoon runs the live dashboard directly from `main`, and auto-update refuses a dirty or non-`main` checkout.
2. **Never collide with the live dashboard.** Test UI or API changes with `python3 dashboard.py --trial` (ephemeral port, no Bonjour, no auto-join/auto-update, temp data dir cleaned on exit, non-secret device list only). Stop trial servers before finishing.
3. **Runtime state is shared from the main checkout** via `onair.config.data_dir()`: `config.json`, `certs/`, `backups/`, `history/`, `saved.jsonl`, `youtube_cache.json`, `deploy.json`, and `deploy.lock`. A trial dashboard isolates everything except `backups/`, which always stays in the main checkout so real preset backups outlive worktrees.
4. **Run `python3 dev.py check`** (~15s via `runtests.py`) before committing, and clean up merged worktrees periodically with `python3 dev.py worktrees --prune`.

## Secret and hardware safety

- **Never read, print, or commit** `config.json`, `backups/`, `certs/`, `history/`, `saved.jsonl`, `youtube_cache.json`, `deploy.json`, `.env*`, `client_secret*.json`, or `*.pem`/`*.key`. Use `config.example.json` for schema reference.
- **Read-only streamer checks** (`find`, `check`, `show`, `status`) are always safe.
- **Tests on the real streamers are allowed without asking** (Miles, 22 Dec 2026): playing, stopping, regrouping, and writing presets that are put back afterwards. He says when he is using the system in the house; hold those tests until he says he is done. **Ask Miles before** a lasting preset change (`apply`, `restore`, or clicking Bring up to date to leave new presets in place). For any playback test, mute first (on BeatBaton, mute without changing its fixed volume of 100; on Minis, mute and set volume 0; re-check mute after play/regroup) and restore previous state afterwards.
- **Never bypass automatic backups** (`house.wiim.apply_presets`) or write presets with ad-hoc scripts.
- **Never run `wiim_presets.py accept <name>`** blindly to clear a firmware refusal; inspect the preset table first and update `_key_xml` if needed.

## Standing engineering rules

- **Sound quality comes first:** always pick each station's highest-quality direct stream (prefer lossless over compressed, AAC over MP3 at equal bitrate). Never re-encode or resample audio on its way to streamers. Measure bitrates from audio frames or `afinfo`, never trust `icy-br` headers (WYEP and WUNC report 56k while sending 128k).
- **Station traits model:** differences between stations belong in `onair/traits.py` and are declared per station in `onair/stations.py`. Code asks `st.trait(...)`, never checks station names. Observed traits use `Seen(value, on=..., how=...)`; never write `0` for an unmeasured `delay` (leave it `unknown`). Every station states its look (`hue`, `lightness`, `pulse`, `pulse_period`, `latitude`, `longitude`, `time_zone`, `frequency`; real coordinates only, never a map nudge; the FM frequency is never read from the name), and `Station.look()` sends it in `/api/now`.
- **Station badges (`onair/badges.py`):** a badge is worked out from a station's song log entries, the same for every station and from any store, and sent in its `/api/now` row as `badges` (`id`, `name`, `reason`). `station_badges` keeps nothing: hand back what it said last time, so a badge comes on at one line and goes off well below it. Never ask Apple (or anyone) again just for a badge: Apple's `genre` is kept only from the song length lookup.
- **Cover art (`onair/art.py`):** the station's own art wins, and no art is better than wrong art. Only songs are looked up (never a programme, note or talk, nor where the `artist_is` trait is `composer`), never on the card's path, one request a second to MusicBrainz. `tests/test_art.py` scores the matcher against recorded answers to real plays: change the matching only with that score in hand.
- **Feed and schedule parsers:** each source has a pure `parse_*` (unit tested) and thin `fetch_*`. Scraped parsers (`The Current`, `WFUV`, scraped schedules) must return `{}` or `[]` on layout changes and never raise. Non-song items carry `"kind": nowplaying.PROGRAMME` so the song log skips them. Do not use TuneIn for show names (out of date) and do not re-tune the iTunes length matcher on a hunch (first exact-title match won a 254-play evaluation).
- **A finished song leaves the card within a minute (Miles, 22 Dec 2026):** `live.station_row` (so every `/api/now`) replaces it with the guide's show, or with `nowplaying.NOTHING`, once `live.song_is_over` says so. It goes by start time and length, never a station's name; do not add margins that leave a finished song up. The pages draw the row as sent and keep no rule of their own, and the song log is not told.
- **Streamers come and go:** both WiiM Minis (`old funk`, `newnewnew`) are on switched Wi-Fi outlets, while `BeatBaton` (WiiM Pro) is the group leader. Offline streamers are normal, never an error. Never wait long on silent devices (`STATE_WAIT`, `JOIN_PATIENCE`), never auto-write presets without a tap/command, and keep `auto_join` gentle (once per power-on, never hijacking a grouped or playing room). Note: WiiM Minis reject `reboot` with `unknown command`.
- **Safe fast exits (`house.dashboard._leave`):** restarts leave the page unanswered for about half a second (0.41 s measured on the Mac, 21 Dec 2026: the old copy is gone in 0.03 s, the menu bar item starts the next after its 0.1 s pause, and it answers 0.2 s later) because `_leave` exits without waiting on read requests in flight (it does wait up to `LEAVE_PATIENCE` for in-flight preset writes, station switches, and song-log writes). Any new disk write in the dashboard must either use atomic temp-file + rename (`saved.jsonl`/`config.json` pattern) or wait in `_leave`. The script Hammerspoon runs is the top-level `dashboard.py`, so that file must end with `_leave(main())`, never `sys.exit(main())`: v26 lost the fast exit that way until `tests/test_offline_streamers.py` learned to check the script itself.
- **Design, when in doubt: Rafaël Rozendaal's websites** (Miles, 22 Dec 2026), above all the interactions nobody explains but everybody gets. Read `docs/design/inspiration.md` before designing anything the settled design does not cover: a new screen, a gesture, how a key answers, an empty or loading state, a motion. In short: it looks like what it does, it leans towards you, the first touch always works and shows the rule, weight does the talking, no dead ends. Run its first touch test, and change the thing before adding a hint. It ranks below what Miles says, `docs/design/decisions.md` and the rules here, so it never reopens the boombox look. The basics (tuning, Stop, Save, House or This phone) are always labelled and never only behind a found gesture; anything else may be left for people to find, and some will miss it. Playing about never changes what is playing. Settle small gaps with it and name the lesson in the pull request; for anything larger, draw options for Miles and make one of them the most reduced. Never copy his works, palettes or code.
- **UI and HTTPS:** mobile-first (verify at 390px width, tap targets >= 40px). Never send HSTS on `onair.local` so LAN guests can keep using plain HTTP. Service worker (`/sw.js`) is network-first navigation fallback only (never cache `/api/*`, OAuth, or streams). `/next/` registers no service worker of its own before the swap (#85); `/sw.js`, registered by today's page at scope `/`, sees `/next/` navigations like any other and passes them to the network, caching nothing.
- **Status page:** `house/static/status.html` is read-only except for the Bring up to date button (`/api/presets/apply`, enforced by `tests/test_status.py`). Do not add other mutating actions without asking Miles.
- **No em dashes** (`\u2014`) in docs, changelog fragments, or user-facing HTML/UI (enforced by `dev.py check`).
- **Python compatibility:** keep root `service.py`, `house/service.py`, `house/wiim.py`, and `onair/config.py` parseable by macOS `/usr/bin/python3` (3.9) until `helpers/hammerspoon/onair.lua` invokes `/opt/homebrew/bin/python3.14` directly. Keep `release.py` (`tools/release.py`) compatible with Ubuntu's runner Python (3.12) because `Auto Release` skips downloading Python 3.14 for speed.
- **Hammerspoon menu bar:** lives in Miles's separate `helpers` repo (`~/my_files/dev/helpers/hammerspoon/onair.lua`). Ask before editing it, use a branch and PR there, and keep `service.py status --json` backwards compatible. Always put a timeout on `hs` CLI calls.

## Fast and cheap CI, tests, and rollout

Keep CI, CD, and tests fast and low-cost (private GitHub repos bill per job, rounded up to a whole minute):

- **Parallel-safe, fast tests:** `runtests.py` runs `tests/test_*.py` side by side (~10s total). Every test file must use its own ephemeral port (`0`) and temp directory, with nothing shared on disk. Serve test HTTP servers with `serve_forever(poll_interval=0.01)` so `shutdown()` is instant. Split a test file if it grows past a few seconds. Never trade away the bare-copy preflight gate, deploy lock, or secret scan for speed.
- **Single-job CI (`ci.yml`):** keep checks (gitleaks, ruff, `release.py`, the `web/` checks, `dev.py check`) as steps in one job (`if: ${{ !cancelled() }}` on subsequent steps) rather than adding separate billed jobs.
- **One reviewer, Claude, on every push to a pull request:** `ci.yml` starts `Claude PR Review` beside the checks, not after them, and skips nothing but Dependabot's own pull requests (docs, merges of `main` and pushes whose checks fail are all reviewed). It is a main defence against bad changes and each run is cheap, so do not add skip rules back to save runs. It runs on Claude Sonnet 5.6, named in `claude-review.yml` (`--model`), and on Miles's Claude membership only (`CLAUDE_CODE_OAUTH_TOKEN`): never add a pay-per-use API key or a second provider as a fallback. When it cannot run (the limit is used up, say), `.github/scripts/review_notice.py` comments "Automatic code review did not run" on the pull request and the check still passes: do not wait for a review then, carry on. If GitHub will not list the pull request's comments after three tries, nothing is posted (the run log says so) and the check still passes, since nothing is known either way. Run a review by hand anytime with `gh workflow run "Claude PR Review" -f pr_number=<n>`.

## Shipping and auto-deploy

1. **Everything merges via PR to `main`:** Agents (Claude Code and Antigravity) do **not** need permission from Miles to stage files, commit, push to a feature/PR branch, merge `origin/main` into a PR branch, open or update a PR, or reply to PR review comments. Once `python3 dev.py check` passes, proceed directly without asking. Never push directly to `main`, never force-push, never bypass hooks (`--no-verify`), and never merge a PR or enable auto-merge unless Miles asks (Miles merges unless he says otherwise). The one standing exception is the conductor of an `/orchestrate` run, which merges its workers' pull requests under the conditions in `.agents/skills/orchestrate/SKILL.md`; the workers never merge.
2. **Keep docs current in the same PR:** update `README.md`, `AGENTS.md`, `config.example.json`, and `.agents/skills/` whenever behavior, layout, or rules change. Any `python3 ...` command named in the docs, the pages, a tool's own messages, or the GitHub workflows must exist as written (`python3 -m house.tls status`, not the pre-v26 `tls.py`); `tests/test_dev.py` checks every mention.
3. **Changelog fragments:** for any PR changing behavior, operations, or rules, add one unnumbered `.md` file in `changelog.d/` (see `changelog.d/README.md`). Never edit `CHANGELOG.md` directly or pick a version number in a PR.
4. **Verify before pushing:** run `python3 dev.py check`. All tests must stay offline, fast, parallel-safe, and runnable in a bare copy with no `.git` folder (`tests/test_updater.py` enforces this).
5. **Post-merge deploy:** GitHub Actions `Auto Release` stamps the fragment into `CHANGELOG.md` as `vN`, pushes the release commit, and creates the GitHub Release. When a merge changed `web/` (or `.node-version`), the same job also runs `npm ci` and `npm run build` there and commits the result in `house/static/next/` as a `Build web/ ...` commit in the same push (a merge that only changes `web/` gets just that commit), so `/next/` never goes stale. npm runs other people's code, so that build runs in a sandbox (`SANDBOX` in `tools/release.py`: a throwaway systemd user that sees neither `/home` nor other processes and can write nowhere but its own `/tmp`), out of reach of the token that can push to `main`. Keep it so: only the job's last step gets the token (`persist-credentials: false` on the checkout; git asks `gh` for it), and nothing from npm runs outside the sandbox. `tests/test_release_sandbox.py` tries the real sandbox on GitHub's runner and is skipped elsewhere. The Mac dashboard checks GitHub every 15 seconds, waits up to 90 seconds for the release commit (a fragment still in `changelog.d/`, or `web/` changed since what it runs and no build for it yet) so merge + release + build deploy in one restart, runs `service.preflight` in a bare copy (~11s), fast-forwards `main`, and restarts under Hammerspoon without interrupting playback. Run `python3 service.py wait` (do not poll `service.py status` in a loop); it nudges the dashboard via `SIGUSR1` and exits 0 once the latest commit is running (or 1 if refused/held; never force a refused version through). Then smoke-test the live dashboard read-only before reporting work as shipped.
