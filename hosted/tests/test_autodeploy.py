"""What GitHub does after a merge, against stand-ins for AWS, Cloudflare, GitHub and the site. Nothing here reaches
anyone. Which commit it takes is in test_autodeploy_pick.py."""
import http.client
import io
import json
import os
import re
import subprocess
import tempfile
import time
import unittest
import urllib.error
from contextlib import redirect_stdout
from email.message import Message
from functools import partial
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from hosted import autodeploy, check_site, deploy, package
from hosted.autodeploy import Held, Robot, Site, Stop, held
from hosted.check_site import Reply
from hosted.tests import test_deploy
from onair.stations import STATIONS

ROOT = package.ROOT
WORKFLOW = (ROOT / ".github" / "workflows" / "deploy.yml").read_text(encoding="utf-8")
ROLE = "arn:aws:iam::111122223333:role/onair-github-DeployRole-X"
TEMPLATE = "Parameters:\n  BundleKey:\n    Type: String\n\nResources: {}\n"
KEYS = {"AWS_ROLE": ROLE, "ACTIONS_ID_TOKEN_REQUEST_URL": "https://github.example/token?x=1", "ACTIONS_ID_TOKEN_REQUEST_TOKEN": "bearer",
        "CLOUDFLARE_ACCOUNT_ID": "0123456789abcdef0123456789abcdef", "CLOUDFLARE_API_TOKEN": "a-cloudflare-token", "GITHUB_ACTIONS": "true"}


# ---- AWS's list of changes -----------------------------------------------------------
def detail(name="Code", source="DirectModification", cause=None, evaluation="Static", attribute="Properties", recreation="Never"):
    target = {"Attribute": attribute, **({"Name": name, "RequiresRecreation": recreation} if attribute == "Properties" else {})}
    return {"Target": target, "Evaluation": evaluation, "ChangeSource": source, **({"CausingEntity": cause} if cause else {})}


def item(name, kind, *details, action="Modify", replacement="False", **more):
    return {"Type": "Resource", "ResourceChange": {"Action": action, "LogicalResourceId": name, "ResourceType": f"AWS::{kind}",
                                                   "Replacement": replacement, "Details": list(details), **more}}


def follows(name, cause, recreation="Never"):
    return detail(name, "ResourceAttribute" if "." in cause else "ResourceReference", cause, "Dynamic", recreation=recreation)


NEW_CODE = item("ApiFunction", "Lambda::Function", detail("Code", "ParameterReference", "BundleKey"), detail("Code", evaluation="Dynamic"))
# What names a function is listed with it, roles and permissions too, though nothing about them changes.
ORDINARY = [NEW_CODE,
            item("PollerFunction", "Lambda::Function", detail("Code", "ParameterReference", "BundleKey")),
            item("PollerFunctionEveryMinuteRole", "IAM::Role", follows("Policies", "PollerFunction.Arn")),
            item("PollerFunctionEveryMinute", "Scheduler::Schedule", follows("Target", "PollerFunction.Arn"),
                 follows("Target", "PollerFunctionEveryMinuteRole.Arn")),
            item("ApiFunctionUrlPublicPermissions", "Lambda::Permission", follows("FunctionName", "ApiFunction", "Always"),
                 replacement="Conditional")]


class Holds(unittest.TestCase):
    def test_new_code_and_harmless_settings_go_on(self):
        self.assertEqual(held({"Changes": ORDINARY}), [])
        settings = [item("ApiFunction", "Lambda::Function", detail("Timeout"), detail("MemorySize"), detail(attribute="Metadata")),
                    item("ApiLogs", "Logs::LogGroup", detail("RetentionInDays")),
                    item("PollerFunctionEveryMinute", "Scheduler::Schedule", detail("ScheduleExpression")),
                    item("GuideFunctionEventInvokeConfig", "Lambda::EventInvokeConfig", detail("MaximumRetryAttempts"))]
        self.assertEqual(held({"Changes": settings}), [])

    def test_everything_else_is_held_and_named(self):
        for change, words in (
                (item("Table", "DynamoDB::Table", action="Remove"), "DELETED"),
                (item("Table", "DynamoDB::Table", detail("KeySchema", recreation="Always"), replacement="True"), "made again"),
                (item("Table", "DynamoDB::Table", detail("KeySchema", recreation="Conditionally"), replacement="Conditional"), "made again"),
                (item("Table", "DynamoDB::Table", detail("TimeToLiveSpecification")), "TimeToLiveSpecification"),
                (item("Table", "DynamoDB::Table", detail(attribute="DeletionPolicy")), "DeletionPolicy"),
                (item("ApiFunctionRole", "IAM::Role", detail("Policies")), "Policies"),
                (item("ApiFunctionRole", "IAM::Role", follows("Policies", "PollerFunction.Arn"), detail("Policies")), "Policies"),
                (item("NewRole", "IAM::Role", action="Add"), "is new"),
                (item("ApiFunction", "Lambda::Function", detail("ReservedConcurrentExecutions")), "ReservedConcurrentExecutions"),
                (item("ApiFunction", "Lambda::Function", detail("Role")), "Role"),
                (item("ApiFunction", "Lambda::Function", detail("Code", recreation="Always"), replacement="True"), "made again"),
                (item("ApiFunctionUrl", "Lambda::Url", detail("AuthType")), "AuthType"),
                (item("PollerFunctionEveryMinute", "Scheduler::Schedule", detail("Target")), "Target"),
                (item("Odd", "New::Kind", detail("Anything")), "Anything"),
                (item("ApiFunction", "Lambda::Function"), "something"),
                (item("ApiFunction", "Lambda::Function", detail("Code"), action="Dynamic"), "unusual"),
                ({"Type": "Hook"}, "unusual")):
            wrong = held({"Changes": [*ORDINARY, change]})
            self.assertEqual(len(wrong), 1, (change, wrong))
            self.assertIn(words, wrong[0])

    def test_a_dynamic_change_is_nothing_only_when_its_cause_stays(self):
        role = item("R", "IAM::Role", follows("Policies", "F.Arn"))
        replaced = item("F", "Lambda::Function", detail("FunctionName", recreation="Always"), replacement="True")
        for changes in ([role], [role, replaced], [NEW_CODE, item("R", "IAM::Role", follows("Policies", "ApiFunction.Version"))]):
            self.assertTrue(any("Policies" in line for line in held({"Changes": changes})), changes)

    def test_half_a_list_or_none_is_held(self):
        self.assertTrue(held({"Changes": ORDINARY, "NextToken": "x"}))
        self.assertTrue(held({}))


