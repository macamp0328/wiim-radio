"""The password gate: the hash, the cookie, the count of wrong passwords, and the API behind it. Every
password, hash and key here is made up as the test runs."""
import base64
import contextlib
import io
import json
import re
import secrets
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

from hosted import api, auth, listeners, local, store

NOW = 1_800_000_000
SECRET = secrets.token_urlsafe(32)
KEY = secrets.token_urlsafe(48)
PASSWORD = "caf\u00e9 " + secrets.token_hex(8)
HASH = auth.hash_password(PASSWORD, log_n=14)      # the cheapest a gate takes
TEMPLATE = (Path(__file__).resolve().parents[1] / "template.yaml").read_text(encoding="utf-8")


class Base(unittest.TestCase):
    def setUp(self):
        self.now = NOW
        self.table = store.MemoryTable()
        self.store = store.Store(self.table, clock=lambda: self.now)
        self.api = self.make()
        self.out = io.StringIO()
        quiet = contextlib.redirect_stdout(self.out)
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)

    def gate(self, password_hash=HASH, key=KEY, door=""):
        return auth.Gate(self.store, password_hash, key, clock=lambda: self.now, door=door)

    def make(self, **gate):
        return api.Api(self.store, self.gate(**gate), secret=SECRET, clock=lambda: self.now)

    def ask(self, path, method="GET", body=None, cookie=None, address="203.0.113.7", headers=None, raw=None, **event):
        sent = {api.PROXY_HEADER: SECRET, api.ADDRESS_HEADER: address, "content-type": "application/json", **(headers or {})}
        return self.api.handle({"rawPath": path, "headers": sent, "requestContext": {"http": {"method": method}},
                                "cookies": [cookie] if cookie else [], "body": raw or json.dumps(body or {}), **event})

    def login(self, password=PASSWORD, **more):
        return self.ask("/api/auth/login", "POST", {"password": password}, **more)

    def cookie(self, **more):
        out = self.login(**more)
        self.assertEqual(out["statusCode"], 200, out)
        return out["cookies"][0].split(";")[0]

    def me(self, cookie=None):
        return json.loads(self.ask("/api/auth/me", cookie=cookie)["body"])


class TheHash(unittest.TestCase):
    def test_it_is_salted_and_holds_nothing_a_shell_reads(self):
        other = auth.hash_password(PASSWORD, log_n=14)
        self.assertNotEqual(other, HASH)
        self.assertNotIn(PASSWORD, HASH)
        self.assertRegex(auth.hash_password("x"), r"^scrypt:15:8:1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$")
        pattern = re.search(r'AllowedPattern: "(.+)"', TEMPLATE).group(1)
        self.assertTrue(re.fullmatch(pattern, other))

    def test_the_command_asks_without_showing_and_prints_only_the_hash(self):
        def run(typed, terminal=True, args=("password",)):
            out, err = io.StringIO(), io.StringIO()
            with mock.patch("getpass.getpass", side_effect=list(typed)), mock.patch.object(auth.sys, "stdin") as stdin, \
                    contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                stdin.isatty.return_value = terminal
                return auth.main(list(args)), out.getvalue().strip(), err.getvalue()
        code, printed, said = run([PASSWORD, PASSWORD])
        self.assertEqual((code, said), (0, ""))
        self.assertTrue(auth.Gate(store.Store(store.MemoryTable()), printed, KEY)._right(PASSWORD))
        for typed, terminal in (([PASSWORD, PASSWORD + "x"], True), (["short"], True), ([PASSWORD, PASSWORD], False)):
            code, printed, said = run(typed, terminal)
            self.assertEqual((code, printed), (1, ""))
            self.assertNotIn(PASSWORD, said)
        self.assertGreaterEqual(len(run([], args=["key"])[1]), auth.MIN_KEY)
        self.assertEqual(run([], args=[PASSWORD])[0], 2)           # never taken from the command line


