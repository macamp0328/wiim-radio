# wiim-radio

Radio presets for the WiiM streamers at home, plus "On Air": a phone-first web page that shows
what each preset station is playing and starts a station on the whole house in sync.
Personal project. README.md is the user guide; ROADMAP.md holds ideas that are NOT to be built
until Miles asks, with the finished ones marked done; CHANGELOG.md says what changed in each
version.

## Start here

`docs/HANDOFF.md` has the history: what Miles asked for, why things are the way they are, and
exactly what has and has not been tested on the real streamers. Read it at the start of a
session before changing device code.

Slash commands: `/check` (offline guardrails, tests, plus live feed check), `/dashboard` (is it
running, and on the latest code), `/add-station`, `/ship` (verify, update docs, push the branch, open a pull request, and check
what is deployed after the merge).

## Commands

    python3 dev.py check                   # fast offline guardrails: pinned Python syntax, stdlib check, tests, JS, docs, secrets (about 15 s)
    python3 dev.py secrets --staged        # scan staged changes for secrets or forbidden local files
    python3 dev.py worktrees               # list git worktrees with clean/dirty and merged status (--prune cleans merged)
    python3 dev.py hooks                   # install pre-commit secret/syntax hook (leaves service.py hooks alone)
    python3 runtests.py                    # offline tests, one process per test file (about 10 s); run after any change to parsers or preset XML
    python3 -m unittest discover tests     # the same tests one by one (about 35 s); for a plain unittest report
    python3 dashboard.py --check           # live check of all station feeds and schedules (needs internet)
    python3 dashboard.py --trial           # isolated trial dashboard on localhost with a free port (safe in parallel)
    python3 service.py status              # the running dashboard: up? on the commit main is at? sees streamers?
    python3 service.py restart             # deploy by hand; normally the git hook does it
    python3 service.py wait                # after a merge: ask the dashboard to look now, and report until it runs GitHub's main
    python3 service.py update              # pull main from GitHub (fast-forward only), then restart onto it; no tests, lifts a hold
    python3 service.py back                # go back to the version that ran before main last moved, and hold there
    python3 release.py                     # the change log's versions, pending changelog.d/ fragments, and GitHub release status
    python3 release.py check               # validate CHANGELOG.md and changelog.d/ fragments offline
    python3 release.py stamp               # locally stamp pending changelog.d/ fragments into CHANGELOG.md (no git/gh)
    python3 release.py publish             # publish manually (GitHub Actions Auto Release stamps and publishes on push to main)
    python3 dashboard.py                   # run a dashboard in the foreground (fails while the real one has the ports)
    python3 youtube.py status              # YouTube Music connection and pending saved songs
    python3 youtube.py setup               # one-time Google OAuth setup (browser page also at /youtube/setup)
    python3 youtube.py sync                # sync pending saved.jsonl entries to the "On Air" playlist
    python3 tls.py status                  # HTTPS certificate mode, expiry, SANs, and CA fingerprint (also init|renew)
    python3 traits.py                      # the grid of station traits: stations down the side, traits across
    python3 wiim_presets.py find           # sweep the LAN for streamers; lists remembered ones that are off too
    python3 wiim_presets.py check all      # read-only: does each streamer that is on match stations.py?
    python3 wiim_presets.py apply all      # back up, then write stations.py to every streamer that is on
    python3 wiim_presets.py accept <name>  # after reading its table by hand: trust a streamer whose firmware changed

## Layout

- `stations.py`: the lineup, single source of truth. Slots 1 to 12 (`PRESETS`, `st.is_preset`) are
  WiiM presets in the Pro's front-button order; slots 13+ are extra dashboard-only stations played
  by direct stream URL. Each station states the traits where it differs from the others.
- `traits.py`: the one list of station traits (what each means, its answers, its default, what
  reads it), the bundles, and the grid that `python3 traits.py` prints.
- `nowplaying.py`: one fetcher per source. Each is a pure `parse_*` function plus a thin `fetch_*`.
- `schedule.py`: the programme schedules, shaped the same way: one reader per source in
  `schedule.GUIDES`, and `schedule.Guide`, the in-memory store behind the cards' "then ..." line
  and the Guide grid (`/api/guide`). `dashboard.GUIDE` only starts reading in `main()`, never on
  import; `--check` reads every schedule once.
- `wiim.py`: device client (HTTPS command API, UPnP `PlayQueue` for presets and `AVTransport`
  `SetAVTransportURI` + `Play` for direct URL playback via `play_url`), grouping, discovery, and
  `wiim.update_config` for atomic locked `0600` updates to `config.json` (shared by `wiim.py`
  and `youtube.py`).