# ---- AWS and Cloudflare --------------------------------------------------------------
class Cloud(test_deploy.Machine):
    """The account of test_deploy, with what else a robot asks of it."""

    def __init__(self, changes=None, poller=None, busy=0, template=TEMPLATE, **more):
        super().__init__(test_deploy.LIVE, **more)
        self.changes, self.poller, self.busy, self.template, self.answers = changes or ORDINARY, poller, busy, template, {}

    def __call__(self, command, input=None, **more):
        if "assume-role-with-web-identity" in command:
            self.calls.append((list(command), input))
            return subprocess.CompletedProcess(command, 0, json.dumps({"Credentials": {
                "AccessKeyId": "AK", "SecretAccessKey": "aws-secret", "SessionToken": "aws-session"}}), "")
        if "invoke" in command and self.busy:
            self.busy -= 1
            return subprocess.CompletedProcess(command, 254, "", "An error occurred (TooManyRequestsException)")
        if command[0] == "gh":
            self.calls.append((list(command), input))
            for part, answer in self.answers.items():
                if part in command[-1]:
                    return subprocess.CompletedProcess(command, 0, json.dumps(answer), "")
            return subprocess.CompletedProcess(command, 1, "", "HTTP 404")
        return super().__call__(command, input, **more)

    def aws(self, action, option, given):
        if action == "get-template":
            return json.dumps({"TemplateBody": self.template})
        if action == "describe-stack-resource":
            return json.dumps({"StackResourceDetail": {"PhysicalResourceId": "onair-site-PollerFunction-1"}})
        if action == "invoke":
            return json.dumps({"StatusCode": 200, **({"FunctionError": self.poller} if self.poller else {})})
        if action == "describe-change-set" and self.changed:
            return json.dumps({"Status": "CREATE_COMPLETE", "Changes": self.changes})
        return super().aws(action, option, given)

    @property
    def key(self):
        return self.stacks[deploy.SITE]["parameters"]["BundleKey"]


