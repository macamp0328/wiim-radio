---
description: Verify, update docs, push branch, open a PR, and verify deployment after merge
---
Follow the shipping checklist in `CLAUDE.md` and `AGENTS.md`:

1. Confirm all relevant docs are up to date (`README.md`, `ROADMAP.md`, `CHANGELOG.md`, `CLAUDE.md`,
   `docs/HANDOFF.md`) with today's date and no em dashes.
2. Run `python3 dev.py check` and fix any failure before committing.
3. Commit in the current worktree, push the branch, and open a pull request against `main` (never
   push straight to `main`).
4. Once merged, wait for the Mac's auto-updater (or run `python3 service.py update`) and confirm
   `python3 service.py status` shows the latest commit running. GitHub Actions `Auto Release`
   publishes the newest `CHANGELOG.md` entry automatically.
5. Smoke-test the deployed dashboard (read-only towards streamers unless playback testing was
   agreed) and report what was verified.
6. Run `python3 dev.py worktrees` to see if any merged worktrees are ready to prune.
