# A command that tries the keys on muted speakers

- New: `python3 -m tools.try_keys [slot ...]` presses the page's keys on the real speakers without a sound and says of each whether the right station plays. It refuses when something is playing or paused, and puts volume, mute and groups back however it ends. For after a lineup change (#323).
