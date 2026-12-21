"""Minimal client for WiiM / LinkPlay streamers on the local network.

Two interfaces are used:
  * the HTTPS "httpapi.asp" command API (documented by WiiM) for status and playback
  * the UPnP PlayQueue service for reading and writing presets. This one is undocumented;
    it is what the WiiM Home app itself calls, and was worked out by reading a device's
    own GetKeyMapping output.
"""
import html
import http.client
import json
import os
import re
import socket
import ssl
import tempfile
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional
from xml.sax.saxutils import escape

from stations import Station

_DEVICE_TLS = ssl._create_unverified_context()   # the streamers use a self-signed certificate
UPNP_PORT = 49152
PLAYQUEUE = "urn:schemas-wiimu-com:service:PlayQueue:1"
AVTRANSPORT = "urn:schemas-upnp-org:service:AVTransport:1"
MODE_GROUP_FOLLOWER = "99"


class WiiMError(Exception):
    pass


class WiiM:
    def __init__(self, ip: str, name: str = "", model: str = "", firmware: str = ""):
        self.ip, self.name, self.model = ip, name or ip, model
        self.firmware = firmware   # as it last reported it ("Linkplay.4.8.833748"); "" until it has been asked
        self.offline = False   # remembered from config but not answering right now

    # ---- transport ----------------------------------------------------------
    def api(self, command: str, timeout: float = 5) -> str:
        url = f"https://{self.ip}/httpapi.asp?command={command}"
        try:
            with urllib.request.urlopen(url, timeout=timeout, context=_DEVICE_TLS) as r:
                return r.read().decode("utf-8", "replace")
        except (OSError, http.client.HTTPException) as e:
            raise WiiMError(f"{self.name} did not answer: {e}") from e

    def _api_json(self, command: str, timeout: float = 5) -> dict:
        raw = self.api(command, timeout=timeout)
        try:
            data = json.loads(raw)
        except ValueError as e:
            raise WiiMError(f"{self.name} sent a bad answer to {command}") from e
        if not isinstance(data, dict):
            raise WiiMError(f"{self.name} sent an unexpected answer to {command}")
        return data

    def _soap(self, path: str, service: str, action: str, args: str = "", timeout: float = 10) -> str:
        body = ('<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
                's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>'
                f'<u:{action} xmlns:u="{service}">{args}</u:{action}></s:Body></s:Envelope>')
        req = urllib.request.Request(
            f"http://{self.ip}:{UPNP_PORT}{path}", body.encode(),
            {"Content-Type": 'text/xml; charset="utf-8"', "SOAPACTION": f'"{service}#{action}"'})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                reply = r.read().decode("utf-8", "replace")
        except (OSError, http.client.HTTPException) as e:
            raise WiiMError(f"{self.name} rejected {action}: {e}") from e
        if re.search(r"<(?:\w+:)?Fault[\s>]", reply):
            raise WiiMError(f"{self.name} rejected {action}")
        return reply

    # ---- playback -----------------------------------------------------------
    def play_preset(self, slot: int) -> None:
        self.api(f"MCUKeyShortClick:{int(slot)}")

    def play_url(self, url: str, title: str = "", art: str = "") -> None:
        """Start a direct stream URL on this streamer without needing a saved preset.
        Raises WiiMError if the streamer is unreachable or rejects SetAVTransportURI/Play;
        callers confirm playback via status() and current_uri() (verified on BeatBaton on
        20 Dec 2026: GetPositionInfo returns the passed stream URL verbatim)."""
        meta = _didl_xml(title, art) if (title or art) else ""
        args = (f"<InstanceID>0</InstanceID>"
                f"<CurrentURI>{escape(url)}</CurrentURI>"
                f"<CurrentURIMetaData>{escape(meta)}</CurrentURIMetaData>")
        self._soap("/upnp/control/rendertransport1", AVTRANSPORT, "SetAVTransportURI", args)
        self._soap("/upnp/control/rendertransport1", AVTRANSPORT, "Play", "<InstanceID>0</InstanceID><Speed>1</Speed>")

    def stop(self) -> None:
        self.api("setPlayerCmd:stop")

    def set_mute(self, muted: bool) -> None:
        self.api(f"setPlayerCmd:mute:{1 if muted else 0}")

    def status(self) -> Dict[str, object]:
        raw = self._api_json("getPlayerStatus")

        def text(key: str) -> str:
            val = raw.get(key) or ""
            if not isinstance(val, str):
                return ""
            try:
                return bytes.fromhex(val).decode("utf-8", "replace")
            except ValueError:
                return val

        return {"state": raw.get("status"), "title": text("Title"), "artist": text("Artist"),
                "volume": raw.get("vol"), "muted": raw.get("mute") == "1",
                "grouped": raw.get("mode") == MODE_GROUP_FOLLOWER}

    def current_uri(self) -> str:
        """The stream URL being played, whoever started it (app, front button, this tool)."""
        raw = self._soap("/upnp/control/rendertransport1", AVTRANSPORT, "GetPositionInfo", "<InstanceID>0</InstanceID>", 5)
        m = re.search(r"<TrackURI>(.*?)</TrackURI>", raw, re.S)
        return html.unescape(m.group(1)).strip() if m else ""

    def info(self) -> dict:
        """What the streamer says about itself: its name, model, firmware and group."""
        return self._api_json("getStatusEx")

    # ---- multiroom groups ---------------------------------------------------
    def leader_ip(self) -> Optional[str]:
        """IP of the streamer this one is following, or None if it is not a follower."""
        info = self.info()
        return (info.get("master_ip") or None) if info.get("group") == "1" else None

    def follower_ips(self) -> List[str]:
        data = self._api_json("multiroom:getSlaveList")
        return [f["ip"] for f in data.get("slave_list") or [] if isinstance(f, dict) and f.get("ip")]

    def release(self, follower_ip: str) -> None:
        """As a group leader, drop one follower."""
        self.api(f"multiroom:SlaveKickout:{follower_ip}")

    def disband(self) -> None:
        """As a group leader, release every follower."""
        self.api("multiroom:Ungroup")

    def follow(self, leader_ip: str) -> None:
        self.api(f"ConnectMasterAp:JoinGroupMaster:eth{leader_ip}:wifi0.0.0.0", timeout=10)

    # ---- presets ------------------------------------------------------------
    def presets(self) -> List[dict]:
        return self._api_json("getPresetInfo").get("preset_list") or []

    def get_keylist(self) -> str:
        """Raw preset table (KeyList XML). Save this to back up a device's presets."""
        raw = self._soap("/upnp/control/PlayQueue1", PLAYQUEUE, "GetKeyMapping")
        m = re.search(r"<QueueContext>(.*)</QueueContext>", raw, re.S)
        if not m:
            raise WiiMError(f"{self.name} returned no preset table")
        return html.unescape(m.group(1))

    def set_keylist(self, keylist: str) -> None:
        self._soap("/upnp/control/PlayQueue1", PLAYQUEUE, "SetKeyMapping",
                   f"<QueueContext>{escape(keylist)}</QueueContext>")

    def write_presets(self, stations: Iterable[Station]) -> None:
        """Replace the preset in each preset station's slot. Extra stations and other slots are untouched."""
        presets = [st for st in stations if st.is_preset]
        keylist = self.get_keylist()
        if "<Key1>" not in keylist:   # a streamer that has never had a preset returns an empty table
            keylist = _empty_keylist()
        for st in presets:
            keylist, count = re.subn(rf"<Key{st.slot}>.*?</Key{st.slot}>", lambda _m, st=st: _key_xml(st),
                                     keylist, flags=re.S)
            if count != 1:
                raise WiiMError(f"{self.name} has no preset slot {st.slot}")
        self.set_keylist(keylist)


