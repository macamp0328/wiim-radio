# Casting to a TV without the small dropouts

- Fixed: the sound on a TV no longer skips for an instant every minute or three (#334). On Miles's SHIELD a
  station's stream stops arriving again and again (8 times in 10 minutes of KEXP), and the page changed over to a
  second one that was a little ahead or behind. Now the TV's page reads the stream itself, and when it stops it
  opens another and goes on from the very next byte. The sound is exactly what the station sends.
- Changed: a cast station starts with about 4 seconds in hand. KXLU, which sends little ahead, starts about 2
  seconds later for it.
- WFMU and KALX do not let a page read their streams. They keep the old way, so a small skip can still be heard there.
- New: `python3 -m tools.cast_trail <address>` reads what the streams of a running cast did lately.
