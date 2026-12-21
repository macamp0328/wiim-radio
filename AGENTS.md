# Agent guide for wiim-radio

This is a personal music and radio project (Python 3.14.3 standard library only, pinned in
`.python-version`, single-file `dashboard.html`, no build step, no third-party packages). Read
`CLAUDE.md` for the full standing rules and `docs/HANDOFF.md` before changing device or streamer
code.

## Working safely in parallel

Multiple agents and sessions often run at the same time on this repo:

1. **Isolate each task in a git worktree.** Keep the main checkout clean on `main` (the live
   Hammerspoon dashboard runs directly from the main checkout, and `service.py update` refuses a
   dirty main checkout).
   ```sh
   git worktree add .claude/worktrees/<short-name> -b <branch-name>
   ```
2. **Never collide with the live dashboard.** To test UI or API changes in parallel, run:
   ```sh
   python3 dashboard.py --trial
   ```
   `--trial` binds `127.0.0.1` on a free ephemeral port, skips port 80 and Bonjour (`onair.local`),
   disables `auto_join`, isolates `history/`, `saved.jsonl`, and `youtube_cache.json` in a temp
   folder cleaned up on exit, and copies only non-secret streamer entries from `config.json`.
3. **Run the fast check before committing:**
   ```sh
   python3 dev.py check
   ```
   It takes about 15 seconds. This verifies Python 3.14.3 syntax, stdlib-only imports, all offline
   tests on the pinned Python (`/opt/homebrew/bin/python3.14`, run side by side by `runtests.py`), `dashboard.html` inline JS syntax, `CHANGELOG.md`,
   `changelog.d/` fragments, and `ROADMAP.md` rules, zero em dashes, and the secret/forbidden-file
   scanner.
4. **Clean up merged worktrees periodically:**
   ```sh
   python3 dev.py worktrees          # see clean/dirty and merged status
   python3 dev.py worktrees --prune  # safely remove clean worktrees merged into main
   ```

## Secret and hardware safety

- Never read, print, or commit `config.json`, `backups/`, `history/`, `saved.jsonl`,
  `youtube_cache.json`, `.env*`, or `*.pem`/`*.key`. Use `config.example.json` for schema reference
  and `python3 youtube.py status` / `python3 wiim_presets.py find` for live status.
- Install the local pre-commit safety hook once per clone with `python3 dev.py hooks` (it runs in
  every worktree and leaves `service.py` deploy hooks untouched).
- Read-only streamer checks (`find`, `check`, `show`, `status`) are always safe. Ask Miles before
  starting, stopping, regrouping playback, or overwriting presets (`apply`, `restore`).

## Shipping to main

1. Keep docs current (`README.md`, `ROADMAP.md`, `CLAUDE.md`, `docs/HANDOFF.md`) in the same
   branch, and add an unnumbered `.md` fragment in `changelog.d/` if behavior changed (never edit
   `CHANGELOG.md` or pick a version number in a PR). No em dashes in docs or user-facing UI.
2. Run `python3 dev.py check` and ensure it passes cleanly.
3. Push the branch and open a pull request against `main` (never push straight to `main`). Once
   merged, GitHub Actions (`Auto Release`) stamps the `changelog.d/` fragment into `CHANGELOG.md`
   with the next sequential version (`v1`, `v2`, ...), pushes the release commit, and publishes
   the GitHub Release automatically. The Mac's auto-updater notices within 15 seconds, waits for
   that release commit, runs the tests and restarts onto the new version, about half a minute
   after the merge.
4. Run `python3 service.py wait`: it asks the dashboard to look at once and returns when the new
   version is running (exit code 0) or was refused (1). Do not poll `service.py status` in a loop.
   Then test the live deployed dashboard before reporting the work as shipped.
