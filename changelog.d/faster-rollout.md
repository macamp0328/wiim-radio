# A merge is running in well under a minute, and CI costs less

- Changed: the Mac now notices a merge within 15 seconds, where it took up to five minutes. It asks GitHub where main is with one small request and fetches nothing until there is news.
- Changed: the Mac's test gate runs the test files side by side: about 11 seconds where it took 38. They are the same tests, and a version that fails them is refused as before. A refusal now names the test file that failed.
- Changed: a merge restarts the dashboard once, not twice. The Mac waits up to a minute for the release commit that follows a merge and takes both together, so the status page shows the right version name from the start.
- Changed: a restart leaves the page unanswered for about two seconds. The old copy no longer waits up to 10 seconds for reads in flight (it still waits for a preset write, a station switch or a line of the song log that is half way through), and the new one serves before it has heard from the streamers.
- New: `python3 service.py wait` asks the dashboard to look at once and reports each step until the Mac is running GitHub's main. The status page says what the updater is doing while it does it.
- New: `python3 runtests.py` runs the offline tests in about 13 seconds, and `python3 dev.py check` takes about 15 seconds where it took 71.
- Changed: CI is one job where there were three, so a push costs one or two billed minutes, not four.
- Changed: the AI reviewers start after the checks pass, and only for a push that brings new code. A push that merges main in, rebases, or changes only docs is not reviewed. `gh workflow run "Claude PR Review" -f pr_number=<number>` reviews one anyway.
- Changed: the Gemini reviewer is behind a switch and is off, because its free quota kept running out and turning the check red. `gh variable set GEMINI_REVIEW --body on` switches it back on.
- Changed: Auto Release no longer downloads Python before it stamps the change log, which was 12 of its 21 seconds.
- Fixed: with the tests side by side, the Mac's gate could refuse a good version because its secret scan saw another test's throwaway certificate keys. The gate now keeps the tests' temporary files beside the copy it tests, not inside it.
