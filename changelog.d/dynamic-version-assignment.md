# Dynamic version assignment on merge with changelog.d/ fragments

- Changed: pull requests no longer edit `CHANGELOG.md` or pick a version number in advance.
  Instead, a PR adds a small unnumbered `.md` fragment in `changelog.d/`, eliminating merge
  conflicts and version collisions across parallel PRs and agent sessions.
- Changed: on merge to `main`, GitHub Actions (`Auto Release`) runs `python3 release.py auto` to
  assign the next sequential version (`v18`, `v19`, ...), stamp today's date, prepend the entry to
  `CHANGELOG.md`, delete the fragment, push the release commit, and publish the GitHub Release.
- Changed: `ROADMAP.md` finished-item checks now accept `(see CHANGELOG.md)` so roadmap updates in
  PRs never need to guess a version number either.
- New: `python3 release.py check`, `python3 dev.py check`, and the pre-commit hook validate
  `changelog.d/` fragments offline (heading format, no hardcoded version numbers, no `##`
  subheadings, and no em dashes).
