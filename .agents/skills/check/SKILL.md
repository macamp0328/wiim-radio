---
name: check
description: Run all guardrails (tests, syntax, stdlib, JS, docs, secrets, the web/ checks; offline once web/ is installed) and a live check of every station feed and programme schedule.
---

# Check

Run the guardrails (offline once `web/` is installed) followed by the live station feed and schedule check:

```sh
python3 dev.py check
python3 dashboard.py --check
```

`dev.py check` runs `ruff` and `actionlint` when they are installed and prints `[SKIP]` with the install command when they are not (CI runs both either way); a version other than the pinned one is named on the line and is not a failure by itself.

`dev.py check` also checks `web/` (types, lint, unit tests, build) when Node is present, first running `npm ci` (which needs the network) if its packages are missing or do not match `web/package-lock.json`; it prints `[SKIP]` for that step when there is no Node. Treat a failure there like any other.

Report failures only, with the likely cause. For any feed or schedule marked `ERR`, fetch that station's source by hand to determine whether the site changed its layout or is temporarily down, and say which. Do not change code unless asked. A line marked `--` was not looked at, which is not a failure: either the site sent a browser check, which is never to be worked around, or it says `waiting:`, a site that refused the running dashboard and is left alone until the time it names (#525). Do not fetch such a site by hand either.
