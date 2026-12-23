"""Keeps an eye on each streamer's presets and firmware for the dashboard.

The Minis are switched off most of the day, so they miss a lineup change, and a streamer's
firmware updates itself without telling anyone. This reads a streamer's preset table once each
time it comes on, and says on the status page and in the log when:

  * its presets are behind the lineup in stations.py. The page then offers one button,
    Bring up to date, which backs its presets up, writes the lineup and reads it back. Nothing
    is ever written without that tap: Miles chose "tell me, one tap fixes" (20 Dec 2026).
  * its firmware has changed. Presets are written through a call nobody documents, so its table
    is compared with what this code writes (`wiim.table_problems`). If it still matches, the
    change is noted and that is all. If it does not, nothing is written to that streamer until
    someone has read its table and run `python3 wiim_presets.py accept <name>`.

Looking only reads: two small requests for a streamer that needs a look, and every five
minutes for one that is on and in order.
A silent streamer is switched off, which is the normal state for some of them, never an error.
"""
import threading
import time
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional

from house import wiim
from onair.stations import Station

LOOK_SECONDS = 30       # how often to see who is on; one that has just come on is read at the next look
REREAD_SECONDS = 300    # how often one that is on and in order is read again anyway: its presets can be
                        # changed behind our back, from a terminal or the WiiM app (an hour was too slow, 20 Dec 2026)
PATIENCE = 2.0          # longest a look waits to hear from a streamer; one that is off costs this much


class Refused(Exception):
    """Why presets were not written, in words for the page."""


