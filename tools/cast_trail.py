"""Read the diary of the On Air page on a TV (#334): what its streams did lately.

    python3 -m tools.cast_trail                 which TVs answer
    python3 -m tools.cast_trail <address>       the diary of the page that is open there

For finding a fault in the sound of a cast. It only asks: it opens nothing on the TV, stops nothing and changes no
volume, and when On Air is not open there it says so. The page's half is `trail` in web/src/tv/audio.ts.

A TV speaks Google's Cast protocol on port 8009: TLS with a certificate of its own making, and in it small messages
of six fields, each with its length in front. That is little enough to write by hand. Standard library only.
"""
import argparse
import json
import re
import socket
import ssl
import struct
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

PORT = 8009
SITE = Path(__file__).resolve().parent.parent / "web" / "site.json"
CHANNEL = "urn:x-cast:com.impressivelyadequate.onair"
CONNECTION = "urn:x-cast:com.google.cast.tp.connection"
HEARTBEAT = "urn:x-cast:com.google.cast.tp.heartbeat"
RECEIVER = "urn:x-cast:com.google.cast.receiver"
PLATFORM = "receiver-0"
MOST = 1 << 20              # bytes in one message: far more than any diary
WAIT = 10.0


def varint(n: int) -> bytes:
    out = bytearray()
    while n > 0x7F:
        out.append(n & 0x7F | 0x80)
        n >>= 7
    out.append(n)
    return bytes(out)


def pack(source: str, to: str, channel: str, said: Dict[str, Any]) -> bytes:
    """One message, with its length in front."""
    body = b"\x08\x00"                                      # field 1: version 1.0
    for field, text in ((2, source), (3, to), (4, channel)):
        raw = text.encode()
        body += bytes([field << 3 | 2]) + varint(len(raw)) + raw
    raw = json.dumps(said).encode()
    body += b"\x28\x00" + b"\x32" + varint(len(raw)) + raw   # field 5: it is text; field 6: the text
    return struct.pack(">I", len(body)) + body


def unpack(body: bytes) -> Dict[int, Any]:
    """The fields of one message, by number. ValueError for anything that is none."""
    fields: Dict[int, Any] = {}
    at = 0

    def number() -> int:
        nonlocal at
        n = shift = 0
        while True:
            if at >= len(body) or shift > 63:
                raise ValueError("cut off")
            byte = body[at]
            at += 1
            n |= (byte & 0x7F) << shift
            shift += 7
            if byte < 0x80:
                return n

    while at < len(body):
        key = number()
        if key & 7 == 0:
            fields[key >> 3] = number()
        elif key & 7 == 2:
            size = number()
            if at + size > len(body):
                raise ValueError("cut off")
            fields[key >> 3] = body[at:at + size]
            at += size
        else:
            raise ValueError("not a Cast message")
    return fields


class Line:
    """A line to one TV."""

    def __init__(self, address: str, port: int = PORT):
        plain = socket.create_connection((address, port), timeout=WAIT)
        # Every TV signs its own certificate, so there is nothing to hold it against. No secret is sent.
        trust = ssl.create_default_context()
        trust.check_hostname = False
        trust.verify_mode = ssl.CERT_NONE
        self.sock = trust.wrap_socket(plain)
        self.me = "sender-onair-diary"
        self.asked = 0

    def close(self) -> None:
        self.sock.close()

    def say(self, to: str, channel: str, said: Dict[str, Any]) -> None:
        self.sock.sendall(pack(self.me, to, channel, said))

    def ask(self, to: str, channel: str, said: Dict[str, Any]) -> int:
        self.asked += 1
        self.say(to, channel, {**said, "requestId": self.asked})
        return self.asked

    def _exactly(self, size: int) -> bytes:
        got = b""
        while len(got) < size:
            piece = self.sock.recv(size - len(got))
            if not piece:
                raise OSError("the TV hung up")
            got += piece
        return got

    def hear(self, until: float) -> Optional[Tuple[str, str, Dict[str, Any]]]:
        """The next message, as (from, channel, what), or None when the time is up. Answers the TV's pings."""
        while (left := until - time.monotonic()) > 0:
            self.sock.settimeout(left)
            try:
                size = struct.unpack(">I", self._exactly(4))[0]
                if size > MOST:
                    raise OSError("not a Cast device")
                fields = unpack(self._exactly(size))
            except TimeoutError:
                return None
            source, channel = (bytes(fields.get(n, b"")).decode(errors="replace") for n in (2, 4))
            try:
                said = json.loads(fields.get(6, b""))
            except ValueError:
                continue
            if not isinstance(said, dict):
                continue
            if channel == HEARTBEAT:
                if said.get("type") == "PING":
                    self.say(source, HEARTBEAT, {"type": "PONG"})
                continue
            return source, channel, said
        return None

    def running(self) -> List[Dict[str, Any]]:
        """What is open on the TV."""
        self.say(PLATFORM, CONNECTION, {"type": "CONNECT"})
        self.ask(PLATFORM, RECEIVER, {"type": "GET_STATUS"})
        until = time.monotonic() + WAIT
        while heard := self.hear(until):
            if heard[2].get("type") == "RECEIVER_STATUS":
                return list((heard[2].get("status") or {}).get("applications") or [])
        raise OSError("the TV did not say what is open")

    def trail(self, page: str) -> List[str]:
        """The diary of the page at this address inside the TV."""
        self.say(page, CONNECTION, {"type": "CONNECT"})
        try:
            self.say(page, CHANNEL, {"type": "trail"})
            until = time.monotonic() + WAIT
            while heard := self.hear(until):
                if heard[1] == CHANNEL and heard[2].get("type") == "trail":
                    return [str(line) for line in heard[2].get("lines") or []]
        finally:
            self.say(page, CONNECTION, {"type": "CLOSE"})
        raise OSError("On Air is open there and did not answer")


def tvs(wait: float = 3.0) -> List[str]:
    """The addresses that say they are a Cast device with a screen."""
    ask = ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\n"
           "ST: urn:dial-multiscreen-org:service:dial:1\r\n\r\n").encode()
    found: Dict[str, None] = {}
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.sendto(ask, ("239.255.255.250", 1900))
        until = time.monotonic() + wait
        while (left := until - time.monotonic()) > 0:
            s.settimeout(left)
            try:
                said, (address, _) = s.recvfrom(4096)
            except TimeoutError:
                break
            if re.search(rb"^server:.*chromecast", said, re.I | re.M):
                found[address] = None
    return list(found)


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.cast_trail",
                                     description="What the streams of the On Air page on a TV did lately.")
    parser.add_argument("address", nargs="?", help="the TV's address in the house; without it, which TVs answer")
    args = parser.parse_args(argv)
    if not args.address:
        found = tvs()
        print("\n".join(found) or "No TV answers. It may be asleep.")
        return 0 if found else 1
    app = json.loads(SITE.read_text(encoding="utf-8"))["cast"]
    try:
        line = Line(args.address)
        try:
            here = line.running()
            page = next((a.get("transportId") for a in here if a.get("appId") == app), None)
            if not page:
                names = ", ".join(str(a.get("displayName") or a.get("appId")) for a in here)
                print(f"On Air is not open there ({names or 'nothing is'}).")
                return 1
            print("\n".join(line.trail(page)) or "The diary is empty.")
        finally:
            line.close()
    except (OSError, ValueError) as e:
        print(f"No answer from {args.address}: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
