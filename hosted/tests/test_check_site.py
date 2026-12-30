"""The check of the live site, against made-up answers."""
import contextlib
import io
import json
import ssl
import time
import unittest
from email.message import Message
from pathlib import Path
from unittest import mock

from hosted import api, auth, check_site, store
from hosted.check_site import Reply
from onair.stations import SHELF, STATIONS

SITE = "https://radio.example"
NOW = 1_800_000_000.0


def reply(status=200, body=b"", seconds=0.1, **headers):
    found = Message()
    for name, value in headers.items():
        found[name.replace("_", "-")] = value
    return Reply(status, found, body if isinstance(body, bytes) else json.dumps(body).encode(), seconds)


def sound():
    return reply(body=b"xx", Content_Type="audio/mpeg")


class Address(unittest.TestCase):
    def test_it_is_the_one_the_page_is_built_with(self):
        written = json.loads((Path(__file__).resolve().parents[2] / "web" / "site.json").read_text(encoding="utf-8"))
        self.assertEqual(check_site.SITE, written["address"])
        self.assertRegex(check_site.SITE, r"^https://[^/]+$")


class Streams(unittest.TestCase):
    def wrong(self, answers, url="https://a.example/live"):
        return check_site.stream(url, lambda url, **_: answers[url])

    def test_https_all_the_way_or_not(self):
        self.assertEqual(self.wrong({"https://a.example/live": sound()}), "")
        self.assertEqual(self.wrong({"https://a.example/live": reply(302, Location="/other"),
                                     "https://a.example/other": sound()}), "")
        self.assertIn("http://b.example", self.wrong({"https://a.example/live": reply(302, Location="http://b.example/x")}))
        self.assertIn("http://a.example", self.wrong({}, "http://a.example/live"))

    def test_what_is_not_sound(self):
        for answer in (reply(404), reply(body=b"<html>", Content_Type="text/html"), reply(Content_Type="audio/mpeg"),
                       reply(302, Location="/live")):
            self.assertTrue(self.wrong({"https://a.example/live": answer}))

        def silent(url, **_):
            raise TimeoutError
        self.assertIn("did not answer", check_site.stream("https://a.example/live", silent))

    def test_a_host_that_sends_only_safari_to_http_is_found(self):
        def get(url, headers=None, **_):
            if "iPhone" in headers["User-Agent"] and "?" not in url:
                return reply(302, Location="http://a.example/live?x=1")
            return sound()
        lines = []
        check_site.check_streams(check_site.Report(lines.append), [("Bad", "https://a.example/live"),
                                                                    ("Good", "https://a.example/live?x=1")], get)
        self.assertIn("WRONG  stream: Bad: as Safari on iPhone, leads to http://a.example", lines[0])
        self.assertEqual(lines[1], "ok     stream: Good")

    def test_the_ciphers_browsers_take_are_offered_and_the_certificate_is_still_checked(self):
        with mock.patch.object(check_site, "fetch", return_value=sound()) as asked:
            self.assertEqual(check_site.stream("https://a.example/live"), "")
        secure = asked.call_args.kwargs["secure"]
        self.assertIn("AES256-GCM-SHA384", {c["name"] for c in secure.get_ciphers()})      # WMSE's only one
        self.assertEqual((secure.verify_mode, secure.check_hostname), (ssl.CERT_REQUIRED, True))
        self.assertEqual(secure.minimum_version, ssl.create_default_context().minimum_version)      # no looser than usual

    def test_the_streams_alone_are_asked_at_the_addresses_the_page_plays(self):
        with mock.patch.object(check_site, "check_streams") as checked, mock.patch("builtins.print"):
            check_site.main(["--streams"])
        self.assertEqual(checked.call_args[0][1], [(s.name, s.page_url) for s in STATIONS])


