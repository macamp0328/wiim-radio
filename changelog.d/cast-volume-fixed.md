# Casting: no volume control where it does nothing

- Fixed: on a TV that plays through a stereo, "TV volume" did nothing. After one try it now makes way for a line that says to use the TV's own remote (#395).
- New: the TV's diary (`python3 -m tools.cast_trail`) also notes how many phones it has and what it was asked for, never who, so that a lost cast can be looked into (#334).
