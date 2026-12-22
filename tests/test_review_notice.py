"""Offline tests for .github/scripts/review_notice.py: a pull request says so when Claude did not review it.
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import importlib.util
import io
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
_SPEC = importlib.util.spec_from_file_location("review_notice", str(ROOT / ".github" / "scripts" / "review_notice.py"))
review_notice = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(review_notice)

SINCE = "2026-12-22T15:00:00Z"
REVIEW = "### Automatic Code Review: Claude\n**Looks good to merge.**"
BOT = {"login": "github-actions[bot]"}


class NoticeTests(unittest.TestCase):
    def run_with(self, comments, *extra):
        """Run the script against these comments. Returns the comment it posted, or None."""
        posted = []

        def fake_gh(args, stdin=None):
            if args[0] == "api":
                return json.dumps(comments)
            self.assertEqual(args[:5], ["pr", "comment", "12", "--repo", "me/radio"])
            posted.append(stdin)
            return ""

        with mock.patch.object(review_notice, "_gh", fake_gh), contextlib.redirect_stdout(io.StringIO()):
            code = review_notice.main(["--repo", "me/radio", "--pr", "12", "--since", SINCE, *extra])
        self.assertEqual(code, 0)
        self.assertLessEqual(len(posted), 1)
        return posted[0] if posted else None

    def log(self, *entries):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        path = Path(folder.name) / "log.json"
        path.write_text(json.dumps(entries), encoding="utf-8")
        return str(path)

    def test_a_review_from_this_run_needs_no_notice(self):
        self.assertIsNone(self.run_with([{"user": BOT, "body": REVIEW, "created_at": "2026-12-22T15:02:00Z"}]))

    def test_no_review_from_this_run_is_said_on_the_pull_request(self):
        others = [
            {"user": BOT, "body": REVIEW, "created_at": "2026-12-22T14:00:00Z"},                     # an earlier push's, edited since
            {"user": BOT, "body": "Nice work", "created_at": "2026-12-22T15:02:00Z"},
            {"user": BOT, "body": review_notice.notice(12, "", ""), "created_at": "2026-12-22T15:02:00Z"},
            {"user": BOT, "body": None, "created_at": "2026-12-22T15:02:00Z"},
        ]
        said = self.run_with(others)
        self.assertIn("Do not wait for a review", said)
        self.assertIn('gh workflow run "Claude PR Review" -f pr_number=12', said)

    def test_a_review_title_from_anyone_else_is_not_a_review(self):
        for user in ({"login": "stranger"}, {"login": "github-actions"}, None):
            said = self.run_with([{"user": user, "body": REVIEW, "created_at": "2026-12-22T15:02:00Z"}])
            self.assertIn("Do not wait for a review", said, user)

    def test_it_passes_on_what_claude_code_said(self):
        log = self.log({"type": "system"}, {"type": "result", "is_error": True, "result": "You've hit your limit\nresets 3pm"})
        self.assertIn("You've hit your limit resets 3pm", self.run_with([], "--log", log))
        log = self.log({"type": "result", "is_error": True, "subtype": "error_max_turns"})
        self.assertIn("error_max_turns", self.run_with([], "--log", log))

    def run_when_listing_fails(self, *results):
        """Run the script with the listing failing or answering as `results` says, one result per try.

        Returns (exit code, posted comments, stdout text, how many times it listed, how long it waited).
        """
        posted, asked, waits = [], [], []
        answers = iter(results)

        def fake_gh(args, stdin=None):
            if args[0] == "api":
                asked.append(args)
                answer = next(answers)
                if isinstance(answer, Exception):
                    raise answer
                return json.dumps(answer)
            posted.append(stdin)
            return ""

        out = io.StringIO()
        with mock.patch.object(review_notice, "_gh", fake_gh), \
                mock.patch.object(review_notice.time, "sleep", waits.append), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = review_notice.main(["--repo", "me/radio", "--pr", "12", "--since", SINCE])
        return code, posted, out.getvalue(), len(asked), waits

    def failed_listing(self):
        return subprocess.CalledProcessError(1, ["gh", "api"], output="", stderr="HTTP 502")

    def test_a_listing_that_fails_once_is_tried_again(self):
        code, posted, _, asked, waits = self.run_when_listing_fails(
            self.failed_listing(), [{"user": BOT, "body": REVIEW, "created_at": "2026-12-22T15:02:00Z"}])
        self.assertEqual(code, 0)
        self.assertEqual(posted, [])
        self.assertEqual(asked, 2)
        self.assertEqual(len(waits), 1)

    def test_a_listing_that_keeps_failing_fails_no_job_and_posts_nothing(self):
        code, posted, said, asked, waits = self.run_when_listing_fails(
            self.failed_listing(), self.failed_listing(), self.failed_listing())
        self.assertEqual(code, 0)
        self.assertEqual(posted, [])
        self.assertEqual(asked, review_notice.LIST_TRIES)
        self.assertEqual(len(waits), review_notice.LIST_TRIES - 1)
        self.assertIn("Could not list", said)
        self.assertIn("::warning::", said)

    def test_a_listing_that_is_not_a_list_counts_as_a_failure(self):
        code, posted, _, asked, _ = self.run_when_listing_fails({"message": "Not Found"}, {"message": "Not Found"}, {"message": "x"})
        self.assertEqual((code, posted, asked), (0, [], review_notice.LIST_TRIES))

    def test_a_missing_token_or_log_still_gets_a_notice(self):
        self.assertIn("CLAUDE_CODE_OAUTH_TOKEN", self.run_with([], "--token-set", "false"))
        for log in ("", "/nowhere/log.json", self.log(), self.log("odd"), self.log({"type": "result", "is_error": False})):
            self.assertIn("limit is the usual cause", self.run_with([], "--log", log))


if __name__ == "__main__":
    unittest.main()
