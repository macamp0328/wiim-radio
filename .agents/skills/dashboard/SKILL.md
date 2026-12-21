---
name: dashboard
description: Report whether the live On Air dashboard on this Mac is running, on the latest main commit, seeing streamers, and healthy.
---

# Dashboard Status

1. Run `python3 service.py status` to check whether the dashboard is serving, which commit it is on, and whether macOS Local Network permissions are blocking streamer access.
2. Inspect `http://localhost:8377/api/now` and `http://localhost:8377/api/status` (read-only) and report:
   - The address to open (normally `http://onair.local` / `https://onair.local`).
   - Whether it is running the latest commit on `main`.
   - Which streamers are currently online vs offline.
   - What `updates` reports (last GitHub check, held back, or refused version).
   - Any station feed or programme schedule that is failing or stale.
3. Hammerspoon (the menu bar radio icon) keeps the dashboard running. If nothing is answering, suggest clicking Restart in the menu bar or reloading Hammerspoon; do not install the launchd job on this Mac, and do not start a second foreground copy with `python3 dashboard.py` while the real one is running.
