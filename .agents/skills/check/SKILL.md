---
name: check
description: Run all offline guardrails (tests, syntax, stdlib, JS, docs, secrets, the web/ checks) and a live check of every station feed and programme schedule.
---

# Check

Run offline checks followed by the live station feed and schedule check:

```sh
python3 dev.py check
python3 dashboard.py --check
```

`dev.py check` also installs and checks `web/` (types, lint, unit tests, build) when Node is present; it prints `[SKIP]` for that step when there is no Node. Treat a failure there like any other.

Report failures only, with the likely cause. For any feed or schedule marked `ERR`, fetch that station's source by hand to determine whether the site changed its layout or is temporarily down, and say which. Do not change code unless asked.
