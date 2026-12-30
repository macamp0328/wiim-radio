"""The hosted API on this computer, for trying the page against it. Nothing is deployed or kept.

    python3 -m hosted.local                      on a free port of 127.0.0.1
    python3 -m hosted.local --port 8787 --place "41.9,-87.6,Chicago"
    python3 -m hosted.local --place "51.5,-0.1,London" --country GB   a listener abroad
    python3 -m hosted.local --lock               ask for a password, made up at the start and printed
    python3 -m hosted.local --lock --open        the same gate with its door open, as `hosted.deploy open` leaves it

A real poller and guide refresher fill a memory store from the stations' own feeds, on the same
schedule as on AWS, and hosted/api.py answers. Then, in web/:

    ONAIR_TRIAL_URL=http://127.0.0.1:<port> npm run dev:trial

This server also plays the part of the site's proxy: it adds a secret made at start and, with
--place, a listener's city. With --no-proxy it leaves that to the real one (README.md, "The proxy"). Song links need YOUTUBE_API_KEY in the environment; without it Share
says it is not set up.

Without --lock anyone is let in. The class that does so is here and not in auth.py on purpose: this
file is not in the Lambda bundle, so no setting can open the site on AWS.
"""
import argparse
import os
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Dict, List, Optional, Tuple
from urllib.parse import quote, urlsplit

from hosted import api, auth, listeners, poller
from hosted import store as storage
from onair import art

GUIDE_EVERY = 300        # seconds, as template.yaml has it


class NoGate:
    """In place of `auth.Gate`: everyone is let in."""

    mode, ready = "open", True

    def __init__(self):
        self.name = auth.Gate(storage.Store(storage.MemoryTable()), cookie_key=secrets.token_urlsafe(48)).name

    def lets_in(self, cookies) -> bool:
        return True

    def login(self, password, address: str) -> str:
        return self.logout()

    def logout(self) -> str:
        return f"{auth.COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"


def throwaway_gate(store: storage.Store, door: str = "") -> Tuple[auth.Gate, str]:
    """A real gate and the throwaway password that opens it."""
    password = "-".join(secrets.token_hex(2) for _ in range(3))
    return auth.Gate(store, auth.hash_password(password), secrets.token_urlsafe(48), door=door), password


def make_server(app: api.Api, secret: str, port: int = 0, added: Optional[Dict[str, str]] = None,
                proxied: bool = True) -> ThreadingHTTPServer:
    """A server on 127.0.0.1 that hands each request to `app` as a Function URL would, with the
    proxy's headers on it. Any of those a caller sends itself are dropped, as the proxy must.
    With `proxied` off it hands requests on as they came: the caller is the real proxy."""

    class Handler(BaseHTTPRequestHandler):
        timeout = 30

        def _answer(self) -> None:
            headers = {k.lower(): v for k, v in self.headers.items()}
            if proxied:
                headers = {k: v for k, v in headers.items() if not k.startswith("x-onair-")}
                if "x-listening" in headers:                # the one thing the proxy passes on as its own
                    headers[listeners.HEADER] = headers["x-listening"]
                headers.update({api.PROXY_HEADER: secret, api.ADDRESS_HEADER: self.client_address[0],
                                **(added or {})})
            try:
                length = max(0, int(headers.get("content-length") or 0))
            except ValueError:
                length = 0
            body = self.rfile.read(min(length, 2 * api.MAX_BODY + 1)).decode("utf-8", "replace") if length else ""
            out = app.handle({"rawPath": urlsplit(self.path).path, "headers": headers, "body": body,
                              "requestContext": {"http": {"method": self.command}}})
            data = out["body"].encode("utf-8")
            self.send_response(out["statusCode"])
            for key, value in out["headers"].items():
                self.send_header(key, value)
            for cookie in out.get("cookies", ()):
                self.send_header("Set-Cookie", cookie)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        do_GET = do_POST = _answer

        def log_message(self, *args) -> None:
            pass

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def keep_fresh(store: storage.Store) -> None:
    refreshed = 0.0
    while True:
        began = time.monotonic()
        try:
            if not refreshed or began - refreshed >= GUIDE_EVERY:
                refreshed = began
                poller.refresh(store)
            poller.poll(store, look=art.find, second=poller.SECOND_LOOK)
        except Exception as e:
            print(f"A round went wrong: {type(e).__name__}: {e}", flush=True)
        time.sleep(max(1.0, api.POLL_EVERY - (time.monotonic() - began)))


def place_headers(text: str) -> Dict[str, str]:
    lat, lon, city = text.split(",", 2)
    return {api.LAT_HEADER: lat.strip(), api.LON_HEADER: lon.strip(), api.CITY_HEADER: quote(city.strip())}


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="The hosted API on this computer.")
    parser.add_argument("--port", type=int, default=0, help="default: a free one")
    parser.add_argument("--place", type=place_headers, help='the listener, as "lat,lon,City"')
    parser.add_argument("--country", default="", help="the listener's two letters, as GB: abroad unless it is the USA")
    parser.add_argument("--lock", action="store_true", help="put the password gate up")
    parser.add_argument("--open", action="store_true", help="with --lock: the gate is there and its door is open")
    parser.add_argument("--no-proxy", action="store_true",
                        help="leave the proxy's part to the real one (web/functions/), and print the secret to give it")
    args = parser.parse_args(argv)
    if args.open and not args.lock:
        parser.error("--open goes with --lock")
    store = storage.Store(storage.MemoryTable())
    poller.wait_with_the_dashboard(store)
    secret = secrets.token_urlsafe(32)
    gate, password = throwaway_gate(store, auth.OPEN if args.open else "") if args.lock else (NoGate(), "")
    added = {**(args.place or {}), **({api.COUNTRY_HEADER: args.country.upper()} if args.country else {})}
    server = make_server(api.Api(store, gate, secret=secret, api_key=os.environ.get("YOUTUBE_API_KEY", "")),
                         secret, args.port, added, proxied=not args.no_proxy)
    print(f"http://127.0.0.1:{server.server_address[1]}", flush=True)
    if args.no_proxy:
        print(f"The proxy's secret, until this stops: {secret}", flush=True)
    if password:
        print(f"The password, until this stops: {password}", flush=True)
    threading.Thread(target=keep_fresh, args=(store,), daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