class Steps(unittest.TestCase):
    """Runs the commands of the workflow as the workflow does."""

    def setUp(self):
        self.out = Path(self.enterContext(tempfile.TemporaryDirectory()))
        real = package.build
        self.enterContext(mock.patch.object(package, "build", lambda more=None: real(self.out, more=more)))
        self.enterContext(mock.patch.object(autodeploy, "BEFORE", self.out / "before.json"))
        self.enterContext(mock.patch.dict(os.environ, {**KEYS, "GITHUB_OUTPUT": str(self.out / "output"),
                                                       "GITHUB_STEP_SUMMARY": str(self.out / "summary")}))
        self.enterContext(mock.patch.object(autodeploy, "ask_github", lambda url, bearer: f"jwt for {url} {bearer}"))
        self.asked, self.page = [], "old-page"

    def cloud(self, method, path, token):
        self.asked.append((method, path))
        if method == "POST":
            self.page = path.split("/")[-2]
        return {"canonical_deployment": {"id": self.page}}

    def go(self, machine, *argv, **more):
        said = io.StringIO()
        robot = Robot(run=machine, nap=lambda s: None, cloud=self.cloud, **more)
        with redirect_stdout(said):
            code = autodeploy.main(list(argv), robot)
        self.said = said.getvalue()
        return code

    def outputs(self):
        path = self.out / "output"
        return dict(line.split("=", 1) for line in path.read_text().splitlines()) if path.exists() else {}

    def test_new_code_goes_up_without_a_question_and_the_way_back_works(self):
        machine = Cloud()
        self.assertEqual(self.go(machine, "aws"), 0, self.said)
        self.assertRegex(machine.key, r"^[0-9a-f]{7,}-[0-9a-f]{12}\.zip$")
        self.assertEqual({k for k, v in machine.pending.items() if v is not None}, {"BundleKey", "PollerKey"})   # all else stays as AWS has it
        self.assertEqual(self.outputs(), {"changed": "yes", "door": "password"})
        order = [" ".join(c) for c, _ in machine.calls]
        at = lambda part: next(n for n, line in enumerate(order) if part in line)  # noqa: E731
        self.assertLess(at("s3 cp"), at("execute-change-set"))
        self.assertLess(at("execute-change-set"), len(order))
        self.assertEqual(self.go(machine, "aws-back"), 0, self.said)
        self.assertEqual(machine.key, "now.zip")
        self.assertIn("from before again", self.said)
        self.assertEqual(self.go(machine, "aws-back"), 0)
        self.assertIn("already", self.said)

    def test_a_poller_that_did_not_change_is_left_running(self):
        """A new one is a new listener to WNXP, and waits up to half an hour for its songs."""
        template = (deploy.HERE / "template.yaml").read_text(encoding="utf-8")

        def machine(poller, template=template):
            made = Cloud(template=template)
            made.stacks[deploy.SITE]["parameters"] = {**made.stacks[deploy.SITE]["parameters"], "PollerKey": poller}
            return made
        same = machine(package.poller_key())
        self.assertEqual(self.go(same, "aws"), 0, self.said)
        self.assertFalse(same.ran("invoke"))
        self.assertIn("still running", self.said)
        self.assertNotEqual(same.key, "now.zip")                # the API is new all the same: it says the version
        self.assertEqual(same.stacks[deploy.SITE]["parameters"]["PollerKey"], package.poller_key())
        for other in (machine("poller-old.zip"), machine(package.poller_key(), TEMPLATE)):
            self.assertEqual(self.go(other, "aws"), 0, self.said)
            self.assertTrue(other.ran("invoke"))

    def test_the_way_back_takes_the_poller_along_where_there_was_one(self):
        for before in ("poller-old.zip", None):
            machine = Cloud()
            if before:
                machine.stacks[deploy.SITE]["parameters"] = {**machine.stacks[deploy.SITE]["parameters"], "PollerKey": before}
            self.assertEqual(self.go(machine, "aws"), 0, self.said)
            self.assertTrue(machine.ran("cp", f"s3://b/{package.poller_key()}"))
            self.assertEqual(self.go(machine, "aws-back"), 0, self.said)
            self.assertEqual(machine.key, "now.zip")
            self.assertEqual(machine.pending.get("PollerKey"), before)      # an old template would refuse a setting it has not

    def test_the_door_stays_as_miles_left_it_and_is_handed_on(self):
        for door in ("open", "password"):
            for template in (TEMPLATE, TEMPLATE.replace("\n\n", "\n  Door:\n    Type: String\n\n")):
                machine = Cloud(template=template)
                machine.stacks[deploy.SITE]["parameters"] = {**machine.stacks[deploy.SITE]["parameters"], "Door": door}
                self.assertEqual(self.go(machine, "aws"), 0, self.said)
                self.assertIsNone(machine.pending["Door"])          # None: the one AWS has
                self.assertEqual(self.outputs()["door"], door)
                (self.out / "output").unlink()
                self.assertEqual(self.go(machine, "aws-back"), 0, self.said)
                self.assertEqual(self.outputs(), {"door": door})

    def test_the_new_setting_of_the_door_is_not_held(self):
        machine = Cloud([*ORDINARY, item("ApiFunction", "Lambda::Function", detail("Environment"),
                                         detail("Environment", "ParameterReference", "Door"))])
        self.assertEqual(self.go(machine, "aws"), 0, self.said)

    def test_what_is_held_changes_nothing_and_says_what_and_how(self):
        machine = Cloud([*ORDINARY, item("Table", "DynamoDB::Table", action="Remove")])
        self.assertEqual(self.go(machine, "aws"), 1)
        self.assertEqual(machine.key, "now.zip")
        self.assertFalse(machine.ran("execute-change-set") or machine.ran("cp"))
        self.assertTrue(machine.ran("delete-change-set"))
        self.assertEqual(self.outputs(), {})                # so nothing is undone, and the page's job does not run
        for text in (self.said, (self.out / "summary").read_text()):
            self.assertIn("HELD. Nothing was changed", text)
            self.assertIn("Table (DynamoDB::Table): would be DELETED", text)
            self.assertIn("python3 -m hosted.deploy", text)
        self.assertIn("::error title=Public site::HELD", self.said)

    def test_a_site_that_miles_switched_off_stays_as_it_is(self):
        machine = Cloud()
        machine.copies = 0
        self.assertEqual(self.go(machine, "aws"), 1)
        self.assertIn("switched off", self.said)
        self.assertFalse(machine.ran("create-change-set"))

    def test_a_poller_that_fails_is_a_failure_after_the_change(self):
        machine = Cloud(poller="Unhandled")
        self.assertEqual(self.go(machine, "aws"), 1)
        self.assertEqual(self.outputs(), {"changed": "yes"})
        self.assertEqual(self.go(machine, "aws-back"), 0)
        self.assertEqual(machine.key, "now.zip")
        self.assertEqual(self.go(Cloud(busy=2), "aws"), 0)      # its own round of the minute was running
        self.assertEqual(self.go(Cloud(busy=9), "aws"), 1)

    def test_the_way_back_leaves_alone_what_somebody_else_put_there(self):
        machine = Cloud()
        self.go(machine, "aws")
        machine.stacks[deploy.SITE]["parameters"]["BundleKey"] = "newer.zip"
        self.assertEqual(self.go(machine, "aws-back"), 1)
        self.assertEqual(machine.key, "newer.zip")

    def test_a_way_back_that_is_stopped_says_that_the_new_code_is_still_there(self):
        machine = Cloud()
        self.go(machine, "aws")
        new, machine.changes = machine.key, [*ORDINARY, item("Table", "DynamoDB::Table", action="Remove")]
        self.assertEqual(self.go(machine, "aws-back"), 1)
        self.assertEqual(machine.key, new)
        for part in ("NOT TAKEN BACK. AWS still runs the new code", "Table", "chooses now.zip", "python3 -m hosted.deploy back"):
            self.assertIn(part, self.said)
        self.assertNotIn("Nothing was changed", self.said)
        self.assertNotIn(autodeploy.HOW, self.said)
        with mock.patch.object(Robot, "sign_in", side_effect=Stop("AWS did not let GitHub in: no")):
            self.assertEqual(self.go(machine, "aws-back"), 1)
        for part in ("AWS most likely still runs the new code", "did not let GitHub in", "python3 -m hosted.deploy back"):
            self.assertIn(part, self.said)

    def test_whatever_stops_the_way_back_is_told_with_what_to_do(self):
        machine = Cloud()
        self.go(machine, "aws")
        new = machine.key

        def told(*parts):
            self.assertEqual(self.go(machine, "aws-back"), 1)
            for part in ("NOT TAKEN BACK. AWS most likely still runs", "python3 -m hosted.deploy back", *parts):
                self.assertIn(part, self.said)
            self.assertEqual(machine.key, new)
        with mock.patch.object(autodeploy, "ask_github", side_effect=Stop("GitHub gave no token")):
            told("GitHub gave no token", "chooses now.zip")
        with mock.patch.object(Robot, "stack", side_effect=KeyError("a-secret")):       # an answer without what it should have
            told("KeyError", "chooses now.zip")
            self.assertNotIn("a-secret", self.said)
        for text in ("{}", "half a fi", None):
            autodeploy.BEFORE.unlink() if text is None else autodeploy.BEFORE.write_text(text)
            told("did not come along", "the one before the newest")

    def test_a_page_that_cannot_be_put_back_is_told_with_what_to_do(self):
        for wrong in (Stop("Cloudflare said 500"), KeyError("a-secret")):
            with mock.patch.object(self, "cloud", side_effect=wrong):
                self.assertEqual(self.go(Cloud(), "page-back", "--before", "old-page"), 1)
            for part in ("NOT TAKEN BACK. The new page", "Rollback to this deployment"):
                self.assertIn(part, self.said)
            self.assertNotIn("a-secret", self.said)
            self.assertNotIn("Taken back:", self.said)

    def test_a_rehearsal_is_new_code_even_when_the_commit_is_live(self):
        machine = Cloud()
        self.go(machine, "aws")
        first = machine.key
        self.go(machine, "aws", rehearse=True)
        self.assertNotEqual(machine.key, first)

    def test_nothing_private_is_in_the_log(self):
        machine = Cloud()
        machine.stacks[deploy.SITE]["outputs"]["ApiUrl"] = test_deploy.URL
        for step in ("aws", "aws-back"):
            self.go(machine, step)
            lines = [line for line in self.said.splitlines() if not line.startswith("::add-mask::")]
            for secret in ("111122223333", "aws-secret", "aws-session", "jwt for", "lambda-url", "Miles", "miles"):
                self.assertNotIn(secret, "\n".join(lines))
            self.assertIn(f"::add-mask::{ROLE}", self.said)
            self.assertNotIn("jwt for", json.dumps([c for c, _ in machine.calls]))      # not in `ps` either
        said = autodeploy.scrub(f"arn:aws:iam::111122223333:role/x {test_deploy.URL} me@example.org {KEYS['CLOUDFLARE_ACCOUNT_ID']} " + "ab" * 20)
        self.assertEqual(said, "arn:aws:iam::(number):role/x https://(address)/ (email) (number) " + "ab" * 20)

    def test_the_page_goes_up_with_the_pinned_wrangler_and_comes_back(self):
        machine = Cloud()
        self.assertEqual(self.go(machine, "page"), 0, self.said)
        command = next(c for c, _ in machine.calls if "deploy" in c)
        self.assertTrue(command[0].endswith("hosted/wrangler/node_modules/.bin/wrangler"))
        self.assertNotIn(KEYS["CLOUDFLARE_API_TOKEN"], json.dumps(command) + self.said)
        self.assertEqual(self.outputs(), {"before": "old-page"})
        self.assertFalse(machine.ran("get-function-configuration") or machine.ran("secret"))    # no need of the proxy's secret
        self.page = "new-page"
        self.assertEqual(self.go(machine, "page-back", "--before", "old-page"), 0)
        self.assertEqual(self.page, "old-page")
        self.asked.clear()
        self.go(machine, "page-back", "--before", "old-page")       # it never went up: nothing to do
        self.assertNotIn("POST", [method for method, _ in self.asked])

    def test_without_a_page_to_go_back_to_nothing_goes_up(self):
        self.page = ""
        machine = Cloud()
        self.assertEqual(self.go(machine, "page"), 1)
        self.assertFalse(machine.ran("deploy"))

    def test_the_steps_run_nowhere_but_on_github(self):
        os.environ["GITHUB_ACTIONS"] = "no"
        for step in ("aws", "page", "aws-back", "page-back", "pick", "build", "check"):
            machine = Cloud()
            with mock.patch("sys.stderr"):
                self.assertEqual(self.go(machine, step), 2)
            self.assertEqual(machine.calls, [])


