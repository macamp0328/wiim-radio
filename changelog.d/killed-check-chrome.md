# A killed design check closes its browser

- Fixed: a design check that was stopped partway (a timeout, a stopped session, even `kill -9`) left its hidden Chrome running at full speed. It now closes, with its temporary folder, however the check ends, and another check that is running is left alone. The other scripts that start a hidden Chrome do the same (#380).
