---
description: Add or swap a station in the lineup (argument: station name, optionally the slot)
argument-hint: <station> [slot]
---
Add or swap this station: $ARGUMENTS

1. Find the station's best direct stream URL (highest bitrate, HTTPS). Confirm it plays and note
   the bitrate and codec the stream itself reports (`icy-br`, `Content-Type`).
2. Find a now-playing source, trying in this order: the station's own API, NPR Cadence (look for
   `data-stream-channel-id` in the station site's HTML), stream ICY metadata, a playlist page.
3. If it needs a new source type, add `parse_x` and `fetch_x` to `nowplaying.py` with tests.
4. Update `stations.py`. There are 12 slots; if no slot was given, ask which station to replace.
5. Run `/check`.
6. Show the change and ask before running `python3 wiim_presets.py apply all`, since that
   overwrites presets on real devices.