class Shut(Base):
    def test_without_a_hash_or_a_key_nobody_gets_in(self):
        for gate in ({"password_hash": ""}, {"key": ""}, {"key": "short"}, {"password_hash": PASSWORD},
                     {"password_hash": HASH[:-1]}, {"password_hash": HASH.replace(":14:", ":24:")}):
            self.api = self.make(**gate)
            for path, method in (("/api/now", "GET"), ("/api/auth/me", "GET"), ("/api/auth/login", "POST")):
                out = self.ask(path, method, {"password": PASSWORD})
                self.assertEqual((out["statusCode"], json.loads(out["body"])["error"]), (503, "This site is not set up yet"))
        self.assertNotIn(PASSWORD, self.out.getvalue())

    def test_the_handler_is_shut_without_them_and_works_with_them(self):
        def status(**env):
            with mock.patch.object(api, "_api", None), mock.patch.object(api.storage, "open_store", lambda: self.store), \
                    mock.patch.dict("os.environ", {"PROXY_SECRET": SECRET, **env}, clear=True):
                return api.handler({"rawPath": "/api/now", "headers": {api.PROXY_HEADER: SECRET}}, None)["statusCode"]
        self.assertEqual(status(), 503)
        self.assertEqual(status(PASSWORD_HASH=HASH), 503)
        self.assertEqual(status(COOKIE_KEY=KEY), 503)
        self.assertEqual(status(PASSWORD_HASH=HASH, COOKIE_KEY=KEY), 401)

    def test_the_proxys_secret_comes_first(self):
        cookie = self.cookie()
        for path, method in (("/api/now", "GET"), ("/api/auth/me", "GET"), ("/api/auth/login", "POST")):
            self.assertEqual(self.ask(path, method, cookie=cookie, headers={api.PROXY_HEADER: "wrong"})["statusCode"], 403)


class Locked(Base):
    def test_every_other_route_needs_the_cookie(self):
        routes = [("GET", p) for p in ("/api/now", "/api/guide", "/api/history/1", "/api/status", "/api/version", "/api/saved",
                                       "/api/nothing", "/", "/api/auth", "/api/auth/login", "/api/auth/me/")]
        routes += [("POST", p) for p in ("/api/share", "/api/save", "/api/play/1", "/api/auth/me")]
        cookie = self.cookie()
        for method, path in routes:
            out = self.ask(path, method)
            answer = json.loads(out["body"])
            answer.pop("asleep", None) if path == "/api/now" else None
            self.assertEqual((out["statusCode"], answer), (401, {"ok": False, "error": "The password is needed"}), (method, path))
            self.assertNotEqual(self.ask(path, method, cookie=cookie)["statusCode"], 401, (method, path))

    def test_the_locked_page_is_told_the_place_and_colour_of_every_key_and_no_more(self):
        asleep = json.loads(self.ask("/api/now")["body"])["asleep"]
        self.assertEqual([key["slot"] for key in asleep], [st.slot for st in self.api.stations])
        for key, st in zip(asleep, self.api.stations):
            look = st.look()
            self.assertEqual(key, {"slot": st.slot, "hue": look["hue"], "lightness": look["lightness"]})

    def test_the_right_password_lets_this_browser_in_for_thirty_days(self):
        out = self.login()
        self.assertEqual((out["statusCode"], json.loads(out["body"])), (200, {"ok": True}))
        given, *rules = out["cookies"][0].split("; ")
        self.assertEqual(rules, ["Path=/", "Max-Age=2592000", "HttpOnly", "Secure", "SameSite=Lax"])
        self.assertEqual((self.me(), self.me(given)), ({"authenticated": False, "mode": "passphrase"},
                                                      {"authenticated": True, "mode": "passphrase"}))
        self.now += auth.SESSION_SECONDS - 1
        self.assertEqual(self.ask("/api/now", cookie=given)["statusCode"], 200)
        self.now += 1
        self.assertEqual(self.ask("/api/now", cookie=given)["statusCode"], 401)

    def test_the_cookie_is_found_among_others_and_in_the_header(self):
        cookie = self.cookie()
        for sent in ({"cookies": ["a=b", cookie]}, {"cookies": [f"a=b; {cookie}"]},
                     {"cookies": None, "headers": {"cookie": f'odd="; {auth.COOKIE}=old.x; {cookie}'}}):
            self.assertEqual(self.ask("/api/now", **sent)["statusCode"], 200, sent)

    def test_a_cookie_that_was_changed_or_made_up_is_refused(self):
        name, _, value = self.cookie().partition("=")
        expires, _, signature = value.partition(".")
        later = str(int(expires) + 1)
        for bad in ("", ".", expires, f"{expires}.", f"{later}.{signature}", f"0{expires}.{signature}", f"{expires}.{signature}x",
                    f"{expires}.{signature[:-1]}", f"-1.{signature}", f"{expires}.caf\u00e9", f"\u0661.{signature}", "9" * 5000 + ".x"):
            self.assertEqual(self.ask("/api/now", cookie=f"{name}={bad}")["statusCode"], 401, bad[:40])

    def test_a_new_password_the_same_one_hashed_again_or_a_new_key_logs_everyone_out(self):
        cookie = self.cookie()
        for change in ({"password_hash": auth.hash_password("another one entirely", log_n=14)},
                       {"password_hash": auth.hash_password(PASSWORD, log_n=14)}, {"key": secrets.token_urlsafe(48)}):
            self.api = self.make(**change)
            self.assertEqual(self.ask("/api/now", cookie=cookie)["statusCode"], 401)
        self.api = self.make()          # another instance with the same settings
        self.assertEqual(self.ask("/api/now", cookie=cookie)["statusCode"], 200)

    def test_logout_clears_the_cookie(self):
        out = self.ask("/api/auth/logout", "POST")
        self.assertEqual((out["statusCode"], json.loads(out["body"])), (200, {"ok": True}))
        self.assertEqual(out["cookies"], [f"{auth.COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"])


