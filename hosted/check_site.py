"""Is the public site well? Reads only, and changes nothing (#94).

    python3 -m hosted.check_site                        the live site; asks for its password
    python3 -m hosted.check_site --site https://x.pages.dev
    python3 -m hosted.check_site --streams              only the stations' streams: no site needed
    python3 -m hosted.check_site --no-aws               do not ask the `aws` command for the Function URL

It tells whether the page comes with its headers, the lock is shut to someone without the password, a
header made up by a visitor is thrown away, AWS refuses a caller that skips Cloudflare, the poller ran in
the last two minutes, every station has data and a schedule, and every stream the page plays stays on https
all the way through its redirects, asked as Chrome on Android and as Safari on iPhone (a page on https may not play
anything else, and a host may answer each browser differently).

The password is typed and never shown, is used for one login, and the session is ended afterwards. The
Function URL is asked of AWS and never printed. Exit code 1 when anything is wrong.
"""
import argparse
import getpass
import http.client
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable, List, Mapping, NamedTuple, Optional, Tuple
from urllib.parse import urljoin, urlsplit

from hosted import api, auth, deploy
from onair.stations import STATIONS

# Written once, in the page's own folder: its build reads it too (web/vite.hosted.ts).
SITE = json.loads((Path(__file__).resolve().parent.parent / "web" / "site.json").read_text(encoding="utf-8"))["address"]
FRESH = 120             # seconds: the poller runs every 60
REDIRECTS = 6
AGENT = {"User-Agent": "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36"}
SAFARI = {"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"}
BROWSERS = (("Chrome on Android", AGENT), ("Safari on iPhone", SAFARI))


class Reply(NamedTuple):
    status: int
    headers: http.client.HTTPMessage
    body: bytes
    seconds: float

    def json(self) -> dict:
        try:
            found = json.loads(self.body)
        except ValueError:
            return {}
        return found if isinstance(found, dict) else {}


Fetch = Callable[..., Reply]


def fetch(url: str, method: str = "GET", body: Optional[dict] = None, headers: Optional[Mapping[str, str]] = None,
          most: int = 2_000_000) -> Reply:
    """One request, following nothing."""
    parts = urlsplit(url)
    kind = http.client.HTTPSConnection if parts.scheme == "https" else http.client.HTTPConnection
    began = time.monotonic()
    connection = kind(parts.netloc, timeout=20)
    try:
        sent = {**AGENT, **({"Content-Type": "application/json"} if body is not None else {}), **(headers or {})}
        connection.request(method, (parts.path or "/") + (f"?{parts.query}" if parts.query else ""),
                           None if body is None else json.dumps(body), sent)
        answer = connection.getresponse()
        return Reply(answer.status, answer.headers, answer.read(most), time.monotonic() - began)
    finally:
        connection.close()


class Report:
    def __init__(self, say: Callable[[str], None] = print):
        self.say, self.wrong, self.skipped = say, 0, 0

    def line(self, good: bool, what: str, why: str = "") -> bool:
        self.wrong += not good
        self.say(f"{'ok   ' if good else 'WRONG'}  {what}" + (f": {why}" if why and not good else ""))
        return good

    def skip(self, what: str, why: str) -> None:
        self.skipped += 1
        self.say(f"  ?    {what}: not checked, {why}")


# ---- the streams -------------------------------------------------------------------
def stream(url: str, get: Fetch = fetch, agent: Mapping[str, str] = AGENT) -> str:
    """What is wrong with a stream's address for a page on https, asked as `agent`, or ""."""
    for _ in range(REDIRECTS):
        if urlsplit(url).scheme != "https":
            return f"leads to {urlsplit(url).scheme}://{urlsplit(url).netloc}, which a page on https may not play"
        try:
            reply = get(url, headers=agent, most=2048)
        except (OSError, http.client.HTTPException) as e:
            return f"{urlsplit(url).netloc} did not answer ({type(e).__name__})"
        if reply.status in (301, 302, 303, 307, 308) and reply.headers.get("Location"):
            url = urljoin(url, reply.headers["Location"])
            continue
        kind = reply.headers.get("Content-Type", "")
        if reply.status not in (200, 206):
            return f"answered {reply.status}"
        return "" if kind.startswith("audio/") and reply.body else f"sends {kind or 'nothing named'}, not sound"
    return "goes round in redirects"