# ---- the site from outside -----------------------------------------------------------
class Token(unittest.TestCase):
    def test_no_token_is_a_stop_that_says_nothing_of_the_request(self):
        url, bearer = "https://tokens.example/a?b", "the-bearer"
        for wrong in (urllib.error.URLError("no way to " + url), urllib.error.HTTPError(url, 403, bearer, {}, None),
                      http.client.IncompleteRead(b"half"), TimeoutError(url)):
            with self.subTest(wrong=type(wrong)), mock.patch("urllib.request.urlopen", side_effect=wrong), \
                    self.assertRaises(Stop) as stop:
                autodeploy.ask_github(url, bearer)
            self.assertNotRegex(str(stop.exception), "tokens.example|the-bearer")
        for body in (b"<html>the-bearer", b"{}", b"[]", b"null"):
            with self.subTest(body=body), mock.patch("urllib.request.urlopen", return_value=io.BytesIO(body)), \
                    self.assertRaises(Stop) as stop:
                autodeploy.ask_github(url, bearer)
            self.assertNotIn(bearer, str(stop.exception))
        with mock.patch("urllib.request.urlopen", return_value=io.BytesIO(b'{"value": "jwt"}')):
            self.assertEqual(autodeploy.ask_github(url, bearer), "jwt")


def reply(status=200, body=b"", **headers):
    found = Message()
    for name, value in headers.items():
        found[name.replace("_", "-")] = value
    return Reply(status, found, body if isinstance(body, bytes) else json.dumps(body).encode(), 0.1)