class Upkeep:
    def __init__(self, streamers: Callable[[], Iterable[wiim.WiiM]], stations: Iterable[Station],
                 config_path: Callable[[], Path], backups: Callable[[], Path],
                 switching: Callable[[], object] = lambda: None,
                 say: Optional[Callable[[str], None]] = None):
        self._streamers, self._stations = streamers, [st for st in stations if st.is_preset]
        self._config, self._backups, self._switching = config_path, backups, switching
        self._say = say or (lambda line: print(f"{time.strftime('%H:%M')}  {line}", flush=True))
        self._lock = threading.Lock()         # guards _reports
        self._reports: Dict[str, dict] = {}   # address -> what the last read of that streamer found
        self._on: Optional[set] = None        # addresses that answered at the last look; None before the first
        self._work = threading.Lock()         # one read or write of a streamer at a time
        self._write = threading.Lock()        # held for the whole of a write, so a second tap is refused
        self._writing = ""                    # the streamer being written to, for that refusal
        self._trouble = ""                    # why the last look failed outright, so it is said once

    @property
    def writing(self) -> bool:
        """True while presets are being written. An update waits for this before restarting."""
        return self._write.locked()

    # ---- looking ------------------------------------------------------------
    def _due(self, last: Optional[dict], came_on: bool, firmware: str, now: float) -> bool:
        if came_on or last is None or "error" in last:
            return True                       # new to us, or its last read failed (often: still starting up)
        if last["behind"] or last["firmware"]["problems"]:
            return True                       # still wrong, so keep it current: it may be put right from a terminal
        return firmware != last["read_as"] or now - last["checked"] > REREAD_SECONDS

    def look(self) -> List[str]:
        """One round: see which streamers are on and read those that need it. Returns lines for
        the log, and only when something has changed since the last read."""
        known = list(self._streamers())
        on = {d.ip: d for d in wiim.probe_known([d.ip for d in known], patience=PATIENCE, attempts=1)}
        first_look, was_on = self._on is None, self._on or set()
        self._on = set(on)
        lines: List[str] = []
        for device in known:
            if device.ip not in on:
                continue
            with self._lock:
                last = self._reports.get(device.ip)
            came_on = device.ip not in was_on
            if self._due(last, came_on, on[device.ip].firmware, time.time()):
                with self._work:
                    lines += self._read(device, came_on and not first_look)
        return lines

    def _read(self, device: wiim.WiiM, came_on: bool = False) -> List[str]:
        """Read one streamer and remember what was found. Called with _work held."""
        with self._lock:
            last = self._reports.get(device.ip) or {}
        try:
            report = wiim.preset_report(device, self._stations)
            verdict = wiim.settle_firmware(self._config(), device.name, report)
        except (wiim.WiiMError, OSError) as e:
            with self._lock:
                self._reports[device.ip] = {**last, "error": str(e)}
            return []
        found = {"checked": time.time(), "read_as": report["firmware"], "behind": report["differences"],
                 "firmware": {"now": wiim.firmware_label(verdict["now"]), "was": wiim.firmware_label(verdict["was"]),
                              "since": verdict["since"], "problems": verdict["problems"]}}
        with self._lock:
            self._reports[device.ip] = found
        lines, behind, was_behind = [], len(found["behind"]), len(last.get("behind") or [])
        was, now = found["firmware"]["was"], found["firmware"]["now"]
        if behind and behind != was_behind:
            lines.append(f"{device.name} {'came on with' if came_on else 'has'} {behind} "
                         f"preset{'' if behind == 1 else 's'} behind the lineup")
        elif was_behind and not behind:
            lines.append(f"{device.name}'s presets are up to date again")
        if verdict["state"] == "changed":
            lines.append(f"{device.name}'s firmware changed from {was} to {now}; "
                         "its preset table still reads the way this code writes it")
        elif verdict["state"] == "held" and not (last.get("firmware") or {}).get("problems"):
            lines.append(f"{device.name}'s firmware changed from {was} to {now} and its preset table no longer "
                         "reads the way this code writes it; presets will not be written to it")
        return lines

    def one_round(self) -> None:
        """One look, with what it found said in the log. A round that fails must not end the
        watch, but it must not fail unseen either: the reason is said once, and again only if
        it changes, so a fault that lasts does not fill the log every half minute."""
        try:
            lines = self.look()
        except Exception as e:
            trouble = f"{type(e).__name__}: {e}"
            if trouble != self._trouble:
                self._say(f"Could not look at the streamers' presets ({trouble}). Still trying.")
            self._trouble = trouble
            return
        if self._trouble:
            self._say("Looking at the streamers' presets works again")
        self._trouble = ""
        for line in lines:
            self._say(line)

    def watch(self, every: float = LOOK_SECONDS, first: float = 5) -> None:
        """Run one_round() for as long as the dashboard is up."""
        time.sleep(first)
        while True:
            self.one_round()
            time.sleep(every)

    # ---- telling ------------------------------------------------------------
    def row(self, ip: str) -> dict:
        """What a streamer's row on the pages gains from its last read. From memory: no request."""
        with self._lock:
            found = self._reports.get(ip)
            if not found or "behind" not in found:
                return {}
            return {"presets": {"behind": len(found["behind"]), "of": len(self._stations),
                                "lines": list(found["behind"]), "checked": found["checked"]},
                    "firmware": {**found["firmware"], "problems": list(found["firmware"]["problems"])}}

    # ---- fixing, when asked -------------------------------------------------
    def bring_up_to_date(self, ip: str) -> dict:
        """Back up one streamer's presets, write the lineup and read it back. Raises Refused,
        having written nothing, when this is not the moment or it is not safe."""
        device = next((d for d in self._streamers() if d.ip == ip), None)
        if device is None:
            raise Refused("No streamer is remembered at that address.")
        if self._switching():                 # a courtesy, not a lock: a Play tapped during the write goes
            # ahead. Presets are only stored, and a write to a Mini playing in the group disturbed
            # nothing by status on 20 Dec 2026.
            raise Refused("The house is switching station. Try again in a moment.")
        if not self._write.acquire(blocking=False):
            raise Refused(f"Presets are already being written to {self._writing or 'a streamer'}.")
        try:
            self._writing = device.name
            with self._work:
                if not wiim.probe_known([ip], patience=PATIENCE, attempts=1):
                    raise Refused(f"{device.name} is off, or not answering.")
                self._read(device)                      # what is true now, not when the page was drawn
                with self._lock:
                    found = dict(self._reports.get(ip) or {})
                if "error" in found:
                    raise Refused(f"{device.name} could not be read: {found['error']}")
                if found["firmware"]["problems"]:
                    raise Refused(f"{device.name}'s firmware changed and its preset table no longer reads the way "
                                  "this is written. Nothing was written. It needs a look from the Mac first.")
                if not found["behind"]:
                    return {"ok": True, "written": 0, "backup": "", **self.row(ip)}
                try:
                    saved = wiim.apply_presets(device, self._stations, self._backups(), self._config())
                except wiim.WiiMError as e:
                    self._read(device)
                    raise Refused(str(e)) from e
                self._read(device)
                self._say(f"{device.name}'s presets brought up to date ({len(found['behind'])} differed). "
                          f"Its old ones are saved in {saved.name}")
                return {"ok": True, "written": len(found["behind"]), "backup": saved.name, **self.row(ip)}
        finally:
            self._writing = ""
            self._write.release()
