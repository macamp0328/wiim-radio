"""The deploy script against stand-ins for `aws`, `npx`, `npm` and `git`: nothing here reaches anyone."""
import io
import json
import re
import subprocess
import tempfile
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from unittest import mock

from hosted import auth, deploy, package

PASSWORD = "four unrelated words here"
OLD_SECRET = "the-secret-aws-has-already-0123456789"
URL = "https://abc123.lambda-url.us-east-1.on.aws/"
CHANGES_AWS = ("execute-change-set", "delete-stack", "cp", "rm", "put-function-concurrency", "delete-function-concurrency")


class Machine:
    """What `subprocess.run` is given, and an AWS account that remembers its stacks."""

    def __init__(self, stacks=(), unreserved=1000, dirty="", projects=(), accounts=1, changed=True, fails=False):
        self.stacks = {name: dict(found) for name, found in dict(stacks).items()}
        self.unreserved, self.dirty, self.projects, self.changed = unreserved, dirty, list(projects), changed
        self.copies, self.runs = None, []
        self.accounts, self.calls, self.pending, self.fails = accounts, [], None, fails

    def __call__(self, command, input=None, **_):
        self.calls.append((list(command), input))
        out, code, err = "", 0, ""
        if command[0] == "aws":
            args = command[command.index("--no-cli-pager") + 1:]
            option = lambda name: args[args.index(name) + 1]  # noqa: E731
            try:
                out = self.aws(args[1], option, input)
            except KeyError as e:
                code, err = 254, f"Stack with id {e} does not exist"
        elif command[0] == "npx":
            if "whoami" in command:
                out = json.dumps({"loggedIn": True, "email": "x", "accounts": [{"name": f"account {n}"} for n in range(self.accounts)]})
            elif "list" in command:
                out = json.dumps([{"Project Name": name} for name in self.projects])
        elif command[0] == "gh":
            code, out = (1, "") if self.runs is None else (0, json.dumps({"workflow_runs": self.runs}))
        elif command[0] == "git":
            out = {"status": self.dirty, "rev-parse": "abc1234\n"}.get(command[3], "")
        return subprocess.CompletedProcess(command, code, out, err)

    def aws(self, action, option, given):
        if action == "get-caller-identity":
            return json.dumps({"Account": "111122223333", "Arn": "arn:aws:iam::111122223333:user/miles"})
        if action == "get-account-settings":
            return json.dumps({"AccountLimit": {"ConcurrentExecutions": self.unreserved,
                                                "UnreservedConcurrentExecutions": self.unreserved}})
        if action == "get-function-configuration":
            return json.dumps({"Environment": {"Variables": {"PROXY_SECRET": OLD_SECRET}}})
        if action == "get-function-concurrency":
            return json.dumps({} if self.copies is None else {"ReservedConcurrentExecutions": self.copies})
        if action == "put-function-concurrency":
            self.copies = int(option("--reserved-concurrent-executions"))
        if action == "delete-function-concurrency":
            self.copies = None
        if action == "list-objects-v2":
            return json.dumps({"Contents": [{"Key": key, "LastModified": f"2026-12-2{n}T10:00:00+00:00"}
                                            for n, key in enumerate(("older.zip", "now.zip", "newer.zip", "poller-1.zip"))]})
        if action == "describe-stacks":
            found = self.stacks[option("--stack-name")]
            return json.dumps({"Stacks": [{
                "StackStatus": found.get("status", "CREATE_COMPLETE"),
                "Outputs": [{"OutputKey": k, "OutputValue": v} for k, v in found["outputs"].items()],
                "Parameters": [{"ParameterKey": k, "ParameterValue": v} for k, v in found["parameters"].items()]}]})
        if action == "create-change-set":
            self.pending = {p["ParameterKey"]: p.get("ParameterValue") for p in json.loads(given)}
            return json.dumps({"StackId": f"arn:{option('--stack-name')}/1"})
        if action == "describe-stack-events":
            if not option("--stack-name").startswith("arn:"):
                raise KeyError(option("--stack-name"))      # a stack that is gone is found by its id only
            return json.dumps({"StackEvents": [
                {"LogicalResourceId": "Table", "ResourceStatus": "CREATE_FAILED", "ResourceStatusReason": "no room"}]})
        if action == "describe-change-set":
            if not self.changed:
                return json.dumps({"Status": "FAILED", "StatusReason": "The submitted information didn't contain changes."})
            return json.dumps({"Status": "CREATE_COMPLETE", "Changes": [{"ResourceChange": {
                "Action": "Modify", "Replacement": "True", "LogicalResourceId": "Table", "ResourceType": "AWS::DynamoDB::Table"}}]})
        if action == "execute-change-set":
            name = option("--stack-name")
            if self.fails:
                self.stacks.pop(name, None)     # as --on-stack-failure DELETE does
                return ""
            before = self.stacks.get(name, {}).get("parameters", {})
            given = {k: v for k, v in self.pending.items() if v is not None}
            self.stacks[name] = {"parameters": {**before, **given}, "outputs": {"Bucket": "b"} if name == deploy.FIRST
                                 else {"ApiUrl": URL, "ApiName": "api"}}
        if action == "delete-stack":
            self.stacks.pop(option("--stack-name"), None)
        return ""

    def ran(self, *words):
        return [command for command, _ in self.calls if all(word in command for word in words)]