KEYLIST_SLOTS = 20   # what the WiiM app allocates, even though it shows 12


def _empty_keylist() -> str:
    slots = "".join(f"<Key{n}>\n<RoutineId>Empty</RoutineId>\n</Key{n}>\n" for n in range(1, KEYLIST_SLOTS + 1))
    return ('<?xml version="1.0"?>\n<KeyList>\n<ListName>KeyMappingQueue</ListName>\n'
            f"<MaxNumber>{KEYLIST_SLOTS}</MaxNumber>\n<Key0></Key0>\n{slots}</KeyList>\n")


def preset_label(st: Station) -> str:
    """The name a preset shows in the WiiM app."""
    return f"{st.name} {st.city}" if st.city not in st.name else st.name


RADIO = "Linkplay Radio"   # how the WiiM app files a preset that is a direct stream address


def _slot_difference(keylist: str, st: Station) -> str:
    """How one slot of a preset table differs from the lineup, or "" when it is what
    write_presets would put there."""
    m = re.search(rf"<Key{st.slot}>(.*?)</Key{st.slot}>", keylist, re.S)
    fields = {k: html.unescape(v) for k, v in
              re.findall(r"<(Name|Url|Source|PicUrl)>(.*?)</\1>", m.group(1) if m else "", re.S)}
    if "Url" not in fields:
        return f"empty, should be {preset_label(st)}"
    label = fields.get("Name", "").split("_#~")[0]
    issues = []
    if fields["Url"] != st.url and label == preset_label(st):
        issues.append("same station at an older stream address")
    elif fields["Url"] != st.url:
        issues.append(f"is {label or 'something else'}, should be {preset_label(st)}")
    elif label != preset_label(st):
        issues.append(f'named "{label}", should be "{preset_label(st)}"')
    if fields.get("PicUrl", "") != st.logo:
        issues.append("different artwork")
    if fields.get("Source") != RADIO:
        issues.append("not saved as a direct stream")
    return "; ".join(issues)


