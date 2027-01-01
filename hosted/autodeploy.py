"""GitHub puts a merge on the public site by itself, and takes it back when the site is not well (#233).

    python3 -m hosted.autodeploy wait       is the newest merge live yet? Waits for it. Needs no sign-in at AWS or Cloudflare.

`wait` ends with 0 when it is live, or when it changes nothing on the site; 1 when it was held, undone, never tested or not seen;
2 when the set-up (`python3 -m hosted.deploy github`, docs/going-live.md) is not done or is switched off.
The other commands are the steps of .github/workflows/deploy.yml and run only there:

    pick        which commit may go live: the newest of main that passed its checks. Is the site made of anything else?
    build       the page, in the same sandbox as Auto Release's, and whether it came out any different
    aws         the AWS half, unless AWS's own list of changes has something that is Miles's to decide
    page        the page and its proxy
    check       is the site well, is it this commit, and is its door the way Miles left it? (no password)
    page-back, aws-back     what was there before

**What is compared** is what is live, never the commit before: the page has a small file (package.RECORD) that names its
commit and what both halves were made of. So a deploy that failed or was skipped is made up for by the next one, and each run
picks its commit afresh, so of two merges the older can never end up on top.

**What waits for Miles** (`held`): everything in AWS's list that is not known to be harmless. The role on AWS
(github.yaml) could not do most of it anyway. He lets it through with `python3 -m hosted.deploy` on his Mac.

**The door** (`python3 -m hosted.deploy open`, #280) is Miles's. A deploy keeps it as it finds it, and `check` is told which way it is
meant to be by the job that read AWS's settings, never by the site. When it is not told, the door is meant to be shut.

**The check's secret** (#310). While Cloudflare challenges GitHub's machine at the domain, `check` looks at the Pages project's address,
where the proxy answers only who sends ONAIR_CHECK_SECRET. It goes to that one address and to no other (`Site._fetch`). When the
proxy refuses it there (GitHub has none, or another one), that says nothing about the new version: the rest is checked, nothing
is taken back, and the run carries a warning.

**The logs are public.** Nothing AWS or Cloudflare says is printed before `scrub` has been over it.
"""
import argparse
import hashlib
import http.client
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable, Dict, List, Mapping, Optional, Sequence, Set, Tuple
from urllib.parse import quote, urlsplit

from hosted import check_site, package
from hosted.deploy import HERE, PAGE, REPO, ROOT, SHUT, SITE, SWITCH, WORKFLOW, Deploy, Stop, project, wanted_door
from tools import release

BEFORE = package.BUILD / "before.json"      # what AWS ran, for the way back
# What Auto Release commits by itself after a merge (tools/release.py). The site is made of none of it, but for the
# version's name and a few words for listeners (release.py checks those itself), so such a commit is as well tested as the one under it.
RELEASED = ("CHANGELOG.md", "changelog.d/", release.webbuild.FOLDER + "/", release.LISTENERS)
CHECK_SECRET = "ONAIR_CHECK_SECRET"         # its name in GitHub's environment and in the Pages project
CHECK_HEADER, GATE_HEADER = "x-onair-check", "x-onair-gate"     # as in web/functions/api/[[path]].ts
UNSEEN = ("NOT CHECKED: the stations and songs. Cloudflare challenged this machine at the domain, and the Pages address did not take "
          f"the check's secret, so GitHub has no {CHECK_SECRET} or another one than the Pages project. The page itself is well, "
          "and this alone takes nothing back. To put it right: docs/going-live.md, step 8.")
FETCH_TRIES = 3                             # how often `wait` makes a fetch that met another one, in all, a second apart
FAR = 100                                   # commits of main to look back over
OFF = "The site is switched off on AWS (`python3 -m hosted.deploy off`)"
HOW = ("To let it through, Miles runs this on his Mac, from a clean copy of main, and reads AWS's list before he says yes:\n"
       "  python3 -m hosted.deploy")

# What a deploy may change without asking, of things that are there already and stay. All else is held: a new or removed
# resource, a replaced one, anything of the table, of a role or a permission, and how many copies may run (that is the cost cap).
HARMLESS = {
    "AWS::Lambda::Function": {"Code", "Description", "Environment", "Handler", "LoggingConfig", "MemorySize", "Runtime", "Timeout"},
    "AWS::Lambda::EventInvokeConfig": {"MaximumEventAgeInSeconds", "MaximumRetryAttempts"},
    "AWS::Scheduler::Schedule": {"Description", "FlexibleTimeWindow", "ScheduleExpression", "State"},
    "AWS::Logs::LogGroup": {"RetentionInDays"},
}