class Site(unittest.TestCase):
    def setUp(self):
        self.lines = []
        self.report = check_site.Report(self.lines.append)
        self.calls = []

    def bad(self):
        return [line for line in self.lines if line.startswith("WRONG")]

    def get(self, answers):
        def get(url, method="GET", body=None, headers=None, most=0):
            self.calls.append((method, url, body, dict(headers or {})))
            found = answers.get(url.removeprefix(SITE), reply(401, {"ok": False}))
            return found
        return get

    def test_the_files_that_programs_look_for(self):
        ours = Path(__file__).resolve().parents[2] / "web" / "hosted"
        soon = time.strftime("%Y-%m-%dT00:00:00Z", time.gmtime(NOW + 300 * 86400))

        def files(**changed):
            answers = {f"/{name}": (ours / name).read_text(encoding="utf-8") for name in (
                "robots.txt", "ads.txt", "app-ads.txt", ".well-known/gpc.json", ".well-known/tdmrep.json")}
            answers["/privacy"] = (ours / "privacy.html").read_text(encoding="utf-8")
            answers["/.well-known/security.txt"] = f"Expires: {soon}\n"
            return {path: reply(body=text.encode()) for path, text in {**answers, **changed}.items()}

        def wrong(answers):
            self.lines.clear()
            check_site.check_files(self.report, SITE, self.get(answers), lambda: NOW)
            return self.bad()
        self.assertEqual(wrong(files()), [])
        self.assertEqual(len(wrong({})), 7)
        cloudflares = "# As a condition of accessing this website...\n\nUser-agent: GPTBot\nDisallow: /\n"
        self.assertIn("robots.txt", wrong(files(**{"/robots.txt": cloudflares}))[0])
        self.assertEqual(wrong(files(**{"/robots.txt": cloudflares + (ours / "robots.txt").read_text(encoding="utf-8")})), [])
        self.assertIn("ads.txt", wrong(files(**{"/ads.txt": "google.com, pub-1, DIRECT\n"}))[0])
        late = time.strftime("%Y-%m-%dT00:00:00Z", time.gmtime(NOW + 20 * 86400))
        self.assertIn("days left", wrong(files(**{"/.well-known/security.txt": f"Expires: {late}\n"}))[0])

    def test_a_shut_lock_is_well_and_an_open_or_talkative_one_is_not(self):
        asleep = reply(401, {"asleep": [{"slot": 1}]})
        self.assertTrue(check_site.check_lock(self.report, SITE, self.get({"/api/now": asleep})))
        self.assertEqual(self.bad(), [])
        check_site.check_lock(self.report, SITE, self.get({"/api/now": asleep, "/api/guide": reply(200, {})}))
        self.assertEqual(len(self.bad()), 1)
        named = reply(401, {"asleep": [{"slot": 1, "name": STATIONS[0].name}]})
        check_site.check_lock(self.report, SITE, self.get({"/api/now": named}))
        self.assertEqual(len(self.bad()), 2)
        self.assertFalse(check_site.check_lock(self.report, SITE, self.get({"/api/now": reply(200, {"stations": []})})))

    def open_site(self, updated=NOW - 40, **more):
        answers = {path: reply(200, {}) for path in check_site.READS}
        return {**answers, **self.answers(updated), **more}

    def door(self, answers, door):
        self.lines.clear()
        self.report.wrong = 0
        check_site.check_door(self.report, SITE, door, self.get(answers), lambda: NOW)
        return self.report.wrong

    def test_an_open_site_is_well_only_when_it_should_be_open(self):
        self.assertEqual(self.door(self.open_site(), "open"), 0)
        for door in ("password", "", "Open", "nonsense"):       # whatever is not known counts as shut
            self.assertEqual(self.door(self.open_site(), door), 1)
            self.assertIn("it is OPEN", self.lines[0])

    def test_a_shut_site_that_should_be_open_is_wrong(self):
        asleep = {"/api/now": reply(401, {"asleep": [{"slot": 1}]})}
        self.assertEqual(self.door(asleep, "open"), 1)
        self.assertEqual(self.door(asleep, "password"), 0)

    def test_an_open_site_that_is_broken_is_told_from_a_good_one(self):
        half = reply(200, {"updated": NOW, "stations": [{"name": STATIONS[0].name}]})
        for broken in ({"updated": NOW - 600}, {"updated": 0}, {"/api/now": half}, {"/api/guide": reply(500, {})},
                       {"/api/now": reply(503, {})}, {"/api/now": reply(200, b"<html>")}, {"/api/status": reply(401, {})}):
            self.assertGreaterEqual(self.door(self.open_site(**broken), "open"), 1, broken)

    def test_the_lock_answers_for_a_route_the_site_does_not_have(self):
        app = api.Api(store.Store(store.MemoryTable()), auth.Gate(None, auth.hash_password("x", log_n=14), "k" * 40), secret="s")

        def get(url, method="GET", headers=None, **_):
            sent = {**(headers or {}), api.PROXY_HEADER: "s"}      # as the proxy writes it over
            out = app.handle({"rawPath": url.removeprefix(SITE), "headers": sent, "requestContext": {"http": {"method": method}}})
            return reply(out["statusCode"], json.loads(out["body"]))
        with mock.patch.object(check_site, "READS", (*check_site.READS, "/api/brand-new")):
            self.assertTrue(check_site.check_lock(self.report, SITE, get))
        self.assertEqual(self.bad(), [])

    def test_a_proxy_that_lets_made_up_headers_through_is_found_on_an_open_site(self):
        well = self.get(self.open_site())

        def get(url, headers=None, **more):
            return reply(403, {}) if headers and api.PROXY_HEADER in headers else well(url, headers=headers, **more)
        check_site.check_open(self.report, SITE, get, lambda: NOW)
        self.assertEqual(len(self.bad()), 1)

    def test_the_command_asks_an_open_site_for_no_password_and_aws_which_way_it_should_be(self):
        def run(aws, *argv):
            site = None if aws is None else {"outputs": {}, "parameters": aws}
            get = self.get(self.open_site(updated=time.time()))
            with mock.patch.object(check_site, "fetch", get), mock.patch.object(check_site, "on_aws", lambda: site), \
                    mock.patch.object(check_site, "check_page"), mock.patch.object(check_site, "check_files"), \
                    mock.patch.object(check_site, "check_streams") as streams, \
                    mock.patch.object(check_site.sys, "stdin") as stdin, mock.patch("getpass.getpass", return_value="") as asked, \
                    contextlib.redirect_stdout(io.StringIO()) as said:
                stdin.isatty.return_value = True
                code = check_site.main(["--site", SITE, *argv])
            return code, asked.called, said.getvalue(), streams.called
        code, asked, said, streams = run({"Door": "open"})
        self.assertEqual((code, asked, streams), (0, False, True), said)
        self.assertIn(f"data: {STATIONS[0].name}", said)
        self.assertEqual(run(None, "--door", "open")[:2], (0, False))
        for aws in (None, {}, {"Door": "password"}):
            code, asked, said, _ = run(aws)
            self.assertEqual((code, asked, "it is OPEN" in said), (1, True, True))
            self.assertEqual("counts as shut" in said, aws is None)

    def test_the_page_for_a_tv_is_looked_at_and_an_older_build_without_one_is_well(self):
        google = "default-src 'none'; script-src 'self' https://www.gstatic.com/cast/sdk/libs/"
        body = b'<video id="google-player" hidden></video>'
        good = reply(body=body, Content_Security_Policy=google, X_Robots_Tag="noindex")

        def wrong(answer):
            self.lines.clear()
            check_site.check_tv(self.report, SITE, self.get({"/tv": answer}))
            return len(self.bad())
        self.assertEqual(wrong(good), 0)
        self.assertEqual(wrong(reply(404)), 0)
        self.assertEqual(wrong(reply(500)), 1)
        self.assertEqual(wrong(reply(body=b'<div id="root">')), 1)
        # both policies at once, sent as one line or as two: the strict one would stop Google's script
        self.assertEqual(wrong(reply(body=body, Content_Security_Policy=f"default-src 'none', {google}", X_Robots_Tag="noindex")), 1)
        good.headers["Content-Security-Policy"] = "default-src 'none'"
        self.assertEqual(wrong(good), 1)

    def test_only_the_apis_own_refusal_counts(self):
        def after(answer):
            self.report.wrong = 0
            check_site.check_direct(self.report, "https://aws.example/", lambda url, **_: answer)
            return self.report.wrong
        self.assertEqual(after(reply(403, {"ok": False, "error": "Not allowed"})), 0)
        self.assertEqual(after(reply(403, {"Message": "Forbidden"})), 2)    # AWS shuts Cloudflare out too
        self.assertEqual(after(reply(200, {})), 2)

    def answers(self, updated=NOW - 40, state="ok", shows=5):
        return {
            "/api/auth/login": reply(200, {"ok": True}, Set_Cookie=f"{auth.COOKIE}=1.x; Path=/"),
            "/api/auth/logout": reply(200, {"ok": True}),
            "/api/now": reply(200, {"updated": updated, "stations": [{"name": s.name, "url": s.page_url} for s in STATIONS]}),
            "/api/status": reply(200, {"feeds": [{"name": s.name, "state": state,
                                                  "guide": {"state": "ok" if shows else "failing", "shows": shows, "error": ""}} for s in STATIONS]})}

    def radio(self, **how):
        return check_site.check_radio(self.report, SITE, "a password", self.get(self.answers(**how)), lambda: NOW)

    def test_a_radio_that_is_well(self):
        self.assertEqual(self.radio(), [(s.name, s.page_url) for s in STATIONS])
        self.assertEqual(self.bad(), [])
        self.assertTrue(self.calls[-1][1].endswith("/api/auth/logout"))
        self.assertNotIn("a password", "\n".join(self.lines))

    def test_a_poller_that_stopped_and_stations_without_data(self):
        self.radio(updated=NOW - 600)
        self.assertEqual(len(self.bad()), 1)
        self.radio(state="failing", shows=0)
        self.assertEqual(len(self.bad()), 1 + 2 * len(STATIONS))
        self.assertTrue(self.calls[-1][1].endswith("/api/auth/logout"))

    def guide_of(self, start, **guide):
        """The wrong lines for one station, on the air or on the shelf, when its guide says this."""
        st = next(s for s in STATIONS + SHELF if s.name.startswith(start))
        status = reply(200, {"feeds": [{"name": st.name, "state": "ok", "guide": guide}]})
        now = {"stations": [{"name": st.name, "url": st.page_url}]}
        self.lines.clear()
        with mock.patch.object(check_site, "STATIONS", [st]):
            check_site.check_data(self.report, SITE, now, get=self.get({"/api/status": status}))
        return len(self.bad())

    def test_nobody_on_air_is_well_only_where_the_guide_lists_what_has_begun(self):
        self.assertEqual(self.guide_of("WXYC", state="ok", shows=0, error=""), 0)
        self.assertIn("nobody on air", "\n".join(self.lines))
        self.assertEqual(self.guide_of("WXYC", state="failing", shows=0, error="no shows found"), 1)
        self.assertEqual(self.guide_of("KEXP", state="ok", shows=0, error=""), 1)
        self.assertEqual(self.guide_of("KEXP", state="ok", shows=5, error=""), 0)

    def test_a_wrong_password_ends_it(self):
        self.assertEqual(check_site.check_radio(self.report, SITE, "x", self.get({}), lambda: NOW), [])
        self.assertEqual(len(self.calls), 1)


if __name__ == "__main__":
    unittest.main()
