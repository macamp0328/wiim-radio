"""Which commit GitHub puts live after a merge, and waiting for it. Real git, in throwaway repositories; GitHub and the
site are stand-ins."""
import io
import os
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

from hosted import autodeploy, deploy, package
from hosted.autodeploy import Robot, Site, Stop
from hosted.tests import test_autodeploy as robots


# ---- which commit --------------------------------------------------------------------
def git(cwd, *args):
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    done = subprocess.run(["git", "-C", str(cwd), "-c", "user.name=T", "-c", "user.email=t@example.invalid", *args],
                          capture_output=True, text=True, env=env)
    if done.returncode:
        raise AssertionError(done.stderr)
    return done.stdout.strip()


def ran(sha, conclusion="success", event="push", branch="main", repo=deploy.REPO, **more):
    return {"head_sha": sha, "conclusion": conclusion, "status": "completed", "event": event, "head_branch": branch,
            "head_repository": {"full_name": repo}, "html_url": f"https://github.example/{sha[:7]}", "updated_at": "2026-12-22T10:00:00Z", **more}


class Repo(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.origin, self.work = folder / "origin.git", folder / "work"
        self.origin.mkdir()
        git(self.origin, "init", "--bare", "-b", "main")
        git(folder, "clone", "-q", str(self.origin), str(self.work))
        git(self.work, "checkout", "-q", "-B", "main")
        self.output = folder / "output"
        self.first = self.commit("Start", **{"onair/a.py": "1", "hosted/api.py": "1", "hosted/template.yaml": "t", "web/app.tsx": "1",
                                             "web/functions/api/p.ts": "1", "web/wrangler.jsonc": "{}", ".node-version": "1", "README.md": "1"})
        self.page = folder / "page"
        self.page.mkdir()
        (self.page / "index.html").write_text("page 1")
        self.enterContext(mock.patch.dict(os.environ, {"GITHUB_OUTPUT": str(folder / "output"), "GITHUB_STEP_SUMMARY": ""}))

    def commit(self, message, **files):
        if self.output.exists():
            git(self.work, "checkout", "-q", "main")        # `pick` leaves its choice checked out
        for name, text in files.items():
            (self.work / name).parent.mkdir(parents=True, exist_ok=True)
            (self.work / name).write_text(text)
        git(self.work, "add", "-A")
        git(self.work, "commit", "-qm", message)
        git(self.work, "update-ref", "refs/remotes/origin/main", "HEAD")        # as if fetched: a real push is slow
        return git(self.work, "rev-parse", "HEAD")

    def go_live(self):
        """What the site says of itself once the commit that is checked out is live."""
        return package.record(self.page, self.work)

    def run_steps(self, passed, live, rehearse=False, page="page 1"):
        """pick, then build when it is wanted. Returns the outputs and what was said."""
        self.output.write_text("")
        git(self.work, "checkout", "-q", "main")
        machine = robots.Cloud()
        machine.answers = {"ci.yml/runs": {"workflow_runs": passed}}
        robot = Robot(site=Site(robots.Web(**live) if live else robots.Web("")), run=machine, rehearse=rehearse)

        def make(out, root):
            (out / "index.html").write_text(page)

        def outputs():
            return dict(line.split("=", 1) for line in self.output.read_text().splitlines())
        with redirect_stdout(io.StringIO()) as said:
            autodeploy.pick(robot, self.work)
            if outputs().get("build"):
                autodeploy.build(robot, self.work, self.page, make)
        return outputs(), said.getvalue()

    def test_only_what_the_site_is_made_of_goes_up(self):
        live = self.go_live()
        for files, goes in (({"README.md": "2"}, False), ({"house/x.py": "2", "tests/y.py": "2"}, False), ({"hosted/deploy.py": "2"}, False),
                            ({"onair/a.py": "2"}, True), ({"hosted/template.yaml": "u"}, True), ({"web/functions/api/p.ts": "2"}, True)):
            commit = self.commit("Merge", **files)
            found, said = self.run_steps([ran(commit)], live)
            self.assertEqual((found["commit"], found.get("go")), (commit, "yes" if goes else None), (files, said))
            if goes:
                live = self.go_live()
        commit = self.commit("Merge: a test of the page", **{"web/app.test.tsx": "2"})      # built, and it comes out the same
        found, said = self.run_steps([ran(commit)], live)
        self.assertEqual((found.get("build"), found.get("go")), ("yes", None))
        self.assertEqual(self.run_steps([ran(commit)], live, page="page 2")[0].get("go"), "yes")

    def test_a_deploy_that_failed_or_was_skipped_is_made_up_for(self):
        live = self.go_live()
        self.commit("Merge: never went live", **{"onair/a.py": "2"})
        docs = self.commit("Merge: only words", **{"README.md": "2"})
        self.assertEqual(self.run_steps([ran(docs)], live)[0].get("go"), "yes")
        self.assertEqual(self.run_steps([ran(docs)], {})[0].get("go"), "yes")                       # nobody knows what is live
        self.assertEqual(self.run_steps([ran(docs)], {**live, "api": ""})[0].get("go"), "yes")      # `hosted.deploy page` alone

    def test_untested_code_never_goes_up(self):
        live = self.go_live()
        bad = self.commit("Merge: fails its checks", **{"onair/a.py": "2"})
        stranger = [ran(bad, event="pull_request", repo="someone/wiim-radio"), ran(bad, repo="someone/wiim-radio"), ran(bad, branch="x")]
        for runs in ([ran(self.first), ran(bad, "failure")], [ran(self.first), *stranger]):
            found, _ = self.run_steps(runs, live)
            self.assertEqual((found["commit"], found.get("go")), (self.first, None))
        found, said = self.run_steps(stranger, live)
        self.assertEqual(found, {})
        self.assertIn("none of the last", said)

    def test_of_two_merges_the_older_never_ends_up_on_top(self):
        older = self.commit("Merge 1", **{"onair/a.py": "2"})
        newer = self.commit("Merge 2", **{"onair/a.py": "3"})
        # whichever run comes last, both have passed by then: it takes the newer one
        self.assertEqual(self.run_steps([ran(older), ran(newer)], {})[0]["commit"], newer)
        live = self.go_live()
        found, said = self.run_steps([ran(older)], live)        # the newer one went up, and its run is not in the list
        self.assertIsNone(found.get("go"))
        self.assertIn("newer than", said)

    def test_a_release_commit_goes_up_with_the_merge_under_it(self):
        merge = self.commit("Merge", **{"onair/a.py": "2", "changelog.d/x.md": "x"})
        release = self.commit("Release v2", **{"CHANGELOG.md": "v2", "web/src/features/changes/entries.json": "[1]"})
        built = self.commit("Build web/", **{"house/static/next/index.html": "x"})
        self.assertEqual(autodeploy.newest({merge}, self.work), built)
        self.assertEqual(autodeploy.newest(None, self.work), merge)
        self.assertEqual(autodeploy.newest({release}, self.work), built)
        untested = self.commit("Merge", **{"onair/a.py": "3", "CHANGELOG.md": "v3"})
        self.commit("Release v3", **{"CHANGELOG.md": "v3!"})
        self.assertEqual(autodeploy.newest({merge}, self.work), built)
        self.assertEqual(autodeploy.newest(None, self.work), untested)

    def test_words_for_listeners_put_right_by_hand_wait_for_their_checks(self):
        merge = self.commit("Merge", **{"onair/a.py": "2"})
        words = self.commit("Merge: a word put right", **{"web/src/features/changes/entries.json": "[2]", "changelog.d/x.md": "x"})
        self.assertEqual(autodeploy.newest({merge}, self.work), merge)
        self.assertEqual(autodeploy.newest(None, self.work), words)
        released = self.commit("Release v2", **{"CHANGELOG.md": "v2"})
        self.assertEqual(autodeploy.newest({merge}, self.work), merge)
        self.assertEqual(autodeploy.newest({merge, words}, self.work), released)

    def test_a_rehearsal_goes_up_though_nothing_changed(self):
        found, _ = self.run_steps([ran(self.first)], self.go_live(), rehearse=True)
        self.assertEqual(found.get("go"), "yes")

    def test_a_page_that_does_not_build_stops_everything(self):
        with redirect_stdout(io.StringIO()), self.assertRaisesRegex(Stop, "nothing was changed.*npm"):
            autodeploy.build(Robot(site=Site(robots.Web())), self.work, self.page, lambda out, root: "npm failed")

    # ---- waiting ---------------------------------------------------------------------
    def wait(self, commit, live=None, checks=(), deploys=(), switch="on", notes=(), steps=(), undo="skipped", notices=(),
             arrives=None, seconds=100):
        git(self.work, "push", "-q", "origin", "main")
        machine = robots.Cloud()
        machine.answers = {"variables/": {"value": switch}, "ci.yml/runs": {"workflow_runs": list(checks)},
                           "deploy.yml/runs": {"workflow_runs": list(deploys)}, "/jobs": {"jobs": [{"id": 7, "conclusion": "failure", "steps": [
                               {"name": name, "conclusion": end} for name, end in dict(steps).items()]},
                               {"id": 8, "name": autodeploy.AWS_BACK, "conclusion": undo}]},
                           "annotations": [{"annotation_level": "failure", "message": m} for m in notes]
                           + [{"annotation_level": "notice", "message": m} for m in notices]}
        if switch is None:
            del machine.answers["variables/"]
        site = Site(robots.Web(**live) if live else robots.Web(""))
        if arrives:                             # what it says the first times, and then
            looks, new = arrives
            old, left = site.record, iter(range(looks))
            site.record = lambda: old() if next(left, None) is not None else new
        robot = Robot(site=site, run=machine, nap=lambda s: None)
        clock = iter(range(0, 10_000, 30))
        with redirect_stdout(io.StringIO()) as said:
            code = autodeploy.Waiter(robot, self.work, lambda: next(clock)).wait(seconds)
        return code, said.getvalue()

    def test_waiting(self):
        old = self.go_live()
        commit = self.commit("Merge", **{"onair/a.py": "2"})
        done = {"id": 5, "display_title": f"After the checks of {commit}", "created_at": "2026-12-22T10:00:01Z", "status": "completed",
                "html_url": "https://github.example/run"}
        ok = ran(commit)
        self.assertEqual(self.wait(commit, self.go_live())[0], 0)
        code, said = self.wait(commit, old, [ok], [{**done, "conclusion": "failure"}], notes=["HELD. Table", "Process completed with exit code 1."])
        self.assertEqual(code, 1)
        self.assertIn("HELD. Table", said)
        self.assertNotIn("Process completed", said)
        self.assertIn("checks", self.wait(commit, old, [ran(commit, "failure")])[1])
        self.assertEqual(self.wait(commit, old, [ran(commit, "failure")])[0], 1)
        for checks, deploys in (((), ()), ([ran(commit, None, status="in_progress")], ()), ([ran(commit, "cancelled")], ()), ([ok], ()),
                                ([ok], [{**done, "status": "in_progress", "conclusion": None}]), ([ok], [{**done, "conclusion": "cancelled"}])):
            code, said = self.wait(commit, old, checks, deploys)
            self.assertEqual((code, "Still not live" in said), (1, True))
        for switch in (None, "off"):
            code, said = self.wait(commit, old, switch=switch)
            self.assertEqual(code, 2)

    def test_a_page_that_is_slow_to_arrive_is_waited_for_and_never_called_no_change(self):
        old = self.go_live()
        commit = self.commit("Merge", **{"onair/a.py": "2"})
        new = self.go_live()
        run = {"id": 5, "display_title": f"After the checks of {commit}", "created_at": "2026-12-22T10:00:01Z", "status": "completed",
               "conclusion": "success", "html_url": "https://github.example/run"}
        steps = {autodeploy.UP: "success", autodeploy.WELL: "success", autodeploy.BACK: "skipped"}
        code, said = self.wait(commit, old, [ran(commit)], [run], steps=steps, arrives=(3, new), seconds=1000)
        self.assertEqual((code, "Live:" in said, "changes nothing" in said), (0, True, False), said)
        code, said = self.wait(commit, old, [ran(commit)], [run], steps=steps, seconds=1000)
        self.assertEqual((code, "NOT seen live" in said, "changes nothing" in said), (1, True, False), said)
        # a later run that finds it live says that it had nothing to do: true for GitHub, and not yet from here
        jobs = {5: steps, 6: {autodeploy.UP: "skipped"}}
        waiter = autodeploy.Waiter(Robot(), self.work, lambda: 0)
        with mock.patch.object(waiter, "put_up", lambda one: jobs[one["id"]][autodeploy.UP] == "success"):
            self.assertIsNone(waiter.not_seen([{**run, "id": 6}, run], commit))

    def test_no_change_is_said_only_when_the_run_itself_says_so(self):
        old = self.go_live()
        commit = self.commit("Merge", **{"onair/a.py": "2"})
        run = {"id": 5, "display_title": f"After the checks of {commit}", "created_at": "2026-12-22T10:00:01Z", "status": "completed",
               "conclusion": "success", "html_url": "https://github.example/run"}
        for notices, code in ((["Nothing to do: abc changes web/, but the page comes out the same as the live one."], 0),
                              (["Not set up yet, or switched off: nothing goes live by itself."], 1), ([], 1)):
            got, said = self.wait(commit, old, [ran(commit)], [run], notices=notices)
            self.assertEqual((got, "changes nothing" in said, "NOT live" in said), (code, not code, bool(code)), said)

    def test_what_is_up_counts_only_once_it_was_checked_and_stays(self):
        self.go_live()
        commit = self.commit("Merge", **{"onair/a.py": "2"})
        live, ok = self.go_live(), [ran(commit)]
        run = {"id": 5, "display_title": f"After the checks of {commit}", "created_at": "2026-12-22T10:00:01Z", "status": "completed",
               "conclusion": "failure", "html_url": "https://github.example/run"}
        up, well, back = autodeploy.UP, autodeploy.WELL, autodeploy.BACK
        for status in ("queued", "pending", "in_progress"):
            code, said = self.wait(commit, live, ok, [{**run, "status": status, "conclusion": None}])
            self.assertEqual((code, "Live:" in said), (1, False), status)
        for steps, code in (({up: "success", well: "success", back: "skipped"}, 0),
                            ({}, 0),                                                            # held, then put up by hand
                            ({up: "failure", well: "skipped", back: "skipped"}, 0),             # it never got as far
                            ({up: "success", well: "failure", back: "success"}, 0),             # taken back, then put up by hand
                            ({up: "success", well: "failure", back: "failure"}, 1),
                            ({up: "success", well: "cancelled"}, 1)):
            got, said = self.wait(commit, live, ok, [run], steps=steps)
            self.assertEqual((got, "NOT well" in said), (code, bool(code)), steps)

    def test_aws_that_was_not_taken_back_is_told_even_after_a_revert(self):
        old = self.go_live()
        bad = self.commit("Merge", **{"onair/a.py": "2"})
        run = {"id": 5, "display_title": f"After the checks of {bad}", "created_at": "2026-12-22T10:00:01Z", "status": "completed",
               "conclusion": "failure", "html_url": "https://github.example/run"}
        steps = {autodeploy.UP: "success", autodeploy.WELL: "failure", autodeploy.BACK: "success"}
        code, said = self.wait(bad, old, [ran(bad)], [run], notes=["NOT TAKEN BACK. AWS still runs the new code"], steps=steps, undo="failure")
        self.assertEqual((code, "NOT TAKEN BACK" in said), (1, True))
        revert = self.commit("Revert", **{"onair/a.py": "1"})       # main is what the page says is live, and AWS runs the bad one
        for undo, code in (("failure", 1), ("cancelled", 1), ("success", 0)):
            got, said = self.wait(revert, old, [ran(revert)], [run], steps=steps, undo=undo)
            self.assertEqual((got, "NOT well" in said), (code, bool(code)), undo)

    def test_merges_that_put_nothing_up_do_not_hide_what_was_not_taken_back(self):
        def jobs(path):
            steps = {autodeploy.UP: "success", autodeploy.WELL: "failure", autodeploy.BACK: "failure"} if path == "actions/runs/99/jobs" else {}
            return {"jobs": [{"name": "page", "conclusion": "failure", "steps": [{"name": n, "conclusion": c} for n, c in steps.items()]}]}
        waiter = autodeploy.Waiter(Robot(), self.work)
        with mock.patch.object(waiter, "api", jobs):
            self.assertEqual(waiter.left_unwell([{"id": n, "html_url": f"run {n}"} for n in range(100)]), "run 99")

    def test_a_forks_run_in_which_all_is_skipped_says_nothing(self):
        old = self.go_live()
        commit = self.commit("Merge", **{"onair/a.py": "2"})
        fork = {"id": 6, "display_title": "After the checks of " + "f" * 40, "created_at": "2026-12-22T10:05:00Z", "status": "completed",
                "conclusion": "skipped", "html_url": "https://github.example/fork"}
        ours = {**fork, "id": 5, "display_title": f"After the checks of {commit}", "created_at": "2026-12-22T10:00:01Z", "html_url": "https://github.example/ours"}
        self.assertEqual(self.wait(commit, old, [ran(commit)], [fork, {**ours, "conclusion": "success"}], notices=["Nothing to do: x"])[0], 0)
        code, said = self.wait(commit, old, [ran(commit)], [fork, {**ours, "conclusion": "failure"}])
        self.assertEqual((code, "ours" in said, "fork" in said.replace("github", "")), (1, True, False))
        code, said = self.wait(commit, old, [ran(commit)], [fork, {**ours, "status": "in_progress", "conclusion": None}])
        self.assertIn("Still not live", said)

    def fetch(self, *answers):
        """How a fetch ended when git answered so (None: it went well), how often it was made, and the naps."""
        naps = []
        waiter = autodeploy.Waiter(Robot(nap=naps.append), self.work)
        with mock.patch.object(autodeploy, "git", side_effect=answers) as asked:
            try:
                waiter.fetch()
                return None, asked.call_count, naps
            except Stop as e:
                return str(e), asked.call_count, naps

    def test_only_a_fetch_that_met_another_one_is_made_again(self):
        locked = Stop("git fetch: error: cannot lock ref 'refs/remotes/origin/main': is at 3a64a22 but expected 7f28efe\n"
                      " ! 7f28efe..3a64a22  main -> origin/main  (unable to update local ref)")
        self.assertEqual(self.fetch(locked, ""), (None, 2, [1]))
        self.assertEqual(self.fetch(locked, locked, locked), (str(locked), 3, [1, 1]))
        self.assertEqual(self.fetch(Stop("git fetch: fatal: no such host")), ("git fetch: fatal: no such host", 1, []))

    def test_the_steps_it_reads_are_in_the_workflow(self):
        text = (autodeploy.ROOT / ".github/workflows" / autodeploy.WORKFLOW).read_text(encoding="utf-8")
        for name in (autodeploy.UP, autodeploy.WELL, autodeploy.BACK):
            self.assertEqual(text.count(f"- name: {name}\n"), 1, name)
        self.assertEqual(text.count(f"\n    name: {autodeploy.AWS_BACK}\n"), 1)

    def test_a_run_from_before_the_checks_is_not_about_this_merge(self):
        old = self.go_live()
        commit = self.commit("Merge", **{"onair/a.py": "2"})
        run = {"id": 5, "display_title": "By hand", "created_at": "2026-12-22T09:59:00Z", "status": "completed", "conclusion": "success", "html_url": "u"}
        self.assertEqual(self.wait(commit, old, [ran(commit)], [run])[0], 1)


if __name__ == "__main__":
    unittest.main()