def preset_differences(keylist: str, stations: Iterable[Station]) -> List[str]:
    """How a streamer's preset table (from get_keylist) differs from the lineup, one line per
    slot that is not what write_presets would put there. Empty means it is up to date.

    A streamer that was switched off when the lineup was last pushed keeps its old presets, so
    this is how to tell who still needs an `apply`. Extra non-preset stations are ignored."""
    found = ((st.slot, _slot_difference(keylist, st)) for st in stations if st.is_preset)
    return [f"slot {slot}: {difference}" for slot, difference in found if difference]


def _as_written(entry: str) -> str:
    """A preset entry with the two things that differ between a streamer's copy and a fresh
    `_key_xml` taken out: the streamer hands lines back ending CRLF, and the name carries the
    moment it was written."""
    return re.sub(r"_#~[^<]*", "_#~", entry.replace("\r\n", "\n")).strip()


def _fields(entry: str) -> List[str]:
    """The names of an entry's fields, in order. Each sits at the start of its own line."""
    return re.findall(r"^<([A-Za-z]+)>", entry.replace("\r\n", "\n"), re.M)


def table_problems(keylist: str, stations: Iterable[Station]) -> List[str]:
    """Ways a streamer's preset table no longer looks like what this code writes, one plain
    line each. Empty means it compares, and writing to it is as safe as it was.

    Presets are written through a call nobody documents, so the only check there is on it is
    the streamer's own table. The two tables read on 20 Dec 2026 (BeatBaton and newnewnew) held
    every lineup preset exactly as `_key_xml` writes it, CRLF and time stamp aside. After a firmware
    update this is what says whether that is still true:

      * the table is the list it was (`KeyList`, `KeyMappingQueue`, `MaxNumber`);
      * a slot that already holds its lineup station holds it exactly as `_key_xml` writes it;
      * any other direct stream preset has the same fields in the same order.
    """
    if "<Key1>" not in keylist:     # a streamer that has never had a preset says so with MaxNumber 0
        if re.search(r"<MaxNumber>\s*0\s*</MaxNumber>", keylist):
            return []
        return ["the table has no preset slots, and does not say it is empty"]
    out = [f"the table has no {piece}" for piece in ("<KeyList>", "<ListName>KeyMappingQueue</ListName>", "<MaxNumber>")
           if piece not in keylist]
    compared = set()
    for st in stations:
        if not st.is_preset:
            continue
        m = re.search(rf"<Key{st.slot}>.*?</Key{st.slot}>", keylist, re.S)
        if not m:
            out.append(f"slot {st.slot}: not in the table")
        elif not _slot_difference(keylist, st):
            if _as_written(m.group(0)) != _as_written(_key_xml(st)):
                out.append(f"slot {st.slot}: holds {preset_label(st)}, but not the way this code writes it")
        else:
            continue                # behind the lineup: its fields are compared with the others below
        compared.add(str(st.slot))
    expected = _fields(_key_xml(Station(1, "x", "x", "x", "x", "x", "icy")))
    for m in re.finditer(r"<Key(\d+)>(.*?)</Key\1>", keylist, re.S):
        slot, entry = m.group(1), m.group(2)
        if slot in compared or f"<Source>{RADIO}</Source>" not in entry:
            continue
        if _fields(entry) != expected:
            out.append(f"slot {slot}: a direct stream preset with other fields than this code writes "
                       f"({', '.join(_fields(entry)) or 'none'})")
    return out


