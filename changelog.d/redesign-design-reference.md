# The redesign's pictures and decisions are in the repo

- New: `docs/design` holds the settled On Air redesign: a picture of every screen, A to O, what Miles decided in his own words, the colours, type and timings, and the sketch sources. Every issue of the redesign epic (#61) points there, so any agent or reviewer can see the design. Nothing on the page changes yet (#62).
- Fixed: the safety check that runs before a commit no longer stops when a picture is being committed. It read every staged file as text and gave up at a JPEG; pictures are now stepped over and the text beside them is still scanned.
