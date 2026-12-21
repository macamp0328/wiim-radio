# The tools for the new page are on their latest versions

- Changed: the pinned Node is now 26.15.1 (was 24.5.0) and the test browser stand-in (jsdom) is on its latest version. If `node --version` on the Mac is older, `brew upgrade node` brings it up to date; the dashboard itself does not use Node.
- Changed: `python3 dev.py check` now installs the new page's packages itself when they are missing and then tests it, instead of skipping those checks. It still skips them when Node is not installed.
