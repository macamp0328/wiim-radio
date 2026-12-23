# Only tested changes can reach main

- New: `python3 -m tools.protect`, run twice by Miles with a release in between, makes GitHub itself refuse anything on `main` but a pull request whose checks passed. No approval is needed. `python3 -m tools.protect off` undoes it. (#125)
- Changed: the release job can push with a key of its own, which only it can use. Until the set-up is done, it pushes the way it did.
