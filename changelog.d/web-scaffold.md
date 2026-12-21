# The new page has a place to be built (web/)

- New: `web/` holds the start of the redesigned On Air page, built with Vite, React and TypeScript. It shows a labelled stub for every piece of the design, each in its own folder, with a bench page that shows each piece in each of its states. Nothing you see on the Mac changes yet: today's page is still the one served (#63, part of #61).
- New: `python3 dev.py check` also runs the new page's checks (types, lint, tests, build) when Node and `web/node_modules` are there, and says it skipped them when they are not. CI runs them as steps of its one job, only for a change under `web/`.
- Changed: `AGENTS.md` now says how `web/` is organised, that each session owns one feature folder, and that a feature's bench page and tests live in its own folder.
