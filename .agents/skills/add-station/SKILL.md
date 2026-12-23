---
name: add-station
description: Add or swap a radio station in the lineup with measured bitrate, now-playing feed, programme schedule, traits, and tests.
---

# Add or Swap a Station

`docs/station-research.md` may already have the station's stream, song data and background: start there, and measure again.

Follow these steps in order:

1. **Stream URL and measured bitrate:** Find the station's highest-quality direct HTTPS stream URL. Confirm it plays and measure its real bitrate and codec from the audio itself (frame headers or `afinfo` on a short scratch capture), never from the `icy-br` header. At equal bitrate, prefer AAC over MP3.
2. **Now-playing source:** Try in order: the station's own API, NPR Cadence (check `data-stream-channel-id` in site HTML), ICY stream metadata, or a playlist page. If a new source type is needed, add pure `parse_x` and thin `fetch_x` to `onair/nowplaying.py`, register it in `FEEDS`, and add unit tests in `tests/test_parsers.py`.
3. **Programme schedule:** Try in order: the same platform as the now-playing feed (NPR Cadence and Composer have per-day schedules), the station's own API, or a schedule page. Reuse a reader in `onair/schedule.py` (`one_programme` for continuous music stations with no show schedule), or add `parse_x`, `fetch_x`, and tests in `tests/test_schedule.py`, plus a row in `README.md`.
4. **Lineup and traits:** Update `onair/stations.py`. Slots 1 to 12 are WiiM presets (cycled by the Pro's front Preset button); slots 13+ are extra dashboard-only stations played by direct stream URL. If no slot was specified, ask whether to add as an extra station or replace one of the 12 presets. Use a square PNG/JPEG logo (>= 150px) from the station's site when available. State only differing traits (see `onair/traits.py` and `python3 -m onair.traits`): `timing`, `guide`, `feed_zone`, `scraped`, etc. Leave unmeasured observed traits (`delay`, `opens_with_advert`) unstated, and record measured ones as `Seen(..., on="YYYY-MM-DD", how=...)`.
5. **Choose its colour and place:** A station states its whole look as traits (the `_look(...)` helper in `onair/stations.py` writes all nine): `hue` (an OKLCH angle, 0 to 360, at least 15 degrees from every other station's and 20 from its neighbours on the tray, so look at `python3 -m onair.traits`), `lightness` (about 0.6 to 0.85, lower for hues that glow poorly), `pulse` (`breathe` for indie and roots, `beat` for livelier, `swing` for jazz, `swell` for classical, `shimmer` for eclectic, `steady` for news) with its `pulse_period` in seconds (`steady` has none), the city's real `latitude` and `longitude` (never a picture coordinate or a nudge: the page spreads close cities itself), the city's `time_zone` (always stated, even where no `feed_zone` is), and the station's FM `frequency` in MHz (look it up, never read it from the name; a web-only channel gives its parent station's, with a comment that says so). Say too whether it is on the air itself (`own_signal`: `NO` only for a web-only channel). `tests/test_traits.py` fails until the look is complete.
6. **Verify:** Run `python3 dev.py check` and `python3 dashboard.py --check`. On `python3 dashboard.py --trial`, `/api/now` must show the new station with a `look`.
7. **Hardware presets:** If a preset slot (1 to 12) changed, show the diff and ask Miles before running `python3 wiim_presets.py apply all`. Extra stations (slots 13+) need no `apply`.
