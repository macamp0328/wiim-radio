---
name: ship
description: Verify changes, update docs and changelog fragment, open a pull request, and verify live deployment after merge.
---

# Ship

Follow "Shipping" in `AGENTS.md` and the detail in `docs/agents/shipping.md`:

1. **Docs and changelog:** Confirm `README.md`, `AGENTS.md`, `config.example.json`, and `.agents/skills/` reflect any behavior or rule changes (zero em dashes). Add one unnumbered `.md` fragment in `changelog.d/` if behavior or operations changed, ending with a `For listeners:` block when a stranger on the public site could see, hear or use the change (`changelog.d/README.md`); never edit `CHANGELOG.md` or pick a version number in a PR.
2. **Offline verification:** Run `python3 dev.py check` and fix all failures before committing.
3. **Commit and PR:** Stage specific files in the current worktree, commit, push the branch, and open or update the pull request against `main` (linking the relevant GitHub Issue with `Closes #N` or `Part of #N` when applicable) without asking Miles for permission first. Never push straight to `main`, force-push, bypass hooks (`--no-verify`), or merge without Miles.
4. **Post-merge deploy:** After merge, GitHub Actions `Auto Release` stamps `CHANGELOG.md` and publishes the GitHub Release; if the merge changed `web/`, the same job also builds it and commits the result in `house/static/next/` (a pull request never commits built files). A red `Auto Release` after a `web/` change means the build failed: the release still shipped and the page kept its old build, so read the job's log, fix `web/` in a new pull request, and the next release builds again. If it says `git push failed` or `git fetch failed`, nothing was pushed or published and the fragments are still pending (when GitHub refused the key or the push, see "What may reach main" in `docs/agents/shipping.md`): once the cause is fixed, `gh workflow run "Auto Release"` (ask Miles first) or the next merge that starts it picks them up. Run `python3 service.py wait`: it nudges the hosted dashboard to look at once, waits for the release commit, and returns when the Mac is running the newest version (exit code 0, usually under a minute) or if it was refused or held (exit code 1; do not force a refused version through). Do not poll `service.py status` in a loop.
5. **The public site:** Run `python3 -m hosted.autodeploy wait` as well. 0: the merge is live at `https://impressivelyadequate.com`, or changes nothing there. 1: it is not, and it says why (held for Miles, undone, or the checks failed on `main`). 2: not set up, or switched off. What to do for each is under "The hosted site" in `docs/agents/shipping.md`.
6. **Live smoke test:** Verify the deployed dashboard (read-only towards streamers unless playback testing was agreed) and report what was tested and what could not be. After a change to `web/`, also `curl -s http://onair.local/build.json` (its `commit` is the commit the build was made at, and `source` changes with every change to `web/`) and open `/` at 390px: the deck, `#/status`, and the browser console for errors.
7. **Worktree cleanup:** Run `python3 dev.py worktrees` to see if merged worktrees can be pruned.
