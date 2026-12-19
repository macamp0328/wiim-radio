#!/usr/bin/env python3
"""Manage radio presets on WiiM streamers.

    python3 wiim_presets.py find                 look for streamers on the network
    python3 wiim_presets.py show   <device>      list a streamer's presets
    python3 wiim_presets.py check  <device>      say whether its presets match stations.py
    python3 wiim_presets.py backup <device>      save its preset table to backups/
    python3 wiim_presets.py apply  <device>      back up, then write the lineup in stations.py
    python3 wiim_presets.py restore <device> <backup-file>

<device> is a name ("BeatBaton"), an IP address, or "all". The lineup lives in stations.py.

Streamers are often switched off. One that does not answer is reported and skipped, never
waited for, so after `apply all` run `check all` once the others are on to see who is behind.
"""
import sys
import time
from pathlib import Path
from typing import Callable, List, Tuple

import wiim
from stations import STATIONS

HERE = Path(__file__).resolve().parent
DATA = wiim.data_dir(HERE)           # the main checkout, even when run from a git worktree
CONFIG = DATA / "config.json"
BACKUPS = DATA / "backups"


OFF = "off or unreachable"


def remembered(scan: str = "never") -> List[wiim.WiiM]:
    """Every streamer in config.json, with .offline set on those not answering right now."""
    return wiim.load_devices(CONFIG, scan)


def select(devices: List[wiim.WiiM], wanted: str) -> List[wiim.WiiM]:
    if wanted == "all":
        return devices
    return [d for d in devices if wanted.lower() in (d.name.lower(), d.ip)]


def choose(wanted: str) -> List[wiim.WiiM]:
    """The streamers a command is for, including any that are switched off.

    A silent streamer is normal, not a reason to scan the network: "all" just reports it as
    skipped. The network is swept only when nothing is remembered yet, or when one streamer was
    asked for by name and is silent or unknown, in case it came back at a new address."""
    devices = remembered("never")
    chosen = select(devices, wanted)
    if not devices or (wanted != "all" and all(d.offline for d in chosen)):
        devices = remembered("always")
        chosen = select(devices, wanted)
    if not chosen:
        sys.exit(f'No streamer called "{wanted}". Known: ' + (", ".join(d.name for d in devices) or "none"))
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
        print(f"  {p['number']:>2}  {(p.get('name') or ''):<28} {p.get('url', '')}")


def check(device: wiim.WiiM) -> None:
    differences = wiim.preset_differences(device.get_keylist(), STATIONS)
    if not differences:
        print(f"{device.name}: up to date")
        return
    print(f"{device.name}: {len(differences)} of {len(STATIONS)} presets differ from the lineup")
    for line in differences:
        print(f"  {line}")


def apply(device: wiim.WiiM) -> None:
    saved = backup(device)
    device.write_presets(STATIONS)
    time.sleep(1)
    written = {p["number"]: p.get("url") for p in device.presets()}
    missing = [s.name for s in STATIONS if written.get(s.slot) != s.url]
    if missing:
        raise wiim.WiiMError(f"these did not save: {', '.join(missing)}. Backup is at {saved}")
    print(f"{device.name}: {len(STATIONS)} presets written. Previous presets backed up to {saved.name}")


def run(action: Callable[[wiim.WiiM], None], devices: List[wiim.WiiM]) -> Tuple[List[str], List[str]]:
    """Do `action` to each streamer that is on. Returns the names skipped because they were off
    and the names where it failed; neither stops the rest from being done."""
    skipped, failed = [], []
    for device in devices:
        if device.offline:
            print(f"{device.name}: {OFF}, skipped")
            skipped.append(device.name)
            continue
        try:
            action(device)
        except wiim.WiiMError as e:   # for one, it may have been switched off part-way through
            print(f"{device.name}: FAILED. {e}")
            failed.append(device.name)
    return skipped, failed


def main(argv: List[str]) -> int:
    if len(argv) < 2 or argv[1] not in ("find", "show", "check", "backup", "apply", "restore"):
        sys.exit(__doc__)
    command = argv[1]
    if command == "find":
        for d in remembered("always"):
            print(f"{d.name:<16} {d.ip:<16} {OFF if d.offline else d.model}")
        return 0
    if len(argv) < 3:
        sys.exit(__doc__)
    if command == "restore":
        if len(argv) < 4:
            sys.exit("restore needs a backup file")
        if not Path(argv[3]).is_file():
            sys.exit(f"No such backup file: {argv[3]}")

    def restore(device: wiim.WiiM) -> None:
        device.set_keylist(Path(argv[3]).read_text())
        print(f"{device.name}: restored from {argv[3]}")

    actions = {"show": show, "check": check, "apply": apply, "restore": restore,
               "backup": lambda device: print(f"{device.name}: saved {backup(device)}")}
    devices = choose(argv[2])
    skipped, failed = run(actions[command], devices)
    if skipped and command in ("apply", "restore"):
        print(f"Not updated because switched off: {', '.join(skipped)}. "
              f"When they are on, `python3 wiim_presets.py check all` shows who is behind.")
    return 1 if failed or len(skipped) == len(devices) else 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv))
    except wiim.WiiMError as e:
        sys.exit(str(e))
