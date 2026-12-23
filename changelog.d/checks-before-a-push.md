# A lint failure is found before the push

- New: `python3 dev.py check` runs ruff and actionlint (for the GitHub workflow files) when they are installed, and says how to install them when they are not (#220).
- Changed: ruff also looks for likely bugs, CI lints the workflow files, and each tool's version is pinned in one file that CI and `dev.py` both read.
- Fixed: a test no longer reads the real `deploy.json` (#217), and the release tests pass where git has `safe.bareRepository=explicit` (#214).