class LoggingIn(Base):
    def test_a_wrong_password_says_only_that(self):
        for wrong in (PASSWORD + "x", PASSWORD.upper(), "", "   ", None, 7, [PASSWORD], "x" * 201):
            out = self.login(wrong)
            self.assertEqual((out["statusCode"], json.loads(out["body"])), (401, {"ok": False, "error": "Wrong password"}), wrong)
            self.assertNotIn("cookies", out)
        self.assertNotIn(PASSWORD, self.out.getvalue())

    def test_a_space_at_the_end_and_an_accent_written_in_two_parts_are_fine(self):
        self.assertEqual(self.login(PASSWORD.replace("\u00e9", "e\u0301") + " ")["statusCode"], 200)

    def test_only_small_json_is_taken(self):
        self.assertEqual(self.login(headers={"content-type": "text/plain"})["statusCode"], 415)
        self.assertEqual(self.login(headers={"content-type": "application/x-www-form-urlencoded"})["statusCode"], 415)
        for raw, status in (("x" * 5000, 413), ("not json", 400), ("[1]", 400)):
            self.assertEqual(self.ask("/api/auth/login", "POST", raw=raw)["statusCode"], status)
        self.assertEqual(self.ask("/api/auth/logout", "POST", headers={"content-type": "text/plain"})["statusCode"], 415)
        packed = base64.b64encode(json.dumps({"password": PASSWORD}).encode()).decode()
        self.assertEqual(self.ask("/api/auth/login", "POST", raw=packed, isBase64Encoded=True)["statusCode"], 200)


