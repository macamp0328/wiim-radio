# Station stories: the "about this station" pieces (#321)

Written for two people: one working out which station to try, and one who already likes what they hear
and wants to know who is behind it. **The pieces are on the Mac's page only**, while Miles reads them
(`storiesShown` in `web/src/stories/index.ts` is the one switch). On the page a station with a story
has its line to choose by above its Last 10, and touching it turns the paper over.

The page keeps its own copy: the story in `web/src/stories/<station>.ts`, its line in
`web/src/stories/lines.ts`. Whoever refreshes a stale host or hour changes both the page's copy and
the file here.

| Station | Piece | Checked |
| --- | --- | --- |
| WFMU 91.1, Jersey City | [wfmu.md](wfmu.md) | 24 Dec 2026 |
| WWOZ 90.7, New Orleans | [wwoz.md](wwoz.md) | 24 Dec 2026 |

Where they appear was picked from these sketches (A): [`docs/design/drawings/321-station-stories/`](../design/drawings/321-station-stories/README.md).

## How a piece is made

- **One line to choose by**, short enough to sit under a station's name.
- **The longer read:** where the station is, how it got here, who runs and pays for it, people and shows
  worth knowing, what makes it sound like itself, and the way to its own site and giving page.
- Our own words. Nothing copied from the station, no advertising tone.
- Every fact has a source listed at the end of its file, with the day it was read. What could not be
  confirmed is left out and noted under the sources.
- **"Will go stale"** names the facts to look at again: hosts, hours, figures.