def check_streams(report: Report, streams: List[Tuple[str, str]], get: Fetch = fetch) -> None:
    def asked(one: Tuple[str, str]) -> str:
        found = ((browser, stream(one[1], get, agent)) for browser, agent in BROWSERS)
        return next((f"as {browser}, {wrong}" for browser, wrong in found if wrong), "")

    with ThreadPoolExecutor(len(streams) or 1) as pool:
        for (name, _), wrong in zip(streams, pool.map(asked, streams)):
            report.line(not wrong, f"stream: {name}", wrong)


# ---- the site ----------------------------------------------------------------------
def check_page(report: Report, site: str, get: Fetch = fetch) -> None:
    page = get(f"{site}/")
    text = page.body.decode("utf-8", "replace")
    if not report.line(page.status == 200 and '<div id="root">' in text, "the page answers", f"status {page.status}"):
        return
    report.line("default-src 'none'" in page.headers.get("Content-Security-Policy", ""), "it has its security headers")
    report.line("no-cache" in page.headers.get("Cache-Control", ""), "nobody keeps an old copy of it",
                page.headers.get("Cache-Control", "no Cache-Control"))
    script = re.search(r'src="\./(assets/[^"]+\.js)"', text)
    if report.line(bool(script), "it names its script"):
        kept = get(f"{site}/{script.group(1)}").headers.get("Cache-Control", "")
        report.line("immutable" in kept, "its script is kept for long", kept or "no Cache-Control")
    missing = get(f"{site}/assets/missing.js")
    report.line(missing.status == 404 and "immutable" not in missing.headers.get("Cache-Control", ""),
                "a file that is not there is a 404 that nobody keeps", f"status {missing.status}")
    if site.startswith("https://"):
        plain = get(f"http://{urlsplit(site).netloc}/")
        report.line(plain.status in (301, 307, 308) and plain.headers.get("Location", "").startswith("https://"),
                    "http leads to https", f"status {plain.status}; turn on Always Use HTTPS in Cloudflare")


def check_lock(report: Report, site: str, get: Fetch = fetch) -> bool:
    """Whether the API is there at all, and shut."""
    first = get(f"{site}/api/now")
    said = first.json()
    if not report.line(first.status == 401 and bool(said.get("asleep")), "the lock is shut without a password",
                       f"/api/now says {first.status} {said.get('error', '')}"):
        return False
    report.line(not any(st.name.encode() in first.body for st in STATIONS), "and names no station")
    for path in ("/api/guide", "/api/status", "/api/history/1", "/api/version", "/api/saved"):
        status = get(site + path).status
        report.line(status == 401, f"{path} is shut too", f"it says {status}")
    # a proxy that let these through would send a wrong secret, and AWS would say 403
    forged = {api.PROXY_HEADER: "made-up", api.ADDRESS_HEADER: "192.0.2.1", "Cookie": f"{auth.COOKIE}=9999999999.made-up"}
    status = get(f"{site}/api/now", headers=forged).status
    report.line(status == 401, "made-up headers and cookies change nothing", f"it says {status}")
    return True


def check_direct(report: Report, address: str, get: Fetch = fetch) -> None:
    """AWS asked without Cloudflare. Its own 403 would mean that Cloudflare is shut out as well."""
    for headers, who in (({}, "a caller that skips Cloudflare"), ({api.PROXY_HEADER: "made-up"}, "one with a made-up secret")):
        reply = get(address.rstrip("/") + "/api/now", headers=headers)
        report.line(reply.status == 403 and reply.json().get("error") == "Not allowed", f"AWS refuses {who}",
                    f"it says {reply.status}")