class Held(Stop):
    """Nothing was changed, and it is for Miles to say whether it may be."""
    lines = ""                              # what of AWS's list it is about


def scrub(text: str) -> str:
    """Without what the public logs may not have: account numbers, the hidden address of the API, email addresses."""
    text = re.sub(r"[a-z0-9]+\.lambda-url\.[a-z0-9.-]+", "(address)", text)
    text = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "(email)", text)
    return re.sub(r"(?<![0-9a-f])(?:\d{12}|[0-9a-f]{32})(?![0-9a-f])", "(number)", text)


# ---- what AWS would do ---------------------------------------------------------------
def held(found: Mapping[str, Any]) -> List[str]:
    """What in AWS's answer about a change set is not known to be harmless, in words. Empty: go on."""
    changes = found.get("Changes") or []
    items = [c.get("ResourceChange") or {} for c in changes]
    stays = {i.get("LogicalResourceId") for i in items if i.get("Action") == "Modify" and i.get("Replacement") == "False"}
    wrong = []

    def same(detail: Mapping[str, Any]) -> bool:
        """Listed only because it names something that changes. The name and the ARN of what is not replaced stay
        as they are, so nothing comes of it (AWS cannot say so beforehand: a "dynamic evaluation")."""
        what, _, attribute = (detail.get("CausingEntity") or "").partition(".")
        return (detail.get("Evaluation") == "Dynamic" and what in stays
                and detail.get("ChangeSource") == ("ResourceAttribute" if attribute else "ResourceReference")
                and attribute in ("", "Arn"))

    for change, item in zip(changes, items):
        kind, name = item.get("ResourceType", "?"), item.get("LogicalResourceId", "?")
        this = f"{name} ({kind.removeprefix('AWS::')})"
        details = item.get("Details") or []
        if change.get("Type") != "Resource" or item.get("Action") != "Modify" or item.get("PolicyAction"):
            wrong.append(f"{this}: {({'Add': 'is new', 'Remove': 'would be DELETED'}).get(item.get('Action', ''), 'an unusual change')}")
        elif details and all(same(d) for d in details):
            continue
        elif item.get("Replacement") != "False":
            wrong.append(f"{this}: would be DELETED and made again")
        else:
            for detail in details or [{}]:
                target = detail.get("Target") or {}
                if same(detail) or target.get("Attribute") == "Metadata":
                    continue
                if (target.get("Attribute") != "Properties" or target.get("RequiresRecreation") != "Never"
                        or target.get("Name") not in HARMLESS.get(kind, ())):
                    wrong.append(f"{this}: {target.get('Name') or target.get('Attribute') or 'something'} would change")
    if found.get("NextToken") or not changes:
        wrong.append("AWS did not show the whole list")
    return list(dict.fromkeys(wrong))


# ---- which commit --------------------------------------------------------------------
def git(*args: str, root: Path = ROOT) -> str:
    done = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True)
    if done.returncode:
        raise Stop(f"git {args[0]}: {done.stderr.strip()}")
    return done.stdout.strip()


def line_of(tip: str, root: Path = ROOT) -> List[Tuple[str, bool]]:
    """The commits of main, newest first, and whether each is only what Auto Release commits. A merge counts as all it
    brought in. The words for listeners are a release's only beside its change log: alone, somebody put a word right by hand."""
    said = git("log", "--first-parent", "--diff-merges=first-parent", "--name-only", "--format=%x01%H", "-n", str(FAR), tip, root=root)
    found = [part.split("\n") for part in said.split("\x01")[1:]]
    return [(commit, any(names) and all(name.startswith(RELEASED) for name in names if name)
             and (release.LISTENERS not in names or "CHANGELOG.md" in names)) for commit, *names in found]


def tested(runs: Sequence[Mapping[str, Any]]) -> Set[str]:
    """The commits whose checks passed on main itself. A fork's branch can be called main too, and its run is
    listed with the others."""
    return {run["head_sha"] for run in runs
            if run.get("conclusion") == "success" and run.get("event") in ("push", "workflow_dispatch")
            and run.get("head_branch") == "main" and (run.get("head_repository") or {}).get("full_name") == REPO}


def newest(passed: Optional[Set[str]] = None, root: Path = ROOT, tip: str = "origin/main") -> Optional[str]:
    """The newest commit of main that passed its checks, with the commits Auto Release put on top of it. Without
    `passed`: the newest one that is not Auto Release's, tested or not."""
    top = None
    for commit, only_released in line_of(tip, root):
        if passed is not None and commit in passed:
            return top or commit
        if not only_released:
            if passed is None:
                return commit
            top = None
        elif top is None:
            top = commit
    return None


