---
description: Verify, update docs, push branch, open a PR, and verify deployment after merge
---
Follow the shipping checklist in `CLAUDE.md` and `AGENTS.md`:

1. Confirm all relevant docs are up to date (`README.md`, `ROADMAP.md`, `CLAUDE.md`,
   `docs/HANDOFF.md`) with today's date and no em dashes, and add a release-note fragment in
   `changelog.d/` if behavior changed (do not edit `CHANGELOG.md` or pick a version number).
2. Run `python3 dev.py check` and fix any failure before committing.
3. Commit in the current worktree, push the branch, and open a pull request against `main` (never
   push straight to `main`).
4. Once merged, GitHub Actions `Auto Release` stamps the `changelog.d/` fragment into
   `CHANGELOG.md` with the next version number, pushes the release commit, and publishes the GitHub
   Release automatically. Run `python3 service.py wait`: it asks the dashboard to look at once
   and returns when the Mac is running the latest commit, about half a minute after the merge
   (exit code 1 means the version was refused or held; do not force it through).
5. Smoke-test the deployed dashboard (read-only towards streamers unless playback testing was
   agreed) and report what was verified.
6. Run `python3 dev.py worktrees` to see if any merged worktrees are ready to prune.
