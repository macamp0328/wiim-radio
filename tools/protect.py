#!/usr/bin/env python3
"""Close main to everything but tested pull requests, and leave the release job its way in (#125).

    python3 -m tools.protect            do the next step of the set-up, or say that it is done
    python3 -m tools.protect new-key    put a new release key in place of the old one
    python3 -m tools.protect off        open main again, and take the key away if you want

Miles runs it, in a terminal: it changes the repository's settings. It says what it will do and asks first.

The set-up is two runs with a release between them. The first makes the key that `Auto Release` pushes with. The second makes
the rule, and only once GitHub shows a release that was pushed with that key.

**Why a deploy key.** On a repository of a person (not an organization) GitHub refuses its own Actions app as one that may
pass a rule, and that would have let every workflow pass. An app of one's own needs a key that is kept too, and can do no less.

**Why a rule set of its own.** Who may pass a rule set passes all of it. So `protect-main` (no deletion, no force push) stays
as it is, with nobody who may pass it, and the release key passes only what is in this one. GitHub's way past is for
*every* deploy key that may write, not for one by name: so there must be no other.

Standard library only.
"""
import argparse
import json
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, List, Optional, Sequence, Tuple

from tools.release import KEY, KEY_USED, REPO

ENVIRONMENT = "release"                    # named in .github/workflows/release.yml
TITLE = "Auto Release pushes to main"      # the deploy key's name on GitHub
CHECK = "Checks (tests, ruff, gitleaks)"   # the job's name in .github/workflows/ci.yml
ACTIONS = 15368                            # GitHub Actions' number: only it can say that the checks passed
BASE = "protect-main"
RULES = "main-by-pull-request"
RULESET = {
    "name": RULES,
    "target": "branch",
    "enforcement": "active",
    "bypass_actors": [{"actor_id": None, "actor_type": "DeployKey", "bypass_mode": "always"}],
    "conditions": {"ref_name": {"include": ["~DEFAULT_BRANCH"], "exclude": []}},
    "rules": [
        {"type": "pull_request", "parameters": {
            "required_approving_review_count": 0, "dismiss_stale_reviews_on_push": False, "require_code_owner_review": False,
            "require_last_push_approval": False, "required_review_thread_resolution": False}},
        # Not strict: a branch need not have the newest main in it, which would make every merge wait for the one before.
        {"type": "required_status_checks", "parameters": {
            "strict_required_status_checks_policy": False,
            "required_status_checks": [{"context": CHECK, "integration_id": ACTIONS}]}},
    ],
}


class Stop(Exception):
    """It ends here, and this is why."""


def holds(found: Any, wanted: Any) -> bool:
    """Is all of `wanted` in what GitHub says? It may say more: settings that were not asked for."""
    if isinstance(wanted, dict):
        return isinstance(found, dict) and all(holds(found.get(key), value) for key, value in wanted.items())
    if isinstance(wanted, list):
        def order(item: Any) -> str:
            return str(item.get("type", "")) if isinstance(item, dict) else str(item)
        return (isinstance(found, list) and len(found) == len(wanted)
                and all(holds(f, w) for f, w in zip(sorted(found, key=order), sorted(wanted, key=order))))
    return bool(found == wanted)


def when(text: str) -> datetime:
    return datetime.fromisoformat(text)


