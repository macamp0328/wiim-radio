"""Playing something on the real streamers without anybody hearing it, and putting them back afterwards.
Shared by tools/try_station.py (an address) and tools/try_keys.py (the page's keys).

    leader, devices = find_streamers()
    with Quiet(leader, devices) as quiet:       # refuses when one is in use, and mutes them all
        leader.play_url(...)
        quiet.check()                           # after each play: the mute held, on those that joined too

However it ends, `Quiet` stops the leader, lets go of what joined meanwhile, and puts volume and mute back. Then
it looks at every one again: `quiet.put_back` is True only when all are as they were. What is not, it says.
It writes no presets and no config. Addresses of streamers are never said.
"""
import signal
import time
from pathlib import Path
from typing import Callable, List, Tuple

from house import wiim
from onair import config

ROOT = Path(__file__).resolve().parent.parent
BUSY = ("play", "load", "loading", "pause")
STOPPERS = (signal.SIGINT, signal.SIGTERM, signal.SIGHUP)     # Ctrl-C, a kill, a closed terminal
MOVED = 1500               # milliseconds the position must move before a station counts as playing


class Refused(Exception):
    """The streamers were left alone, or given back early, for the reason given."""


def called(device) -> str:
    """Its name, never its address."""
    return device.name if device.name != device.ip else "a streamer with no name"


def find_streamers() -> Tuple[object, List[object]]:
    """The leader and every remembered streamer that answers. Reads the config; writes nothing."""
    path = config.data_dir(ROOT) / "config.json"
    remembered = [d.ip for d in wiim.remembered(path)]
    live = wiim.probe_known(remembered)
    wanted = (config.read_config(path).get("leader") or "").lower()
    leader = (next((d for d in live if wanted in (d.name.lower(), d.ip)), None) if wanted
              else next((d for d in live if "pro" in d.model.lower()), None))
    if not leader:
        raise Refused("the leader is not answering (or none is remembered)")
    return leader, live


def find(ip: str):
    """The streamer at an address, with its name and model where it will say them."""
    found = wiim.probe_known([ip])
    return found[0] if found else wiim.WiiM(ip)


def position(leader) -> Tuple[str, int]:
    """What it says it is doing, and how many milliseconds into it."""
    raw = leader._api_json("getPlayerStatus")
    return str(raw.get("status")), int(raw.get("curpos") or 0)


def in_use(leader, devices) -> str:
    """Why the streamers must be left alone, or ""."""
    known = {d.ip for d in devices}
    for d in devices:
        if d.status()["state"] in BUSY:
            return f"{called(d)} is playing or paused"
        following = d.leader_ip()
        if following and (d.ip == leader.ip or following != leader.ip):
            return f"{called(d)} is in another group"
    if any(ip not in known for ip in leader.follower_ips()):
        return "the leader has a follower that is not answering here, so it could not be muted"
    return ""


def hush(devices) -> bool:
    """Mute every one, and turn the volume of all but a Pro down to nothing. True when it held."""
    for d in devices:
        d.set_mute(True)
        if "pro" not in d.model.lower():          # a Pro's volume is fixed at 100 and is left alone
            d.api("setPlayerCmd:vol:0")
    time.sleep(0.3)
    held = True
    for d in devices:
        state = d.status()
        held = held and bool(state["muted"]) and ("pro" in d.model.lower() or str(state["volume"]) == "0")
    return held


