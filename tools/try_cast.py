"""Try the TV before building for it (#334): a bare Cast page and a sender, served from this Mac.

    python3 -m tools.try_cast --app <id>          serve both, and print the two addresses
    python3 -m tools.try_cast report <file>       what a finished run says

It answers what no document does: whether the TV's own screensaver covers a cast page, whether a plain audio
element plays every station for hours with no phone connected, which browser the TV has, and whether the
public site's strict content policy lets Google's receiver script run.

The TV's page is `/tv` on this Mac's address in the house, and that is the address to give a test app in
Google's Cast console. That app is never published. The sender is `http://localhost:<port>/`: Google's script
wants https or localhost. The TV reports every half minute, and each event as it happens, into a file of
JSON lines. While it runs, anyone on the house's network can read the pages and add lines, up to a limit.
Nothing else of this Mac is served.

The player "both" runs a station twice, side by side: as an ordinary player, and through `reader.js`, which reads the
stream itself and joins a new line to the old one at the very byte. The report counts how often each one stopped. With no
TV, `/tv?try=KEXP&cut=15` in Chrome does it without a sound, and cuts the line every 15 seconds.

Playing makes sound on the TV: start it only when Miles knows. Standard library only.
"""
import argparse
import json
import socket
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple
from urllib.parse import urlsplit

from onair.stations import STATIONS

PORT = 8334
RIG = Path(__file__).resolve().parent / "cast_rig"
FILES = {"/": ("sender.html", "text/html"), "/sender.js": ("sender.js", "text/javascript"),
         "/tv": ("tv.html", "text/html"), "/tv.js": ("tv.js", "text/javascript"),
         "/reader.js": ("reader.js", "text/javascript"),
         "/tv.css": ("tv.css", "text/css")}
MAX_BODY = 8192
MAX_LOG = 20_000_000        # bytes: days of reports
MISSING = 90.0              # seconds without a report that count as a gap; they come every 30
# The public site's policy (web/hosted/_headers) and what Google's receiver is thought to need on top. It only
# reports, so that the page runs whatever it says: what it reports is the list of what is still missing.
POLICY = ("default-src 'none'; script-src 'self' https://www.gstatic.com/cast/sdk/libs/; style-src 'self'; "
          "font-src 'self' data:; img-src 'self' https: data:; media-src https: blob:; "
          "connect-src 'self' https: ws://localhost:*; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; "
          "report-uri /csp")


