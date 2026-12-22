# The hosted site has a password

- New: the hosted site (not live yet) asks for one shared password before it shows anything, and remembers each browser for 30 days (#93). Too many wrong tries from one place have to wait a quarter of an hour.
- New: while it is locked the page shows the deck asleep: the station keys are already in their places, and once the password is right they wake where they are. Typing in the field already stirs them a little, right or wrong.
- New: `python3 -m hosted.auth password` makes the setting for a new password without ever showing or storing it. Changing the password logs everyone out.
- Nothing changes on the Mac dashboard.