class Protect:
    def __init__(self, run: Callable[..., Any] = subprocess.run, ask: Callable[[str], str] = input,
                 say: Callable[[str], None] = print):
        self.run, self.ask, self.say = run, ask, say

    # ---- GitHub --------------------------------------------------------------------
    def gh(self, *args: str, send: Optional[str] = None) -> str:
        """One `gh` command's answer. What is secret goes in by standard input."""
        try:
            done = self.run(["gh", *args], input=send, capture_output=True, text=True)
        except FileNotFoundError:
            raise Stop("GitHub's `gh` command is not installed.") from None
        if done.returncode:
            raise Stop(f"gh {' '.join(args[:4])}: {done.stderr.strip()}")
        return str(done.stdout)

    def api(self, path: str, method: str = "GET", body: Optional[dict] = None) -> Any:
        more = [] if body is None else ["--input", "-"]
        said = self.gh("api", "-X", method, f"repos/{REPO}/{path}", *more, send=None if body is None else json.dumps(body))
        return json.loads(said) if said.strip() else {}

    def maybe(self, path: str) -> Any:
        """The answer, or None when GitHub has no such thing."""
        try:
            return self.api(path)
        except Stop as e:
            if "HTTP 404" in str(e):
                return None
            raise

    def yes(self, question: str) -> bool:
        return self.ask(f"{question} [y/N] ").strip().lower() in ("y", "yes")

    # ---- how things are ------------------------------------------------------------
    def keys(self) -> List[dict]:
        """The release job's deploy keys. Stop when another one may write: it would pass the rule too."""
        found = [key for key in self.api("keys?per_page=100") if not key["read_only"]]
        others = [key["title"] for key in found if key["title"] != TITLE]
        if others:
            raise Stop(f"Another deploy key may write to this repository: {', '.join(others)}. It could push past the rule as well, "
                       "so take it away first, or make it read-only (the repository, Settings, Deploy keys).")
        return found

    def _let_in(self) -> List[Tuple[str, str]]:
        found = self.maybe(f"environments/{ENVIRONMENT}/deployment-branch-policies") or {}
        return [(rule["name"], rule.get("type", "branch")) for rule in found.get("branch_policies", [])]

    def _only_main(self) -> bool:
        place = self.maybe(f"environments/{ENVIRONMENT}") or {}
        policy = place.get("deployment_branch_policy") or {}
        return bool(policy.get("custom_branch_policies")) and self._let_in() == [("main", "branch")]

    def ready(self) -> Optional[dict]:
        """The key, when all that the release job needs is there. Two keys: a change of keys that was broken off."""
        keys = self.keys()
        if len(keys) != 1 or not self._only_main():
            return None
        secrets = self.maybe(f"environments/{ENVIRONMENT}/secrets") or {}
        return keys[0] if KEY in [secret["name"] for secret in secrets.get("secrets", [])] else None

    def ruleset(self, name: str) -> Optional[dict]:
        for one in self.api("rulesets?per_page=100"):
            if one["name"] == name:
                return dict(self.api(f"rulesets/{one['id']}"))
        return None

    def release_since(self, moment: str) -> str:
        """The address of a run of Auto Release that pushed with the key after `moment`, or ""."""
        for run in self.api("actions/workflows/release.yml/runs?branch=main&status=completed&per_page=30")["workflow_runs"]:
            if when(run["created_at"]) < when(moment) or (run.get("head_repository") or {}).get("full_name") != REPO:
                continue
            for job in self.api(f"actions/runs/{run['id']}/jobs")["jobs"]:
                if any(note.get("message") == KEY_USED for note in self.api(f"check-runs/{job['id']}/annotations")):
                    return str(run["html_url"])
        return ""

    # ---- the steps -----------------------------------------------------------------
    def make_key(self) -> None:
        old = self.keys()
        self.say(f"This gives the release job of {REPO} a key of its own to push to main with. It will:\n"
                 f"  make   the environment \"{ENVIRONMENT}\" on GitHub, which only main may use\n"
                 f"  make   a key: its public half becomes the deploy key \"{TITLE}\", which may write;\n"
                 "         its private half goes into that environment, and is kept nowhere on this Mac\n"
                 + (f"  remove the old deploy key{'s' if len(old) > 1 else ''} of that name, last\n" if old else "")
                 + "main stays as open as it is now. Undo: python3 -m tools.protect off")
        if not self.yes("Go on?"):
            raise Stop("Stopped. Nothing was changed.")
        self.api(f"environments/{ENVIRONMENT}", "PUT",
                 {"deployment_branch_policy": {"protected_branches": False, "custom_branch_policies": True}})
        if not self._let_in():
            self.api(f"environments/{ENVIRONMENT}/deployment-branch-policies", "POST", {"name": "main", "type": "branch"})
        if not self._only_main():
            raise Stop(f"The environment \"{ENVIRONMENT}\" lets in more than main. Look at it on GitHub first (Settings, Environments). "
                       "No key was made.")
        with tempfile.TemporaryDirectory() as tmp:          # only this user may read it, and it goes whatever happens
            path = Path(tmp) / "key"
            done = self.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", TITLE, "-f", str(path)], capture_output=True, text=True)
            if done.returncode:
                raise Stop(f"ssh-keygen: {done.stderr.strip()}")
            # The deploy key first: the job uses the secret as soon as it is there.
            self.api("keys", "POST", {"title": TITLE, "key": Path(f"{path}.pub").read_text(encoding="utf-8").strip(), "read_only": False})
            self.gh("secret", "set", KEY, "--env", ENVIRONMENT, "--repo", REPO, send=path.read_text(encoding="utf-8"))
        for key in old:
            self.api(f"keys/{key['id']}", "DELETE")
        self.say("Done: the next release is pushed with this key.")

    def close(self, there: Optional[dict], proof: str) -> None:
        base = self.ruleset(BASE) or {}
        if base.get("enforcement") != "active" or base.get("bypass_actors") or not {"deletion", "non_fast_forward"} <= {
                rule["type"] for rule in base.get("rules", [])}:
            raise Stop(f"The rule set \"{BASE}\" (no deletion, no force push, for anyone) is not as it was. Put that right first "
                       "(the repository, Settings, Rules).")
        self.say(f"A release went out with the key: {proof}\n\n"
                 f"This closes main of {REPO}. It will {'bring up to date' if there else 'make'} the rule set \"{RULES}\":\n"
                 f"  - only pull requests get in, and only when \"{CHECK}\" passed\n"
                 "  - no approval is needed, and a branch need not have the newest main in it\n"
                 "  - that goes for you too. Only the release key passes\n"
                 "Undo: python3 -m tools.protect off")
        if not self.yes("Go on?"):
            raise Stop("Stopped. Nothing was changed.")
        made = self.api(f"rulesets/{there['id']}", "PUT", RULESET) if there else self.api("rulesets", "POST", RULESET)
        if not holds(made, RULESET):
            raise Stop("GitHub took it, but not as it was asked. Look at it now (the repository, Settings, Rules), or: python3 -m tools.protect off")
        self.say("Done: main is closed. The next release shows that the key passes. If its job says \"git push failed\", nothing is lost: "
                 "python3 -m tools.protect off, and the release goes out with the next merge.")

    def step(self) -> None:
        key = self.ready()
        if not key:
            self.make_key()
            self.say("Then, after the next merge with a change log entry, run this once more: python3 -m tools.protect")
            return
        there = self.ruleset(RULES)
        if there and holds(there, RULESET):
            self.say("All set: main takes only pull requests whose checks passed, and the release job has its key. Nothing to do.")
            return
        proof = self.release_since(key["created_at"])
        if not proof:
            self.say("The key is there, and no release has been pushed with it yet. main stays open until one has. "
                     "After the next merge with a change log entry, run this again: python3 -m tools.protect")
            return
        self.close(there, proof)

    def new_key(self) -> None:
        self.make_key()

    def off(self) -> None:
        there = self.ruleset(RULES)
        if there:
            self.say(f"This deletes the rule set \"{RULES}\". Then anyone who may write can push to main again, checks or not. "
                     f"\"{BASE}\" (no deletion, no force push) stays.")
            if not self.yes("Go on?"):
                raise Stop("Stopped. Nothing was changed.")
            self.api(f"rulesets/{there['id']}", "DELETE")
            self.say("Done: main is open. To close it again: python3 -m tools.protect")
        keys = [key for key in self.api("keys?per_page=100") if key["title"] == TITLE]
        place = self.maybe(f"environments/{ENVIRONMENT}")
        if not keys and not place:
            self.say("There is no release key.")
            return
        self.say(f"\nThe release key can stay: releases go on with it. Or this takes it away (the deploy key and the environment \"{ENVIRONMENT}\"), "
                 "and releases are pushed with the job's own token, as before.")
        if not self.yes("Take the key away?"):
            self.say("The key stays.")
            return
        if place:                               # the secret first: a job that finds it would use a key that is gone
            self.api(f"environments/{ENVIRONMENT}", "DELETE")
        for key in keys:
            self.api(f"keys/{key['id']}", "DELETE")
        self.say("Done: the key is gone.")


def main(argv: Optional[Sequence[str]] = None, protect: Optional[Protect] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.protect", description="Close main to everything but tested pull requests.")
    parser.add_argument("what", nargs="?", default="step", choices=["step", "new-key", "off"])
    args = parser.parse_args(argv)
    if protect is None and not sys.stdin.isatty():
        print("This changes the repository's settings, so Miles runs it himself, in a terminal.", file=sys.stderr)
        return 2
    protect = protect or Protect()
    try:
        {"step": protect.step, "new-key": protect.new_key, "off": protect.off}[args.what]()
    except Stop as e:
        print(e, file=sys.stderr)
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\nStopped. Run it again to go on from where it was.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