def check_radio(report: Report, site: str, password: str, get: Fetch = fetch,
                clock: Callable[[], float] = time.time) -> List[Tuple[str, str]]:
    """What someone who is let in gets. Returns the streams the site gives out."""
    login = get(f"{site}/api/auth/login", "POST", {"password": password})
    cookie = (login.headers.get("Set-Cookie") or "").split(";")[0]
    if not report.line(login.status == 200 and cookie.startswith(auth.COOKIE), "the password opens it",
                       f"{login.status} {login.json().get('error', '')}"):
        return []
    report.say(f"       (it took {login.seconds:.1f} s, most of it the hashing)")
    inside = {"Cookie": cookie}
    try:
        now = get(f"{site}/api/now", headers=inside).json()
        late = clock() - (now.get("updated") or 0)
        report.line(late <= FRESH, "the poller ran in the last two minutes",
                    f"last {late / 60:.0f} minutes ago" if now.get("updated") else "it has not run")
        rows = {row["name"]: row for row in now.get("stations", [])}
        status = get(f"{site}/api/status", headers=inside).json()
        feeds = {row["name"]: row for row in status.get("feeds", [])}
        for st in STATIONS:
            feed = feeds.get(st.name, {})
            plan = feed.get("guide")
            report.line(st.name in rows and feed.get("state") in ("ok", "stale"), f"data: {st.name}",
                        f"its feed is {feed.get('state', 'missing')}")
            if plan and plan.get("state") != "none":     # reading one needs the time zones, so this shows AWS has them
                report.line(bool(plan.get("shows")), f"schedule: {st.name}", plan.get("error") or "no shows yet")
        report.say(f"       (listener's place: {'known' if now.get('listener') else 'not known'}; "
                   f"code {status.get('version', {}).get('commit') or 'unknown'})")
        return [(name, row.get("url", "")) for name, row in rows.items()]
    finally:
        get(f"{site}/api/auth/logout", "POST", {}, inside)


def function_url() -> Optional[str]:
    """The API's own address, from AWS. None when this computer is not signed in there."""
    try:
        site = deploy.Deploy().stack(deploy.SITE)
    except deploy.Stop:
        return None
    return site["outputs"].get("ApiUrl") if site else None


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m hosted.check_site", description="Is the public site well? Reads only.")
    parser.add_argument("--site", default=SITE)
    parser.add_argument("--streams", action="store_true", help="only the stations' streams")
    parser.add_argument("--no-aws", action="store_true", help="do not ask the aws command for the Function URL")
    args = parser.parse_args(argv)
    site, report = args.site.rstrip("/"), Report()
    streams = [(st.name, st.page_url) for st in STATIONS]
    if not args.streams:
        password = ""
        if sys.stdin.isatty():
            password = getpass.getpass("The site's password (nothing shows; Enter to leave that part out): ")
        try:
            check_page(report, site)
            if check_lock(report, site):
                if password:
                    streams = check_radio(report, site, password) or streams
                else:
                    report.skip("the poller, the stations and the schedules", "no password was given")
        except (OSError, http.client.HTTPException) as e:
            report.line(False, site, f"did not answer ({type(e).__name__})")
        address = None if args.no_aws else function_url()
        if address:
            try:
                check_direct(report, address)
            except (OSError, http.client.HTTPException) as e:
                report.line(False, "AWS", f"did not answer ({type(e).__name__})")
        else:
            report.skip("AWS refuses callers that skip Cloudflare", "sign in with `aws login` and run this again")
    check_streams(report, streams)
    print(f"\n{report.wrong} wrong, {report.skipped} not checked." if report.wrong or report.skipped else "\nAll well.")
    return 1 if report.wrong else 0


if __name__ == "__main__":
    sys.exit(main())