class Web:
    """A well site at any address, which says it is `commit`."""

    def __init__(self, commit="a" * 40, challenged=False, gate=401, updated=0.0, **record):
        self.now = {"updated": updated or time.time(), "stations": [{"name": st.name} for st in STATIONS]}
        self.routes = check_site.READS
        self.key, self.sent = "", []        # the check's secret in the Pages project, and every request's headers
        self.record, self.challenged, self.gate, self.asked = {"commit": commit, **record}, challenged, gate, []

    def __call__(self, url, method="GET", body=None, headers=None, most=0):
        self.asked.append(url)
        self.sent.append((url, dict(headers or {})))
        if self.challenged and "pages.dev" not in url:
            return reply(403, b"<html>", cf_mitigated="challenge")
        path = "/" + url.split("//", 1)[1].partition("/")[2]
        if url.startswith("http://"):
            return reply(301, Location="https://x/")
        if path == "/build.json":
            return reply(body=self.record) if self.record["commit"] else reply(404, b"<html>")
        if path == "/":
            # Cloudflare's own script is in it, at the real address
            return reply(body=b'<div id="root"></div><script src="./assets/a.js"></script><script>cdn</script>',
                         Content_Security_Policy="default-src 'none'", Cache_Control="no-cache")
        if path == "/tv":
            return reply(body=b'<video id="google-player" hidden></video>', X_Robots_Tag="noindex",
                         Content_Security_Policy="default-src 'none'; script-src https://www.gstatic.com/cast/sdk/libs/")
        if path == "/assets/a.js":
            return reply(body=b"js", Cache_Control="immutable")
        if path.startswith("/assets"):
            return reply(404)
        if self.key and "pages.dev" in url and path.startswith("/api/") and (headers or {}).get("x-onair-check") != self.key:
            return reply(403, {"ok": False}, x_onair_gate="shut")          # web/functions/api/[[path]].ts
        if self.gate == 200 and path not in ("/api/now", *self.routes):
            return reply(404)
        now = self.now if self.gate == 200 else {"asleep": [{"slot": 1}]}
        return reply(self.gate, now if path == "/api/now" else {})


