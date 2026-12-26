# Station stories: the "about this station" pieces (#321)

Written for two people: one working out which station to try, and one who already likes what they hear
and wants to know who is behind it. **The pieces are on the Mac's page and the public site** (Miles
read all 18 and said to publish them, 26 Dec 2026). On the page a station with a story has its line to
choose by above its Last 10, and touching it turns the paper over.

The page keeps its own copy: the story in `web/src/stories/<station>.ts`, its line in
`web/src/stories/lines.ts`. Whoever refreshes a stale host or hour changes both the page's copy and
the file here.

| Station | Piece | Checked |
| --- | --- | --- |
| KUTX 98.9, Austin | [kutx.md](kutx.md) | 25 Dec 2026 |
| WFMU 91.1, Jersey City | [wfmu.md](wfmu.md) | 24 Dec 2026 |
| KEXP 90.3, Seattle | [kexp.md](kexp.md) | 25 Dec 2026 |
| WWOZ 90.7, New Orleans | [wwoz.md](wwoz.md) | 24 Dec 2026 |
| WFMT 98.7, Chicago | [wfmt.md](wfmt.md) | 25 Dec 2026 |
| WXYC 89.3, Chapel Hill | [wxyc.md](wxyc.md) | 25 Dec 2026 |
| The Current, Minneapolis | [the-current.md](the-current.md) | 25 Dec 2026 |
| WKCR 89.9, New York | [wkcr.md](wkcr.md) | 25 Dec 2026 |
| WUNC 91.5, Chapel Hill | [wunc.md](wunc.md) | 25 Dec 2026 |
| KXLU 88.9, Los Angeles | [kxlu.md](kxlu.md) | 25 Dec 2026 |
| WYEP 91.3, Pittsburgh | [wyep.md](wyep.md) | 25 Dec 2026 |
| WNCU 90.7, Durham | [wncu.md](wncu.md) | 25 Dec 2026 |
| 104.5 Dave FM, Helena | [dave-fm.md](dave-fm.md) | 25 Dec 2026 |
| WMSE 91.7, Milwaukee | [wmse.md](wmse.md) | 25 Dec 2026 |
| WXPN 88.5, Philadelphia | [wxpn.md](wxpn.md) | 25 Dec 2026 |
| KALX 90.7, Berkeley | [kalx.md](kalx.md) | 25 Dec 2026 |
| WNXP 91.1, Nashville | [wnxp.md](wnxp.md) | 25 Dec 2026 |
| The Drop 104.7, Denver | [the-drop.md](the-drop.md) | 25 Dec 2026 |

Where they appear was picked from these sketches (A): [`docs/design/drawings/321-station-stories/`](../design/drawings/321-station-stories/README.md).

**The thinnest pieces,** or the ones resting on least that is the station's own: WFMT and WKCR (their
sites refuse automated readers), The Drop (its site turns AI programs away) and Dave FM (little is
written about it). Each file says what was left out.

## The links, last opened 26 Dec 2026

Each link in the 18 stories was opened once by the tool that reads pages for us, and a redirect
followed once. None was missing (no 404 and no unknown address). These could not be seen to lead where
they say, so open them by hand:

| Link | What happened |
| --- | --- |
| WWOZ, <https://www.wwoz.org> and <https://www.wwoz.org/donate/> | wwoz.org refuses the tool (403 on its about page), so neither was seen |
| WFMT, <https://www.wfmt.com> | Refused (403) |
| WKCR, <https://www.wkcr.org> | Sends on to `cc-seas.columbia.edu/wkcr/`, which refused (403) |
| WMSE giving, <https://wmse.org/give> | Sends on to a form at `wmse.secureallegiance.com`, which refused (403) |
| WYEP giving, <https://www.wyep.org/donate> | Sends on to a form at `wyep.secureallegiance.com`, which refused (403) |
| WXPN giving, <https://xpn.org/donate> | Sends on to `giving.xpn.org`, which showed the tool only "Welcome to LWC Communities!" |
| WFMU giving, <https://pledge.wfmu.org/donate> | The address WFMU's own buttons use, but the tool saw only a "Thanks!" screen and no form |

KXLU's <https://kxlu.com/donate/> is its own page, a shop in which the gift is one item ("Monetary
Donations", on a Loyola Marymount University store).

## How a piece is made

- **One line to choose by**, short enough to sit under a station's name.
- **The longer read:** where the station is, how it got here, who runs and pays for it, people and shows
  worth knowing, what makes it sound like itself, and the way to its own site and giving page.
- Our own words. Nothing copied from the station, no advertising tone.
- Every fact has a source listed at the end of its file, with the day it was read. What could not be
  confirmed is left out and noted under the sources.
- **"Will go stale"** names the facts to look at again: hosts, hours, figures.