def lan_address() -> str:
    """This Mac's address in the house. Nothing is sent: a UDP socket only picks the way out."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("192.0.2.1", 9))
        return s.getsockname()[0]


class Log:
    def __init__(self, path: Path):
        self.path, self.lock = path, threading.Lock()

    def add(self, kind: str, said: Any) -> bool:
        line = json.dumps({"at": round(time.time(), 1), "kind": kind, "said": said})
        with self.lock:
            if self.path.exists() and self.path.stat().st_size + len(line) > MAX_LOG:
                return False
            with self.path.open("a", encoding="utf-8") as f:
                f.write(line + "\n")
        if not (isinstance(said, dict) and said.get("event") == "beat"):
            print(line[:400], flush=True)
        return True


def handler(log: Log, app: str) -> type:
    stations = json.dumps({"app": app, "stations": [
        {"name": st.name, "url": st.page_url, "quality": st.page_quality} for st in STATIONS]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def _send(self, status: int, body: bytes = b"", kind: str = "text/plain") -> None:
            self.send_response(status)
            self.send_header("Content-Type", f"{kind}; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if self.path.split("?")[0] == "/tv":
                self.send_header("Content-Security-Policy-Report-Only", POLICY)
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:
            path = urlsplit(self.path).path
            if path == "/stations":
                self._send(200, stations, "application/json")
            elif path in FILES:
                name, kind = FILES[path]
                self._send(200, (RIG / name).read_bytes(), kind)
            else:
                self._send(404)

        def do_POST(self) -> None:
            path = urlsplit(self.path).path
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                length = -1
            if path not in ("/log", "/csp"):
                self._send(404)
            elif not 0 < length <= MAX_BODY:
                self.close_connection = True
                self._send(413)
            else:
                try:
                    said = json.loads(self.rfile.read(length))
                except ValueError:
                    self._send(400)
                    return
                self._send(204 if log.add(path[1:], said) else 507)

        def log_message(self, format: str, *args: Any) -> None:
            pass

    return Handler


# ---- what a run says ---------------------------------------------------------------
def read(path: Path) -> List[Dict[str, Any]]:
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            row = json.loads(line)
        except ValueError:
            continue                    # the last line of a run that was cut off
        if isinstance(row, dict) and isinstance(row.get("said"), dict):
            rows.append(row)
    return rows


# What each player says of its stream, in the order it is told. The rest of what happens is not about the line.
TOLD = {"waiting": "ran dry", "started again": "started again", "quiet": "line went quiet", "came back": "came back by itself",
        "joined": "joined", "line lost": "line lost", "refused": "refused", "error": "error"}


def stops(tv: Sequence[Dict[str, Any]]) -> List[str]:
    """How often each player's stream stopped, station by station, and the joiner's least sound in hand."""
    tally: Dict[Tuple[str, str], Dict[str, int]] = {}
    least: Dict[str, float] = {}
    for r in tv:
        said = r["said"]
        event, station, player = said.get("event"), said.get("station"), said.get("player")
        hand = said.get("hand")
        if event == "beat" and station and isinstance(hand, dict) and isinstance(hand.get("least"), (int, float)):
            least[station] = min(least.get(station, hand["least"]), hand["least"])
        if event in TOLD and station and player:
            # A player that has not sounded yet is only starting.
            if event == "waiting" and not said.get("time"):
                continue
            count = tally.setdefault((station, player), {})
            count[event] = count.get(event, 0) + 1
    out = [f"{station} ({player}): " + ", ".join(f"{word} {count[event]}" for event, word in TOLD.items() if event in count)
           for (station, player), count in sorted(tally.items())]
    return out + [f"{station}: the joiner never had less than {n:.1f} s in hand" for station, n in sorted(least.items())]


def report(rows: Sequence[Dict[str, Any]]) -> List[str]:
    """The run in plain lines: each TV by itself, and what the policy would have blocked on any of them."""
    tvs: Dict[str, List[Dict[str, Any]]] = {}
    for r in rows:
        if r["kind"] == "log" and r["said"].get("from") == "tv":
            tvs.setdefault(str(r["said"].get("tv") or "TV"), []).append(r)
    out: List[str] = []
    for name, tv in tvs.items():
        out += [f"== {name}"] * (len(tvs) > 1) + one_tv(tv)
    if not tvs:
        out.append("The TV never reported")
    blocked = {(v.get("effective-directive") or v.get("violated-directive"), v.get("blocked-uri"))
               for r in rows if r["kind"] == "csp" and isinstance(v := r["said"].get("csp-report"), dict)}
    for directive, uri in sorted(blocked, key=str):
        out.append(f"The policy would block: {directive} {uri}")
    return out


def one_tv(tv: Sequence[Dict[str, Any]]) -> List[str]:
    """One TV: what it is, how long it was heard from, and the sound station by station."""
    out: List[str] = []
    for r in tv:
        if r["said"].get("event") == "start":
            out.append("TV: " + json.dumps(r["said"].get("about"), sort_keys=True))
    beats = [r for r in tv if r["said"].get("event") == "beat"]
    if beats:
        out.append(f"Heard from for {(beats[-1]['at'] - beats[0]['at']) / 60:.0f} minutes, {len(beats)} reports")
        alone = sum(1 for r in beats if r["said"].get("senders") == 0)
        out.append(f"With no phone connected: about {alone / 2:.0f} minutes")
        hidden = sum(1 for r in beats if r["said"].get("hidden"))
        out.append(f"Page hidden in {hidden} of them")
        rates = sorted(r["said"]["fps"] for r in beats if isinstance(r["said"].get("fps"), (int, float)))
        if rates:
            out.append(f"Frames a second: {rates[len(rates) // 2]} usually, {rates[0]} at worst")
        for a, b in zip(beats, beats[1:]):
            if b["at"] - a["at"] > MISSING:
                out.append(f"GAP of {b['at'] - a['at']:.0f} seconds")
        heard: Dict[str, List[int]] = {}
        for a, b in zip(beats, beats[1:]):
            one, two = a["said"], b["said"]
            if one.get("station") and one.get("station") == two.get("station") and one.get("player") == two.get("player"):
                tally = heard.setdefault(f"{one['station']} ({one.get('player')})", [0, 0])
                tally[0] += 1
                tally[1] += (two.get("time") or 0) > (one.get("time") or 0)
        for name, (looks, moving) in heard.items():
            out.append(f"{'ok  ' if looks == moving else 'LOOK'} {name}: sound moved on in {moving} of {looks} looks")
    else:
        out.append("The TV never reported")
    return out + stops(tv)


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.try_cast", description="A bare Cast page for the TV, to test it.")
    parser.add_argument("what", nargs="?", choices=("serve", "report"), default="serve")
    parser.add_argument("file", nargs="?", type=Path, help="report: the file a run wrote")
    parser.add_argument("--app", default="", help="the test app's id from Google's Cast console")
    parser.add_argument("--port", type=int, default=PORT)
    args = parser.parse_args(argv)
    if args.what == "report":
        if not args.file or not args.file.is_file():
            parser.error("report needs the file a run wrote")
        print("\n".join(report(read(args.file))))
        return 0
    log = Log(Path(tempfile.mkdtemp(prefix="try-cast-")) / "run.jsonl")
    server = ThreadingHTTPServer(("", args.port), handler(log, args.app))
    print(f"For Google's Cast console (the TV's page): http://{lan_address()}:{server.server_port}/tv\n"
          f"To cast from, in Chrome on this Mac:       http://localhost:{server.server_port}/\n"
          f"Reports:                                   {log.path}\nControl-C stops it.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