class Looks(unittest.TestCase):
    def setUp(self):
        self.page = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (self.page / "assets").mkdir()
        (self.page / "assets" / "a.js").write_bytes(b"js")

    def check(self, web, commit="a" * 40, tries=2, page=True, **more):
        naps = []
        with redirect_stdout(io.StringIO()) as said:
            try:
                Robot(site=Site(web), nap=naps.append).check(commit, self.page if page else None, tries, **more)
                return "", said.getvalue(), naps
            except Stop as e:
                return str(e), said.getvalue(), naps

    def test_well_and_not_well(self):
        self.assertEqual(self.check(Web())[::2], ("", []))
        self.assertEqual(self.check(Web(), commit="")[0], "")
        for web, words in ((Web("b" * 40), "it is bbbbbbb"), (Web(gate=503), "the lock"), (Web(gate=200), "the lock")):
            wrong, _, naps = self.check(web)
            self.assertIn(words, wrong)
            self.assertEqual(len(naps), 1)              # it is given time first
        (self.page / "assets" / "a.js").write_bytes(b"other")
        self.assertIn("assets/a.js", self.check(Web())[0])

    def test_after_a_deploy_an_open_site_is_well_only_if_it_was_opened(self):
        self.assertEqual(self.check(Web(gate=200), door="open")[0], "")
        self.assertIn("it is OPEN", self.check(Web(gate=200), door="password")[0])
        self.assertIn("it is OPEN", self.check(Web(gate=200))[0])               # nobody said which way
        self.assertIn("the door is open, as it should be", self.check(Web(gate=401), door="open")[0])
        self.assertIn("the poller", self.check(Web(gate=200, updated=1.0), door="open")[0])
        self.assertIn("the door", self.check(Web(gate=503), door="open")[0])

    def test_an_open_site_that_was_put_back_is_not_asked_for_the_new_stations_and_routes(self):
        new = [*STATIONS[1:], SimpleNamespace(name="Brand New FM")]             # one gone, one added
        with mock.patch.object(check_site, "STATIONS", new):
            self.assertEqual(self.check(Web(gate=200), page=False, door="open")[0], "")
            self.assertIn("not Brand New FM", self.check(Web(gate=200), door="open")[0])        # the new build has to have it
        with mock.patch.object(check_site, "READS", (*check_site.READS, "/api/brand-new")):
            web = Web(gate=200)
            web.routes = check_site.READS[:-1]
            self.assertEqual(self.check(web, page=False, door="open")[0], "")
            self.assertIn("/api/brand-new", self.check(web, door="open")[0])

    def test_a_site_that_was_put_back_can_still_be_wrong(self):
        empty = Web(gate=200)
        empty.now = {**empty.now, "stations": []}
        for web, door, words in ((empty, "open", "it has none"), (Web(gate=200, updated=1.0), "open", "the poller"),
                                 (Web(gate=200), "password", "it is OPEN"), (Web(gate=401), "open", "the door is open")):
            self.assertIn(words, self.check(web, page=False, door=door)[0])

    def test_the_check_is_told_the_door_by_the_command(self):
        for argv, wrong in ((["--door", "open"], 0), (["--door", "password"], 1), (["--door", ""], 1), ([], 1), (["--door", "opne"], 1)):
            with mock.patch.dict(os.environ, {"GITHUB_ACTIONS": "true", "REHEARSE": ""}), redirect_stdout(io.StringIO()):
                os.environ.pop("GITHUB_STEP_SUMMARY", None)
                robot = Robot(site=Site(Web(gate=200)), nap=lambda s: None)
                self.assertEqual(autodeploy.main(["check", *argv], robot), wrong, argv)

    def test_a_challenge_is_no_fault_of_the_site(self):
        web = Web(challenged=True)
        wrong, said, _ = self.check(web)
        self.assertEqual(wrong, "")
        self.assertIn(f"https://{deploy.project()}.pages.dev", said)

    KEY = "throwaway-check-secret-0123456789abcdef"

    def told(self, web, secret="", door="open"):
        """The step of the workflow, and all that it prints."""
        with mock.patch.dict(os.environ, {"GITHUB_ACTIONS": "true", "REHEARSE": "", "GITHUB_STEP_SUMMARY": "", autodeploy.CHECK_SECRET: secret}), \
                redirect_stdout(io.StringIO()) as said, mock.patch.object(autodeploy, "Site", partial(Site, web)):
            code = autodeploy.main(["check", "--commit", "a" * 40, "--door", door], Robot(nap=lambda s: None))
        self.assertNotIn(self.KEY, said.getvalue())
        return code, said.getvalue()

    def test_a_challenged_check_gets_in_at_the_pages_address_with_its_secret(self):
        for gate, door in ((200, "open"), (401, "password")):
            web = Web(challenged=True, gate=gate)
            web.key = self.KEY
            code, said = self.told(web, self.KEY + "\n", door)
            self.assertEqual(code, 0)
            self.assertIn("::notice title=Public site::The site is well", said)
            self.assertNotIn("not checked", said)
        web.gate = 503                      # and it still sees what is wrong there
        self.assertEqual(self.told(web, self.KEY, door)[0], 1)

    def test_a_secret_missing_on_either_side_takes_no_good_deploy_back(self):
        for pages, github, seen in (("", "", True), ("", self.KEY, True), (self.KEY, "", False), (self.KEY, "another", False),
                                    (self.KEY, "two\nlines", False)):
            with self.subTest(pages=bool(pages), github=github):
                web = Web(challenged=True, gate=200)
                web.key = pages
                code, said = self.told(web, github)
                self.assertEqual(code, 0)
                self.assertEqual("::notice title=Public site::The site is well" in said, seen)
                self.assertEqual("::warning title=Public site::NOT CHECKED" in said, not seen)
        web.record["commit"] = "b" * 40     # what can be seen still counts
        self.assertEqual(self.told(web)[0], 1)

    def test_the_warning_is_true_after_a_way_back_too(self):
        self.assertNotIn("was taken back", autodeploy.UNSEEN)       # the job `undo` says it as well
        self.assertIn("takes nothing back", autodeploy.UNSEEN)

    def test_at_the_domain_no_secret_is_wanted_or_sent_and_a_refusal_is_a_fault(self):
        web = Web(gate=200)
        web.key = self.KEY
        self.assertEqual(self.told(web, self.KEY)[0], 0)
        self.assertNotIn(self.KEY, repr(web.sent))

        def refuses(url, *args, **more):
            return reply(403, {"ok": False}, x_onair_gate="shut") if "/api/" in url else web(url, *args, **more)
        self.assertEqual(self.told(refuses)[0], 1)

    def test_the_secret_goes_to_the_api_at_the_pages_address_and_nowhere_else(self):
        web = Web(challenged=True, gate=200)
        web.key = self.KEY
        self.told(web, self.KEY)
        pages = f"https://{deploy.project()}.pages.dev"
        for url, headers in web.sent:
            self.assertEqual(self.KEY in headers.values(), url.startswith(f"{pages}/api/"), url)
        web = Web(gate=200)
        site = Site(web, secret=self.KEY)
        for url in (f"{pages}.evil.example/api/now", f"{pages}:8443/api/now", f"{pages}@evil.example/api/now", "https://evil.example/api/now",
                    f"http://{deploy.project()}.pages.dev/api/now", f"https://x.{deploy.project()}.pages.dev/api/now", "https://other.pages.dev/api/now"):
            site.get(url)
        self.assertNotIn(self.KEY, repr(web.sent))

    def test_the_proxy_and_the_check_use_the_same_names(self):
        proxy = (ROOT / "web" / "functions" / "api" / "[[path]].ts").read_text(encoding="utf-8")
        for line in (f"CHECK = '{autodeploy.CHECK_HEADER}'", f"GATE = '{autodeploy.GATE_HEADER}'", f"env.{autodeploy.CHECK_SECRET}", "[GATE]: 'shut'"):
            self.assertIn(line, proxy)

    def test_a_site_that_does_not_answer(self):
        def silent(url, **_):
            raise TimeoutError
        self.assertIn("did not answer", self.check(silent)[0])
        self.assertEqual(Site(silent).record(), {})

    def test_what_the_page_says_it_is(self):
        self.assertEqual(Site(Web(odd=1, api="x")).record(), {"commit": "a" * 40, "api": "x"})
        for commit in ("", "abc1234", "a" * 39 + "\n"):
            self.assertEqual(Site(Web(commit)).record(), {})