- `dashboard.py` + `dashboard.html`: stdlib HTTP server, background cache, and the page.
  `dashboard.Updater` is the thread that keeps a hosted dashboard on GitHub's main.
- `status.html`: the status page at `/status`, fed by `/api/status`. It reads, with one
  exception: Bring up to date, which posts to `/api/presets/apply`. `tests/test_status.py`
  counts its requests; do not add a second thing it can change without asking Miles.
- `upkeep.py`: `Upkeep`, the dashboard's watch on each streamer's presets and firmware (roadmap
  H1 and H2). `look` runs every `LOOK_SECONDS`, `row` is what a streamer's row gains on both
  pages, and `bring_up_to_date` is what the button runs. It never writes by itself.
- `history.py`: the song log. `History.note` is handed every good now-playing answer and decides
  whether it is a new play; `recent` gives a station's last 10. One JSON line per play in
  `history/YYYY-MM-DD.jsonl`, a month deep, read back at start so a restart logs nothing twice.
- `saved.py`: local saved-songs log (`saved.jsonl`) with normalized title+artist deduplication,
  atomic rewrites, and playlist sync state. `dashboard.SAVED` is only initialized in `main()`,
  never on import or `--check`.
- `youtube.py`: YouTube Data API v3 search scoring, OAuth 2.0 setup (`/youtube/setup` and CLI
  `status|setup|sync`), private "On Air" playlist creation/sync, and search cache
  (`youtube_cache.json`).
- `icon.py`: draws the home screen icon as PNG in pure Python. There are no image files here.
- `tls.py`: stdlib-only TLS certificate helper (`status|init|renew`). Creates and auto-renews a
  local Root CA (scoped with X.509 `nameConstraints` to `onair.local`, `localhost`, and private
  LAN IP ranges) + 365-day `onair.local` leaf cert in `certs/` via `openssl`, or loads supplied
  `--tls-cert`/`--tls-key` (or `config.json` `"tls"`). Private keys are `0600` and never
  printed or served.
- `CHANGELOG.md` + `changelog.d/` + `release.py`: `CHANGELOG.md` is the versioned record; open PRs
  add unnumbered `.md` fragments in `changelog.d/` instead of editing `CHANGELOG.md` directly.
  `release.py` checks both, stamps pending fragments with the next sequential version (`v1`, `v2`,
  ...) on merge to `main`, and publishes each entry as a GitHub release with a matching tag.
  `release.py` is the only thing here that needs the `gh` command line tool; the dashboard never does.
- `dev.py`: developer and agent guardrails (`check`, `secrets`, `pre-commit`, `worktrees`,
  `hooks`). Stdlib only, Python 3.14.3 (pinned in `.python-version`).
- `.python-version` / `.node-version`: single source of truth for the pinned Python (`3.14.3`)
  and Node.js (`24.5.0`, used for `dashboard.html` JS syntax checking) versions across local checks
  and CI.
- `AGENTS.md`: quick-start guide for parallel multi-agent sessions (worktrees, `--trial`,
  `dev.py check`, secret safety), pointing here for the full standing rules.
- `runtests.py`: runs the offline tests one process per test file, several at a time. The same
  tests as `unittest discover tests`, sooner. `dev.py check`, the bare-copy test and the Mac's
  test gate all run the suite through it.
- `tests/service_repos.py`: not a test file. The throwaway git repositories that the tests of
  `service.py` share; those tests are spread over `tests/test_service*.py` so they run side by side.
