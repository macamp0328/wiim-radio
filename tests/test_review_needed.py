"""Offline tests for .github/scripts/review_needed.py: does a push bring new code for Claude to review?
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import importlib.util
import io
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / ".github" / "scripts" / "review_needed.py"
_SPEC = importlib.util.spec_from_file_location("review_needed", str(SCRIPT))
review_needed = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(review_needed)


def git(folder, *args):
    done = subprocess.run(["git", "-C", str(folder), "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                           *args], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    return done.stdout.strip()


class DecideTests(unittest.TestCase):
    """A real throwaway repository: main, and a pull request's branch that left it."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo = Path(self.tmp.name).resolve() / "repo"
        self.repo.mkdir()
        git(self.repo, "init", "--quiet", "-b", "main")
        self.write("dashboard.py", "".join(f"line {n}\n" for n in range(40)))
        self.write("service.py", "one\n")
        self.write("README.md", "# On Air\n")
        self.write("docs/HANDOFF.md", "notes\n")
        self.commit("start")
        git(self.repo, "checkout", "--quiet", "-b", "feature")

    def write(self, name, text):
        path = self.repo / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        git(self.repo, "add", name)

    def commit(self, message):
        git(self.repo, "commit", "--quiet", "-m", message)
        return git(self.repo, "rev-parse", "HEAD")

    def change(self, name, text, message="change"):
        self.write(name, text)
        return self.commit(message)

    def on_main(self, name, text):
        git(self.repo, "checkout", "--quiet", "main")
        self.change(name, text, "main moves")
        git(self.repo, "checkout", "--quiet", "feature")

    def decide(self, head, before=""):
        return review_needed.decide("main", head, before, self.repo)

    def test_a_new_pull_request_with_code_is_reviewed(self):
        head = self.change("service.py", "one\ntwo\n")
        self.assertEqual(self.decide(head), (True, "a first look at this pull request"))
        self.assertTrue(self.decide(head, "0" * 40)[0], "GitHub sends zeros for no commit before")

    def test_a_pull_request_of_docs_only_is_not(self):
        self.change("README.md", "# On Air\n\nMore.\n")
        head = self.change("changelog.d/faster.md", "# Faster\n\n- Changed: it is faster.\n")
        self.assertEqual(self.decide(head), (False, "this pull request changes only docs"))

    def test_a_push_that_changes_code_is_reviewed(self):
        before = self.change("service.py", "one\ntwo\n")
        head = self.change("service.py", "one\ntwo\nthree\n")
        self.assertEqual(self.decide(head, before), (True, "this push changed code"))

    def test_a_push_of_docs_only_is_not_even_in_a_pull_request_with_code(self):
        before = self.change("service.py", "one\ntwo\n")
        self.change("docs/HANDOFF.md", "notes\nmore notes\n")
        head = self.change("changelog.d/faster.md", "# Faster\n\n- Changed: it is faster.\n")
        review, why = self.decide(head, before)
        self.assertFalse(review)
        self.assertIn("no new code", why)

    def test_a_push_that_only_merges_main_in_is_not(self):
        before = self.change("service.py", "one\ntwo\n")
        self.on_main("dashboard.py", "".join(f"line {n}\n" for n in range(40)) + "added on main\n")
        git(self.repo, "merge", "--quiet", "--no-edit", "main")
        head = git(self.repo, "rev-parse", "HEAD")
        self.assertEqual(len(git(self.repo, "rev-list", "--parents", "-n", "1", head).split()), 3, "a merge commit")
        self.assertFalse(self.decide(head, before)[0])

    def test_a_merge_of_main_that_moves_the_lines_around_the_change_is_still_not(self):
        lines = [f"line {n}\n" for n in range(40)]
        before = self.change("dashboard.py", "".join(lines[:30] + ["changed here\n"] + lines[31:]))
        self.on_main("dashboard.py", "".join(["new at the top\n"] * 5 + lines))
        git(self.repo, "merge", "--quiet", "--no-edit", "main")
        self.assertFalse(self.decide(git(self.repo, "rev-parse", "HEAD"), before)[0])

    def test_a_merge_of_main_that_had_to_change_the_code_is_reviewed(self):
        before = self.change("service.py", "one\ntwo from the branch\n")
        self.on_main("service.py", "one\ntwo from main\n")
        merged = subprocess.run(["git", "-C", str(self.repo), "merge", "--quiet", "--no-edit", "main"], capture_output=True)
        self.assertNotEqual(merged.returncode, 0, "a conflict")
        head = self.change("service.py", "one\ntwo from main\nand the branch, by hand\n", "Merge main")
        self.assertEqual(self.decide(head, before), (True, "this push changed code"))

    def test_a_rebase_onto_main_is_not(self):
        before = self.change("service.py", "one\ntwo\n")
        self.on_main("README.md", "# On Air\n\nMain moved.\n")
        git(self.repo, "rebase", "--quiet", "main")
        head = git(self.repo, "rev-parse", "HEAD")
        self.assertNotEqual(head, before)
        self.assertFalse(self.decide(head, before)[0])

    def test_a_force_push_whose_old_commit_is_gone_is_reviewed(self):
        head = self.change("service.py", "one\ntwo\n")
        review, why = self.decide(head, "1234567890" * 4)
        self.assertTrue(review)
        self.assertIn("force push", why)

    def test_when_it_cannot_tell_it_reviews(self):
        head = self.change("service.py", "one\ntwo\n")
        self.assertTrue(review_needed.decide("no-such-branch", head, "", self.repo)[0])
        self.assertTrue(review_needed.decide("main", "no-such-commit", "", self.repo)[0])
        self.assertTrue(review_needed.decide("main", head, "", Path(self.tmp.name) / "not-a-repository")[0])

    def test_the_answer_goes_to_the_workflow(self):
        head = self.change("service.py", "one\ntwo\n")
        output, summary = Path(self.tmp.name) / "output", Path(self.tmp.name) / "summary"
        with mock.patch.object(review_needed, "REPO_ROOT", self.repo), \
                mock.patch.dict(os.environ, {"GITHUB_OUTPUT": str(output), "GITHUB_STEP_SUMMARY": str(summary)}), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(review_needed.main(["--base", "main", "--head", head]), 0)
        self.assertEqual(output.read_text(), "review=true\n")
        self.assertIn("AI review will run", summary.read_text())
        self.assertIn("review=true: a first look", out.getvalue())


