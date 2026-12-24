# A running score for "now playing"

- New: GitHub listens to each station whose stream names its songs for 40 minutes a day, at an hour that moves from day to day, and keeps a score for every station in one issue labelled `accuracy`. It adds a comment when a station falls a full grade (#273).
- New: `python3 -m tools.sound_check` holds the cards of the other stations against the sound itself, on the Mac, using the 30-second previews in Apple's catalogue. The sound is never written down or sent anywhere.
- New: `python3 -m tools.grade_now_playing report` says where a late card loses its time: the station's feed, our looks at it, or the listener's own distance behind live.
