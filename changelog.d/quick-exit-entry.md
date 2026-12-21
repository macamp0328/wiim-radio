# The quick restart is back

- Fixed: since v26 the dashboard was again waiting for station and streamer reads in flight before it left on a restart, so the page could be away for four seconds or more, not two. The script the menu bar item runs was ending the slow way after the code moved into `house/`. It now ends the quick way again, and a test checks that script itself.
