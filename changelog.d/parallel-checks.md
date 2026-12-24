# Many sessions at once get in each other's way less

- Changed: `python3 dev.py check` takes turns. Two sessions run the slow half at a time on the Mac, and a third waits and says so, because tests that are right timed out when many ran together.
- Fixed: `python3 dev.py worktrees --prune` could remove the folder of a session that had just begun. It now leaves every worktree that a program is running in, or that was worked in during the last day.
- Changed: a merge no longer stops the checks of the merge before it, so the public site does not wait longer when several go in together.
- Fixed: the page's tests no longer run out of time on a busy Mac.