class Guessing(Base):
    def setUp(self):
        super().setUp()
        # scrypt itself is tried above; here it would only be slow
        fast = mock.patch.object(auth.Gate, "_right", lambda gate, password: password == PASSWORD)
        fast.start()
        self.addCleanup(fast.stop)

    def wrong(self, times, address="203.0.113.7"):
        return [self.login("a guess", address=address)["statusCode"] for _ in range(times)]

    def test_an_address_has_ten_wrong_ones_in_a_quarter_of_an_hour_and_the_right_one_waits_too(self):
        self.assertEqual(self.wrong(11), [401] * 10 + [429])
        self.api = self.make()                                      # another instance shares the count
        out = self.login()
        self.assertEqual((out["statusCode"], json.loads(out["body"])), (429, {"ok": False, "error": "Try again later"}))
        self.assertEqual(self.login(address="198.51.100.9")["statusCode"], 200)      # a friend is not held up
        self.now += auth.WINDOW
        self.assertEqual(self.login()["statusCode"], 200)

    def test_someone_who_is_in_stays_in_while_others_guess(self):
        cookie = self.cookie()
        self.wrong(11)
        self.assertEqual(self.ask("/api/now", cookie=cookie)["statusCode"], 200)

    def test_right_ones_are_not_counted(self):
        self.assertEqual([self.login()["statusCode"] for _ in range(15)], [200] * 15)
        self.assertEqual(self.wrong(11), [401] * 10 + [429])

    def test_many_addresses_together_have_a_limit_too_that_ends_with_the_window(self):
        with mock.patch.object(auth, "TRIES_BY_ALL", 12):
            self.assertEqual(self.wrong(10) + self.wrong(3, "198.51.100.9"), [401] * 12 + [429])
            self.assertEqual(self.login(address="192.0.2.1")["statusCode"], 429)
            self.now += auth.WINDOW
            self.assertEqual(self.login(address="192.0.2.1")["statusCode"], 200)

    def test_one_address_alone_can_never_use_up_everyones(self):
        self.wrong(auth.TRIES_BY_ALL + 50)
        self.assertEqual(self.login(address="198.51.100.9")["statusCode"], 200)

    def test_one_homes_ipv6_addresses_count_as_one_and_so_do_all_that_are_unknown(self):
        for same in (["2001:db8:1:2ff::1", "2001:db8:1:201:aaaa::9"], ["", "nonsense"], ["203.0.113.7", "::ffff:203.0.113.7"]):
            self.assertEqual(self.wrong(10, same[0]) + self.wrong(1, same[1]), [401] * 10 + [429], same)
        self.assertEqual(self.wrong(1, "2001:db8:1:300::1"), [401])

    def test_no_address_is_stored_or_logged_and_its_name_changes_with_the_window(self):
        self.wrong(11)
        first = set(self.table._items)
        self.now += auth.WINDOW
        self.wrong(1)
        self.assertEqual(len(set(self.table._items) - first), 1)
        self.assertNotIn("203.0.113", json.dumps(self.table._items) + self.out.getvalue())

    def test_a_flood_does_not_keep_writing_to_the_table(self):
        self.wrong(11)
        with mock.patch.object(self.store, "take", side_effect=AssertionError("asked the table")):
            self.assertEqual(self.wrong(5), [429] * 5)

    def test_nor_does_one_from_ever_new_addresses_once_everyones_tries_are_used_up(self):
        with mock.patch.object(auth, "TRIES_BY_ALL", 3):
            self.wrong(4)
            with mock.patch.object(self.store, "take", side_effect=AssertionError("asked the table")):
                self.assertEqual([self.wrong(1, f"198.51.100.{n}") for n in range(5)], [[429]] * 5)


