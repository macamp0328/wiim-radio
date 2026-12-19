---
description: Report whether the On Air dashboard is running and on the latest code
---
Run `python3 service.py status` and tell me the address to open (normally http://onair.local),
whether it is running the latest commit on main, and which streamers it currently sees
(from http://localhost:8377/api/now). Say too what http://localhost:8377/api/status reports
under `updates` (when it last looked at GitHub, and whether it is held back or refused a
version) and name any feed there that is not answering.

The Hammerspoon menu bar item (📻) keeps it running. If nothing is answering, say so and suggest
the menu's Restart, or reloading Hammerspoon; do not install the launchd job on this Mac.
Do not start a second copy with `python3 dashboard.py` while the real one is running.
