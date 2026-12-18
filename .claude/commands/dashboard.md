---
description: Report whether the On Air dashboard is running and on the latest code
---
Run `python3 service.py status` and tell me the address to open (normally http://onair.local),
whether it is running the latest commit on main, and which streamers it currently sees
(from http://localhost:8377/api/now).

If the service is not installed, say so and ask before running `python3 service.py install`.
Do not start a second copy with `python3 dashboard.py` while the service is running.
