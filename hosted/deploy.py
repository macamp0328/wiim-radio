"""Put the hosted site on AWS and Cloudflare, change it, take it back or take it down (#94).

    python3 -m hosted.deploy first      once, before anything else: the $1 budget alert and a bucket for the code
    python3 -m hosted.deploy            the site: AWS, then the page on Cloudflare. The same to update it.
    python3 -m hosted.deploy api        only AWS
    python3 -m hosted.deploy page       only the page and its proxy
    python3 -m hosted.deploy back       AWS runs the code of an earlier deploy again
    python3 -m hosted.deploy open       the site wants no password any more. `shut` undoes it: the old one works again.
    python3 -m hosted.deploy off        in a hurry: AWS answers nobody. `on` undoes it.
    python3 -m hosted.deploy github     once: let GitHub do it after each merge (hosted/autodeploy.py)
    python3 -m hosted.deploy down       delete the site (--everything: the budget and the bucket too)

    --new-password                      also ask for a new password, which logs everyone out
    --youtube-key                       also ask for a YouTube search key, so that Share sends a song's link
    --new-secret                        also make a new secret between Cloudflare and AWS

docs/going-live.md is the list to follow; README.md ("Deploying") says how it works. It uses the `aws`
command as it is signed in, and Cloudflare's `wrangler` through npx, which installs nothing for good.

**It asks first.** Each step says what it will do, in which account, and AWS's own list of changes is
shown before any of them is made. Answers are typed in a terminal, so nothing can say yes for Miles.

**The right account.** The region is fixed here. `first` wants the account's last four digits typed;
every other command wants the stack that `first` made, and refuses an account without it. `down` wants the
digits too, and is content with either stack.

**Secrets.** The password is typed and only its hash is used. The other keys are made here. Each goes to a
command through its standard input and never in its arguments, where `ps` and the shell's history
would have it, and none is printed or written to a file. AWS keeps them as settings of the API's
function, and `page` reads the one it needs from there, so a deploy that stopped half way can simply
be run again.
"""
import argparse
import getpass
import hashlib
import http.client
import json
import os
import re
import secrets
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import quote
from typing import Any, Callable, Dict, List, Optional, Sequence

from hosted import auth, package

ROOT = Path(__file__).resolve().parent.parent
HERE = ROOT / "hosted"
WEB = ROOT / "web"
PAGE = package.BUILD / "page"
REGION = "us-east-1"                    # nearest to Miles, and where AWS keeps budgets
FIRST, SITE, GITHUB = "onair-first", "onair-site", "onair-github"
REPO = "macamp0328/wiim-radio"
ENVIRONMENT = "public-site"             # on GitHub: holds the keys, and only `main` may use it
WORKFLOW = "deploy.yml"
DOOR = "Door"                           # the template's parameter: auth.OPEN, or the password is wanted
SHUT = "password"
SWITCH = "PUBLIC_SITE_DEPLOYS"          # a variable of the repository: "on" once `github` is done
CLOUDFLARE = "https://api.cloudflare.com/client/v4"
NEW_TOKEN = ("https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys="
             + quote('[{"key":"page","type":"edit"}]', safe="") + "&name=onair-github")
WRANGLER = "wrangler@4.177.0"           # tried with this one, 22 Dec 2026
NEEDED = 108                            # copies that must be free before 8 can be reserved: 100 always stay
MOST_COPIES = 5                         # of the API at once, as template.yaml has it
WAIT = 20 * 60                          # seconds for AWS to finish one change

Run = Callable[..., subprocess.CompletedProcess]


class Stop(Exception):
    """Nothing more is done, and why."""


def wanted_door(site: Optional[dict]) -> str:
    """Which way the door is meant to be, from AWS's settings of the site (`Deploy.stack`). Shut, when they do not say."""
    return auth.OPEN if site and site["parameters"].get(DOOR) == auth.OPEN else SHUT


def project() -> str:
    """The Cloudflare Pages project's name, from the file wrangler reads it from."""
    return re.search(r'"name": "([a-z0-9-]+)"', (WEB / "wrangler.jsonc").read_text(encoding="utf-8")).group(1)