# ---- the set-up, and the files -------------------------------------------------------
class SetUp(unittest.TestCase):
    PREFIX = "repo:macamp0328@30241482/wiim-radio@1502326890"

    def go(self, answers=("y", "y"), token="a-pages-token", prefix=PREFIX, rules=(), known=(), stacks=None):
        calls, said, left = [], [], list(answers)
        machine = test_deploy.Machine(stacks or test_deploy.LIVE)
        aws = machine.aws

        def more_aws(action, option, given):
            if action == "list-open-id-connect-providers":
                return json.dumps({"OpenIDConnectProviderList": [{"Arn": arn} for arn in known]})
            found = aws(action, option, given)
            if action == "execute-change-set" and option("--stack-name") == deploy.GITHUB:
                machine.stacks[deploy.GITHUB]["outputs"] = {"Role": ROLE}
            return found
        machine.aws = more_aws

        def run(command, input=None, **more):
            if command[0] == "gh":
                calls.append((command, input))
                last = command[-1]
                out = {"sub_claim_prefix": prefix, "use_default": True} if last.endswith("/sub") else \
                    {"branch_policies": [{"name": n, "type": t} for n, t in rules]} if last.endswith("policies") else {}
                return subprocess.CompletedProcess(command, 0, json.dumps(out), "")
            if "whoami" in command:
                return subprocess.CompletedProcess(command, 0, json.dumps({"accounts": [{"name": "x", "id": "cf-id"}]}), "")
            return machine(command, input, **more)

        hand = deploy.Deploy(run, lambda q: said.append(q) or left.pop(0), lambda *a: said.append(" ".join(map(str, a))), lambda s: None,
                             hidden=lambda q: token, cloud=lambda *a: {})
        with mock.patch("sys.stderr", new_callable=io.StringIO) as err:
            code = deploy.main(["github"], hand)
        return code, calls, machine, "\n".join(said) + err.getvalue()

    def test_it_makes_all_of_it_and_switches_it_on_last(self):
        code, calls, machine, said = self.go()
        self.assertEqual(code, 0, said)
        self.assertEqual(machine.pending, {"Subject": f"{self.PREFIX}:environment:public-site", "RepositoryId": "1502326890",
                                           "BundleBucket": "b", "MakeProvider": "yes"})
        put = next(json.loads(text) for c, text in calls if "PUT" in c)
        self.assertEqual(put["deployment_branch_policy"], {"protected_branches": False, "custom_branch_policies": True})
        self.assertTrue(any("POST" in c and "name=main" in c for c, _ in calls))
        kept = {c[3]: text for c, text in calls if c[1:3] == ["secret", "set"]}
        self.assertEqual(kept, {"AWS_ROLE": ROLE, "CLOUDFLARE_ACCOUNT_ID": "cf-id", "CLOUDFLARE_API_TOKEN": "a-pages-token"})
        self.assertTrue(all(c[c.index("--env") + 1] == "public-site" for c, _ in calls if c[1:3] == ["secret", "set"]))
        self.assertEqual(calls[-1][0][1:4], ["variable", "set", "PUBLIC_SITE_DEPLOYS"])
        seen = said + json.dumps([c for c, _ in calls])
        self.assertFalse([secret for secret in ("a-pages-token", ROLE, "cf-id") if secret in seen])

    def test_a_no_or_something_odd_changes_nothing_or_goes_no_further(self):
        for more in ({"answers": ["n"]}, {"prefix": "repo:someone@1/wiim-radio@2"}, {"stacks": test_deploy.READY}):
            code, calls, machine, _ = self.go(**more)
            self.assertEqual(code, 1)
            self.assertFalse([c for c, _ in calls if "PUT" in c or "set" in c] or machine.ran("create-change-set"))
        for more in ({"rules": [("*", "branch")]}, {"answers": ["y", "n"]}, {"token": ""}):
            code, calls, _, said = self.go(**more)
            self.assertEqual(code, 1, said)
            self.assertFalse([c for c, _ in calls if "variable" in c])

    def test_an_account_that_knows_github_already(self):
        known = ["arn:aws:iam::111122223333:oidc-provider/token.actions.githubusercontent.com"]
        self.assertEqual(self.go(known=known)[2].pending["MakeProvider"], "no")
        ours = {**test_deploy.LIVE, deploy.GITHUB: {"outputs": {"Role": ROLE}, "parameters": {"MakeProvider": "yes"}}}
        self.assertEqual(self.go(known=known, stacks=ours)[2].pending["MakeProvider"], "yes")     # that one is its own


