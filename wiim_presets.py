#!/usr/bin/env python3
"""Manage radio presets on WiiM streamers.

    python3 wiim_presets.py find                 list streamers on the network
    python3 wiim_presets.py show   <device>      list a streamer's presets
    python3 wiim_presets.py backup <device>      save its preset table to backups/
    python3 wiim_presets.py apply  <device>      back up, then write the lineup in stations.py
    python3 wiim_presets.py restore <device> <backup-file>

<device> is a name ("BeatBaton"), an IP address, or "all". The lineup lives in stations.py.
"""
import sys
import time
from pathlib import Path
from typing import List

import wiim
from stations import STATIONS

HERE = Path(__file__).resolve().parent
DATA = wiim.data_dir(HERE)           # the main checkout, even when run from a git worktree
CONFIG = DATA / "config.json"
BACKUPS = DATA / "backups"


def find(scan: str = "if-missing") -> List[wiim.WiiM]:
    return [d for d in wiim.load_devices(CONFIG, scan) if not d.offline]


def select(devices: List[wiim.WiiM], wanted: str) -> List[wiim.WiiM]:
    if wanted == "all":
        return devices
    chosen = [d for d in devices if wanted.lower() in (d.name.lower(), d.ip)]
    if not chosen:
        sys.exit(f'No streamer called "{wanted}". Found: ' + (", ".join(d.name for d in devices) or "none"))
    return chosen


def backup(device: wiim.WiiM) -> Path:
    BACKUPS.mkdir(exist_ok=True)
    path = BACKUPS / f"{device.name.replace(' ', '-')}-{time.strftime('%Y%m%d-%H%M%S')}.xml"
    path.write_text(device.get_keylist())
    return path


def show(device: wiim.WiiM) -> None:
    presets = device.presets()
    print(f"{device.name} ({device.ip}): {len(presets)} presets")
    for p in presets:
        print(f"  {p['number']:>2}  {p['name']:<28} {p.get('url', '')}")


def apply(device: wiim.WiiM) -> None:
    saved = backup(device)
    device.write_presets(STATIONS)
    time.sleep(1)
    written = {p["number"]: p.get("url") for p in device.presets()}
    missing = [s.name for s in STATIONS if written.get(s.slot) != s.url]
    if missing:
        sys.exit(f"{device.name}: these did not save: {', '.join(missing)}. Backup is at {saved}")
    print(f"{device.name}: {len(STATIONS)} presets written. Previous presets backed up to {saved.name}")


def main(argv: List[str]) -> None:
    if len(argv) < 2 or argv[1] not in ("find", "show", "backup", "apply", "restore"):
        sys.exit(__doc__)
    devices = find("always" if argv[1] == "find" else "if-missing")
    if argv[1] == "find":
        for d in devices:
            print(f"{d.name:<16} {d.ip:<16} {d.model}")
        return
    if len(argv) < 3:
        sys.exit(__doc__)
    for device in select(devices, argv[2]):
        if argv[1] == "show":
            show(device)
        elif argv[1] == "backup":
            print(f"{device.name}: saved {backup(device)}")
        elif argv[1] == "apply":
            apply(device)
        elif argv[1] == "restore":
            if len(argv) < 4:
                sys.exit("restore needs a backup file")
            device.set_keylist(Path(argv[3]).read_text())
            print(f"{device.name}: restored from {argv[3]}")


if __name__ == "__main__":
    try:
        main(sys.argv)
    except wiim.WiiMError as e:
        sys.exit(str(e))
