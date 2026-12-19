---
description: Run all offline checks (tests, syntax, docs, secrets) and a live check of every station feed
---
Run `python3 dev.py check` and then `python3 dashboard.py --check`.

Report failures only, with the likely cause. For a feed marked ERR, fetch that station's source
by hand to see whether the site changed its layout or the feed is just down, and say which.
Do not change code unless asked.
