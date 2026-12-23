"""Offline tests of the command that closes main to all but tested pull requests (tools/protect.py, #125), against a
stand-in for GitHub.
Run from the project folder:  python3 -m unittest discover tests
"""
import copy
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tools import protect                   # noqa: E402
from tools.release import KEY, KEY_USED, REPO    # noqa: E402

WORKFLOWS = Path(__file__).resolve().parent.parent / ".github" / "workflows"
SECRET = "the-private-half"


class GitHub:
    """What `gh` and `ssh-keygen` do, as far as this command asks."""

    def __init__(self):
        self.keys, self.places, self.policies, self.secrets, self.runs = [], {}, {}, {}, []
        self.rulesets = [{"id": 1, "name": protect.BASE, "enforcement": "active", "bypass_actors": [],
                          "rules": [{"type": "deletion"}, {"type": "non_fast_forward"}]}]
        self.changed, self.number, self.folder, self.fail = [], 10, None, ""

    def __call__(self, command, input=None, **_):
        if command[0] == "ssh-keygen":
            path = Path(command[command.index("-f") + 1])
            self.folder = path.parent
            path.write_text(SECRET)
            Path(f"{path}.pub").write_text("ssh-ed25519 AAAA public\n")
            return subprocess.CompletedProcess(command, 0, "", "")
        assert SECRET not in " ".join(command), "on a command line, anyone on the Mac could read it"
        if command[1] == "secret":
            what = "SECRET"
            answer = self.secret(command, input)
        else:
            what, path = command[3], command[4].removeprefix(f"repos/{REPO}/").split("?")[0]
            answer = self.api(what, path, json.loads(input) if input else None)
            what += " " + path
        if self.fail and self.fail in what:
            return subprocess.CompletedProcess(command, 1, "", "gh: broken (HTTP 500)")
        if not what.startswith("GET"):
            self.changed.append(re.sub(r"/\d+$", "/N", what))
        if answer is None:
            return subprocess.CompletedProcess(command, 1, "", "gh: Not Found (HTTP 404)")
        return subprocess.CompletedProcess(command, 0, json.dumps(answer), "")

    def secret(self, command, value):
        assert command[2:4] == ["set", KEY] and command[command.index("--repo") + 1] == REPO
        if self.fail != "SECRET":
            self.secrets.setdefault(command[command.index("--env") + 1], {})[KEY] = value
        return {}

    def api(self, method, path, body):
        self.number += 1
        parts = path.split("/")
        if parts[0] == "keys":
            if method == "POST":
                self.keys.append({"id": self.number, "created_at": "2026-12-22T20:00:00Z", **body})
            if method == "DELETE":
                self.keys = [key for key in self.keys if key["id"] != int(parts[1])]
            return self.keys
        if parts[0] == "environments":
            name = parts[1]
            if method == "PUT":
                self.places[name] = body
            if name not in self.places:
                return None
            if method == "DELETE":
                del self.places[name]
                self.policies.pop(name, None)
                self.secrets.pop(name, None)
                return {}
            if path.endswith("/secrets"):
                return {"secrets": [{"name": key} for key in self.secrets.get(name, {})]}
            if path.endswith("policies"):
                if method == "POST":
                    self.policies.setdefault(name, []).append(body)
                return {"branch_policies": self.policies.get(name, [])}
            return self.places[name]
        if parts[0] == "rulesets":
            if method == "POST":
                # GitHub says more than it was asked, and in an order of its own.
                made = {"id": self.number, **copy.deepcopy(body)}
                made["rules"].reverse()
                made["rules"][-1]["parameters"]["allowed_merge_methods"] = ["merge", "squash", "rebase"]
                self.rulesets.append(made)
                return made
            one = next((r for r in self.rulesets if len(parts) > 1 and r["id"] == int(parts[1])), None)
            if method == "PUT":
                one.update(copy.deepcopy(body))
            if method == "DELETE":
                self.rulesets.remove(one)
            return one or [{"id": r["id"], "name": r["name"]} for r in self.rulesets]
        if parts[0] == "actions" and parts[1] == "workflows":
            return {"workflow_runs": self.runs}
        if parts[0] == "actions":
            return {"jobs": [{"id": int(parts[2])}]}
        assert parts[0] == "check-runs", path
        run = next(r for r in self.runs if r["id"] == int(parts[1]))
        return [{"message": run["said"]}]

    def released(self, said=KEY_USED, at="2026-12-22T21:00:00Z", repo=REPO):
        self.number += 1
        self.runs.append({"id": self.number, "created_at": at, "html_url": "https://run", "said": said,
                          "head_repository": {"full_name": repo}})


