---
name: ship
description: Verify changes, update docs and changelog fragment, open a pull request, and verify live deployment after merge.
---

# Ship

Follow the shipping checklist in `AGENTS.md`:

1. **Docs and changelog:** Confirm `README.md`, `AGENTS.md`, `config.example.json`, and `.agents/skills/` reflect any behavior or rule changes (zero em dashes). Add one unnumbered `.md` fragment in `changelog.d/` if behavior or operations changed; never edit `CHANGELOG.md` or pick a version number in a PR.
2. **Offline verification:** Run `python3 dev.py check` and fix all failures before committing.
3. **Commit and PR:** Stage specific files in the current worktree, push the branch, and open a pull request against `main` linking the relevant GitHub Issue (`Closes #N` or `Part of #N`). Never push straight to `main`.
4. **Post-merge deploy:** After merge, GitHub Actions `Auto Release` stamps `CHANGELOG.md` and publishes the GitHub Release. Run `python3 service.py wait`: it nudges the hosted dashboard to look at once, waits for the release commit, and returns when the Mac is running the newest version (exit code 0, usually under a minute) or if it was refused or held (exit code 1; do not force a refused version through). Do not poll `service.py status` in a loop.
5. **Live smoke test:** Verify the deployed dashboard (read-only towards streamers unless playback testing was agreed) and report what was tested and what could not be.
6. **Worktree cleanup:** Run `python3 dev.py worktrees` to see if merged worktrees can be pruned.
