---
description: Add or swap a station in the lineup (argument: station name, optionally the slot)
argument-hint: <station> [slot]
---
Add or swap this station: $ARGUMENTS

1. Find the station's best direct stream URL (highest bitrate, HTTPS). Confirm it plays and note
   its real bitrate and codec. Measure them from the audio itself (the MP3 or AAC frame headers,
   or `afinfo` on a few seconds saved to a scratch file), not from the `icy-br` header: WYEP and
   WUNC both label a 128k stream as 56. At the same bitrate prefer AAC to MP3.
2. Find a now-playing source, trying in this order: the station's own API, NPR Cadence (look for
   `data-stream-channel-id` in the station site's HTML), stream ICY metadata, a playlist page.
3. If it needs a new source type, add `parse_x` and `fetch_x` to `nowplaying.py` with tests.
4. Find its programme schedule for the guide, trying in this order: the same service as its
   now-playing feed (NPR Cadence and Composer both have a per-day schedule), the station's own
   API, a schedule page. If an existing reader in `schedule.GUIDES` fits, name it in the
   station's `guide` trait (`one_programme` for continuous music stations with no show schedule);
   otherwise add `parse_x` and `fetch_x` to `schedule.py` with tests in `tests/test_schedule.py`
   and a row in the README's "Where the programme guide comes from".
5. Update `stations.py`. Slots 1 to 12 are WiiM presets (cycled by the Pro's front Preset button);
   slots 13+ are extra dashboard-only stations played by direct stream URL. If no slot was given,
   ask whether to add it as an extra station (next slot after 12) or replace one of the 12 presets.
   The logo is a square PNG or JPEG of at least 150px, from the station's own site if it has one.
   State the traits where the station differs (see `traits.py`; `python3 traits.py` prints the
   grid): how its feed gives timing, its `guide`, a `feed_zone` (the station's own time zone) if
   its feed or its schedule gives times with no offset, `scraped` if its feed is read from a
   web page. Leave observed traits (the delay, an advert on connecting) unstated
   unless you measured them, and give each one you state as a `Seen` with today's date.
6. Run `/check`. It reads the new station's feed and its schedule live.
7. If a preset slot (1 to 12) changed, show the change and ask before running
   `python3 wiim_presets.py apply all`, since that overwrites presets on real devices. Extra
   stations (slot 13+) need no `apply`.
