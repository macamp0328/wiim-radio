#!/usr/bin/env python3
"""Manage radio presets on WiiM streamers.

    python3 wiim_presets.py find                 look for streamers on the network
    python3 wiim_presets.py show   <device>      list a streamer's presets
    python3 wiim_presets.py check  <device>      say whether its presets match stations.py
    python3 wiim_presets.py backup <device>      save its preset table to backups/
    python3 wiim_presets.py apply  <device>      back up, then write the lineup in stations.py
    python3 wiim_presets.py restore <device> <backup-file>
    python3 wiim_presets.py accept <device>      its firmware changed and you have read its table: trust it again

<device> is a name ("BeatBaton"), an IP address, or "all". The lineup lives in stations.py.

Streamers are often switched off. One that does not answer is reported and skipped, never
waited for, so after `apply all` run `check all` once the others are on to see who is behind.
The dashboard's status page says so too, and can bring one up to date with a tap.

Each streamer's firmware is remembered in config.json. Presets are written through a call
nobody documents, so when a firmware changes, `check` compares the streamer's preset table with
what this code writes. If it still matches, the new firmware is remembered and that is all. If
it does not, `apply` writes nothing to that streamer until its table has been read by hand
(`show`, `backup`) and `accept` has been run.
"""
import sys
from pathlib import Path
from typing import Callable, List, Tuple

from house import wiim
from onair.stations import PRESETS

HERE = Path(__file__).resolve().parent.parent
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
    return wiim.backup_presets(device, BACKUPS)


def firmware_lines(device: wiim.WiiM, verdict: dict) -> List[str]:
    """What to say about a streamer's firmware after a look, if anything."""
    was, now = wiim.firmware_label(verdict["was"]), wiim.firmware_label(verdict["now"])
    if verdict["state"] == "changed":
        return [f"{device.name}: firmware changed from {was} to {now}. Its preset table still reads the way "
                f"this code writes it, so presets are safe to write."]
    if verdict["state"] == "held":
        return [f"{device.name}: FIRMWARE CHANGED from {was} to {now}, and its preset table no longer reads "
                f"the way this code writes it:"] + [f"  {line}" for line in verdict["problems"]] + [
                f"  Nothing will be written to it. Read its table (`show`, `backup`), compare it with _key_xml "
                f"in wiim.py, then run `python3 wiim_presets.py accept {device.name}`."]
    return []


def show(device: wiim.WiiM) -> None:
    presets = device.presets()
    print(f"{device.name} ({device.ip}): {len(presets)} presets")
    for p in presets:
        print(f"  {p['number']:>2}  {(p.get('name') or ''):<28} {p.get('url', '')}")


def check(device: wiim.WiiM) -> None:
    report = wiim.preset_report(device, PRESETS)
    for line in firmware_lines(device, wiim.settle_firmware(CONFIG, device.name, report)):
        print(line)
    differences = report["differences"]
    if not differences:
        print(f"{device.name}: up to date")
        return
    print(f"{device.name}: {len(differences)} of {len(PRESETS)} presets differ from the lineup")
    for line in differences:
        print(f"  {line}")


def apply(device: wiim.WiiM) -> None:
    saved = wiim.apply_presets(device, PRESETS, BACKUPS, CONFIG)
    print(f"{device.name}: {len(PRESETS)} presets written. Previous presets backed up to {saved.name}")


def accept(device: wiim.WiiM) -> None:
    version = str(device.info().get("firmware") or "")
    if not version:
        raise wiim.WiiMError(f"{device.name} did not say which firmware it has")
    verdict = wiim.accept_firmware(CONFIG, device.name, version)
    if verdict["state"] == "same":
        print(f"{device.name}: firmware {wiim.firmware_label(version)} was already the one remembered")
    else:
        print(f"{device.name}: firmware {wiim.firmware_label(version)} remembered. Presets will be written to it again.")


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
        except wiim.FirmwareChanged as e:
            print(f"{e} Read its table (`show`, `backup`), compare it with _key_xml in wiim.py, "
                  f"then run `python3 wiim_presets.py accept {device.name}`.")
            failed.append(device.name)
        except wiim.WiiMError as e:   # for one, it may have been switched off part-way through
            print(f"{device.name}: FAILED. {e}")
            failed.append(device.name)
    return skipped, failed


def main(argv: List[str]) -> int:
    if len(argv) < 2 or argv[1] not in ("find", "show", "check", "backup", "apply", "restore", "accept"):
        sys.exit(__doc__)
    command = argv[1]
    if command == "find":
        for d in remembered("always"):
            firmware = "" if d.offline else wiim.firmware_label(d.firmware)
            print(f"{d.name:<16} {d.ip:<16} {OFF if d.offline else d.model}{'  firmware ' + firmware if firmware else ''}")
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

    actions = {"show": show, "check": check, "apply": apply, "restore": restore, "accept": accept,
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
