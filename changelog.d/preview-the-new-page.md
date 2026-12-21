# The Mac serves the new page at a preview address

- New: the redesigned page (`web/`) is served next to today's page at `http://onair.local/next/` (and `https://onair.local/next/`). Until the first build it says "The new page is not built yet". Today's page at `/` is unchanged.
- New: the release job that stamps this change log also builds `web/` and commits the result in `house/static/next/` whenever `web/` changed, with or without a change log entry, in the same push, so the Mac takes a merge and its build in one restart. If the build fails the release still goes out, the old build stays, and the job ends red.
- Changed: the dashboard now waits up to 90 seconds (it was 60) for the release commit, because the build adds a few seconds to the job. It also waits for the build commit after a merge that only changed `web/`.
- Changed: the update test gate checks that the committed build is whole (every file its entry page names exists and matches its checksum). Pull requests never commit built files; the pre-commit scan refuses them.
