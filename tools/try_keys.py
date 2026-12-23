"""Press the page's keys on the real streamers, muted, and see that each starts the right station.

    python3 -m tools.try_keys              every key, about 5 seconds each
    python3 -m tools.try_keys 8 14 17      these keys

For after a lineup change. Each key is pressed as the page presses it (`/api/play/<slot>`, with the station's
name) on the dashboard that is running, so this tries the streamer's own presets too, which
`python3 -m tools.try_station <url> --wiim` does not. A key is right when the leader's position moves and
the address it plays is the station's own.

It refuses when a streamer is playing, paused or cannot be muted. It mutes everything before the first key,
checks that after each one, and puts volume, mute and groups back however it ends (tools/muted.py). What was
loaded on the leader before is not put back: it stays on the last station pressed, stopped. No preset is
written. Do not use the page meanwhile: what somebody starts there would be muted, and stopped at the end.

Standard library only.
"""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, wait
from typing import Callable, List, Optional, Sequence, Tuple

from house import service, wiim
from onair.stations import BY_SLOT
from tools import muted

ANSWER = 60.0              # longest one press may take to be answered; the dashboard itself gives up far sooner
STARTS = 9.0               # seconds a station has to be heard moving, from the dashboard's answer
LOOK = 0.4


def post(path: str, body: dict) -> dict:
    """One request to the running dashboard. Raises muted.Refused with its reason when it says no."""
    asked = urllib.request.Request(service.SITE + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(asked, timeout=ANSWER) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            with e:
                why = json.load(e).get("error")
        except (OSError, ValueError, AttributeError):
            why = None
        raise muted.Refused(no_address(why or f"the dashboard answered {e.code}")) from None


def no_address(text: str) -> str:
    return re.sub(r"\d+\.\d+\.\d+\.\d+", "(address)", str(text))


class Keys:
    """The keys of the running dashboard, and the press that may still be under way."""

    def __init__(self, leader, post=post, clock=time.monotonic):
        self.leader, self.post, self.clock = leader, post, clock
        self.pool = ThreadPoolExecutor(1)       # one at a time: what is put in last ends last

    def stop(self) -> None:
        """Stop through the dashboard, which also calls off a press that is under way. The streamers are unmuted
        after this, so it fails (and leaves them muted) while a press could still start something. The leader
        itself is told to stop either way."""
        unsure = ""
        try:
            self.post("/api/stop", {})
        except (OSError, ValueError, muted.Refused) as e:
            if not isinstance(getattr(e, "reason", e), ConnectionRefusedError):     # refused: it is not running, nor is a press
                unsure = "the dashboard did not stop"
        if not unsure and not wait([self.pool.submit(int)], ANSWER).done:
            unsure = "a press is still under way"
        self.leader.stop()
        if unsure:
            raise wiim.WiiMError(unsure)

    def press(self, slot: int, quiet: muted.Quiet) -> Tuple[bool, str]:
        """Press one key. Was it right, and what was seen."""
        station, began = BY_SLOT[slot], self.clock()
        pressed = self.pool.submit(self.post, f"/api/play/{slot}", {"name": station.name})
        # The dashboard answers only once the station plays, and by then a streamer it pulled in could be heard.
        while not wait([pressed], LOOK).done:
            try:
                quiet.take_in()
            except wiim.WiiMError:
                pass                            # busy regrouping; `check` below looks again and does not forgive
        try:
            answer = pressed.result()
        except muted.Refused as e:
            quiet.check()
            return False, f"NOT PRESSED: {e}"
        quiet.check()
        warnings = "".join(f" ({no_address(w)})" for w in answer.get("warnings") or [])
        first, state, uri, answered = None, "nothing", "", self.clock()
        while self.clock() - answered < STARTS:
            quiet.take_in()
            state, position = muted.position(self.leader)
            uri = self.leader.current_uri()
            if state == "play" and position > 0 and uri == station.url:     # not what is left of the station before
                if first is None or position < first:
                    first = position
                elif position - first >= muted.MOVED:
                    return True, f"plays, the right address, {self.clock() - began:.1f} s{warnings}"
            time.sleep(LOOK)
        if state == "play" and uri != station.url:
            return False, f"ANOTHER ADDRESS: {no_address(uri) or 'none'}{warnings}"
        return False, f"NOT PLAYING (the leader says {state}){warnings}"


def as_it_is(devices) -> dict:
    """State, volume, mute and group of each, to compare before with after."""
    found = {}
    for d in devices:
        status = d.status()
        found[d.ip] = ("in use" if status["state"] in muted.BUSY else "stopped", str(status["volume"]),
                       bool(status["muted"]), d.leader_ip())
    return found


def try_keys(slots: Sequence[int], leader, devices, say: Callable[[str], None] = print, post=post,
             clock=time.monotonic, find=muted.find) -> bool:
    """Press each key in turn. True when every one was right and the streamers are as they were."""
    before, keys, good = as_it_is(devices), Keys(leader, post, clock), True
    quiet = muted.Quiet(leader, devices, say, find, keys.stop)
    try:
        with quiet:
            for slot in slots:
                right, seen = keys.press(slot, quiet)
                good = good and right
                say(f"{slot:>3} {BY_SLOT[slot].name:<22} {seen}")
    finally:
        keys.pool.shutdown(wait=False)
        same = not quiet.before or as_before(before, devices, quiet.say)     # none noted: it refused, and touched nothing
    return good and same


def as_before(before: dict, devices, say: Callable[[str], None]) -> bool:
    """Is every streamer as it was? Says so, also after a run that was cut short."""
    same = True
    for d in devices:
        try:
            if as_it_is([d])[d.ip] == before[d.ip]:
                continue
            say(f"NOT AS BEFORE: {muted.called(d)}. Check its volume, mute and group.")
        except wiim.WiiMError:
            say(f"NOT KNOWN: {muted.called(d)} does not answer. Check its volume, mute and group.")
        same = False
    if same:
        say("Put back: every streamer is stopped, with its volume, mute and group as before.")
    return same


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.try_keys",
                                     description="Press the page's keys on the real streamers, muted.")
    parser.add_argument("slots", nargs="*", type=int, metavar="slot", help="the keys to press; none: all of them")
    args = parser.parse_args(argv)
    unknown = [str(slot) for slot in args.slots if slot not in BY_SLOT]
    if unknown:
        parser.error(f"no station has slot {', '.join(unknown)}")
    if not service.ours(service.running()):
        print("Not tried: the dashboard is not running from the main folder (python3 service.py status).")
        return 1
    try:
        return 0 if try_keys(args.slots or sorted(BY_SLOT), *muted.find_streamers()) else 1
    except muted.Refused as e:
        print(f"Stopped: {e}")
    except wiim.WiiMError:
        print("Stopped: a streamer stopped answering part way")
    except (OSError, ValueError) as e:
        print(f"Stopped: the dashboard did not answer ({type(e).__name__})")
    return 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