def is_older(commit: str, live: str, root: Path = ROOT) -> bool:
    """Is what is live a later commit of the same line?"""
    return commit != live and not subprocess.run(["git", "-C", str(root), "merge-base", "--is-ancestor", commit, live],
                                                 capture_output=True).returncode


# ---- the site from outside -----------------------------------------------------------
class Challenged(Exception):
    """Cloudflare asks this computer whether it is a person (docs: "Detect a Challenge Page response")."""


def careful(get: check_site.Fetch) -> check_site.Fetch:
    def fetch(url: str, *args: Any, **more: Any) -> check_site.Reply:
        reply = get(url, *args, **more)
        if reply.headers.get("cf-mitigated") == "challenge":
            raise Challenged
        return reply
    return fetch


class Site:
    """The live site as anyone can read it. The address of the Pages project stands in for the real one while
    Cloudflare challenges this computer there. `secret` is what the proxy wants to see at that address."""

    def __init__(self, get: check_site.Fetch = check_site.fetch, address: str = check_site.SITE, secret: str = ""):
        self._get, self.get, self.address = careful(get), self._fetch, address
        self.pages, secret = f"https://{project()}.pages.dev", secret.strip()
        # one that no header can hold would end up in the words of an exception
        self._secret = secret if re.fullmatch(r"[\x21-\x7e]+", secret) else ""
        self.unseen = False                 # the last look was refused at the Pages address, so it saw no stations

    def _fetch(self, url: str, *args: Any, **more: Any) -> check_site.Reply:
        """One request, which follows nothing. The secret goes to the API at the Pages address, over https, and nowhere else."""
        parts = urlsplit(url)
        if self._secret and f"{parts.scheme}://{parts.netloc}" == self.pages and parts.path.startswith("/api/"):
            more["headers"] = {**(more.get("headers") or {}), CHECK_HEADER: self._secret}
        return self._get(url, *args, **more)

    def _refused(self) -> bool:
        """Does the proxy keep this check out? Only at the Pages address: at the domain that would be a fault of the site."""
        if self.address != self.pages:
            return False
        reply = self.get(f"{self.address}/api/now")
        return reply.status == 403 and reply.headers.get(GATE_HEADER) == "shut"

    def _ask(self, what: Callable[[], Any]) -> Any:
        try:
            return what()
        except Challenged:
            self.address = self.pages
            return what()

    def record(self) -> Dict[str, str]:
        """What the page says it is, or {} when it says nothing that can be used."""
        try:
            reply = self._ask(lambda: self.get(f"{self.address}/{package.RECORD}"))
        except (OSError, http.client.HTTPException, Challenged):
            return {}
        found = {key: value for key, value in reply.json().items() if isinstance(value, str)}
        return found if reply.status == 200 and re.fullmatch(r"[0-9a-f]{40}", found.get("commit", "")) else {}

    def wrong(self, commit: str = "", page: Optional[Path] = None, say: Callable[[str], None] = print, door: str = SHUT) -> int:
        """How many things are wrong with it. `page` is the build that should be there, file for file. (Its first page
        is not compared: Cloudflare adds a script to that one at the real address, #94.) Without it the site may be one that was
        put back, older than this code, so it is not asked for this code's stations and routes."""
        def look() -> int:
            report = check_site.Report(say)
            if commit:
                live = self.record().get("commit", "")
                report.line(live == commit, f"commit {commit[:7]} is live", f"it is {live[:7] or 'not known which'}")
            check_site.check_page(report, self.address, self.get)
            self.unseen = self._refused()
            if self.unseen:
                report.skip("the door, the stations and the songs", "the Pages address did not take the check's secret")
            else:
                check_site.check_door(report, self.address, door, self.get, ours=page is not None)
            for path in sorted((page / "assets").glob("*")) if page else []:
                body = self.get(f"{self.address}/assets/{quote(path.name)}", most=50_000_000).body
                report.line(hashlib.sha256(body).digest() == hashlib.sha256(path.read_bytes()).digest(),
                            f"assets/{path.name} is what was built")
            return report.wrong
        try:
            return self._ask(look)
        except (OSError, http.client.HTTPException, Challenged) as e:
            say(f"WRONG  {self.address} did not answer ({type(e).__name__})")
            return 1


# ---- the steps on GitHub -------------------------------------------------------------
def give(**outputs: str) -> None:
    """Outputs of this step, for the steps and jobs after it."""
    path = os.environ.get("GITHUB_OUTPUT")
    lines = "".join(f"{key}={value}\n" for key, value in outputs.items())
    if path:
        with open(path, "a", encoding="utf-8") as file:
            file.write(lines)
    else:
        print(lines, end="")


