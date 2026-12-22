"""The hosted API on this computer, for trying the page against it. Nothing is deployed or kept.

    python3 -m hosted.local                      on a free port of 127.0.0.1
    python3 -m hosted.local --port 8787 --place "41.9,-87.6,Chicago"

A real poller and guide refresher fill a memory store from the stations' own feeds, on the same
schedule as on AWS, and hosted/api.py answers. Then, in web/:

    ONAIR_TRIAL_URL=http://127.0.0.1:<port> npm run dev:trial

This server also plays the part of the site's proxy: it adds a secret made at start and, with
--place, a listener's city. Song links need YOUTUBE_API_KEY in the environment; without it Share
says it is not set up.
"""
import argparse
import os
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Dict, List, Optional
from urllib.parse import quote, urlsplit

from hosted import api, poller
from hosted import store as storage

GUIDE_EVERY = 300        # seconds, as template.yaml has it


def make_server(app: api.Api, secret: str, port: int = 0,
                added: Optional[Dict[str, str]] = None) -> ThreadingHTTPServer:
    """A server on 127.0.0.1 that hands each request to `app` as a Function URL would, with the
    proxy's headers on it. Any of those a caller sends itself are dropped, as the proxy must."""

    class Handler(BaseHTTPRequestHandler):
        timeout = 30

        def _answer(self) -> None:
            headers = {k.lower(): v for k, v in self.headers.items() if not k.lower().startswith("x-onair-")}
            headers.update({api.PROXY_HEADER: secret, **(added or {})})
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
            poller.poll(store)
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
    args = parser.parse_args(argv)
    store = storage.Store(storage.MemoryTable())
    secret = secrets.token_urlsafe(32)
    server = make_server(api.Api(store, secret=secret, api_key=os.environ.get("YOUTUBE_API_KEY", "")),
                         secret, args.port, args.place)
    print(f"http://127.0.0.1:{server.server_address[1]}", flush=True)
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
