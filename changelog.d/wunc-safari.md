# WUNC plays in Safari

- Fixed: WUNC was silent in Safari on the public site, iPhones included. Its host sent Safari on to a plain `http` address, which the page may not play. The page now asks for the same stream at an address that stays on `https`. The sound is unchanged, and so is what the WiiM presets hold (part of #252).
- Changed: `python3 -m hosted.check_site --streams` now asks every station as Safari on iPhone as well as Chrome on Android, at the addresses the page really plays.
- Changed: an `/orchestrate` run may have three workers at a time, up from two.