def tell(kind: str, text: str) -> None:
    """Said where `gh run view` and the run's own page show it."""
    text = scrub(text)
    print(text)
    print(f"::{kind} title=Public site::" + text.replace("%", "%25").replace("\r", "").replace("\n", "%0A"))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as file:
            file.write(text + "\n\n")


def mask(*values: str) -> None:
    for value in filter(None, values):
        print(f"::add-mask::{value}")


def ask_github(url: str, bearer: str) -> str:
    """GitHub's token for AWS, or Stop. Nothing of the request or the answer is in what it says."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"Authorization": f"Bearer {bearer}"}), timeout=30) as reply:
            return str(json.loads(reply.read())["value"])
    except urllib.error.HTTPError as e:
        raise Stop(f"GitHub gave no token to sign in to AWS with: it said {e.code}.") from None
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError) as e:
        raise Stop(f"GitHub gave no token to sign in to AWS with ({type(e).__name__}).") from None


def reason(e: Exception) -> str:
    """For the public logs. What nobody foresaw is only named: its text could hold anything."""
    return str(e) if isinstance(e, Stop) else f"something nobody foresaw ({type(e).__name__})."


class Robot(Deploy):
    """`hosted.deploy` with nobody at the keyboard: what is known to be harmless it does, and all else it holds."""
    wrangler_command = (str(HERE / "wrangler" / "node_modules" / ".bin" / "wrangler"),)     # pinned with all it needs

    def __init__(self, site: Optional[Site] = None, rehearse: bool = False, **more: Any):
        super().__init__(**{"say": lambda *words: print(scrub(" ".join(map(str, words)))), "ask": self._nobody, **more})
        self.site, self.rehearse = site or Site(secret=os.environ.get(CHECK_SECRET, "")), rehearse

    @staticmethod
    def _nobody(question: str) -> str:
        raise Stop("There is nobody here to ask.")

    def account(self) -> str:
        return ""                           # the logs are public, and the role is of one account only

    def agree(self, found: dict) -> None:
        wrong = held(found)
        if wrong:
            lines = "\n".join(f"  {line}" for line in wrong)
            stop = Held(f"HELD. Nothing was changed. This is for Miles to decide:\n{lines}\n{HOW}")
            stop.lines = lines
            raise stop

    def sign_in(self) -> None:
        """An hour at AWS, for a token GitHub gives only to a job of the right environment. In this process and in no file."""
        role, env = os.environ["AWS_ROLE"], os.environ
        mask(role, *re.findall(r"\d{12}", role))
        self._secrets.append(role)
        token = ask_github(env["ACTIONS_ID_TOKEN_REQUEST_URL"] + "&audience=sts.amazonaws.com",
                           env["ACTIONS_ID_TOKEN_REQUEST_TOKEN"])
        mask(token)
        self._secrets.append(token)
        done = self.run(["aws", "--region", "us-east-1", "--output", "json", "sts", "assume-role-with-web-identity",
                         "--role-arn", role, "--role-session-name", "github-" + env.get("GITHUB_RUN_ID", "run"),
                         "--web-identity-token", "file:///dev/stdin"], input=token, capture_output=True, text=True)
        if done.returncode:
            raise Stop(f"AWS did not let GitHub in: {self._clean(done.stderr)}")
        given = json.loads(done.stdout)["Credentials"]
        mask(given["SecretAccessKey"], given["SessionToken"])
        env.update(AWS_ACCESS_KEY_ID=given["AccessKeyId"], AWS_SECRET_ACCESS_KEY=given["SecretAccessKey"],
                   AWS_SESSION_TOKEN=given["SessionToken"])

    # ---- AWS ---------------------------------------------------------------------
    def forward(self) -> None:
        """The AWS half, and one round of the poller, if that is new, to see that it runs."""
        self.sign_in()
        bucket = self.right_account()["Bucket"]
        mask(bucket)
        site = self.stack(SITE)
        if not site:
            raise Held("HELD. There is no site on AWS to change.")
        if self._is_off(site):
            raise Held(f"HELD. Nothing was changed. {OFF}. After `python3 -m hosted.deploy on` the next merge puts it live, "
                       f'or this does: gh workflow run {WORKFLOW} --repo {REPO}')
        packed = package.build(more={"rehearsal": os.environ.get("GITHUB_RUN_ID", "yes")} if self.rehearse else None)
        commit = git("rev-parse", "--short", "HEAD")
        key = f"{commit}-{hashlib.sha256(packed.read_bytes()).hexdigest()[:12]}.zip"
        old = self.aws("cloudformation", "get-template", "--stack-name", SITE, "--template-stage", "Original")["TemplateBody"]
        poller, polling = package.poller_key(), site["parameters"].get("PollerKey", "")
        BEFORE.write_text(json.dumps({"key": site["parameters"]["BundleKey"], "poller": polling, "put": key, "template": old}),
                          encoding="utf-8")

        def before() -> None:
            self.upload(packed, bucket, key)
            give(changed="yes")             # from here on there is something to take back

        try:
            self.change(SITE, "template.yaml", {"BundleKey": key, "PollerKey": poller}, before=before)
        except Held:
            raise
        except Stop as e:
            raise Stop(f"{e}\nIf this is something GitHub may not do on AWS, or a new setting the template asks for: {HOW}") from None
        # The same poller under the same template is still running. A round more could start another instance of it, and
        # that is what a bundle of its own is there to avoid.
        same = poller == polling and old == (HERE / "template.yaml").read_text(encoding="utf-8")
        if not same:
            self.poll_once()
        self.tell_door()
        self.say("AWS runs the new code, and its poller " + ("is the one from before, still running." if same else "did a round."))

    def tell_door(self) -> None:
        """For the check, which has no way into AWS: which way the door is meant to be, as AWS has it now."""
        give(door=wanted_door(self.stack(SITE)))

    def poll_once(self) -> None:
        name = self.aws("cloudformation", "describe-stack-resource", "--stack-name", SITE, "--logical-resource-id",
                        "PollerFunction")["StackResourceDetail"]["PhysicalResourceId"]
        for left in (4, 3, 2, 1, 0):
            try:
                said = self.aws("lambda", "invoke", "--function-name", name, "/dev/null")
                break
            except Stop as e:
                if "TooManyRequests" not in str(e) or not left:
                    raise
                self.nap(10)                # its own round of this minute is running
        if said.get("FunctionError"):
            raise Stop("The new poller fails on AWS, so the songs would stand still.")

    def undo(self) -> None:
        self._take_back()
        self.tell_door()

    def _take_back(self) -> None:
        """AWS as it was before `forward`, unless somebody has changed it since. Signs in too, so that whatever stops it is
        told as what it is: the new code, which did not do, is still there."""
        choose = "the one before the newest"
        try:
            try:
                was = json.loads(BEFORE.read_text(encoding="utf-8"))
                choose = was["key"]
            except (OSError, ValueError, KeyError):
                raise Stop("what AWS ran before did not come along from the job that changed it.") from None
            self.sign_in()
            self._until(lambda: None if (self.stack(SITE) or {"status": ""})["status"].endswith("_IN_PROGRESS") else "still", SITE)
            runs = (self.stack(SITE) or {"parameters": {}})["parameters"].get("BundleKey")
            if runs == was["key"]:
                return self.say("AWS had already put back what was there before.")
            if runs == was["put"]:
                with tempfile.TemporaryDirectory() as folder:
                    template = Path(folder) / "before.yaml"
                    template.write_text(was["template"], encoding="utf-8")
                    # a template from before the poller had a bundle of its own does not know the second one
                    self.change(SITE, str(template), {"BundleKey": was["key"], **({"PollerKey": was["poller"]} if was.get("poller") else {})})
                return self.say("AWS runs the code from before again.")
        except Exception as e:      # whatever it is: it must not end without saying what AWS runs and what to do
            still = "still runs" if isinstance(e, Held) else "most likely still runs"
            why = f"AWS's list for it has something that is Miles's to decide:\n{e.lines}" if isinstance(e, Held) else reason(e)
            raise Stop(f"NOT TAKEN BACK. AWS {still} the new code, which did not do. The way back was stopped: {why}\n"
                       f"Miles runs this on his Mac and chooses {choose}:\n  python3 -m hosted.deploy back\n"
                       "Not `python3 -m hosted.deploy` alone: that puts the newest code up again.") from None
        raise Stop("AWS runs neither the new code nor the old: somebody changed it meanwhile. It was left alone.")

    # ---- Cloudflare --------------------------------------------------------------
    def _pages(self, method: str = "GET", path: str = "") -> dict:
        account, token = os.environ["CLOUDFLARE_ACCOUNT_ID"], os.environ["CLOUDFLARE_API_TOKEN"]
        self._secrets += [value for value in (account, token) if value not in self._secrets]
        return self.cloud(method, f"/accounts/{account}/pages/projects/{project()}{path}", token)

    def _live_page(self) -> str:
        return (self._pages().get("canonical_deployment") or {}).get("id", "")

    def put_page(self) -> None:
        before = self._live_page()
        if not before:
            raise Stop("Cloudflare does not say which page is live, so there would be no way back. Nothing was changed.")
        give(before=before)
        self.wrangler("pages", "deploy", str(PAGE), "--project-name", project(), "--branch", "main",
                      "--commit-hash", git("rev-parse", "HEAD"), "--commit-message", "A merge, put up by GitHub", "--commit-dirty=false")
        self.say("The page is up.")

    def page_back(self, before: str) -> None:
        try:
            if self._live_page() == before:
                return self.say("The page is the one from before.")
            self._pages("POST", f"/deployments/{before}/rollback")
        except Exception as e:
            raise Stop(f"NOT TAKEN BACK. The new page, which did not do, is most likely still up. The way back was stopped: {reason(e)}\n"
                       "Miles does it at Cloudflare: Workers & Pages, the project, Deployments, the three dots of the one before "
                       "the newest, Rollback to this deployment.") from None
        self.say("The page from before is up again.")

    # ---- is it well? -------------------------------------------------------------
    def check(self, commit: str, page: Optional[Path] = None, tries: int = 12, door: str = SHUT) -> None:
        """Raises unless the site is well within about two minutes. Cloudflare needs some seconds to hand a page out everywhere."""
        lines: List[str] = []
        for left in range(tries - 1, -1, -1):
            lines.clear()
            if not self.site.wrong(commit, page, lines.append, door):
                break
            if left:
                self.nap(10)
        self.say("\n".join([f"Looked at {self.site.address}", *lines]))
        wrong = [line for line in lines if line.startswith("WRONG")]
        if wrong:
            raise Stop("The site is not well:\n" + "\n".join(wrong))


def pick(robot: Robot, root: Path = ROOT) -> None:
    """Step 1. Leaves the chosen commit checked out."""
    runs = json.loads(robot.gh("api", f"repos/{REPO}/actions/workflows/ci.yml/runs?branch=main&status=success&per_page=100"))
    commit = newest(tested(runs["workflow_runs"]), root)
    if not commit:
        return tell("notice", f"Nothing goes live: none of the last {FAR} commits of main has passed its checks.")
    live = robot.site.record()
    give(commit=commit, live=live.get("commit", ""))
    if live and is_older(commit, live["commit"], root):
        return tell("notice", f"{NOTHING} {live['commit'][:7]} is live, which is newer than {commit[:7]}, the last to pass its checks.")
    git("checkout", "--quiet", "--detach", commit, root=root)
    if robot.rehearse:
        robot.say(f"A rehearsal with {commit[:7]}: it goes up, its last check fails on purpose, and all of it is taken back.")
    elif live.get("api") == package.api_id(root) and live.get("source") == release.web_source(root):
        return tell("notice", f"{NOTHING} the site is made of the same in {commit[:7]} as in {live['commit'][:7]}, which is live.")
    give(build="yes")


def build(robot: Robot, root: Path = ROOT, page: Path = PAGE,
          make: Callable[[Path, Path], Optional[str]] = release.build_hosted) -> None:
    """Step 2, with no key and no token about. npm runs in the sandbox."""
    wrong = make(page, root)
    if wrong:
        raise Stop(f"The page could not be built, so nothing was changed. {wrong}")
    new, live = package.record(page, root), robot.site.record()
    if not robot.rehearse and live and all(live.get(key) == new[key] for key in ("api", "page")):
        return tell("notice", f"{NOTHING} {new['commit'][:7]} changes web/, but the page comes out the same as the live one.")
    robot.say(f"Commit {new['commit'][:7]} goes live. Live now: {live.get('commit', '')[:7] or 'not known'}.")
    give(go="yes")


# ---- after a merge, from anywhere ----------------------------------------------------
def made_of(commit: str, root: Path = ROOT) -> Dict[str, str]:
    """What the site is made of at a commit that is not checked out."""
    packed = subprocess.run(["git", "-C", str(root), "archive", commit, "--", *package.PACKAGES], capture_output=True, check=True).stdout
    with tempfile.TemporaryDirectory() as folder:
        with tarfile.open(fileobj=io.BytesIO(packed)) as tar:
            tar.extractall(folder, filter="data")
        return {"api": package.api_id(Path(folder)), "source": release.web_source(root, commit)}


# Steps of the job `page` in deploy.yml, by which a finished run says what became of the page it put up, and the job after it.
UP, WELL, BACK = "Put the page up", "Is the site well?", "Put the page back"
AWS_BACK = "Put AWS back"
NOTHING = "Nothing to do:"      # how the job `plan` begins when it knows that the site is made of the same
ARRIVES = 90                    # seconds until a page that was put up and checked must be seen from here too


class Waiter:
    def __init__(self, robot: Robot, root: Path = ROOT, clock: Callable[[], float] = time.monotonic):
        self.robot, self.root, self.clock = robot, root, clock
        self._since: Dict[Any, float] = {}      # by run: when its page was first missed here

    def api(self, path: str) -> Any:
        return json.loads(self.robot.gh("api", f"repos/{REPO}/{path}"))

    def why(self, run: Mapping[str, Any]) -> str:
        """What a failed run said about itself."""
        said = []
        for job in self.api(f"actions/runs/{run['id']}/jobs")["jobs"]:
            if job.get("conclusion") != "skipped":          # the one that puts things back says so, and ends well
                said += [a["message"] for a in self.api(f"check-runs/{job['id']}/annotations")
                         if a.get("annotation_level") == "failure" and not a["message"].startswith("Process completed")]
        return "\n".join([*dict.fromkeys(said), run["html_url"]])

    def put_up(self, run: Mapping[str, Any]) -> bool:
        """Did this run put a page up?"""
        return any(step["name"] == UP and step.get("conclusion") == "success"
                   for job in self.api(f"actions/runs/{run['id']}/jobs")["jobs"] for step in job.get("steps", []))

    def notes(self, run: Mapping[str, Any]) -> List[str]:
        """What a run that ended well said about itself."""
        return [a["message"] for job in self.api(f"actions/runs/{run['id']}/jobs")["jobs"] if job.get("conclusion") != "skipped"
                for a in self.api(f"check-runs/{job['id']}/annotations") if a.get("annotation_level") == "notice"]

    def not_seen(self, runs: Sequence[Mapping[str, Any]], commit: str) -> Optional[int]:
        """The newest deploy of this merge ended well, and what is live is made of something else. Either a run put it up and the
        page has not come as far as this computer, or the run says itself that there was nothing to put up (#286)."""
        up = next((run for run in runs if run["conclusion"] == "success" and self.put_up(run)), None)
        if up:
            now = self.clock()
            if now - self._since.setdefault(up["id"], now) < ARRIVES:
                return None
            self.robot.say(f"NOT seen live: {commit[:7]} was put up and found well from GitHub, but {ARRIVES} seconds later the page that "
                           f"this computer gets is still another one. Look again in some minutes.\n{up['html_url']}")
            return 1
        said = self.notes(runs[0])
        if any(note.startswith(NOTHING) for note in said):
            self.robot.say(f"Nothing to wait for: {commit[:7]} changes nothing on the site.\n{runs[0]['html_url']}")
            return 0
        self.robot.say("\n".join([f"NOT live: {commit[:7]}. The deploy put nothing up.", *said, runs[0]["html_url"]]))
        return 1

    def left_unwell(self, runs: Sequence[Mapping[str, Any]]) -> str:
        """The address of the run that put up what is live, if that failed its check and was not taken back. A run that
        was held, or taken back whole, says nothing about what is live now: Miles may have put it up by hand. The page
        alone does not tell: with the page back and AWS not, it names the version from before."""
        for run in runs:            # most put nothing up, so it may take many to come to one that did
            jobs = self.api(f"actions/runs/{run['id']}/jobs")["jobs"]
            if any(job.get("name") == AWS_BACK and job.get("conclusion") not in (None, "skipped", "success") for job in jobs):
                return str(run["html_url"])
            ended = {step["name"]: step.get("conclusion") for job in jobs for step in job.get("steps", [])}
            if ended.get(BACK) not in (None, "skipped"):
                return "" if ended[BACK] == "success" else str(run["html_url"])
            if ended.get(WELL) == "success":
                return ""
            if ended.get(UP) not in (None, "skipped", "failure"):
                return str(run["html_url"])         # the computer went away before the check, or in it
        return ""

    def _is_live(self, wanted: Mapping[str, str], commit: str) -> bool:
        live = self.robot.site.record()
        if not live or any(live.get(key) != value for key, value in wanted.items()):
            return False
        self.robot.say(f"Live: the site is made of what main has ({live['commit'][:7]} is up; the newest merge is {commit[:7]}).")
        return True

    def fetch(self) -> None:
        """Every worktree shares origin/main, so a fetch in another one (`service.py wait`, the dashboard) can move it under
        this one, and git then says "cannot lock ref". That passes by itself, so it alone is tried again (#324)."""
        for left in reversed(range(FETCH_TRIES)):
            try:
                git("fetch", "--quiet", "origin", "main", root=self.root)
                return
            except Stop as e:
                if "cannot lock ref" not in str(e) or not left:
                    raise
            self.robot.nap(1)

    def look(self) -> Optional[int]:
        """The exit code, or None while it is under way."""
        self.fetch()
        commit = newest(None, self.root) or git("rev-parse", "origin/main", root=self.root)
        wanted = made_of("origin/main", self.root)
        # A fork's branch called main makes runs here too, in which every job is skipped.
        deploys = [run for run in self.api(f"actions/workflows/{WORKFLOW}/runs?branch=main&per_page=100")["workflow_runs"]
                   if run["conclusion"] != "skipped"]
        # The page says it is live before it has been checked, and may be taken back. So the runs are asked for first, and
        # the page counts only when none is under way.
        if any(run["status"] != "completed" for run in deploys):
            return None
        if self._is_live(wanted, commit):
            unwell = self.left_unwell(deploys)
            if unwell:
                self.robot.say("But NOT well: the last deploy failed its check, or never had one, and was not taken back whole, so AWS or "
                               f"the page may run code that did not do. Unless Miles has put it right by hand since, look at it now.\n{unwell}")
                return 1
            return 0
        checks = [run for run in self.api(f"actions/workflows/ci.yml/runs?branch=main&head_sha={commit}")["workflow_runs"]
                  if run["event"] in ("push", "workflow_dispatch")]
        if not checks or checks[0]["status"] != "completed" or checks[0]["conclusion"] == "cancelled":
            return None                     # cancelled: a newer merge took over, and the next look sees it
        if checks[0]["conclusion"] != "success":
            self.robot.say(f"NOT live: the checks of {commit[:7]} ended with {checks[0]['conclusion']}, so it does not go up.\n{checks[0]['html_url']}")
            return 1
        # Every run picks the newest tested commit, so any that began after these checks is about this merge.
        runs = [run for run in deploys if commit in run["display_title"] or run["created_at"] > checks[0]["updated_at"]]
        if not runs or runs[0]["conclusion"] == "cancelled":
            return None
        if runs[0]["conclusion"] == "success":
            return 0 if self._is_live(wanted, commit) else self.not_seen(runs, commit)      # it may have come since the first look
        self.robot.say(f"NOT live: {commit[:7]}.\n{self.why(runs[0])}")
        return 1

    def wait(self, seconds: float) -> int:
        try:
            on = self.api(f"actions/variables/{SWITCH}")["value"]
        except Stop as e:
            if "404" not in str(e):
                raise
            on = ""
        if on != "on":
            self.robot.say("Merges do not go live by themselves: " + (f"the variable {SWITCH} on GitHub is {on}." if on else
                           "the set-up is not done (`python3 -m hosted.deploy github`, docs/going-live.md)."))
            return 2
        end = self.clock() + seconds
        while True:
            done = self.look()
            if done is not None:
                return done
            if self.clock() > end:
                self.robot.say("Still not live, and nothing says why. Look: "
                               f"gh run list --repo {REPO} --workflow {WORKFLOW}")
                return 1
            self.robot.nap(15)


def main(argv: Optional[Sequence[str]] = None, robot: Optional[Robot] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m hosted.autodeploy", formatter_class=argparse.RawDescriptionHelpFormatter,
                                     description=(__doc__ or "").split("\n\n**What is compared")[0])
    parser.add_argument("what", choices=["wait", "pick", "build", "aws", "page", "check", "page-back", "aws-back"])
    parser.add_argument("--minutes", type=float, default=20, help="wait: how long at most")
    parser.add_argument("--commit", default="", help="check: the commit that should be live")
    parser.add_argument("--built", action="store_true", help="check: the files should be those of the build here")
    parser.add_argument("--door", default=SHUT, help="check: which way it is meant to be. Anything but `open` is shut")
    parser.add_argument("--before", default="", help="page-back: the deployment to go back to")
    args = parser.parse_args(argv)
    robot = robot or Robot(rehearse=os.environ.get("REHEARSE") == "true")
    if args.what == "wait":
        try:
            return Waiter(robot).wait(args.minutes * 60)
        except Stop as e:
            print(scrub(str(e)), file=sys.stderr)
            return 1
    if os.environ.get("GITHUB_ACTIONS") != "true":
        print("That is a step of .github/workflows/deploy.yml. Here, `python3 -m hosted.deploy` is the command.", file=sys.stderr)
        return 2
    try:
        if args.what == "pick":
            pick(robot)
        if args.what == "build":
            build(robot)
        if args.what in ("aws", "aws-back"):
            robot.forward() if args.what == "aws" else robot.undo()
        if args.what == "page":
            robot.put_page()
        if args.what == "page-back":
            robot.page_back(args.before)
            tell("error", "Taken back: the page from before is up again.")
        if args.what == "check":
            robot.check(args.commit, PAGE if args.built else None, door=args.door)
            if robot.rehearse and args.built:
                raise Stop("REHEARSAL: the site is well, and this check fails on purpose. Both halves now go back.")
            live = f", and {args.commit[:7]} is live" if args.commit else ""
            tell("warning", UNSEEN) if robot.site.unseen else tell("notice", f"The site is well{live}.")
    except Stop as e:
        tell("error", str(e))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
