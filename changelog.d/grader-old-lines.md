# The accuracy scores no longer trust an old title

- Fixed: the daily "now playing" check holds each card against one connection to the station, which can be handed an old title and keep it for hours. A title now keeps its age over a reconnection, and on a station known to do this (WKCR) one that was already up when the check connected is not counted (#536).
- New: the score sheet says when a station got no score for that reason, and how many minutes were left out.
- Changed: WKCR's scores from 30 Dec 2026 do not compare exactly with the earlier ones.