READY = {deploy.FIRST: {"outputs": {"Bucket": "b"}, "parameters": {"AlertEmail": "****"}}}
LIVE = {**READY, deploy.SITE: {
    "outputs": {"ApiUrl": URL, "ApiName": "api"},
    "parameters": {"ProxySecret": "****", "PasswordHash": "****", "CookieKey": "****", "YouTubeApiKey": "****",
                   "BundleBucket": "b", "BundleKey": "now.zip", "Reserve": "yes"}}}


class Deploys(unittest.TestCase):
    def setUp(self):
        out = tempfile.TemporaryDirectory()
        self.addCleanup(out.cleanup)
        real = package.build
        self.enterContext(mock.patch.object(package, "build", lambda: real(Path(out.name))))
        self.page = Path(out.name) / "page"
        self.page.mkdir()
        self.enterContext(mock.patch.object(deploy, "PAGE", self.page))

    def go(self, machine, *argv, answers=("y",) * 9, password=PASSWORD):
        """Runs it. Returns the exit code and everything that was on the screen."""
        said, left = [], list(answers)

        def ask(question):
            said.append(question)
            return left.pop(0)

        hand = deploy.Deploy(machine, ask, lambda *a: said.append(" ".join(map(str, a))), lambda s: None,
                             lambda: (password, ""), lambda question: "a-youtube-key")
        err = io.StringIO()
        with redirect_stderr(err):
            code = deploy.main(list(argv), hand)
        return code, "\n".join(said) + err.getvalue()

    def test_a_first_deploy_makes_the_keys_and_gives_cloudflare_the_one_aws_has(self):
        machine = Machine(READY)
        code, said = self.go(machine)
        self.assertEqual(code, 0, said)
        made = machine.pending
        self.assertTrue(auth.Gate(None, made["PasswordHash"], made["CookieKey"]).ready)
        self.assertGreaterEqual(len(made["ProxySecret"]), 32)
        self.assertEqual((made["Reserve"], made["BundleBucket"]), ("yes", "b"))
        self.assertRegex(made["BundleKey"], r"^abc1234-[0-9a-f]{12}\.zip$")
        given = {command[command.index("put") + 1]: text for command, text in machine.calls if "put" in command}
        self.assertEqual(given, {"ONAIR_API_URL": URL, "ONAIR_PROXY_SECRET": OLD_SECRET})
        order = [" ".join(command) for command, _ in machine.calls]
        at = lambda part: next(n for n, line in enumerate(order) if part in line)  # noqa: E731
        self.assertLess(at("s3 cp"), at("execute-change-set"))
        self.assertLess(at("secret put ONAIR_PROXY_SECRET"), at("pages deploy"))     # a deployment keeps what it found

    def test_no_secret_is_ever_an_argument_or_on_the_screen(self):
        for stacks, options in ((READY, ()), (LIVE, ("--new-password", "--new-secret"))):
            machine = Machine(stacks)
            _, said = self.go(machine, *options)
            hidden = [PASSWORD, OLD_SECRET, URL, *(machine.pending[k] for k in ("PasswordHash", "CookieKey", "ProxySecret"))]
            seen = said + json.dumps([command for command, _ in machine.calls])
            self.assertEqual([secret for secret in hidden if secret in seen], [])

    def test_an_update_keeps_the_secrets_and_a_new_password_changes_the_cookie_key_too(self):
        machine = Machine(LIVE)
        self.assertEqual(self.go(machine, "api")[0], 0)
        self.assertEqual({k for k, v in machine.pending.items() if v is None},
                         {"ProxySecret", "PasswordHash", "CookieKey", "YouTubeApiKey"})
        machine = Machine(LIVE)
        self.go(machine, "api", "--new-password")
        self.assertEqual({k for k, v in machine.pending.items() if v is None}, {"ProxySecret", "YouTubeApiKey"})

    def test_a_no_changes_nothing(self):
        for stacks in (READY, LIVE):
            for what in ("all", "api"):
                machine = Machine(stacks)
                code, said = self.go(machine, what, answers=["n"])
                self.assertEqual(code, 1, said)
                self.assertEqual([c for c in machine.calls if set(c[0]) & set(CHANGES_AWS) - {"delete-stack"}], [])
                # the proposal itself is taken back, and never a stack that was there before
                self.assertEqual(bool(machine.ran("delete-stack")), stacks is READY)
                self.assertEqual(machine.ran("npx"), [])
        for what in ("page", "off", "on"):
            machine = Machine(LIVE)
            self.assertEqual(self.go(machine, what, answers=[""])[0], 1)
            self.assertEqual([c for c in machine.calls if set(c[0]) & {*CHANGES_AWS, "put", "create", "deploy", "npm"}], [], what)

    def test_it_says_when_something_would_be_deleted_to_be_made_again(self):
        self.assertIn("DELETE and make again Table", self.go(Machine(LIVE), "api", answers=["n"])[1])

    def test_an_account_without_the_first_stack_is_refused(self):
        for what in ("all", "api", "page", "back", "off", "on"):
            machine = Machine()
            code, said = self.go(machine, what)
            self.assertEqual(code, 1)
            self.assertIn("wrong account", said)
            self.assertEqual({c[0][0] for c in machine.calls}, {"aws"})
            self.assertFalse(machine.ran("create-change-set"))

    def test_first_and_down_want_the_digits_of_the_account(self):
        machine = Machine()
        self.assertEqual(self.go(machine, "first", answers=["9999"])[0], 1)
        self.assertEqual(self.go(machine, "down", answers=["3333"])[0], 1)      # nothing there to delete
        self.assertFalse(machine.ran("create-change-set"))
        code, said = self.go(machine, "first", answers=["3333", "miles@example.org", "y"])
        self.assertEqual(code, 0, said)
        self.assertEqual(machine.pending, {"AlertEmail": "miles@example.org"})
        self.assertNotIn("miles@example.org", json.dumps([c for c, _ in machine.calls]))
        machine = Machine(LIVE)
        self.assertEqual(self.go(machine, "down", answers=["y"])[0], 1)
        self.assertEqual(sorted(machine.stacks), [deploy.FIRST, deploy.SITE])
        self.assertEqual(self.go(machine, "down", answers=["3333"])[0], 0)
        self.assertEqual(list(machine.stacks), [deploy.FIRST])                  # the alert stays
        machine.stacks[deploy.GITHUB] = {"outputs": {}, "parameters": {}}
        self.assertEqual(self.go(machine, "down", "--everything", answers=["3333"])[0], 0)
        self.assertEqual(machine.stacks, {})

    def test_first_again_keeps_the_address_and_leaves_the_bucket_alone(self):
        machine = Machine(READY)
        code, said = self.go(machine, "first", answers=["3333", "y"])       # no question about the address
        self.assertEqual(code, 0, said)
        self.assertEqual(machine.pending, {"AlertEmail": None})             # None: the one AWS has
        self.assertFalse([c for c in machine.ran("create-change-set") if "--tags" in c])

    def test_what_the_site_is_made_of_is_tagged(self):
        for what, answers in (("api", ["y"]), ("back", ["1", "y"])):
            machine = Machine(LIVE)
            self.assertEqual(self.go(machine, what, answers=answers)[0], 0)
            self.assertTrue(machine.ran("create-change-set", "--tags", "Key=project,Value=onair"), what)

    def test_every_command_names_the_region(self):
        machine = Machine(READY)
        self.go(machine)
        for command, _ in machine.calls:
            if command[0] == "aws":
                self.assertEqual(command[1:3], ["--region", deploy.REGION])

    def test_a_new_account_gets_no_reservation_since_aws_would_refuse_it(self):
        for unreserved, wanted in ((10, "no"), (107, "no"), (108, "yes"), (1000, "yes")):
            machine = Machine(READY, unreserved=unreserved)
            self.go(machine, "api")
            self.assertEqual(machine.pending["Reserve"], wanted, unreserved)

    def test_a_higher_limit_does_not_undo_off(self):
        machine = Machine(LIVE)
        machine.stacks[deploy.SITE]["parameters"] = {**LIVE[deploy.SITE]["parameters"], "Reserve": "no"}
        self.go(machine, "off")
        self.assertIn("switched off", self.go(machine, "api")[1])
        self.assertEqual(machine.pending["Reserve"], "no")
        self.go(machine, "on")
        self.go(machine, "api")
        self.assertEqual(machine.pending["Reserve"], "yes")

    def test_uncommitted_changes_or_two_cloudflare_accounts_stop_it(self):
        for dirty in (" M hosted/api.py\n", "?? onair/stray.py\n"):
            machine = Machine(READY, dirty=dirty)
            self.assertIn("uncommitted", self.go(machine)[1])
            self.assertFalse(machine.ran("create-change-set"))
            self.assertFalse(machine.ran("git", "--untracked-files=no"))
        machine = Machine(LIVE, accounts=2)
        with mock.patch.dict("os.environ"):
            deploy.os.environ.pop("CLOUDFLARE_ACCOUNT_ID", None)
            self.assertIn("2 accounts", self.go(machine, "page")[1])
        self.assertFalse(machine.ran("deploy"))

    def test_nothing_to_change_is_no_fault_and_the_page_still_goes_up(self):
        machine = Machine(LIVE, changed=False, projects=[deploy.project()])
        code, said = self.go(machine)
        self.assertEqual(code, 0, said)
        self.assertFalse(machine.ran("execute-change-set"))
        self.assertFalse(machine.ran("create"))
        self.assertTrue(machine.ran("pages", "deploy", "main"))

    def test_the_page_says_which_code_it_is_and_whether_aws_runs_it_too(self):
        for what, api in (("all", package.api_id()), ("page", "")):
            self.assertEqual(self.go(Machine(LIVE), what)[0], 0)
            self.assertEqual(json.loads((self.page / package.RECORD).read_text())["api"], api)

    def test_back_offers_other_code_newest_first_and_changes_only_that(self):
        machine = Machine(LIVE)
        code, said = self.go(machine, "back", answers=["2", "y"])
        self.assertEqual(code, 0, said)
        self.assertTrue(machine.ran("--use-previous-template"))
        self.assertEqual({k: v for k, v in machine.pending.items() if v}, {"BundleKey": "older.zip"})
        self.assertNotIn("poller-1.zip", said)          # no whole bundle
        machine = Machine({**LIVE, deploy.SITE: {**LIVE[deploy.SITE], "parameters": {**LIVE[deploy.SITE]["parameters"], "PollerKey": "poller-1.zip"}}})
        self.assertEqual(self.go(machine, "back", answers=["2", "y"])[0], 0)
        self.assertEqual({k: v for k, v in machine.pending.items() if v}, {"BundleKey": "older.zip", "PollerKey": "older.zip"})
        for answer in ("", "0", "3", "x"):
            machine = Machine(LIVE)
            self.assertEqual(self.go(machine, "back", answers=[answer])[0], 1)
            self.assertFalse(machine.ran("create-change-set"))

    def test_a_first_try_that_fails_says_why(self):
        code, said = self.go(Machine(READY, fails=True))
        self.assertEqual(code, 1)
        self.assertIn("Table: no room", said)
        self.assertIn("removed what it had made", said)

    def test_first_wants_an_address_even_after_a_try_that_was_left_at_the_question(self):
        left = {deploy.FIRST: {"status": "REVIEW_IN_PROGRESS", "outputs": {}, "parameters": {}}}
        machine = Machine(left)
        self.assertEqual(self.go(machine, "first", answers=["3333", ""])[0], 1)
        self.assertFalse(machine.ran("create-change-set"))
        self.assertEqual(self.go(machine, "first", answers=["3333", "miles@example.org", "y"])[0], 0)
        self.assertEqual(machine.pending, {"AlertEmail": "miles@example.org"})

    def test_a_youtube_key_can_be_added_later_and_is_not_shown(self):
        machine = Machine(LIVE)
        said = self.go(machine, "api", "--youtube-key")[1]
        self.assertEqual(machine.pending["YouTubeApiKey"], "a-youtube-key")
        self.assertNotIn("a-youtube-key", said + json.dumps([c for c, _ in machine.calls]))

    def test_off_and_on(self):
        machine = Machine(LIVE)
        self.go(machine, "off")
        self.assertIn("switched off", self.go(machine, "api")[1])
        self.go(machine, "on")
        self.assertNotIn("switched off", self.go(machine, "api")[1])
        self.assertEqual([c[-1] for c in machine.ran("put-function-concurrency")], ["0", "5"])
        machine.stacks[deploy.SITE]["parameters"]["Reserve"] = "no"
        self.assertIn("no cap of its own", self.go(machine, "on")[1])
        self.assertTrue(machine.ran("delete-function-concurrency"))

    def with_door(self, door=None, **more):
        machine = Machine(LIVE, **more)
        machine.stacks[deploy.SITE]["parameters"] = {**LIVE[deploy.SITE]["parameters"], **({"Door": door} if door else {})}
        return machine

    def door_of(self, machine):
        return machine.stacks[deploy.SITE]["parameters"].get("Door")

    def test_open_and_shut_change_that_one_setting_and_put_no_code_up(self):
        for what, before, after in (("open", "password", "open"), ("shut", "open", "password")):
            machine = self.with_door(before)
            code, said = self.go(machine, what)
            self.assertEqual((code, self.door_of(machine)), (0, after), said)
            self.assertTrue(machine.ran("--use-previous-template"))
            self.assertEqual({k: v for k, v in machine.pending.items() if v is not None}, {"Door": after})     # all else as AWS has it
            self.assertFalse(machine.ran("cp") or machine.ran("npm") or machine.ran("npx"))
            self.assertIn("The door is", said)

    def test_the_door_stays_when_the_answer_is_no_or_it_is_that_way_already(self):
        machine = self.with_door("password")
        self.assertEqual(self.go(machine, "open", answers=["n"])[0], 1)
        self.assertEqual((self.door_of(machine), machine.ran("execute-change-set")), ("password", []))
        for what, door in (("open", "open"), ("shut", "password")):
            machine = self.with_door(door)
            code, said = self.go(machine, what, answers=[])
            self.assertEqual((code, "already" in said, machine.ran("create-change-set")), (0, True, []))

    def test_a_version_from_before_the_door_is_shut_and_cannot_be_opened(self):
        for what in ("open", "shut"):
            machine = self.with_door()
            code, said = self.go(machine, what)
            self.assertEqual((code, "from before there was a door" in said, machine.ran("create-change-set")), (1, True, []))
        self.assertEqual(deploy.wanted_door(LIVE[deploy.SITE]), "password")
        self.assertEqual(deploy.wanted_door(None), "password")
        self.assertEqual(deploy.wanted_door({"parameters": {"Door": "Open"}}), "password")

    def test_the_door_is_not_opened_under_a_deploy_but_can_always_be_shut(self):
        for status, answer in (("in_progress", None), ("queued", None), ("completed", "open")):
            machine = self.with_door("password")
            machine.runs = [{"status": "completed"}, {"status": status}]
            code, said = self.go(machine, "open")
            self.assertEqual(self.door_of(machine), answer or "password", said)
            self.assertEqual("a few minutes" in said, answer is None)
        machine = self.with_door("open")
        machine.runs = [{"status": "in_progress"}]
        code, said = self.go(machine, "shut")
        self.assertEqual((code, self.door_of(machine), "may be taken back" in said), (0, "password", True))
        machine = self.with_door("password")
        machine.runs = None                                 # GitHub cannot be asked
        code, said = self.go(machine, "open")
        self.assertEqual((code, "could not be asked" in said), (0, True))

    def test_a_deploy_by_hand_keeps_the_door_and_a_first_one_makes_it_shut(self):
        for door in ("open", "password"):
            machine = self.with_door(door)
            self.go(machine, "api", "--new-password")
            self.assertIsNone(machine.pending["Door"])      # None: the one AWS has
            self.assertEqual(self.door_of(machine), door)
        machine = Machine(READY)
        self.go(machine, "api")
        self.assertNotIn("Door", machine.pending)           # the template's own word, which is shut
        template = (deploy.HERE / "template.yaml").read_text(encoding="utf-8")
        self.assertRegex(template, r'\n  Door:\n    Type: String\n    AllowedValues: \["password", "open"\]\n    Default: "password"\n')
        self.assertIn("DOOR: !Ref Door", template)

    def test_it_runs_only_where_someone_can_answer_and_in_its_own_region(self):
        with redirect_stderr(io.StringIO()), mock.patch("sys.stdin") as stdin:
            stdin.isatty.return_value = False
            self.assertEqual(deploy.main(["first"]), 2)
            stdin.isatty.return_value = True
            with mock.patch.dict("os.environ", {"AWS_REGION": "eu-west-1"}):
                self.assertEqual(deploy.main(["first"]), 2)
            for bad in (["api", "--new-secret"], ["page", "--new-password"], ["api", "--everything"]):
                with self.assertRaises(SystemExit):
                    deploy.main(bad)