class Quiet:
    """Every streamer muted for as long as the `with` lasts. `stop` is how the leader is stopped at the end,
    where that takes more than telling it; a WiiMError from it leaves everything muted."""

    def __init__(self, leader, devices, say: Callable[[str], None] = print, find=find, stop=None):
        self.leader, self.devices, self._say, self._find = leader, list(devices), say, find
        self._stop = stop or leader.stop
        self.put_back = False                   # True once every one was seen to be as before
        self.before: dict = {}                  # by address, once they are not in use
        self.followed: set = set()
        self.joined: List[str] = []             # let go of at the end, whether or not it answered here
        self.hushed: set = set()                # those of them that did, and are muted

    def say(self, line: str) -> None:
        try:
            self._say(line)
        except OSError:
            pass                        # the terminal is gone, and the putting back goes on

    def __enter__(self) -> "Quiet":
        busy = in_use(self.leader, self.devices)
        if busy:
            raise Refused(busy)
        self.before = {d.ip: dict(d.status(), group=d.leader_ip()) for d in self.devices}
        self.followed = set(self.leader.follower_ips())

        def interrupted(*_):
            raise KeyboardInterrupt

        # Ctrl-C already raises; a kill and a closed terminal would end without putting anything back.
        self._handlers = {number: signal.signal(number, interrupted) for number in STOPPERS if number != signal.SIGINT}
        self._handlers[signal.SIGINT] = signal.getsignal(signal.SIGINT)
        try:
            if not hush(self.devices):
                raise Refused("the mute did not hold, so nothing was played")
        except BaseException:
            self.__exit__()
            raise
        return self

    def __exit__(self, *_) -> None:
        for number in STOPPERS:
            signal.signal(number, signal.SIG_IGN)       # a second one waits until everything is back
        try:
            self._give_back()
        finally:
            for number, handler in self._handlers.items():
                signal.signal(number, handler)

    def check(self) -> None:
        """After each play: take in whoever joined, and see that the mute held on every one."""
        self.take_in()
        if not hush(self.devices):
            raise Refused("the mute was lost after play, so it was stopped")

    def take_in(self) -> None:
        """Hush any streamer that has joined the leader since the test began. The running dashboard's
        auto-join pulls in one that is idle or has just been switched on, as soon as the leader plays."""
        for ip in self.leader.follower_ips():
            if ip in self.followed or ip in self.hushed:
                continue
            if ip not in self.joined:
                self.joined.append(ip)
            device = next((d for d in self.devices if d.ip == ip), None)
            if device is None:
                device = self._find(ip)
            if ip not in self.before:
                self.before[ip] = dict(device.status(), group=None)     # as it was, noted before it is muted
                self.devices.append(device)
            if not hush([device]):
                raise Refused(f"{called(device)} joined the leader and would not mute, so it was stopped")
            self.hushed.add(ip)

    def _give_back(self) -> None:
        """Stop, let go of any streamer that joined meanwhile, then volume and mute as they were, and
        look whether they are. A leader that will not stop keeps everyone muted."""
        leader, told, good = self.leader, set(), True       # told: those the user has been sent to look at
        try:
            self._stop()
            time.sleep(1)
            stopped = leader.status()["state"] not in ("play", "load", "loading")
        except wiim.WiiMError:
            stopped = False
        if not stopped:
            self.say(f"  {called(leader)} may not have stopped: everything is left muted. See that it has, then unmute by hand.")
            return
        try:
            self.take_in()                          # one that joined just as it stopped
        except (wiim.WiiMError, Refused):
            good = False
            self.say("  A streamer that joined the leader could not be reached: check its volume and mute.")
        kept = set()
        for ip in self.joined:
            try:
                leader.release(ip)
            except wiim.WiiMError:
                kept.add(ip)
                self.say("  A streamer that joined could not be taken out of the group again, and is not unmuted: "
                         "check its group, volume and mute.")
        for d in self.devices:
            if d.ip in kept:
                continue
            try:
                if "pro" not in d.model.lower():
                    d.api(f"setPlayerCmd:vol:{int(self.before[d.ip]['volume'])}")
                d.set_mute(self.before[d.ip]["muted"])
            except (wiim.WiiMError, TypeError, ValueError):
                told.add(d.ip)
                self.say(f"  {called(d)} could not be put back: check its volume and mute.")
        told |= kept
        wrong = self._not_as_before(told)
        if wrong:
            time.sleep(3)                           # leaving a group takes a moment
            wrong = self._not_as_before(told)
        for line in wrong:
            self.say(line)
        self.put_back = good and not told and not wrong

    def _not_as_before(self, told: set) -> List[str]:
        """A line for each streamer that is not stopped, with its volume, mute and group as before."""
        lines = []
        for d in self.devices:
            if d.ip in told:
                continue
            was = self.before[d.ip]
            try:
                now = d.status()
                same = (now["state"] not in BUSY and str(now["volume"]) == str(was["volume"])
                        and bool(now["muted"]) == bool(was["muted"]) and d.leader_ip() == was["group"])
                if not same:
                    lines.append(f"  NOT AS BEFORE: {called(d)}. Check its volume, mute and group.")
            except wiim.WiiMError:
                lines.append(f"  NOT KNOWN: {called(d)} does not answer. Check its volume, mute and group.")
        return lines
