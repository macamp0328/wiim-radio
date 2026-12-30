"""Is the public site well? Reads only, and changes nothing (#94).

    python3 -m hosted.check_site                        the live site; asks for its password, if it wants one
    python3 -m hosted.check_site --site https://x.pages.dev      another address. The Pages project's own says WRONG for the
                                                        door once ONAIR_CHECK_SECRET is in force (#310): ask the domain
    python3 -m hosted.check_site --streams              only the stations' streams: no site needed
    python3 -m hosted.check_site --no-aws               do not ask the `aws` command for the Function URL and the door
    python3 -m hosted.check_site --door open            the door is meant to be open (or `password`): do not ask AWS that

It tells whether the page comes with its headers, the files that programs look for are ours (robots.txt and its like), the door is the way it is meant to be, a
header made up by a visitor is thrown away, AWS refuses a caller that skips Cloudflare, the poller ran in
the last two minutes, every station has data and a schedule, and every stream the page plays stays on https
all the way through its redirects, asked as Chrome on Android and as Safari on iPhone (a page on https may not play
anything else, and a host may answer each browser differently).

**The door** (`python3 -m hosted.deploy open`, #280). Which way it is meant to be is asked of AWS, never of the site: one
that is open by mistake would say that it is open. When AWS cannot be asked it counts as shut, so an open one is WRONG.

The password is typed and never shown, is used for one login, and the session is ended afterwards. The
Function URL is asked of AWS and never printed. Exit code 1 when anything is wrong.
"""
import argparse
import calendar
import getpass
import http.client
import json
import re
import ssl
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable, List, Mapping, NamedTuple, Optional, Tuple
from urllib.parse import urljoin, urlsplit

from hosted import api, auth, deploy
from onair import schedule
from onair.stations import STATIONS

# Written once, in the page's own folder: its build reads it too (web/vite.hosted.ts).
SITE = json.loads((Path(__file__).resolve().parent.parent / "web" / "site.json").read_text(encoding="utf-8"))["address"]
FRESH = 120             # seconds: the poller runs every 60
REDIRECTS = 6
NO_SELLER = "placeholder.example.com, placeholder, DIRECT, placeholder"       # IAB ads.txt 1.1, 3.2.1: nobody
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
          most: int = 2_000_000, secure: Optional[ssl.SSLContext] = None) -> Reply:
    """One request, following nothing."""
    parts = urlsplit(url)
    began = time.monotonic()
    connection = (http.client.HTTPSConnection(parts.netloc, timeout=20, context=secure) if parts.scheme == "https"
                  else http.client.HTTPConnection(parts.netloc, timeout=20))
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
def as_browsers_do(url: str, **how) -> Reply:
    """`fetch`, with the ciphers OpenSSL offers by itself and not Python's shorter list.

    WMSE's host only speaks the older key exchange (AES256-GCM-SHA384 over TLS 1.2), which Python leaves out and every
    browser and the WiiM still take: with Python's list the check called a stream broken that everybody can play. The
    certificate and the host's name are checked as strictly as ever. For streams only: nothing secret is sent to one.
    """
    secure = ssl.create_default_context()
    secure.set_ciphers("DEFAULT")
    return fetch(url, secure=secure, **how)


def stream(url: str, get: Fetch = as_browsers_do, agent: Mapping[str, str] = AGENT) -> str:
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


def check_streams(report: Report, streams: List[Tuple[str, str]], get: Fetch = as_browsers_do) -> None:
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
    check_tv(report, site, get)
    if site.startswith("https://"):
        plain = get(f"http://{urlsplit(site).netloc}/")
        report.line(plain.status in (301, 307, 308) and plain.headers.get("Location", "").startswith("https://"),
                    "http leads to https", f"status {plain.status}; turn on Always Use HTTPS in Cloudflare")


