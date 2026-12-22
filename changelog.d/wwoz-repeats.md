# WWOZ keeps up with its songs

- Fixed: WWOZ no longer shows the same song for half an hour (#48). Its website was handing out a
  stored answer for 30 minutes at a time. The dashboard now gets the current one, still asking
  WWOZ for a new answer at most once a minute.
- Changed: WWOZ's last 10 songs now fill in properly. In a 90 minute test the old way caught 4
  songs and the new way 25.