def _didl_xml(title: str, art: str = "") -> str:
    """DIDL-Lite metadata block for a direct stream (used in presets and direct UPnP playback)."""
    return ('<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" '
            'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" xmlns:song="www.wiimu.com/song/" '
            'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"> '
            '<upnp:class>object.item.audioItem.musicTrack</upnp:class> <item> <song:bitrate></song:bitrate> '
            '<song:id>0</song:id><song:singerid>null</song:singerid><song:albumid>null</song:albumid>'
            f'<dc:title>{escape(title)}</dc:title> <upnp:artist></upnp:artist> <upnp:creator></upnp:creator> '
            f'<upnp:album></upnp:album> <upnp:albumArtURI>{escape(art)}</upnp:albumArtURI> </item> </DIDL-Lite> ')


def _key_xml(st: Station) -> str:
    """One preset entry, in the shape the WiiM app writes for a direct stream URL."""
    didl = _didl_xml(st.name, st.logo)
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    return (f"<Key{st.slot}>\n<Name>{escape(preset_label(st))}_#~{stamp}</Name>\n<Url>{escape(st.url)}</Url>\n"
            f"<Metadata>{escape(didl, {chr(34): '&quot;'})}</Metadata>\n<Source>Linkplay Radio</Source>\n"
            f"<PicUrl>{escape(st.logo)}</PicUrl>\n<RoutineId>Empty</RoutineId>\n<Loop>0</Loop>\n"
            f"<Shuffle>0</Shuffle>\n</Key{st.slot}>")


# ---- keeping presets and firmware in step ----------------------------------
class FirmwareChanged(WiiMError):
    """A streamer's firmware changed and its preset table no longer compares, so nothing is
    written to it until someone has looked."""


def firmware_label(version: object) -> str:
    """ "Linkplay.4.8.833748" as "4.8.833748"."""
    text = str(version or "")
    return text[len("Linkplay."):] if text.startswith("Linkplay.") else text


def preset_report(device: "WiiM", stations: Iterable[Station]) -> dict:
    """One read of a streamer: its firmware, how its presets differ from the lineup
    (`preset_differences`), and whether its table still compares (`table_problems`).
    Two requests, and it changes nothing. Raises WiiMError when the streamer does not answer."""
    presets = [st for st in stations if st.is_preset]
    device.firmware = str(device.info().get("firmware") or "")
    keylist = device.get_keylist()
    return {"firmware": device.firmware, "differences": preset_differences(keylist, presets),
            "problems": table_problems(keylist, presets)}


def _firmware_book(cfg: dict) -> dict:
    book = cfg.get("firmware")
    return book if isinstance(book, dict) else {}


def known_firmware(config_path, name: str) -> dict:
    """What config.json remembers of a streamer's firmware: {"version", "was", "since"}, the
    last two only once a change has been seen. Empty when nothing is remembered."""
    entry = _firmware_book(read_config(config_path)).get(name)
    return dict(entry) if isinstance(entry, dict) else {}


def settle_firmware(config_path, name: str, report: dict, today: str = "") -> dict:
    """Hold a streamer's firmware, as just read by `preset_report`, against the one remembered.

    Returns {"state", "now", "was", "since", "problems"}. The state is one of:
      "same"     nothing changed (or it did not say)
      "first"    nothing was remembered; it is now
      "changed"  a new firmware, and the table still compares: remembered, with what it was
                 and the day it was noticed
      "held"     a new firmware, and the table does not compare. Nothing is remembered, so this
                 is found again by every later look, here and from the command line, until
                 someone has read the table and run `wiim_presets.py accept`.
    """
    now, problems = str(report.get("firmware") or ""), list(report.get("problems") or [])

    def decide(cfg: dict):
        entry = _firmware_book(cfg).get(name)
        entry = dict(entry) if isinstance(entry, dict) else {}
        known = str(entry.get("version") or "")
        if not now or now == known:
            return "same", entry
        if not known:
            return "first", {"version": now}
        if problems:
            return "held", entry
        return "changed", {"version": now, "was": known, "since": today or time.strftime("%Y-%m-%d")}

    state, entry = decide(read_config(config_path))
    if state in ("first", "changed"):
        def remember(cfg: dict) -> None:           # decided again on what the file holds now
            nonlocal state, entry
            state, entry = decide(cfg)
            if state in ("first", "changed"):
                cfg["firmware"] = {**_firmware_book(cfg), name: entry}

        update_config(config_path, remember)
    held = state == "held"
    return {"state": state, "now": now, "was": str(entry.get("version") or "") if held else str(entry.get("was") or ""),
            "since": "" if held else str(entry.get("since") or ""), "problems": problems if held else []}