def cloudflare(method: str, path: str, token: str) -> dict:
    """One answer of Cloudflare's own interface, or Stop. Nothing of the request is in what it says."""
    request = urllib.request.Request(CLOUDFLARE + path, method=method, headers={"Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(request, timeout=30) as reply:
            return json.loads(reply.read()).get("result") or {}
    except urllib.error.HTTPError as e:
        raise Stop(f"Cloudflare said {e.code} to {method} of the Pages project.") from None
    except (OSError, http.client.HTTPException, ValueError) as e:
        raise Stop(f"Cloudflare did not answer ({type(e).__name__}).") from None


class Deploy:
    wrangler_command: Sequence[str] = ("npx", "--yes", WRANGLER)

    def __init__(self, run: Run = subprocess.run, ask: Callable[[str], str] = input,
                 say: Callable[..., None] = print, nap: Callable[[float], None] = time.sleep,
                 new_password: Callable[[], Any] = auth._ask, hidden: Callable[[str], str] = getpass.getpass,
                 cloud: Callable[[str, str, str], dict] = cloudflare):
        self.run, self.ask, self.say, self.nap = run, ask, say, nap
        self.new_password, self.hidden, self.cloud = new_password, hidden, cloud
        self._secrets: List[str] = []       # what must never be printed, whoever says it

    # ---- the two command line tools ------------------------------------------------
    def _clean(self, text: str) -> str:
        for secret in self._secrets:
            text = text.replace(secret, "(secret)") if secret else text
        return text.strip()

    def aws(self, *args: str, parameters: Optional[List[dict]] = None) -> dict:
        """One `aws` command's answer. `parameters` go in by standard input. (Only they can: the command
        reads the file of --cli-input-json twice, and there is nothing left the second time.)"""
        command = ["aws", "--region", REGION, "--output", "json", "--no-cli-pager", *args]
        if parameters is not None:
            command += ["--parameters", "file:///dev/stdin"]
        try:
            done = self.run(command, input=None if parameters is None else json.dumps(parameters),
                            capture_output=True, text=True)
        except FileNotFoundError:
            raise Stop("The `aws` command is not installed.") from None
        if done.returncode:
            raise Stop(f"aws {' '.join(args[:2])}: {self._clean(done.stderr)}")
        return json.loads(done.stdout) if done.stdout.strip() else {}

    def wrangler(self, *args: str, send: Optional[str] = None, show: bool = False) -> str:
        env = {**os.environ, "WRANGLER_SEND_METRICS": "false", "WRANGLER_HIDE_BANNER": "true"}
        try:
            done = self.run([*self.wrangler_command, *args], cwd=WEB, env=env, input="" if send is None else send,
                            text=True, stdout=None if show else subprocess.PIPE, stderr=None if show else subprocess.PIPE)
        except FileNotFoundError:
            raise Stop(f"`{self.wrangler_command[0]}` is not installed.") from None
        if done.returncode:
            raise Stop(f"wrangler {' '.join(args[:3])} did not work. "
                       + self._clean((done.stderr or "") + (done.stdout or "")))
        return done.stdout or ""

    def gh(self, *args: str, send: Optional[str] = None) -> str:
        """One `gh` command's answer. A secret goes in by standard input."""
        try:
            done = self.run(["gh", *args], input=send, capture_output=True, text=True)
        except FileNotFoundError:
            raise Stop("GitHub's `gh` command is not installed.") from None
        if done.returncode:
            raise Stop(f"gh {' '.join(args[:2])}: {self._clean(done.stderr)}")
        return done.stdout

    # ---- asking --------------------------------------------------------------------
    def agree(self, found: dict) -> None:
        """Asked with AWS's whole answer about a change, after it was shown and before it is made. Raises to stop it."""
        self.yes("Do it?")

    def yes(self, question: str) -> None:
        if self.ask(f"{question} [y/N] ").strip().lower() not in ("y", "yes"):
            raise Stop("Stopped. Nothing was changed by this step.")

    def account(self) -> str:
        try:
            who = self.aws("sts", "get-caller-identity")
        except Stop as e:
            raise Stop(f"{e}\nSign in first: aws login (docs/going-live.md, step 1, if you use a profile)") from None
        self.say(f"AWS account ending {who['Account'][-4:]}, as {who['Arn'].rsplit(':', 1)[-1]}, region {REGION}.")
        return who["Account"]

    def right_account(self) -> Dict[str, str]:
        """The outputs of the first stack. Refuses an account that has none."""
        self.account()
        first = self.stack(FIRST)
        if not first or not first["outputs"].get("Bucket"):
            raise Stop(f"This account has no {FIRST} stack. Either it is the wrong account, or "
                       "`python3 -m hosted.deploy first` has not been run yet.")
        return first["outputs"]

    def typed_digits(self, account: str, question: str) -> None:
        if self.ask(f"{question}\nType the last four digits of the account number to go on: ").strip() != account[-4:]:
            raise Stop("Those are not its digits. Nothing was changed.")

    # ---- stacks --------------------------------------------------------------------
    def stack(self, name: str) -> Optional[dict]:
        try:
            found = self.aws("cloudformation", "describe-stacks", "--stack-name", name)["Stacks"][0]
        except Stop as e:
            if "does not exist" in str(e):
                return None
            raise
        return {"status": found["StackStatus"], "id": found.get("StackId", name),
                "outputs": {o["OutputKey"]: o["OutputValue"] for o in found.get("Outputs", [])},
                "parameters": {p["ParameterKey"]: p.get("ParameterValue", "") for p in found.get("Parameters", [])}}

    def _until(self, done: Callable[[], Optional[str]], what: str) -> str:
        for _ in range(WAIT // 4):
            state = done()
            if state:
                return state
            self.nap(4)
        raise Stop(f"AWS is still at it after {WAIT // 60} minutes. Look at the {what} stack in the AWS console.")

    def change(self, name: str, template: Optional[str], parameters: Dict[str, str],
               before: Callable[[], Any] = lambda: None) -> bool:
        """Make or change a stack from a file of this folder: ask AWS what would change, show it, ask, do it. A parameter that
        is not given stays as it is, and so does the template when that is None. `before` is done between the yes and the change. False when
        there was nothing to change."""
        held = self.stack(name)
        new = held is None or held["status"] == "REVIEW_IN_PROGRESS"
        if held and not new and not held["status"].endswith("_COMPLETE"):
            raise Stop(f"The {name} stack is in the state {held['status']}. Wait, or look at it in the AWS console.")
        known = {} if new else held["parameters"]
        wanted = known if template is None else \
            re.findall(r"^  (\w+):", re.split(r"(?m)^Parameters:\n", (HERE / template).read_text(encoding="utf-8"))[1].split("\n\n")[0], re.M)
        kept = [key for key in wanted if key in known and key not in parameters]
        change = f"change-{int(time.time())}"
        this = ("--stack-name", name, "--change-set-name", change)
        # a first try that fails leaves nothing behind
        kind = ("--change-set-type", "CREATE", "--on-stack-failure", "DELETE") if new else ("--change-set-type", "UPDATE")
        # so that the bill can be split by project one day; the first stack goes without, to leave its bucket alone
        tags = ("--tags", "Key=project,Value=onair") if name == SITE else ()
        made = self.aws("cloudformation", "create-change-set", *this, *kind, *tags,
                        "--capabilities", "CAPABILITY_IAM", "CAPABILITY_AUTO_EXPAND",
                        *(("--use-previous-template",) if template is None else ("--template-body", f"file://{HERE / template}")),
                        parameters=[{"ParameterKey": k, "ParameterValue": v} for k, v in parameters.items()]
                        + [{"ParameterKey": k, "UsePreviousValue": True} for k in kept])

        def drop() -> None:
            self.aws("cloudformation", "delete-stack", "--stack-name", name) if new else \
                self.aws("cloudformation", "delete-change-set", *this)

        def looked() -> Optional[str]:
            found.clear()
            found.update(self.aws("cloudformation", "describe-change-set", *this))
            return found["Status"] if found["Status"] in ("CREATE_COMPLETE", "FAILED") else None

        found: dict = {}
        if self._until(looked, name) == "FAILED":
            why = found.get("StatusReason", "")
            drop()
            if "didn't contain changes" in why or "No updates are to be performed" in why:
                self.say(f"{name}: nothing to change.")
                return False
            raise Stop(f"AWS refused the change: {self._clean(why)}")
        self.say(f"\nWhat AWS will do in {name}:")
        for item in (c["ResourceChange"] for c in found.get("Changes", [])):
            action = {"Add": "make", "Modify": "change", "Remove": "DELETE"}.get(item["Action"], item["Action"])
            if item.get("Replacement") == "True":
                action = "DELETE and make again"
            self.say(f"  {action:<8} {item['LogicalResourceId']} ({item['ResourceType'].removeprefix('AWS::')})")
        try:
            self.agree(found)
            before()
        except BaseException:
            drop()
            raise
        self.aws("cloudformation", "execute-change-set", *this)
        self.say("Working on it. A minute or three.")
        self.settled(name, made.get("StackId", name))
        return True

    def settled(self, name: str, known_as: str = "", gone: bool = False) -> None:
        """Wait until AWS is done. `known_as` is the stack's full id, which still finds what happened to
        one that failed and was removed."""
        def looked() -> Optional[str]:
            held = self.stack(name)
            if held is None:
                return "gone"
            return None if held["status"].endswith("_IN_PROGRESS") else held["status"]

        state = self._until(looked, name)
        if state in (("gone",) if gone else ("CREATE_COMPLETE", "UPDATE_COMPLETE")):
            return
        events = self.aws("cloudformation", "describe-stack-events", "--stack-name", known_as or name,
                          "--max-items", "60").get("StackEvents", [])
        why = "\n".join(f"  {e['LogicalResourceId']}: {e.get('ResourceStatusReason', '')}"
                        for e in reversed(events) if e["ResourceStatus"].endswith("_FAILED"))
        after = {"gone": "AWS removed what it had made", "UPDATE_ROLLBACK_COMPLETE": "AWS put back what was there before"}.get(
            state, "look at the stack in the AWS console")
        raise Stop(f"That did not work ({name}: {state}); {after}.\n{self._clean(why)}")

    # ---- the commands --------------------------------------------------------------
    def first(self) -> None:
        account = self.account()
        self.say("This makes an alert by email when the kinds of service On Air uses have cost 10 cents in a month, one\n"
                 "dollar, or are on their way to a dollar, and a private bucket for the site's code. Both are free or under\n"
                 "a cent a year. If they are there already, it brings them up to date, with the email address they have.")
        self.typed_digits(account, "Is this the account the site should live in?")
        parameters = {}
        held = self.stack(FIRST)
        if not held or held["status"] == "REVIEW_IN_PROGRESS":      # a try that was left at the question
            email = self.ask("Where should the alerts go? Your email address: ").strip()
            if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
                raise Stop("That is not an email address. Nothing was changed.")
            self._secrets.append(email)
            parameters["AlertEmail"] = email
        self.change(FIRST, "first.yaml", parameters)
        self.say("Done. Next: python3 -m hosted.deploy")

    def _commit(self) -> str:
        git = lambda *args: self.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True)  # noqa: E731
        if git("status", "--porcelain").stdout.strip():         # new files count: the bundle would take them in
            raise Stop("There are uncommitted changes or new files here. Deploy a commit, so that it can be found again.")
        commit = git("rev-parse", "--short", "HEAD").stdout.strip()
        merged = not git("merge-base", "--is-ancestor", "HEAD", "origin/main").returncode
        self.say(f"Commit {commit}" + ("." if merged else ", which is NOT in main yet."))
        return commit

    def api(self, new_password: bool = False, new_secret: bool = False, youtube_key: bool = False) -> None:
        bucket = self.right_account()["Bucket"]
        commit = self._commit()
        held = self.stack(SITE)
        new = held is None or held["status"] == "REVIEW_IN_PROGRESS"
        parameters = {}
        if new or new_password:
            password, wrong = self.new_password()
            if password is None:
                raise Stop(wrong)
            parameters.update(PasswordHash=auth.hash_password(password), CookieKey=secrets.token_urlsafe(48))
        if new or new_secret:
            parameters["ProxySecret"] = secrets.token_urlsafe(48)
        if youtube_key:
            parameters["YouTubeApiKey"] = self.hidden("The YouTube search key (nothing shows; Enter for none): ").strip()
        self._secrets += parameters.values()
        packed = package.build()
        key = f"{commit}-{hashlib.sha256(packed.read_bytes()).hexdigest()[:12]}.zip"
        parameters.update(BundleBucket=bucket, BundleKey=key, PollerKey=package.poller_key(), Reserve=self._reserve(held))
        self.change(SITE, "template.yaml", parameters, before=lambda: self.upload(packed, bucket, key))
        self.say("AWS is up to date.")
        if self._is_off(self.stack(SITE)):       # a deploy does not undo `off`: AWS sees no change there
            self.say("But it is switched off and answers nobody. To undo that: python3 -m hosted.deploy on")

    def upload(self, packed: Path, bucket: str, key: str) -> None:
        """Both bundles that `package.build` made."""
        for path, name in ((packed, key), (packed.with_name(package.POLLER_ZIP), package.poller_key())):
            self.aws("s3", "cp", str(path), f"s3://{bucket}/{name}", "--only-show-errors")

    def _is_off(self, site: Optional[dict]) -> bool:
        name = (site or {"outputs": {}})["outputs"].get("ApiName")
        return bool(name) and self.aws("lambda", "get-function-concurrency", "--function-name", name).get(
            "ReservedConcurrentExecutions") == 0

    def _reserve(self, held: Optional[dict]) -> str:
        """Can the functions have a cap of their own? Not in a new account whose own cap is as low."""
        if held and held["parameters"].get("Reserve") == "yes":
            return "yes"
        if self._is_off(held):          # setting a cap now would switch it on again
            return "no"
        limits = self.aws("lambda", "get-account-settings")["AccountLimit"]
        if limits["UnreservedConcurrentExecutions"] >= NEEDED:
            return "yes"
        self.say(f"This account may run {limits['ConcurrentExecutions']} copies of all functions at once, too few to "
                 f"divide up: that number is the cap.\nAWS may raise it by itself. From {NEEDED} on, the next deploy "
                 "gives the site its own, lower caps;\nuntil then a raise makes a flood dearer. Asking AWS for a higher limit is free.")
        return "no"

    def page(self, with_api: bool = False) -> None:
        self.right_account()
        site = self.stack(SITE)
        if not site or not site["outputs"].get("ApiUrl"):
            raise Stop("AWS has no site yet: run `python3 -m hosted.deploy` first.")
        self._commit()
        try:
            who = json.loads(self.wrangler("whoami", "--json"))
        except (Stop, ValueError):
            raise Stop(f"Not signed in to Cloudflare. Sign in first: npx {WRANGLER} login") from None
        accounts = [a["name"] for a in who.get("accounts") or []]
        if len(accounts) != 1 and not os.environ.get("CLOUDFLARE_ACCOUNT_ID"):
            raise Stop(f"This Cloudflare sign-in reaches {len(accounts)} accounts. Set CLOUDFLARE_ACCOUNT_ID to the one to use.")
        name = project()
        there = name in [p["Project Name"] for p in json.loads(self.wrangler("pages", "project", "list", "--json"))]
        self.say(f"\nCloudflare account: {', '.join(accounts)}\nThis will:")
        if not there:
            self.say(f"  make   the Pages project {name} (free), with an address ending in .pages.dev")
        self.say("  set    its two secrets, the address of the API and the secret it wants to see\n"
                 "  build  the page here, and put it and its proxy live")
        self.yes("Do it?")
        settings = self.aws("lambda", "get-function-configuration", "--function-name", site["outputs"]["ApiName"])
        secret, address = settings["Environment"]["Variables"]["PROXY_SECRET"], site["outputs"]["ApiUrl"]
        self._secrets += [secret, address]
        for command in (["npm", "ci"], ["npm", "run", "build:hosted"]):
            if self.run(command, cwd=WEB).returncode:
                raise Stop(f"`{' '.join(command)}` did not work. Nothing was changed on Cloudflare.")
        # which code this is, for anyone to read. Alone, this command does not know what AWS runs.
        package.record(PAGE, api=None if with_api else "")
        if not there:
            self.wrangler("pages", "project", "create", name, "--production-branch", "main")
        # before the page: Cloudflare gives a deployment the secrets there are when it is made
        self.wrangler("pages", "secret", "put", "ONAIR_API_URL", "--project-name", name, send=address)
        self.wrangler("pages", "secret", "put", "ONAIR_PROXY_SECRET", "--project-name", name, send=secret)
        self.wrangler("pages", "deploy", str(PAGE), "--project-name", name, "--branch", "main", show=True)
        self.say("The page is up. Check it: python3 -m hosted.check_site")

    def github(self) -> None:
        """All that GitHub needs to deploy by itself after a merge. Run again, it brings it up to date."""
        bucket = self.right_account()["Bucket"]
        if not self.stack(SITE):
            raise Stop("There is no site yet: run `python3 -m hosted.deploy` first.")
        said = json.loads(self.gh("api", f"repos/{REPO}/actions/oidc/customization/sub"))
        prefix = said.get("sub_claim_prefix", "")
        owner, name = REPO.split("/")
        ids = re.fullmatch(rf"repo:{owner}@(\d+)/{name}@(\d+)", prefix)
        if not ids or not said.get("use_default"):
            raise Stop("GitHub does not name this repository the way it is expected to. Nothing was changed.")
        accounts = json.loads(self.wrangler("whoami", "--json")).get("accounts") or []
        if len(accounts) != 1:
            raise Stop(f"Sign in to Cloudflare with the one account that has the site: npx {WRANGLER} login")
        self.say(f"\nThis lets GitHub put a merge to main of {REPO} live by itself. It will:\n"
                 f"  make   on GitHub: the environment {ENVIRONMENT}, which only main may use\n"
                 "  make   on AWS: a role that only that environment may take, and that can change this site and nothing else\n"
                 "  keep   in that environment: the role's name, the number of the Cloudflare account, and a token for\n"
                 "         Cloudflare Pages that you make in a minute\nAll of it is free.")
        self.yes("Go on?")
        place = f"repos/{REPO}/environments/{ENVIRONMENT}"
        self.gh("api", "-X", "PUT", place, "--input", "-", send=json.dumps(
            {"deployment_branch_policy": {"protected_branches": False, "custom_branch_policies": True}}))
        rules = [(r["name"], r.get("type", "branch")) for r in
                 json.loads(self.gh("api", f"{place}/deployment-branch-policies"))["branch_policies"]]
        if not rules:
            self.gh("api", "-X", "POST", f"{place}/deployment-branch-policies", "-f", "name=main", "-f", "type=branch")
        elif rules != [("main", "branch")]:
            raise Stop(f"The environment {ENVIRONMENT} on GitHub lets in more than main. Look at it there first.")
        held = self.stack(GITHUB)
        if held and held["status"] != "REVIEW_IN_PROGRESS":
            makes = held["parameters"].get("MakeProvider", "yes")
        else:                               # an account can have only one of these
            there = self.aws("iam", "list-open-id-connect-providers").get("OpenIDConnectProviderList", [])
            makes = "no" if any(p["Arn"].endswith("/token.actions.githubusercontent.com") for p in there) else "yes"
        self.change(GITHUB, "github.yaml", {"Subject": f"{prefix}:environment:{ENVIRONMENT}", "RepositoryId": ids.group(2),
                                            "BundleBucket": bucket, "MakeProvider": makes})
        role = self.stack(GITHUB)["outputs"]["Role"]
        self._secrets += [role, accounts[0]["id"]]
        self.say(f"\nNow the token. Open this page, choose the account, then Continue to summary, Create Token, Copy:\n  {NEW_TOKEN}\n"
                 "It should say Cloudflare Pages: Edit, and nothing else.")
        token = self.hidden("Paste the token (nothing shows; Enter to keep the one GitHub has): ").strip()
        if token:
            self._secrets.append(token)
            self.cloud("GET", f"/accounts/{accounts[0]['id']}/pages/projects/{project()}", token)     # does it work?
        elif "CLOUDFLARE_API_TOKEN" not in self.gh("secret", "list", "--env", ENVIRONMENT, "--repo", REPO):
            raise Stop("GitHub has no token yet. Run this again when you have made one.")
        for key, value in (("AWS_ROLE", role), ("CLOUDFLARE_ACCOUNT_ID", accounts[0]["id"]), ("CLOUDFLARE_API_TOKEN", token)):
            if value:
                self.gh("secret", "set", key, "--env", ENVIRONMENT, "--repo", REPO, send=value)
        self.gh("variable", "set", SWITCH, "--repo", REPO, "--body", "on")
        self.say("Done. From the next merge on, GitHub puts it live. To stop that for a while:\n"
                 f"  gh variable set {SWITCH} --repo {REPO} --body off")

    def back(self) -> None:
        bucket = self.right_account()["Bucket"]
        held = self.stack(SITE)
        if not held:
            raise Stop("There is no site to take back.")
        running = held["parameters"]["BundleKey"]
        listed = self.aws("s3api", "list-objects-v2", "--bucket", bucket).get("Contents", [])
        older = sorted((o for o in listed if o["Key"] != running and not o["Key"].startswith(package.POLLER_KEY)), key=lambda o: o["LastModified"], reverse=True)[:9]
        if not older:
            raise Stop("There is no other code to go back to.")
        self.say(f"Running now: {running}\nEarlier:")
        for n, item in enumerate(older, 1):
            self.say(f"  {n}  {item['Key']}  put there {item['LastModified'][:16].replace('T', ' ')}")
        choice = self.ask("Which one? ").strip()
        if not re.fullmatch(r"[1-9]", choice) or int(choice) > len(older):
            raise Stop("Stopped. Nothing was changed.")
        chosen = older[int(choice) - 1]["Key"]      # it has the poller in it as well
        self.change(SITE, None, {name: chosen for name in ("BundleKey", "PollerKey") if name in held["parameters"]})
        self.say("AWS runs that code now. The page has its own way back: Cloudflare, Workers & Pages, the project,\n"
                 "Deployments, the three dots, Rollback to this deployment.\nThe next merge that changes the site puts the newest "
                 "code up again. To hold that off:\n"
                 f"  gh variable set {SWITCH} --repo {REPO} --body off")

    def switch(self, on: bool) -> None:
        self.right_account()
        site = self.stack(SITE)
        if not site:
            raise Stop("There is no site.")
        name = site["outputs"]["ApiName"]
        self.yes("Let AWS answer again?" if on else "Stop AWS from answering anyone? Music that plays goes on, songs stop changing.")
        if on and site["parameters"].get("Reserve") != "yes":
            self.aws("lambda", "delete-function-concurrency", "--function-name", name)
            self.say("It has no cap of its own. Run `python3 -m hosted.deploy api` next: it sets one if AWS now allows it.")
        else:
            self.aws("lambda", "put-function-concurrency", "--function-name", name,
                     "--reserved-concurrent-executions", str(MOST_COPIES if on else 0))
        self.say("AWS answers again." if on else "AWS answers nobody. Undo it with: python3 -m hosted.deploy on")

    def door(self, to: str) -> None:
        """Open the site to everyone, or want the password again. One setting changes, and no code."""
        self.right_account()
        site = self.stack(SITE)
        if not site:
            raise Stop("There is no site.")
        opens = to == auth.OPEN
        if DOOR not in site["parameters"]:
            raise Stop("What AWS runs is from before there was a door to open: it wants the password from everyone.\n"
                       "Nothing was changed." + (" Put the newest up first: python3 -m hosted.deploy" if opens else ""))
        if wanted_door(site) == to:
            return self.say("It is open already. Nothing was changed." if opens else
                            "It is shut already: everyone is asked for the password. Nothing was changed.")
        if self._deploying():
            if opens:
                raise Stop("GitHub is putting a merge live at this moment, and its last check would find the door other than it\n"
                           "expects. Nothing was changed. Run this again in a few minutes.")
            self.say("GitHub is putting a merge live at this moment. Shutting the door is safe, but that merge may be taken back:\n"
                     f"put it up again afterwards with: gh workflow run {WORKFLOW} --repo {REPO}")
        self.say("\nThis opens the site: anyone with the address uses it, with no password." if opens else
                 "\nThis shuts the site: everyone is asked for the password, the same one as before. Someone who typed it in\n"
                 "the last 30 days is still let in. Music that plays goes on.")
        self.say("AWS's list should have ApiFunction to change, and nothing to make or DELETE. Else answer n.")
        self.change(SITE, None, {DOOR: to})
        self.say("The door is open. To shut it again: python3 -m hosted.deploy shut" if opens else
                 "The door is shut. To open it again: python3 -m hosted.deploy open")
        if self._is_off(self.stack(SITE)):
            self.say("But AWS is switched off and answers nobody. To undo that: python3 -m hosted.deploy on")
        self.say("Check it: python3 -m hosted.check_site")

    def _deploying(self) -> bool:
        """Is GitHub at work on the site? When it cannot be asked, that is said and taken for no."""
        try:
            runs = json.loads(self.gh("api", f"repos/{REPO}/actions/workflows/{WORKFLOW}/runs?branch=main&per_page=20"))["workflow_runs"]
            return any(run["status"] != "completed" for run in runs)
        except (Stop, ValueError, KeyError, TypeError):
            self.say("(GitHub could not be asked whether it is putting a merge live just now. If it is, wait until it has.)")
            return False

    def down(self, everything: bool = False) -> None:
        account = self.account()
        first = self.stack(FIRST)
        site = self.stack(SITE)
        if not first and not site:
            raise Stop("Neither stack is in this account: there is nothing to delete, or it is the wrong account.")
        self.say(f"This deletes from AWS: {SITE} (the functions, the schedules, the song log and the guide)"
                 + (f", {FIRST} (the budget alert, and the bucket with the code) and {GITHUB} (GitHub's way in)." if everything
                    else f". The budget alert and the bucket stay ({FIRST}; --everything deletes them too).")
                 + "\nIt cannot be undone, but the site can be made again and fills itself, all but the song log.")
        self.typed_digits(account, "Delete it?")
        if site:
            self.aws("cloudformation", "delete-stack", "--stack-name", SITE)
            self.settled(SITE, site["id"], gone=True)
        helper = self.stack(GITHUB) if everything else None
        if helper:
            self.aws("cloudformation", "delete-stack", "--stack-name", GITHUB)
            self.settled(GITHUB, helper["id"], gone=True)
        if first and everything:
            self.aws("s3", "rm", f"s3://{first['outputs']['Bucket']}", "--recursive", "--only-show-errors")
            self.aws("cloudformation", "delete-stack", "--stack-name", FIRST)
            self.settled(FIRST, first["id"], gone=True)
        self.say("Gone from AWS. The page is still on Cloudflare and says it cannot reach the radio. To delete it: Workers\n"
                 f"& Pages, {project()}, Custom domains (remove the domain), then Settings, Delete project.\n"
                 f"So that merges stop trying: gh variable set {SWITCH} --repo {REPO} --body off")


def main(argv: Optional[Sequence[str]] = None, deploy: Optional[Deploy] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m hosted.deploy", formatter_class=argparse.RawDescriptionHelpFormatter,
                                     description=(__doc__ or "").split("\n\ndocs/")[0])
    parser.add_argument("what", nargs="?", default="all",
                        choices=["first", "all", "api", "page", "back", "open", "shut", "off", "on", "github", "down"])
    parser.add_argument("--new-password", action="store_true")
    parser.add_argument("--new-secret", action="store_true")
    parser.add_argument("--youtube-key", action="store_true")
    parser.add_argument("--everything", action="store_true")
    args = parser.parse_args(argv)
    if args.new_secret and args.what != "all":
        parser.error("--new-secret needs both sides changed: python3 -m hosted.deploy --new-secret")
    if (args.new_password or args.youtube_key) and args.what not in ("all", "api") or args.everything and args.what != "down":
        parser.error("that option does not go with that command")
    if deploy is None:
        if not sys.stdin.isatty():
            print("Run this in a terminal: it asks before it does anything.", file=sys.stderr)
            return 2
        for name in ("AWS_REGION", "AWS_DEFAULT_REGION"):
            if os.environ.get(name, REGION) != REGION:
                print(f"{name} is set to {os.environ[name]}, and the site lives in {REGION}. Unset it first.", file=sys.stderr)
                return 2
        deploy = Deploy()
    try:
        if args.what == "first":
            deploy.first()
        if args.what in ("all", "api"):
            deploy.api(args.new_password, args.new_secret, args.youtube_key)
        if args.what in ("all", "page"):
            deploy.page(with_api=args.what == "all")
        if args.what == "github":
            deploy.github()
        if args.what == "back":
            deploy.back()
        if args.what in ("open", "shut"):
            deploy.door(auth.OPEN if args.what == "open" else SHUT)
        if args.what in ("on", "off"):
            deploy.switch(args.what == "on")
        if args.what == "down":
            deploy.down(args.everything)
    except Stop as e:
        print(e, file=sys.stderr)
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\nStopped. If AWS was already at work, it goes on by itself.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
