"""Offline tests for the workflows that start Claude's review of a pull request.
Run from the project folder:  python3 -m unittest discover tests
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class WorkflowTests(unittest.TestCase):
    """The reviewer is only started by the CI workflow, for every push to a pull request."""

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
        self.assertIn("if: ${{ !cancelled() && steps.guard.outcome == 'success' }}", notice)
        self.assertIn("review_notice.py", notice)
        self.assertIn("### Automatic Code Review: Claude", review, "the title review_notice.py looks for")

    def test_a_fork_is_refused_before_anything_else_runs(self):
        first = self.claude.split("    steps:\n")[1].split("      - name: Check for the Claude membership token")[0]
        self.assertIn("id: guard", first)
        self.assertIn("--json isCrossRepository", first)
        self.assertIn('[ "$fork" = "false" ] ||', first)

    def test_the_reviewer_never_quotes_a_secret(self):
        # It does not wait for the secret scan, so it can meet one that the scan is about to refuse.
        self.assertIn("Never quote any part of its value.", self.claude)

    def test_the_claude_reviewer_names_its_model(self):
        self.assertRegex(self.claude, r"claude_args: '--model claude-sonnet-5-6 ")

    def test_ci_starts_it_for_every_push_to_a_pull_request(self):
        job = self.job("claude-review")
        self.assertIn("uses: ./.github/workflows/claude-review.yml", job)
        self.assertNotIn("needs:", job, "failed checks do not stop the review")
        conditions = re.findall(r"(?m)^    if: (.*)$", job)
        self.assertEqual(conditions, ["github.event_name == 'pull_request' && github.actor != 'dependabot[bot]'"])
        self.assertNotRegex(self.ci, r"paths(-ignore)?:", "docs are reviewed too")

    def test_tests_lint_and_the_secret_scan_are_one_job_and_each_still_runs(self):
        jobs = re.findall(r"(?m)^  ([a-z-]+):\n    name:", self.ci)
        self.assertEqual(jobs, ["checks", "claude-review"])
        checks = self.job("checks")
        for needed in ("gitleaks/gitleaks-action@", "ruff check .", '"$RUNNER_TEMP/bin/actionlint"',
                       "python3 dev.py check --python current",
                       "fetch-depth: 0"):
            self.assertIn(needed, checks)
        self.assertEqual(checks.count("if: ${{ !cancelled() }}"), 4, "a failed step does not hide the ones after it")


if __name__ == "__main__":
    unittest.main()
