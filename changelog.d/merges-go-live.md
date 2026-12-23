# A merge puts itself on the public site

- New: once the set-up is done (`python3 -m hosted.deploy github`, five minutes, once), GitHub puts each merge that changes the public site live by itself, a few minutes after its checks pass. A merge that changes nothing there puts nothing up.
- New: if the live site is not well afterwards, both halves go back to the version before by themselves.
- New: anything that would delete or replace something, touch the song log or change permissions on AWS stops before it starts and waits for Miles.
- New: `https://impressivelyadequate.com/build.json` says which commit is live, and `python3 -m hosted.autodeploy wait` waits for a merge to get there.
- Changed: on `main`, the checks of the page always run, whatever the merge changed.