class ProtectTests(unittest.TestCase):
    def setUp(self):
        self.github = GitHub()

    def do(self, *args, answers="y"):
        self.said, left = [], list(answers)
        with mock.patch("sys.stderr"), mock.patch.object(protect, "print", lambda *a, **_: self.said.append(str(a[0])), create=True):
            code = protect.main(args, protect.Protect(self.github, lambda _: left.pop(0), self.said.append))
        self.text = "\n".join(self.said)
        self.assertNotIn(SECRET, self.text)
        self.github.changed, changed = [], self.github.changed
        return code, changed

    def rules(self):
        return [r["name"] for r in self.github.rulesets]

    def test_the_whole_set_up_and_the_way_back(self):
        code, changed = self.do()
        self.assertEqual((code, changed), (0, ["PUT environments/release", "POST environments/release/deployment-branch-policies",
                                               "POST keys", "SECRET"]))
        self.assertEqual(self.github.secrets, {"release": {KEY: SECRET}})
        self.assertEqual([(k["title"], k["read_only"]) for k in self.github.keys], [(protect.TITLE, False)])
        self.assertFalse(self.github.folder.exists(), "the private key is not left on the Mac")
        self.assertEqual(self.do(answers=""), (0, []), "no release yet: it asks nothing and changes nothing")
        self.assertIn("main stays open", self.text)
        self.github.released()
        self.assertEqual(self.do(), (0, ["POST rulesets"]))
        self.assertEqual(self.do(answers=""), (0, []))
        self.assertIn("All set", self.text)
        self.assertEqual(self.do("off", answers="yy"), (0, ["DELETE rulesets/N", "DELETE environments/release", "DELETE keys/N"]))
        self.assertEqual((self.rules(), self.github.keys, self.github.places), ([protect.BASE], [], {}))
        self.assertEqual(self.do("off", answers=""), (0, []))

    def test_a_no_changes_nothing(self):
        self.assertEqual(self.do(answers="n"), (1, []))
        self.do()
        self.github.released()
        self.assertEqual(self.do(answers="n"), (1, []))
        self.do()
        self.assertEqual(self.do("off", answers="n"), (1, []))
        self.assertEqual(self.do("off", answers="yn"), (0, ["DELETE rulesets/N"]))
        self.assertTrue(self.github.keys, "the key may stay when main is opened")

    def test_only_a_release_pushed_with_this_key_closes_main(self):
        self.do()
        self.github.released(said="Something else")
        self.github.released(at="2026-12-22T19:00:00Z")
        self.github.released(repo="someone/wiim-radio")
        self.assertEqual(self.do(answers=""), (0, []))

    def test_a_new_key_takes_the_place_of_the_old_one_last(self):
        self.do()
        old = self.github.keys[0]["id"]
        self.assertEqual(self.do("new-key"), (0, ["PUT environments/release", "POST keys", "SECRET", "DELETE keys/N"]))
        self.assertEqual(len(self.github.keys), 1)
        self.assertNotEqual(self.github.keys[0]["id"], old)

    def test_a_set_up_that_broke_off_is_begun_again(self):
        self.github.fail = "SECRET"
        self.assertEqual(self.do()[0], 1)
        self.assertFalse(self.github.folder.exists())
        self.github.fail = ""
        self.assertEqual(self.do()[0], 0)
        self.assertEqual((len(self.github.keys), self.github.secrets), (1, {"release": {KEY: SECRET}}))

    def test_the_environment_that_github_made_by_itself_is_closed_first(self):
        self.github.places["release"] = {"deployment_branch_policy": None}      # from a run before the set-up
        self.do()
        self.assertEqual(self.github.policies["release"], [{"name": "main", "type": "branch"}])

    def test_no_key_in_an_environment_that_others_may_use(self):
        self.github.places["release"] = {}
        self.github.policies["release"] = [{"name": "main", "type": "branch"}, {"name": "*", "type": "branch"}]
        code, changed = self.do()
        self.assertEqual((code, changed), (1, ["PUT environments/release"]))
        self.assertEqual(self.github.keys, [])

    def test_another_key_that_may_write_stops_it(self):
        self.github.keys = [{"id": 5, "title": "other", "read_only": False, "created_at": "2026-12-01T00:00:00Z"}]
        self.assertEqual(self.do(answers=""), (1, []))
        self.assertIn("other", self.text)
        self.github.keys[0]["read_only"] = True
        self.assertEqual(self.do()[0], 0)

    def test_main_is_not_closed_when_the_first_rule_set_is_not_as_it_was(self):
        self.do()
        self.github.released()
        self.github.rulesets[0]["bypass_actors"] = [{"actor_type": "DeployKey"}]
        self.assertEqual(self.do(answers=""), (1, []))
        self.github.rulesets.clear()
        self.assertEqual(self.do(answers=""), (1, []))

    def test_a_rule_set_that_was_changed_by_hand_is_put_right(self):
        self.do()
        self.github.released()
        self.do()
        self.github.rulesets[1]["enforcement"] = "disabled"
        self.assertEqual(self.do(), (0, ["PUT rulesets/N"]))
        self.assertEqual(self.github.rulesets[1]["enforcement"], "active")

    def test_it_is_for_a_person_in_a_terminal(self):
        with mock.patch.object(protect.sys, "stdin") as stdin, mock.patch("sys.stderr"), mock.patch.object(protect, "Protect") as made:
            stdin.isatty.return_value = False
            self.assertEqual(protect.main([]), 2)
        made.assert_not_called()

    def test_it_names_what_the_workflows_have(self):
        ci, auto = ((WORKFLOWS / name).read_text(encoding="utf-8") for name in ("ci.yml", "release.yml"))
        self.assertIn(f"    name: {protect.CHECK}\n", ci)
        self.assertNotIn("paths", ci.split("jobs:")[0], "a check that did not run is waited for for ever")
        self.assertIn(f"    environment:\n      name: {protect.ENVIRONMENT}\n", auto)
        # Any other job that names the environment could have the key.
        for path in WORKFLOWS.glob("*.yml"):
            text = path.read_text(encoding="utf-8")
            self.assertEqual(text.count(f"secrets.{KEY}"), int(path.name == "release.yml"), path.name)
            self.assertEqual(len(re.findall(rf"(?:name|environment): {protect.ENVIRONMENT}\s*$", text, re.M)), int(path.name == "release.yml"), path.name)

    def test_the_real_ssh_keygen_makes_a_key_from_these_words(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "key"
            seen = []

            def run(command, **more):
                if command[0] == "ssh-keygen":
                    seen.append(command)
                return self.github(command, **more)
            self.assertEqual(protect.main([], protect.Protect(run, lambda _: "y", lambda _: None)), 0)
            command = [str(path) if before == "-f" else word for before, word in zip(["", *seen[0]], seen[0])]
            subprocess.run(command, check=True, capture_output=True)
            self.assertTrue(path.with_suffix(".pub").read_text().startswith("ssh-ed25519 "))


if __name__ == "__main__":
    unittest.main()