class WorkflowTests(unittest.TestCase):
    """The reviewer is only started by the CI workflow, and only for a push it says has new code."""

    def setUp(self):
        folder = ROOT / ".github" / "workflows"
        self.ci = (folder / "ci.yml").read_text(encoding="utf-8")
        self.claude = (folder / "claude-review.yml").read_text(encoding="utf-8")

    def job(self, name):
        found = re.search(rf"^  {name}:\n((?:    .*\n|\n)+)", self.ci, re.M)
        self.assertIsNotNone(found, name)
        return found.group(1)

    def test_the_reviewer_does_not_start_by_itself_on_a_push(self):
        self.assertNotRegex(self.claude, r"(?m)^  pull_request:")
        self.assertRegex(self.claude, r"(?m)^  workflow_call:")
        self.assertRegex(self.claude, r"(?m)^  workflow_dispatch:", "and it can still be asked for by hand")

    def test_reviews_run_on_the_membership_only(self):
        self.assertIn("claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}", self.claude)
        for workflow in (ROOT / ".github" / "workflows").glob("*.yml"):
            self.assertNotRegex(workflow.read_text(encoding="utf-8"), r"(?i)anthropic_api_key", workflow.name)

    def test_a_review_that_cannot_run_passes_and_leaves_a_notice(self):
        review, notice = self.claude.split("- name: Run Claude Code Review")[1].split("- name: Say so on the pull request")
        self.assertIn("continue-on-error: true", review)
        self.assertRegex(review, r"timeout-minutes: \d+")
        self.assertIn("if: ${{ !cancelled() }}", notice)
        self.assertIn("review_notice.py", notice)
        self.assertIn("### Automatic Code Review: Claude", review, "the title review_notice.py looks for")

    def test_the_claude_reviewer_names_its_model(self):
        self.assertRegex(self.claude, r"claude_args: '--model claude-sonnet-5-6 ")

    def test_ci_starts_it_after_the_checks_and_only_for_new_code(self):
        self.assertIn("review: ${{ steps.review.outputs.review }}", self.job("checks"))
        self.assertRegex(self.ci, r"python3 \.github/scripts/review_needed\.py --base \"origin/\$\{\{ github\.base_ref \}\}\"")
        job = self.job("claude-review")
        self.assertIn("needs: checks", job)
        self.assertIn("needs.checks.outputs.review == 'true'", job)
        self.assertIn("uses: ./.github/workflows/claude-review.yml", job)

    def test_tests_lint_and_the_secret_scan_are_one_job_and_each_still_runs(self):
        jobs = re.findall(r"(?m)^  ([a-z-]+):\n    name:", self.ci)
        self.assertEqual(jobs, ["checks", "claude-review"])
        checks = self.job("checks")
        for needed in ("gitleaks/gitleaks-action@", "ruff check .", "python3 dev.py check --python current",
                       "fetch-depth: 0"):
            self.assertIn(needed, checks)
        self.assertEqual(checks.count("if: ${{ !cancelled() }}"), 3, "a failed step does not hide the ones after it")


if __name__ == "__main__":
    unittest.main()