def check_files(report: Report, site: str, get: Fetch = fetch, clock: Callable[[], float] = time.time) -> None:
    """The files that programs look for, and the privacy page (web/hosted/). Asked by hand only, never after a deploy:
    a radio that plays is not taken back for one of these."""
    def text(path: str) -> str:
        reply = get(f"{site}/{path}")
        return reply.body.decode("utf-8", "replace") if reply.status == 200 else ""
    # Cloudflare writes lines of its own above ours (docs/going-live.md, step 8), and answers with them alone when ours is gone.
    # So this looks for our own first line.
    report.line("# On Air:" in text("robots.txt"), "robots.txt is ours", "is only Cloudflare's own there?")
    for path in ("ads.txt", "app-ads.txt"):
        sellers = [line for line in text(path).splitlines() if line.strip() and not line.startswith("#")]
        report.line(sellers == [NO_SELLER], f"{path} says that nobody sells adverts here", "; ".join(sellers) or "it is not there")
    ends = re.search(r"^Expires: (\d{4}-\d\d-\d\d)T", text(".well-known/security.txt"), re.M)
    left = (calendar.timegm(time.strptime(ends.group(1), "%Y-%m-%d")) - clock()) / 86400 if ends else 0
    report.line(left > 30, "security.txt is good for a while yet",
                f"{left:.0f} days left; put the site up again and it gets a new date" if ends else "it is not there, or has no date")
    for path, wanted in (("gpc.json", '"gpc": true'), ("tdmrep.json", '"tdm-reservation": 1')):
        report.line(wanted in text(f".well-known/{path}"), f".well-known/{path} is there")
    report.line("Nothing sold" in text("privacy"), "the privacy page answers")


def check_tv(report: Report, site: str, get: Fetch = fetch) -> None:
    """The page a TV opens when somebody casts to it (#334). A build from before it, put back, has none: that is well."""
    page = get(f"{site}/tv")
    if page.status == 404:
        report.say("       (this build has no page for a TV)")
        return
    if not report.line(page.status == 200 and b'id="google-player"' in page.body, "the TV's page answers", f"status {page.status}"):
        return
    policy = page.headers.get_all("Content-Security-Policy") or []
    report.line(len(policy) == 1 and policy[0].count("default-src") == 1 and "https://www.gstatic.com/cast/" in policy[0],
                "it may run Google's Cast script, and has no second policy that forbids it", "; ".join(policy) or "no policy")
    report.line("noindex" in page.headers.get("X-Robots-Tag", ""), "no search engine lists it")


# what else a listener's page reads, and what a visitor could make up. A proxy that let the headers through would send a
# wrong secret, and AWS would say 403
READS = ("/api/guide", "/api/status", "/api/history/1", "/api/version", "/api/saved")
FORGED = {api.PROXY_HEADER: "made-up", api.ADDRESS_HEADER: "192.0.2.1", "Cookie": f"{auth.COOKIE}=9999999999.made-up"}


def check_door(report: Report, site: str, door: str, get: Fetch = fetch, clock: Callable[[], float] = time.time,
               ours: bool = True) -> bool:
    """Whether the API is there at all, and its door the way it is meant to be: open only when `door` says just that.
    `ours`: the site should run this very code. One that was put back may have other stations and fewer routes. (The lock
    needs no such care: it is asked before the route, so it says 401 to a route it does not have.)"""
    return check_open(report, site, get, clock, ours) if door == auth.OPEN else check_lock(report, site, get)


def check_open(report: Report, site: str, get: Fetch = fetch, clock: Callable[[], float] = time.time, ours: bool = True) -> bool:
    first = get(f"{site}/api/now")
    now = first.json()
    if not report.line(first.status == 200, "the door is open, as it should be", f"/api/now says {first.status} {now.get('error', '')}"):
        return False
    names = {row.get("name") for row in now.get("stations") or []}
    if ours:
        missing = [st.name for st in STATIONS if st.name not in names]
        report.line(not missing, "it has every station", f"not {', '.join(missing)}")
    else:
        report.line(bool(names), "it has stations", "it has none")
    check_fresh(report, now, clock)
    for path in READS if ours else ():
        status = get(site + path).status
        report.line(status == 200, f"{path} is open too", f"it says {status}")
    status = get(f"{site}/api/now", headers=FORGED).status
    report.line(status == 200, "made-up headers and cookies change nothing", f"it says {status}")
    return True


def check_fresh(report: Report, now: Mapping[str, Any], clock: Callable[[], float]) -> None:
    late = clock() - (now.get("updated") or 0)
    report.line(late <= FRESH, "the poller ran in the last two minutes",
                f"last {late / 60:.0f} minutes ago" if now.get("updated") else "it has not run")


