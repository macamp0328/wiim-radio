# Checks that say what went wrong

- Fixed: the check of the public site no longer calls WXYC's schedule wrong when nobody is on air there (#418). A schedule that failed, or another station's empty one, still counts as wrong.
- Changed: when the schedule page of WWOZ, WFMU, KXLU, WMSE or WNXP comes without a schedule in it, the Status screen and the daily feed check say how long that page was and what it was titled, so a redesign can be told from a page that turns programs away (#421).
- Changed: when a version's tests fail, the reason given names the tests, not only their file (#393).