class Files(unittest.TestCase):
    def setUp(self):
        self.role = (ROOT / "hosted" / "github.yaml").read_text(encoding="utf-8")

    def jobs(self):
        parts = re.split(r"(?m)^  (\w+):\n", WORKFLOW.split("\njobs:\n")[1])
        return dict(zip(parts[1::2], parts[2::2]))

    def test_the_role_can_make_and_delete_nothing(self):
        actions = set(re.findall(r"\b(?:cloudformation|s3|lambda|scheduler|logs|iam|dynamodb|sts):\w+", re.sub(r"#.*", "", self.role))) - {"iam:PassedToService"}
        self.assertGreater(len(actions), 30)
        # a change set is a proposal; every one of these is about things that stay
        allowed = {"cloudformation:CreateChangeSet", "cloudformation:DeleteChangeSet", "logs:DeleteRetentionPolicy", "logs:PutRetentionPolicy",
                   "s3:PutObject", "iam:PassRole", "sts:AssumeRoleWithWebIdentity"}
        for action in actions - allowed:
            self.assertRegex(action, r":(Get|List|Describe|Execute|Invoke|Update(Function(Code|Configuration|EventInvokeConfig)|Schedule)|TagResource)")
        self.assertEqual({a for a in actions if a.startswith("iam:")} - {"iam:PassRole"},
                         {"iam:GetRole", "iam:GetRolePolicy", "iam:ListRolePolicies", "iam:ListAttachedRolePolicies"})
        self.assertEqual({a for a in actions if a.startswith("dynamodb:")}, {"dynamodb:DescribeTable", "dynamodb:DescribeTimeToLive"})

    def test_the_role_reads_no_settings_and_changes_nothing_but_through_cloudformation(self):
        for statement in self.role.split("- Sid: ")[1:]:
            if statement.split()[0] not in ("Stack", "Sam", "WhichBucket", "Bundles", "IsItSwitchedOff", "TryThePoller"):
                self.assertIn('"aws:CalledVia": [cloudformation.amazonaws.com]', statement)
        self.assertEqual(re.findall(r'Resource: "\*"', self.role), ['Resource: "*"'])         # the list of logs has no narrower name

    def test_only_this_repositorys_environment_on_main_may_take_it(self):
        self.assertNotIn("StringLike", self.role)
        for line in ("aud\": sts.amazonaws.com", "sub\": !Ref Subject", "repository_id\": !Ref RepositoryId", "ref\": refs/heads/main"):
            self.assertIn(f'"token.actions.githubusercontent.com:{line}', self.role)
        self.assertNotRegex(self.role, r"\d{12}")

    def test_nothing_starts_from_a_pull_request_and_each_key_has_its_own_job(self):
        self.assertEqual(re.findall(r"(?m)^  (\w+):$", WORKFLOW.split("\non:\n")[1].split("\nconcurrency:")[0]), ["workflow_run", "workflow_dispatch"])
        self.assertIn("\npermissions: {}\n", WORKFLOW)
        jobs = self.jobs()
        self.assertEqual(list(jobs), ["plan", "aws", "page", "undo"])
        for name, job in jobs.items():
            self.assertEqual("id-token: write" in job, name in ("aws", "undo"), name)
            self.assertEqual("secrets.AWS_ROLE" in job, name in ("aws", "undo"), name)
            self.assertEqual("secrets.CLOUDFLARE_API_TOKEN" in job, name == "page", name)
            self.assertEqual(f"name: {deploy.ENVIRONMENT}\n" in job, name != "plan", name)
            self.assertEqual("npm " in re.sub(r"#.*", "", job), name == "page", name)
            self.assertEqual(job.count("persist-credentials: false"), job.count("actions/checkout@"), name)
        self.assertIn("github.ref == 'refs/heads/main'", jobs["plan"])
        self.assertIn("github.event.workflow_run.head_repository.full_name == github.repository", jobs["plan"])
        self.assertIn(f"vars.{deploy.SWITCH}", jobs["plan"])
        for line in WORKFLOW.splitlines():          # nothing from an event is pasted into a shell
            if re.match(r"\s+(run: |\[|echo|if \[)", line):
                self.assertNotIn("${{", line)

    def test_the_door_comes_from_the_job_that_read_awss_settings(self):
        jobs = self.jobs()
        self.assertIn("door: ${{ steps.aws.outputs.door }}", jobs["aws"])
        self.assertIn('DOOR: ${{ needs.aws.outputs.door }}\n        run: python3 -m hosted.autodeploy check --commit "$COMMIT" --built --door "$DOOR"', jobs["page"])
        self.assertIn('DOOR: ${{ steps.back.outputs.door }}\n        run: python3 -m hosted.autodeploy check --commit "$LIVE" --door "$DOOR"', jobs["undo"])
        self.assertRegex(jobs["undo"], r"id: back\n        env:\n.*\n        run: python3 -m hosted.autodeploy aws-back")

    def test_the_checks_secret_is_given_to_the_two_checks_alone(self):
        name = autodeploy.CHECK_SECRET
        steps = [step for step in re.split(r"(?m)^      - ", WORKFLOW) if name in step]
        self.assertEqual(len(steps), 2)
        for step in steps:
            self.assertIn(f"          {name}: ${{{{ secrets.{name} }}}}", step)
            self.assertRegex(step, r"run: python3 -m hosted.autodeploy check ")
            self.assertEqual(step.count(name), 2)

    def test_npm_with_the_key_runs_no_install_scripts_and_only_after_it_is_installed(self):
        page = self.jobs()["page"]
        install, rest = page.split("npm ci --prefix hosted/wrangler --ignore-scripts")
        self.assertNotIn("secrets.", install)
        self.assertIn("secrets.CLOUDFLARE_API_TOKEN", rest)

    def test_the_built_page_goes_from_job_to_job_with_its_well_known_folder(self):
        step = WORKFLOW.split("path: hosted/build/page\n", 1)[1].split("- uses:", 1)[0].split("\n\n", 1)[0]
        self.assertIn("include-hidden-files: true", step)       # upload-artifact leaves hidden folders out by default

    def test_the_names_said_twice_are_the_same(self):
        folder = ROOT / "hosted" / "wrangler"
        version = deploy.WRANGLER.split("@")[1]
        self.assertEqual(json.loads((folder / "package.json").read_text())["dependencies"], {"wrangler": version})
        lock = json.loads((folder / "package-lock.json").read_text())["packages"]
        self.assertEqual(lock["node_modules/wrangler"]["version"], version)
        self.assertTrue(all(found.get("integrity") for name, found in lock.items() if name))
        self.assertEqual((ROOT / ".github" / "workflows" / autodeploy.WORKFLOW).read_text(encoding="utf-8"), WORKFLOW)
        self.assertIn("workflows: [CI]", WORKFLOW)
        self.assertIn("\nname: CI\n", "\n" + (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8"))
        self.assertIn("/build.json\n  Cache-Control: no-store", (ROOT / "web" / "hosted" / "_headers").read_text(encoding="utf-8"))

    def test_main_is_checked_whole(self):
        ci = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        self.assertNotIn("github.event.before", ci)     # what the merge before broke must fail this one too
        self.assertIn("hosted.tests.test_autodeploy hosted.tests.test_autodeploy_pick", ci)

    def test_held_is_a_stop(self):
        self.assertTrue(issubclass(Held, Stop))


if __name__ == "__main__":
    unittest.main()