def check_lock(report: Report, site: str, get: Fetch = fetch) -> bool:
    first = get(f"{site}/api/now")
    said = first.json()
    if not report.line(first.status == 401 and bool(said.get("asleep")), "the lock is shut without a password",
                       "it is OPEN, and nothing says that it should be" if first.status == 200 else
                       f"/api/now says {first.status} {said.get('error', '')}"):
        return False
    report.line(not any(st.name.encode() in first.body for st in STATIONS), "and names no station")
    for path in READS:
        status = get(site + path).status
        report.line(status == 401, f"{path} is shut too", f"it says {status}")
    status = get(f"{site}/api/now", headers=FORGED).status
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
    """What someone who has the password gets. Returns the streams the site gives out."""
    login = get(f"{site}/api/auth/login", "POST", {"password": password})
    cookie = (login.headers.get("Set-Cookie") or "").split(";")[0]
    if not report.line(login.status == 200 and cookie.startswith(auth.COOKIE), "the password opens it",
                       f"{login.status} {login.json().get('error', '')}"):
        return []
    report.say(f"       (it took {login.seconds:.1f} s, most of it the hashing)")
    inside = {"Cookie": cookie}
    try:
        now = get(f"{site}/api/now", headers=inside).json()
        check_fresh(report, now, clock)
        return check_data(report, site, now, inside, get)
    finally:
        get(f"{site}/api/auth/logout", "POST", {}, inside)


def check_data(report: Report, site: str, now: Mapping[str, Any], headers: Optional[Mapping[str, str]] = None,
               get: Fetch = fetch) -> List[Tuple[str, str]]:
    """Every station's feed and schedule. Returns the streams the site gives out."""
    rows = {row["name"]: row for row in now.get("stations", [])}
    status = get(f"{site}/api/status", headers=headers).json()
    feeds = {row["name"]: row for row in status.get("feeds", [])}
    for st in STATIONS:
        feed = feeds.get(st.name, {})
        plan = feed.get("guide")
        report.line(st.name in rows and feed.get("state") in ("ok", "stale"), f"data: {st.name}",
                    f"its feed is {feed.get('state', 'missing')}")
        if plan and plan.get("state") != "none":     # reading one needs the time zones, so this shows AWS has them
            reader = schedule.Guide.reader(st)
            # As in `dashboard.py --check` (#353): a guide that lists only what has begun may rightly hold no show.
            nobody_on = bool(reader and reader.past_only) and plan.get("state") == "ok" and not plan.get("shows")
            report.line(nobody_on or bool(plan.get("shows")), f"schedule: {st.name}" + (", nobody on air" if nobody_on else ""),
                        plan.get("error") or "no shows yet")
    report.say(f"       (listener's place: {'known' if now.get('listener') else 'not known'}; "
               f"code {status.get('version', {}).get('commit') or 'unknown'})")
    return [(name, row.get("url", "")) for name, row in rows.items()]


def on_aws() -> Optional[dict]:
    """The site's settings on AWS. None when this computer is not signed in there."""
    try:
        return deploy.Deploy().stack(deploy.SITE)
    except deploy.Stop:
        return None


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m hosted.check_site", description="Is the public site well? Reads only.")
    parser.add_argument("--site", default=SITE)
    parser.add_argument("--streams", action="store_true", help="only the stations' streams")
    parser.add_argument("--no-aws", action="store_true", help="do not ask the aws command for the Function URL and the door")
    parser.add_argument("--door", choices=[auth.OPEN, deploy.SHUT], help="which way it is meant to be; without it AWS is asked")
    args = parser.parse_args(argv)
    site, report = args.site.rstrip("/"), Report()
    streams = [(st.name, st.page_url) for st in STATIONS]
    if not args.streams:
        aws = None if args.no_aws else on_aws()
        door, password = args.door or deploy.wanted_door(aws), ""
        if not (aws or args.door):
            print("Not known from AWS which way the door is meant to be, so it counts as shut. If it is open on purpose: --door open")
        if door != auth.OPEN and sys.stdin.isatty():
            password = getpass.getpass("The site's password (nothing shows; Enter to leave that part out): ")
        try:
            check_page(report, site)
            check_files(report, site)
            if check_door(report, site, door, fetch):
                if door == auth.OPEN:
                    streams = check_data(report, site, fetch(f"{site}/api/now").json(), get=fetch) or streams
                elif password:
                    streams = check_radio(report, site, password) or streams
                else:
                    report.skip("the poller, the stations and the schedules", "no password was given")
        except (OSError, http.client.HTTPException) as e:
            report.line(False, site, f"did not answer ({type(e).__name__})")
        address = aws["outputs"].get("ApiUrl") if aws else None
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
