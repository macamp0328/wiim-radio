"""tools/cast_trail.py: the messages, and that it only ever asks. No TV and no internet."""
import contextlib
import io
import json
import struct
import unittest
from typing import Any, Dict, List
from unittest import mock

from tools import cast_trail as ct

APP = json.loads(ct.SITE.read_text(encoding="utf-8"))["cast"]


class FakeTV:
    """A socket with a TV behind it, which writes down everything it is told."""

    def __init__(self, apps: List[Dict[str, Any]], lines: Any = ("one", "two")):
        self.apps, self.lines, self.told, self.out = apps, lines, [], b""

    def sendall(self, raw: bytes) -> None:
        fields = ct.unpack(raw[4:])
        to, channel, said = fields[3].decode(), fields[4].decode(), json.loads(fields[6])
        self.told.append((to, channel, said["type"]))
        if said["type"] == "GET_STATUS":
            self.out += ct.pack(ct.PLATFORM, "*", ct.HEARTBEAT, {"type": "PING"})
            self.out += ct.pack(ct.PLATFORM, "*", ct.RECEIVER,
                                {"type": "RECEIVER_STATUS", "status": {"applications": self.apps}})
        if said["type"] == "trail" and self.lines is not None:
            self.out += ct.pack(to, "*", ct.CHANNEL, {"type": "state"})
            self.out += ct.pack(to, "*", ct.CHANNEL, {"type": "trail", "lines": list(self.lines)})

    def recv(self, size: int) -> bytes:
        if not self.out:
            raise TimeoutError
        piece, self.out = self.out[:min(size, 7)], self.out[min(size, 7):]      # in small pieces, as a network may
        return piece

    def settimeout(self, _: float) -> None: ...
    def close(self) -> None: ...


def run(tv: FakeTV):
    said = io.StringIO()
    with mock.patch.object(ct.socket, "create_connection"), mock.patch.object(ct.ssl, "create_default_context") as tls, \
            contextlib.redirect_stdout(said):
        tls.return_value.wrap_socket.return_value = tv
        code = ct.main(["192.0.2.7"])
    return code, said.getvalue()


class Messages(unittest.TestCase):
    def test_a_message_comes_out_as_it_went_in(self):
        said = {"type": "x", "long": "é" * 400}
        raw = ct.pack("me", "you", "channel", said)
        self.assertEqual(struct.unpack(">I", raw[:4])[0], len(raw) - 4)
        fields = ct.unpack(raw[4:])
        self.assertEqual((fields[2], fields[3], fields[4], json.loads(fields[6])), (b"me", b"you", b"channel", said))

    def test_nonsense_is_refused(self):
        for raw in (b"\x32\xff\x01ab", b"\x80", b"\x0d\x00\x00\x00\x00"):
            with self.assertRaises(ValueError):
                ct.unpack(raw)


class Diary(unittest.TestCase):
    def test_it_prints_the_diary_and_only_asks(self):
        tv = FakeTV([{"appId": APP, "transportId": "page-1"}])
        self.assertEqual(run(tv), (0, "one\ntwo\n"))
        self.assertEqual({what for _, _, what in tv.told}, {"CONNECT", "GET_STATUS", "PONG", "trail", "CLOSE"})

    def test_with_something_else_open_it_leaves_the_tv_alone(self):
        tv = FakeTV([{"appId": "OTHER", "displayName": "Films", "transportId": "page-2"}])
        self.assertEqual(run(tv), (1, "On Air is not open there (Films).\n"))
        self.assertNotIn("page-2", [to for to, _, _ in tv.told])

    def test_a_page_that_does_not_answer_is_said(self):
        code, said = run(FakeTV([{"appId": APP, "transportId": "page-1"}], lines=None))
        self.assertEqual(code, 1)
        self.assertIn("did not answer", said)


if __name__ == "__main__":
    unittest.main()