class Files(unittest.TestCase):
    def test_the_numbers_said_twice_are_the_same(self):
        template = (deploy.HERE / "template.yaml").read_text(encoding="utf-8")
        copies = [int(n) for n in re.findall(r"!If \[Reserving, (\d+)", template)]
        self.assertEqual(copies[-1], deploy.MOST_COPIES)
        self.assertEqual(sum(copies) + 100, deploy.NEEDED)
        config = (deploy.WEB / "wrangler.jsonc").read_text(encoding="utf-8")
        self.assertIn('"pages_build_output_dir": "../hosted/build/page"', config)
        self.assertEqual(deploy.PAGE, package.ROOT / "hosted" / "build" / "page")
        proxy = (deploy.WEB / "functions" / "api" / "[[path]].ts").read_text(encoding="utf-8")
        from hosted import api
        self.assertIn(f"MAX_BODY = {api.MAX_BODY};", proxy)
        for header in (api.PROXY_HEADER, api.CITY_HEADER, api.LAT_HEADER, api.LON_HEADER, api.ADDRESS_HEADER):
            self.assertIn(f"'{header}'", proxy)

    def test_the_budget_warns_at_a_dollar_and_counts_what_credits_would_hide(self):
        first = (deploy.HERE / "first.yaml").read_text(encoding="utf-8")
        self.assertIn("BudgetLimit: {Amount: 1, Unit: USD}", first)
        self.assertIn("IncludeCredit: false", first)
        counted = re.findall(r"^ {12}- (\w+(?: \w+)*)", first, re.M)
        self.assertEqual(counted, ["AWS Lambda", "Amazon DynamoDB", "AWS Data Transfer", "AmazonCloudWatch",
                                   "CloudWatch Events", "Amazon Simple Storage Service"])
        # a kind of service that is new in the site has to be counted too
        site = (deploy.HERE / "template.yaml").read_text(encoding="utf-8")
        self.assertEqual(set(re.findall(r"^    Type: AWS::(\w+)::", site, re.M)), {"DynamoDB", "Serverless", "Logs"})
        self.assertNotIn("Default:", first)
        self.assertNotIn("Expiration", first)       # the bundle that runs has to stay
        self.assertNotRegex(first, r"[\w.]+@[\w]+\.[a-z]+")


if __name__ == "__main__":
    unittest.main()