- `.github/`: GitHub Actions CI (`ci.yml`: one job on pinned Python `3.14.3` and Node `24.5.0`
  that runs the `gitleaks` secret scan, pinned `ruff` and `dev.py check` as steps, on
  `ubuntu-24.04` runners with SHA-pinned Actions, and then starts the reviewers),
  `scripts/review_needed.py` (says whether a push brings new code for the reviewers),
  `claude-review.yml` (`Claude PR Review`: posts a review comment against `CLAUDE.md`, powered by
  a Claude Pro/Max membership via `CLAUDE_CODE_OAUTH_TOKEN`), `pr-review.yml` +
  `scripts/pr_review.py` (`Gemini PR Review`: the same from a free `GEMINI_API_KEY` or
  `ANTHROPIC_API_KEY` fallback; off unless the repository variable `GEMINI_REVIEW` is `on`),
  `release.yml` (stamps pending `changelog.d/` fragments into `CHANGELOG.md` with the next version
  number and auto-publishes GitHub Releases on push to `main`; runs on the runner's own Python),
  `feed-health.yml` (daily live check of every station feed and programme schedule that
  opens/closes a `feed-health` issue), `dependabot.yml` + `dependabot-automerge.yml` (weekly
  grouped GitHub Actions updates), and PR template. `.ruff.toml` and `.gitleaks.toml` hold the lint
  and secret-scan configs.
- `wiim_presets.py`: CLI over `wiim.py`.
- `service.py`: everything about keeping the dashboard running from the main checkout with
  `/opt/homebrew/bin/python3.14` (pinned in `.python-version`, with fallback to `sys.executable` if
  absent): `run`, `stop`, `restart`, `update`, `wait`, `back`, `status [--json]`, and the git hooks.
  Also `auto_update` and `preflight`, which the dashboard calls to update itself. Keep `service.py`
  parseable by `/usr/bin/python3` (3.9) until `helpers/hammerspoon/onair.lua` invokes
  `/opt/homebrew/bin/python3.14` directly. Log: `~/Library/Logs/onair-dashboard.log`.
- The menu bar item is not in this repository. It is `~/my_files/dev/helpers/hammerspoon/onair.lua`,
  a thin Hammerspoon module over `service.py`, in Miles's separate `helpers` repository. Ask before
  editing that repository, and use a branch and a pull request there too. A change to the JSON
  from `status --json` or to the command names has to be matched there. It reads `back` and
  `held` from that JSON for its "Go back one version" item.
- The address: `dashboard.py` keeps a `/usr/bin/dns-sd -P` process running that announces
  `onair.local` by Bonjour, and re-announces if the Mac's address changes. It serves port 80
  (HTTP) and port 443 (HTTPS, falling back to 8443) when free, and always port 8377 (HTTP).
  Behind a hosted reverse proxy (R8), pass `--port <n> --no-bonjour --trust-proxy` (or set
  `"trust_proxy": true` / `ONAIR_TRUST_PROXY=1`; only use behind a trusted proxy that overwrites
  `X-Forwarded-*`, never with direct LAN access). On its way out it closes the HTTPS and web
  ports before the main one (`_close_ports`), because a new copy starts the moment the main port
  is free and must find all of them. Stopping the dashboard withdraws the name; after a hard kill
  check `pgrep -fl "dns-sd -P"` for a leftover.
- `config.json` (gitignored): remembered streamers, optional `"leader"`, `"auto_join"`,
  `"auto_update"`, `"https"`, `"tls"`, `"trust_proxy"`, `"firmware"` (each streamer's firmware as
  last checked, kept by `wiim.settle_firmware`), and `"youtube"` OAuth credentials/tokens
  (`0600` permissions via `wiim.update_config`). See `config.example.json`.
- `certs/` (gitignored): local HTTPS Root CA (`ca.crt`/`ca.key`) and auto-renewing leaf cert
  (`server.crt`/`server.key`). Only the public `ca.crt` is served at `/https/ca.crt`.
- `backups/` (gitignored): preset tables saved before every write. Nothing deletes them, on
  purpose: they are about 14 KB each and made only when presets are written. Do not add a
  clean-up that removes backups unless Miles asks.
- `history/` (gitignored): the song log. Only the running dashboard writes it.
- `saved.jsonl` (gitignored): saved songs and their YouTube Music playlist sync status.
- `youtube_cache.json` (gitignored): cached YouTube search lookups for Share and Save.
- `deploy.json` (gitignored): what updating remembers between runs: the version to go back to,
  a version being held back from, a version whose tests failed. Only `service.py` writes it.
  `deploy.lock` beside it is the lock file that makes whatever moves main take turns.
- All seven live in `wiim.data_dir(HERE)` (the main checkout only), so sessions in a git worktree
  share one device list, certs, and backups that outlive the worktree. For safe parallel testing
  in a worktree (without touching ports 80/443/8377, Bonjour, auto-join, auto-update, or real
  `history/`/`saved.jsonl`/`certs/`/`config.json`), run `python3 dashboard.py --trial` (or
  `--trial --https-port 0` to test HTTPS on an ephemeral port). A trial still watches the real
  streamers' presets, its Bring up to date button really writes to them, and it keeps the
  backups it makes in the main checkout's `backups/`.

## Shipping: a pull request, and main is what is running

Miles's rules. Everything is built in a branch and merged through a pull request; nothing is
pushed straight to main (19 Dec 2026), with the single exception of the `Auto Release` workflow's
`Release vN` commit that stamps `changelog.d/` into `CHANGELOG.md` right after a PR merges
(which requires `main` not to block `GITHUB_TOKEN` pushes). What is on main is what runs on this
Mac, and he does not want to do the deploy or think about it (18 Dec 2026).

- Build in a git worktree, on a branch. Never edit in the main checkout: the dashboard runs
  from it, and nothing will update it while it has uncommitted changes or is not on main.
- Open a pull request against main when the code, its tests, the docs and any `changelog.d/`
  fragment are all in the branch (see "Keep the docs current" and "The change log"). Say in it what
  was tested and what could not be. Miles merges it, unless he says otherwise for that pull request.
  Never push to main, and never switch on auto-merge unless he asks.
- If main moves before the merge, rebase the branch and run the tests again. Because release notes
  live in their own `changelog.d/<slug>.md` file with no version number or date, parallel PRs never
  collide on `CHANGELOG.md`.
- The dashboard that people use is hosted by the Hammerspoon menu bar item: it starts
  `service.py run` (the main checkout's `dashboard.py`) and starts it again whenever it exits. To
  try changes inside an agent session or worktree in parallel without colliding with ports 80 and
  8377, run `python3 dashboard.py --trial` (and stop it before finishing).
- Run `python3 dev.py check` before opening a pull request; GitHub Actions CI runs the same checks
  plus `ruff` and `gitleaks` on every push and pull request.
- Merging is the deploy, and it takes well under a minute. The hosted dashboard asks GitHub where
  its main is every 15 seconds (`UPDATE_SECONDS`; one `git ls-remote`, nothing fetched until the
  answer is news). When there is something newer it runs that code's offline tests in a bare
  copy (`service.preflight`); if they pass it fast-forwards the main checkout and exits, and
  Hammerspoon starts the new code. `"auto_update": false` in config.json switches this off.
- A merge moves GitHub's main twice: the merge, then Auto Release's `Release vN` commit a few
  seconds later. A main that still carries a `changelog.d/` fragment is therefore left alone for
  up to a minute (`service.RELEASE_WAIT`), so the two are taken together: one test run, one
  restart, and the right version name from the start. If no release commit comes, main is taken
  as it is. Nothing is skipped: whatever is taken has passed the gate.
- `python3 service.py update` (the menu's "Update to latest main") does the same at once and
  without the tests. It is the override: it also lifts a hold and forgets a refused version.
- The gate runs the tests with `/opt/homebrew/bin/python3.14` (matching `.python-version`) in a copy
  that has no `.git` folder. A test that needs the internet, another Python or a git checkout would
  make the Mac refuse every update. `tests/test_updater.py` runs the whole suite in such a copy to
  catch that. The gate gives up after two minutes (`PREFLIGHT_WAIT`); the suite takes about ten
  seconds there, because the gate runs it with the new code's own `runtests.py`, one process per
  test file.
- The dashboard, `service.py update` and `service.py back` are separate programs that can run at
  the same moment. Anything that moves main in the main folder or writes `deploy.json` does it
  inside `service._deploy_lock`, and checks under the lock that main is still where it read it.
  The test gate runs outside the lock, so a click is never kept waiting on it. A hold or a
  refusal is read through `service.in_force`, never straight from the file: it drops one that
  main has already reached, which happens when main is moved in the main folder by hand.
- A dashboard that is asked to exit while the gate is running ends the test run and clears its
  copy first (`service.stop_preflight`), and that is not counted against the version.
- If a version is bad, `python3 service.py back` (the menu's "Go back one version") returns the
  main checkout to the version that ran before, restarts, and holds there: the dashboard will
  not take the version it went back from again. It moves on when GitHub's main has something
  newer, or with `service.py update`. It moves this Mac's main only, never GitHub's.
- Git hooks in the main checkout (`post-merge`, `post-commit`, `post-rewrite`, installed by
  `service.py install --menu`) still restart the dashboard when main moves there by hand:
  `service.py restart` asks the running dashboard to exit and Hammerspoon starts the next one
  within a couple of seconds. They print one line saying which commit is now running.
- After the merge, run `python3 service.py wait`. It asks the dashboard to look at once (the
  usual look, test gate and all), says what happens and how many seconds in, and returns when the
  Mac is running GitHub's main: exit code 0, about half a minute. It returns 1 when the version
  was refused or is being held, or after three minutes. Never poll `service.py status` in a loop
  for this. The status page (http://onair.local/status) and `python3 service.py status` say
  which commit is running at any time.
  Do not report the work as shipped until the running commit is the latest. If the version was
  refused, its tests failed on the Mac: that is a bug to fix in a new pull request, not something
  to force through. GitHub Actions `Auto Release` stamps any `changelog.d/` fragment into
  `CHANGELOG.md` with the next version number, pushes the release commit, and publishes the GitHub
  Release automatically on merge to main (wait for it to finish before running
  `service.py update` by hand; `service.py wait` and the dashboard already do).
- Then test what was deployed. Miles's rule (18 Dec 2026): "be sure to test the best you can
  once deployed". A trial copy passing is not enough. Use the running dashboard itself: the
  addresses that changed, the live page at phone width, its log, and anything it writes to disk.
  Stay read-only towards the streamers unless a playback test was agreed, and say in the report
  what was tested on the deployed copy and what could not be. What that finds goes into the docs
  through a small follow-up pull request.
- Restarting the dashboard never touches playback. The streamers keep playing. A restart leaves
  the page unanswered for about two seconds: the old copy ends its process without waiting for
  reads in flight (`dashboard._leave`), and the new one serves before it has heard from the
  streamers (`Devices.load` starts from what `config.json` remembers). `_leave` does wait, up
  to `LEAVE_PATIENCE`, for a preset write or a station switch that is half way through, and
  for a line being added to the song log. Nothing else is waited for, so anything new the
  dashboard writes to disk must be written the way `saved.jsonl` and `config.json` are (a
  temporary file, then a rename), or be given a wait in `_leave`.
- Why Hammerspoon and not launchd: macOS decides per app whether a program may reach devices on
  the local network. Started by launchd the dashboard counts as "Python", which is switched off on
  this Mac and which Miles does not want to allow wholesale. Started by Hammerspoon it counts as
  Hammerspoon, which is allowed. `AssociatedBundleIdentifiers` in a launchd job did not change who
  it counts as (tried 18 Dec 2026). `service.py install` (launchd) still exists for a Mac without
  Hammerspoon; do not use it here.
- A blocked dashboard runs but sees every streamer as off. `service.py status` run from a terminal
  detects this (exit code 2) by comparing with what it can reach itself. Only Miles can change
  Local Network settings; never try to approve them for him.
- `dashboard.py` runs on `/opt/homebrew/bin/python3.14` (pinned in `.python-version`, `3.14.3`).
- Hammerspoon's `hs` command line tool sometimes hangs when called from a session, mostly right
  after a reload. Always give it a time limit and retry; never wait on it unbounded.

## Fast and cheap: the tests, the rollout and CI

Miles's rule (21 Dec 2026): "Our goal is for all CI and CD jobs to be super fast, as that allows
us to iterate faster, and it costs less money." And of the wait after a merge: "far too long. It
should be much snappier". The repository is private, so GitHub bills every job, rounded up to a
whole minute.

- Mind the clock when adding a test. The whole suite runs in about ten seconds because
  `runtests.py` runs the test files side by side, so what counts is the slowest file. Keep a
  test that builds git repositories or waits on a timeout short, and when a file grows past a
  few seconds, split it. A web server started in a test is served with
  `serve_forever(poll_interval=0.01)`: the default makes every `shutdown()` wait half a second.
- Tests must be able to run side by side and in any order across files: a port of their own
  (port 0), a temporary folder of their own, nothing shared on disk. The gate keeps the tests'
  temporary files beside the copy it tests, not inside it, because `tests/test_dev.py` scans
  the whole copy for secrets while other files are writing throwaway keys.
- What must not be traded for speed without asking Miles: the Mac refusing a version whose tests
  fail, the deploy lock, the secret scan, and the suite passing offline in a bare copy.
- CI is one job (`ci.yml`, "Checks"). Do not add a second job for something a step can do: each
  job is at least one billed minute. A step that should still report after an earlier one failed
  says `if: ${{ !cancelled() }}`.
- The AI reviewers are started by that workflow, after the checks pass, and only for a push that
  brings new code (Miles's choice, 21 Dec 2026). `.github/scripts/review_needed.py` decides: a
  push that only merges main in, rebases, or changes only `.md` files and `changelog.d/` is not
  reviewed. To have a pull request reviewed anyway:
  `gh workflow run "Claude PR Review" -f pr_number=<number>`.
- The Gemini reviewer is behind a switch and is off (Miles, 21 Dec 2026: off "until it provides
  value again"; its free quota of 20 requests a day kept running out and turned the check red).
  `gh variable set GEMINI_REVIEW --body on` switches it on, `--body off` off again.
- `release.py` must keep running on the CI runner's own Python (3.12 today): Auto Release does
  not set up the pinned one, because the Mac waits for its commit. The CI job runs
  `tests/test_release.py` on that Python.
- Numbers from the day this was built are in `docs/HANDOFF.md`. Measure again before and after a
  change that claims to be faster.

## Keep the docs current

Miles's rule (18 Dec 2026): agents always maintain all the docs, and the roadmap is updated
whenever an item on it is completed. A change is not finished, and is not reported as shipped,
until the docs are true again. Docs go to main in the same pull request as the code.

- The docs, and what each one has to stay true about:
  - `README.md`: how the thing is used and what it does today, the files table, the common jobs.
  - `ROADMAP.md`: "Where things stand", the table and sections of ideas with the finished ones
    marked done, and T1, the list of what has not been tested on the real house.
  - `CHANGELOG.md` + `changelog.d/`: `CHANGELOG.md` holds shipped versions; PRs add a fragment in
    `changelog.d/` instead of editing `CHANGELOG.md` directly. See "The change log" below.
  - `CLAUDE.md`: commands, layout, and the rules. A new rule from Miles is written here.
  - `docs/HANDOFF.md`: what has and has not been tested on real hardware, and the loose ends.
  - `.claude/commands/*.md`, `config.example.json`, and the comments at the top of `stations.py`.
- Completing a roadmap item. Miles wants to see which items are done, in the table and in the
  detailed list (18 Dec 2026), so a finished idea is never removed:
  - its row in "All ideas at a glance" gets the Status `✅ Done 18 Dec 2026` (that form exactly);
  - its section heading gets the tick, `### ✅ L3. The last 10 songs played`, and its first line
    becomes ``**Done on 18 Dec 2026** (see `CHANGELOG.md`).`` (historical entries may still name a
    specific version like `(v4 in CHANGELOG.md)`);
  - the section is rewritten to say what was built, what Miles decided, where it differs from
    the idea, and what is still owed;
  - "Where things stand" is brought up to date, and every other idea that leaned on it is
    corrected (a size that assumed it was missing, a row in a table, "once L3 exists").
  An item that is only partly done keeps an empty Status and says what is done and what is left.
  `tests/test_roadmap.py` fails if the table and the sections disagree.
- Work that was not on the roadmap still changes it when it settles something an idea talks
  about. Search the roadmap for the thing you changed, not only for an item number.
- Anything checked on real hardware, or found to be impossible to check from here, goes into
  HANDOFF's tested lists and, if it is still owed, into T1.
- Before shipping, search all the docs for the names, numbers and commands the change touched.
- A stale line is yours to fix even if another session or a merged branch left it. After a merge
  lands on main, read the docs against it.
- Updating the roadmap is not permission to build from it. Ideas wait until Miles picks them.

## The change log

Miles's rule (18 Dec 2026, updated 20 Dec 2026): keep a change log, mirrored to GitHub's Releases
page, and do not use the roadmap for it. Version numbers are assigned dynamically on merge to `main`,
never hardcoded in a pull request, so parallel PRs and agent sessions never conflict or race over the
next version number.

- Every pull request that changes what the project does, how it is run, or the rules for working
  on it adds one small `.md` fragment in `changelog.d/` (for example `changelog.d/station-badges.md`)
  instead of editing `CHANGELOG.md`. One that only tidies wording gets none.
- Fragment format (see `changelog.d/README.md`): first line `# Short plain-English title` (no version
  number, no date), followed by `- New:`, `- Changed:` or `- Fixed:` lines written for Miles in plain
  words (name the roadmap item when one was completed; not a list of commits). No `##` subheadings
  and no em dashes.
- Never add a new `## vN (...)` heading to `CHANGELOG.md` inside a pull request.
- When the pull request merges to `main`, GitHub Actions (`Auto Release`) runs
  `python3 release.py auto`: it assigns the next sequential version (`v1`, `v2`, ...), stamps
  today's date, prepends `## vN (DD Mon YYYY): Title` to `CHANGELOG.md`, deletes the fragment file,
  pushes the release commit to `main`, tags that commit `vN`, and creates the GitHub Release. If
  multiple PRs merge back to back, each fragment gets its own sequential version in arrival order.
- To correct an already-shipped entry later, edit that entry in `CHANGELOG.md` via a PR (no
  `changelog.d/` fragment needed), and after merge run `python3 release.py publish v8` (or let
  `Auto Release` sync the newest entry). That rewrites the release's text and leaves its tag alone.
  Never move or delete a tag.
- `python3 release.py check`, `python3 dev.py check`, and `tests/test_release.py` fail on a malformed
  change log or fragment: wrong heading format, hardcoded version in a fragment, missing/repeated
  version in `CHANGELOG.md`, empty entry, or em dashes.
- The roadmap says what could be built and what has been; the change log says when it changed.
  Do not put a history of changes in ROADMAP.md.

## Sound quality comes first

Miles's rule for the whole project, not only the roadmap (18 Dec 2026): maximise sound quality
whenever possible, because this plays over the household hi-fi.

- Whenever there is a choice, take the option that sounds best: the highest quality stream a
  station offers, and lossless files over MP3 or AAC where both exist.
- Do not add a step that re-encodes, resamples or otherwise processes the audio on its way to
  the streamers unless Miles asks for it. Hand the streamers the original stream or file.
- When better sound costs something else (more data, more work, a feature that gets harder),
  say so and let him choose. Never quietly pick the cheaper-sounding path.
- This already shaped the lineup: presets point at each station's best direct stream because
  TuneIn and vTuner often hand the WiiM a low-bitrate feed. `stations.py` records each stream's
  real bitrate and codec; keep that honest when a stream changes.
- Measure a stream, do not trust its label. The `icy-br` header says 56 for WYEP and WUNC while
  both send 128k. Read the bitrate from the audio frames, or capture a few seconds
  and run `afinfo` on it.

## Rules for this codebase

- Python standard library only, pinned to Python 3.14.3 in `.python-version` (Homebrew
  `/opt/homebrew/bin/python3.14` on this Mac). No pip installs, no build step. The page is one HTML
  file with inline CSS and JS, no frameworks.
- Mobile first. Check any page change at 390px wide; tap targets at least 40px.
- New now-playing source: write `parse_x` (pure, tested in `tests/test_parsers.py`) and `fetch_x`,
  register it in `FEEDS`, point the station at it in `stations.py`. A fetcher may raise; the cache
  retries once and then shows the last good answer greyed out.
- Song timing is optional per source: `started` (epoch seconds) and `duration` (seconds), added with
  `_timing` so a feed without them returns nothing extra. A start with no length gets a rough length
  from Apple's search API (`song_length`). The page draws the pie and hides it when timing looks stale.
- Do not re-tune which catalogue result that lookup takes on a hunch. Five ways of choosing were
  scored against 254 real plays on 18 Dec 2026 and none beat "the first with the same title"; most
  wrong lengths are the station ending a song early (README, "Where the now-playing data comes from").
- A way one station differs from the others is a trait: listed once in `traits.py`, stated in
  `stations.py` only by the stations it applies to. Code asks `st.trait("scraped")`; it never
  tests a station's name. Add a trait when a rule needs it. An observed one is a `Seen` with the
  day it was observed and what it rests on, and "unknown" is not the same as "no".
- The `delay` trait shifts a station's pie later by the seconds its audio stream runs behind its
  feed. Only set it from a measurement (stream title changes timed against the feed's start times,
  as in README "Where the now-playing data comes from"); a station nobody has measured says
  nothing, which is "unknown" and shifts nothing. Never write 0 for one that was not measured.
- Scraped sources (The Current, WFUV) are expected to break when those sites change. A parser must
  return `{}` on an unrecognised page, never raise on layout changes.
- New programme schedule: write `parse_x` (pure, tested in `tests/test_schedule.py`) and
  `fetch_x(st, now)` in `schedule.py`, add a `Reader` to `GUIDES` (its source in plain words,
  `scraped=True` if it reads a web page, `every` for how often, `limit` for what it cannot
  show), and name it in the station's `guide` trait. A show is `start` and `end` in epoch
  seconds, `title`, and `host` when there is one; `usual` marks a guess. Pass the shows through
  `tidy`. A scraped reader returns `[]` for a page it does not recognise and never raises on a
  change of layout; `Guide` counts an empty answer as a failed read and keeps the last good one.
- Schedules give local clock times, so a station with a `guide` that needs one states its
  `feed_zone`: since L8 that trait means the station's own time zone, for a feed or a schedule.
  Times leave the server as epoch seconds and the page turns them into the phone's.
- On a card the feed's own show wins and the schedule fills in where there is none
  (`nowplaying.with_show`). Do not ask TuneIn for show names again: its listings were out of
  date (20 Dec 2026).
- The Guide only shows. Tapping a station's name opens its card; nothing in it starts playback.
- A schedule that gives nothing fails `dashboard.py --check` and the daily feed health job, the
  same as a feed.
- An answer that is a programme, a talk segment or a DJ's name, not a song, carries
  `"kind": nowplaying.PROGRAMME`. The song log keeps those out of a station's list of songs.
- The stations are asked once a minute round the clock (`LOG_SECONDS`, Miles's choice) so the song
  log has no holes, and every 20 seconds while the page is open. Mind that before adding a source
  that is expensive to ask.
- HTTPS and PWA (roadmap L13): `dashboard.py` serves `/sw.js` (network-first navigation fallback
  only; never cache `/api/*`, OAuth, or audio streams), `/https` setup, and `/https/ca.crt` in
  local CA mode. Never send HSTS for `onair.local` so guests can keep using plain HTTP.
- No em dashes in user-facing text or docs.

## Streamers come and go

The Minis are powered through Wi-Fi outlets. Miles switches one on when he is in that room
listening and off otherwise, so one on and one off is the normal state of the house. Never
assume any streamer is on, and never assume they were all on when a change was pushed to them.

- A silent streamer is "off", not an error and not a reason to sweep the network.
- Anything that writes to streamers reports which ones it could not reach and carries on with
  the rest. `apply all` does this; `check all` later shows who is behind.
- The dashboard must stay quick with any of them off: a page refresh waits at most `STATE_WAIT`
  for streamer status and not at all for one that was silent last time, and Play waits at most
  `JOIN_PATIENCE` for each other streamer. Every streamer is still asked on every refresh.
- A switch stays held until the leader says it is playing the station, at most `PLAYING_WAIT`
  after the regrouping (`Devices._await_playing`). The page lights a station only when the
  leader reports `play` with that station's address, so letting go any earlier shows a house
  with nothing playing. Stop ends the wait at once.
- A Mini that was off for a lineup change comes back with old presets. The dashboard notices
  and says so (`upkeep.py`); it does not fix it. Miles's choice (20 Dec 2026): "tell me, one
  tap fixes". Nothing writes presets without a tap or a command.
- A Mini cannot be restarted from here: it answers `unknown command` to `reboot` (20 Dec 2026).
  A test that needs one to start up needs its outlet, which is Miles's.
- A Mini remembers its group across a power cycle: on 18 Dec 2026 old funk was following BeatBaton
  again 1.7s after it first answered, with no help from this code.
- `Devices.auto_join` (run every `AUTO_JOIN_SECONDS` by the dashboard) is a safety net for a
  streamer that starts up outside the group while the leader is playing. Miles chose to keep it
  although it has never had to act on real hardware; it is covered by offline tests only. It is
  deliberately gentler than Play: once per switching-on, and never one that is grouped, leading,
  or playing. Keep it that way; Play is the only thing that takes over. `"auto_join": false` in
  config.json disables it.
- Test with one Mini on and one off.

## Working with the real devices

The streamers are live audio equipment in the house. Someone may be listening.

- Reading state is always fine (`show`, `find`, status, `getPresetInfo`).
- Do not start, stop or regroup playback as a test without asking first. If a playback test is
  agreed, mute first and restore the previous state afterwards.
- `apply`, `restore` and the status page's Bring up to date overwrite presets. `apply` and the
  button back up automatically (`wiim.apply_presets`); never bypass that, and never write
  presets with a one-off script: it would skip both the backup and Miles's permission prompt.
- Presets are written through an undocumented UPnP call (`PlayQueue#SetKeyMapping`), worked out from
  the devices' own `GetKeyMapping` output. Each streamer's firmware is remembered, and when it
  changes its table is compared with `_key_xml` before anything is written
  (`wiim.table_problems`, run by the dashboard and by `check`). A table that no longer compares
  holds that streamer: `apply` and the button refuse it (`wiim.FirmwareChanged`) until someone
  has read the table and run `python3 wiim_presets.py accept <name>`. Do not run `accept` to
  get past a refusal; work out what changed in the table first, and change `_key_xml` if needed.
- A streamer with no presets returns an empty table (`MaxNumber 0`); `write_presets` handles that.
- `leader_ip`/`gather_group` use `multiroom:*` and `ConnectMasterAp:JoinGroupMaster`. Every path
  (lone follower, rival group, leader stuck following) passed on real hardware on 18 Dec 2026.
  See docs/HANDOFF.md.
- Muting for a test: BeatBaton's volume is fixed at 100, and sending it a volume command clears
  its mute, so mute it and leave its volume alone. Mute flags can flip when group membership
  changes, so on the Minis also set volume 0, and re-check mute after every play or regroup.
- Network sweeps are slow and bursty. Known devices are probed directly; a sweep runs only for
  `find`, 30s after the dashboard starts, when nothing is remembered yet, or when a command names
  one streamer and it is silent (it may have come back at a new address).

## Known devices (Dec 2026)

- BeatBaton: WiiM Pro, the group leader, has the front Preset button.
- old funk: WiiM Mini, on a switched outlet.
- newnewnew: WiiM Mini, on a switched outlet.

All three carried the 12 presets on 18 Dec 2026. Run `check all` rather than trusting this.
