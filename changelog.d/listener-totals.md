# How many listen, and for how long

- New: the public site keeps totals of how much it is listened to (#270): plays begun and how many listen at once, for each station and quarter of an hour, and how many plays last 3 minutes, 30 minutes and 2 hours. Totals only, kept for a year. Nobody is named, and nothing new shows on the page.
- New: `python3 -m hosted.totals` prints them for the last days against the launch goal. It needs your AWS sign-in and only reads.
- Changed: at most 20 listeners are counted from one address at once, so that nobody can make a crowd up. The address itself is never kept.
