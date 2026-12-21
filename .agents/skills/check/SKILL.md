---
name: check
description: Run all offline guardrails (tests, syntax, stdlib, JS, docs, secrets, and the web/ checks when Node is installed) and a live check of every station feed and programme schedule.
---

# Check

Run offline checks followed by the live station feed and schedule check:

```sh
python3 dev.py check
python3 dashboard.py --check
```

`dev.py check` also runs `npm run check` in `web/` (types, lint, unit tests, build) when `web/node_modules` exists; when Node or `node_modules` is missing it says it skipped the `web/` checks (run `npm ci` in `web/` to include them). Say so in the report when they were skipped.

Report failures only, with the likely cause. For any feed or schedule marked `ERR`, fetch that station's source by hand to determine whether the site changed its layout or is temporarily down, and say which. Do not change code unless asked.
