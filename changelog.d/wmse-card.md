# WMSE's card keeps up with its stream

- Fixed: while Spinitron was turning the public site away, WMSE's card went "stale" (and after five minutes
  "Feed unavailable") whenever the DJ talked, though WMSE's own stream was fine. The card now keeps the song
  for its own time and then shows the programme (#273).
- Changed: the public site reads WMSE's stream twice a minute instead of once, so a new song reaches the card
  sooner. Spinitron is asked no more often than before.
