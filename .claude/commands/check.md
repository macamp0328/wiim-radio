---
description: Run all offline checks (tests, syntax, docs, secrets) and a live check of every station feed and programme schedule
---
Run `python3 dev.py check` and then `python3 dashboard.py --check`.

Report failures only, with the likely cause. The live check prints the 12 feeds and then the 12
programme schedules. For a feed or a schedule marked ERR, fetch that station's source by hand
to see whether the site changed its layout or it is just down, and say which.
Do not change code unless asked.