class TheDoor(Base):
    """Open or shut (#280)."""

    READS = ("/api/now", "/api/guide", "/api/status", "/api/history/1", "/api/version", "/api/saved")

    def statuses(self, **more):
        return {self.ask(path, **more)["statusCode"] for path in self.READS}

    def test_open_every_read_answers_without_a_cookie(self):
        self.api = self.make(door="open")
        self.assertEqual(self.statuses(), {200})
        self.assertEqual(self.statuses(cookie=f"{auth.COOKIE}=9999999999.made-up"), {200})
        self.assertEqual(self.me(), {"authenticated": True, "mode": "open"})
        self.assertNotIn("asleep", self.ask("/api/now")["body"])

    def test_missing_or_misspelt_is_shut(self):
        for door in ("", "password", "Open", "OPEN", " open", "open ", "opne", "yes", "true", "1"):
            self.api = self.make(door=door)
            self.assertEqual(self.statuses(), {401}, door)
            self.assertEqual(self.me(), {"authenticated": False, "mode": "passphrase"})

    def test_the_setting_reaches_the_gate_and_without_it_the_site_is_shut(self):
        settings = {"PROXY_SECRET": SECRET, "PASSWORD_HASH": HASH, "COOKIE_KEY": KEY}
        for more, status in (({"DOOR": "open"}, 200), ({"DOOR": "password"}, 401), ({"DOOR": "opened"}, 401), ({}, 401)):
            with mock.patch.object(api, "_api", None), mock.patch.object(api.storage, "open_store", lambda: self.store), \
                    mock.patch.dict("os.environ", {**settings, **more}, clear=True):
                event = {"rawPath": "/api/now", "headers": {api.PROXY_HEADER: SECRET}, "requestContext": {"http": {"method": "GET"}}}
                self.assertEqual(api.handler(event, None)["statusCode"], status, more)

    def test_open_the_proxys_secret_and_the_other_settings_are_still_wanted(self):
        self.api = self.make(door="open")
        self.assertEqual({self.ask(path, headers={api.PROXY_HEADER: "made-up"})["statusCode"] for path in self.READS}, {403})
        for less in ({"password_hash": ""}, {"key": ""}):
            self.api = self.make(door="open", **less)
            self.assertEqual(self.statuses(), {503})

    def test_open_what_the_site_cannot_do_still_says_so(self):
        self.api = self.make(door="open")
        for path in ("/api/play/1", "/api/stop", "/api/presets/apply", "/api/save", "/api/saved/sync", "/api/youtube/config"):
            self.assertEqual(self.ask(path, "POST")["statusCode"], 501, path)

    def test_shut_again_the_old_password_and_the_old_sessions_work(self):
        before = self.cookie()
        self.api = self.make(door="open")
        during = self.cookie()                      # someone who had the page with the lock still up
        self.api = self.make()
        self.assertEqual(self.statuses(), {401})
        for cookie in (before, during, self.cookie()):
            self.assertEqual(self.statuses(cookie=cookie), {200})

    def test_open_the_limit_for_one_address_holds(self):
        self.api = self.make(door="open")
        slot = self.api.stations[0].slot
        for n in range(listeners.MOST_HERE + 5):
            out = self.ask("/api/now", headers={listeners.HEADER: f"{slot}.{n:032x}"})
        self.assertEqual(json.loads(out["body"])["stations"][0]["listeners"], listeners.MOST_HERE)
        out = self.ask("/api/now", headers={listeners.HEADER: f"{slot}.{'f' * 32}"}, address="198.51.100.9")
        self.assertEqual(json.loads(out["body"])["stations"][0]["listeners"], listeners.MOST_HERE + 1)
        self.assertNotIn("203.0.113", repr(self.table._items) + self.out.getvalue())


class OnThisComputer(Base):
    def test_the_local_server_passes_the_cookie_on_and_gives_the_callers_address(self):
        gate, password = local.throwaway_gate(self.store)
        self.api = api.Api(self.store, gate, secret=SECRET)
        server = local.make_server(self.api, SECRET)
        threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        base = f"http://127.0.0.1:{server.server_address[1]}"
        with self.assertRaises(urllib.error.HTTPError) as refused:
            urllib.request.urlopen(f"{base}/api/now", timeout=5)
        self.assertEqual(refused.exception.code, 401)
        refused.exception.close()
        asked = urllib.request.Request(f"{base}/api/auth/login", data=json.dumps({"password": password}).encode(),
                                       headers={"Content-Type": "application/json", api.ADDRESS_HEADER: "9.9.9.9"})
        with mock.patch.object(gate, "_who", wraps=gate._who) as who, urllib.request.urlopen(asked, timeout=5) as answer:
            cookie = answer.headers["Set-Cookie"].split(";")[0]
        self.assertEqual(who.call_args[0][0], "127.0.0.1")
        with urllib.request.urlopen(urllib.request.Request(f"{base}/api/now", headers={"Cookie": cookie}), timeout=5) as answer:
            self.assertEqual(answer.status, 200)

    def test_an_open_gate_is_not_in_the_bundle(self):
        from hosted import package
        self.assertNotIn("hosted/local.py", package.sources())
        self.assertFalse(hasattr(auth, "NoGate"))


if __name__ == "__main__":
    unittest.main()