def accept_firmware(config_path, name: str, version: str, today: str = "") -> dict:
    """Remember `version` as a streamer's firmware whatever its table looks like. For after a
    person has read the table and compared it with `_key_xml` by hand."""
    return settle_firmware(config_path, name, {"firmware": version, "problems": []}, today)


def backup_presets(device: "WiiM", folder) -> Path:
    """Save a streamer's preset table as it is now. Returns the file."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{device.name.replace(' ', '-')}-{time.strftime('%Y%m%d-%H%M%S')}.xml"
    path.write_text(device.get_keylist())
    return path


def apply_presets(device: "WiiM", stations: Iterable[Station], folder, config_path=None) -> Path:
    """Back up a streamer's presets into `folder`, write the lineup, and read it back.
    Returns the backup. Raises WiiMError if a preset did not save, and FirmwareChanged, before
    anything is touched, if its firmware changed and its table no longer compares
    (`config_path` is where the firmware is remembered; without one that is not checked)."""
    presets = [st for st in stations if st.is_preset]
    if config_path is not None:
        verdict = settle_firmware(config_path, device.name, preset_report(device, presets))
        if verdict["state"] == "held":
            raise FirmwareChanged(
                f"{device.name}'s firmware changed from {firmware_label(verdict['was'])} to "
                f"{firmware_label(verdict['now'])} and its preset table no longer reads the way this "
                f"code writes it ({verdict['problems'][0]}). Nothing was written.")
    saved = backup_presets(device, folder)
    device.write_presets(presets)
    time.sleep(1)
    written = {p["number"]: p.get("url") for p in device.presets()}
    missing = [s.name for s in presets if written.get(s.slot) != s.url]
    if missing:
        raise WiiMError(f"these did not save: {', '.join(missing)}. Backup is at {saved}")
    return saved


# ---- whole-house sync -------------------------------------------------------
def gather_group(leader: "WiiM", others: Iterable["WiiM"]) -> List[str]:
    """Make `leader` head of one group containing every streamer in `others`, breaking up
    whatever groups existed. Returns a list of problems (empty when all went well).
    Joining takes a few seconds per follower; this returns once the requests are accepted."""
    problems: List[str] = []
    try:
        current = leader.leader_ip()
        if current:                      # the leader is itself following someone: free it first
            WiiM(current).release(leader.ip)
            time.sleep(2)
    except WiiMError as e:
        problems.append(str(e))

    def bring(device: "WiiM") -> Optional[str]:
        try:
            current = device.leader_ip()
            if current == leader.ip:
                return None              # already in place
            if current:
                WiiM(current).release(device.ip)
                time.sleep(2)
            elif device.follower_ips():
                device.disband()         # it was leading a group of its own
                time.sleep(2)
            device.follow(leader.ip)
            return None
        except WiiMError as e:
            return str(e)

    others = [d for d in others if d.ip != leader.ip]
    if others:
        with ThreadPoolExecutor(max_workers=len(others)) as pool:
            problems += [p for p in pool.map(bring, others) if p]
    return problems


# ---- discovery --------------------------------------------------------------
def _probe(ip: str, connect_timeout: float = 1.5) -> Optional[WiiM]:
    try:
        with socket.create_connection((ip, 443), timeout=connect_timeout):
            pass
        info = json.loads(WiiM(ip).api("getStatusEx", timeout=4))
        return WiiM(ip, info.get("DeviceName") or ip, info.get("project") or "", info.get("firmware") or "")
    except Exception:
        return None


def local_subnet() -> Optional[str]:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))   # no packet is sent; this just picks the outgoing interface
            return s.getsockname()[0].rsplit(".", 1)[0]
    except OSError:
        return None


def probe_known(ips: Iterable[str], patience: float = 4, attempts: int = 2) -> List["WiiM"]:
    """Ask specific addresses whether they are a streamer that is on right now. Two patient
    attempts each by default; pass less where someone is waiting, since a streamer that is
    switched off (the normal state for some of them) costs the full wait."""
    def ask(ip: str) -> Optional[WiiM]:
        for _ in range(attempts):
            found = _probe(ip, patience)
            if found:
                return found
        return None
    ips = list(dict.fromkeys(ips))
    if not ips:
        return []
    with ThreadPoolExecutor(max_workers=len(ips)) as pool:
        return [d for d in pool.map(ask, ips) if d]


def sweep(subnets: Iterable[str], skip: Iterable[str] = ()) -> List["WiiM"]:
    """Scan each /24 subnet (given as "192.168.86") for streamers. Slow and chatty: several
    hundred connection attempts, so it is only used when a device is new or has moved."""
    skip = set(skip)
    ips = [f"{net}.{host}" for net in dict.fromkeys(subnets) for host in range(1, 255)]
    with ThreadPoolExecutor(max_workers=16) as pool:   # gentle: a burst can upset small routers
        return [d for d in pool.map(_probe, [ip for ip in ips if ip not in skip]) if d]


def data_dir(code_dir) -> Path:
    """The folder that holds config.json and backups/.

    Normally that is the project folder itself. When the code runs from a git worktree it is
    the main checkout instead, so every worktree shares one list of streamers and a preset
    backup is not thrown away with the worktree that made it. Anything unexpected (not a
    worktree, a submodule, a bare repository) falls back to code_dir.
    """
    code_dir = Path(code_dir)
    pointer = code_dir / ".git"          # a folder in the main checkout, a one-line file in a worktree
    try:
        if not pointer.is_file():
            return code_dir
        text = pointer.read_text().strip()
        if not text.startswith("gitdir:"):
            return code_dir
        gitdir = code_dir / text[len("gitdir:"):].strip()      # an absolute path replaces code_dir
        common = (gitdir / (gitdir / "commondir").read_text().strip()).resolve()
    except OSError:
        return code_dir
    if common.name != ".git" or not common.parent.is_dir():
        return code_dir
    return common.parent


CONFIG_LOCK = threading.Lock()


def _read_config_unlocked(path: Path) -> dict:
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def read_config(config_path) -> dict:
    path = Path(config_path)
    with CONFIG_LOCK:
        return _read_config_unlocked(path)


def update_config(config_path, updater: Callable[[dict], Optional[dict]]) -> dict:
    """Atomically read-modify-write config.json under CONFIG_LOCK with 0600 permissions."""
    path = Path(config_path)
    with CONFIG_LOCK:
        cfg = _read_config_unlocked(path)
        updated = updater(cfg)
        if isinstance(updated, dict):
            cfg = updated
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), prefix=".config-", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                os.fchmod(handle.fileno(), 0o600)
                handle.write(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n")
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, str(path))
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise
        return cfg


def remembered(config_path) -> List["WiiM"]:
    """The streamers the config file remembers, as they were last seen, without asking any of them.

    Each is marked .offline, which here only means "not heard from yet". This is what the
    dashboard starts with, so that it can serve at once: `load_devices` waits up to 8 seconds on
    a streamer that is switched off, and one of them usually is.
    """
    raw_saved = read_config(config_path).get("devices")
    devices = [WiiM(d["ip"], d.get("name", ""), d.get("model", "")) for d in (raw_saved if isinstance(raw_saved, list) else [])
               if isinstance(d, dict) and d.get("ip")]
    for d in devices:
        d.offline = True
    return devices


def load_devices(config_path, scan: str = "if-missing") -> List["WiiM"]:
    """Streamers to work with: those answering now, plus remembered ones that are not
    (marked .offline so callers can show them greyed out).

    scan: "never", "always", or "if-missing" (sweep only when a remembered device is silent
    or nothing is remembered yet). The config file is rewritten when anything changed.
    """
    config = read_config(config_path)
    raw_saved = config.get("devices")
    saved = raw_saved if isinstance(raw_saved, list) else []
    live = probe_known(d["ip"] for d in saved)
    answered = {d.ip for d in live}
    if scan == "always" or (scan == "if-missing" and len(answered) < max(len(saved), 1)):
        subnets = [d["ip"].rsplit(".", 1)[0] for d in saved]
        net = local_subnet()
        if net:
            subnets.append(net)
        live += sweep(subnets, skip=answered)
    live.sort(key=lambda d: d.ip)
    live_ips, live_names = {d.ip for d in live}, {d.name for d in live}
    offline = [WiiM(d["ip"], d.get("name", ""), d.get("model", "")) for d in saved
               if d["ip"] not in live_ips and d.get("name") not in live_names]   # same name = it moved address
    for d in offline:
        d.offline = True
    devices = live + offline
    record = [{"ip": d.ip, "name": d.name, "model": d.model} for d in devices]
    if live and record != saved:
        def _set_devices(cfg: dict) -> None:
            cfg["devices"] = record

        update_config(config_path, _set_devices)
    return devices
