"""Offline tests for the automatic PR code reviewer (.github/scripts/pr_review.py).
Run from the project folder:  python3 -m unittest discover tests
"""
import contextlib
import importlib.util
import io
import os
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / ".github" / "scripts" / "pr_review.py"
_SPEC = importlib.util.spec_from_file_location("pr_review", str(SCRIPT))
pr_review = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(pr_review)


class ProviderSelectionTests(unittest.TestCase):
    def test_prefers_gemini_when_both_keys_are_set(self):
        chosen = pr_review.select_provider({
            "GEMINI_API_KEY": "fake-gem-key",
            "ANTHROPIC_API_KEY": "fake-anth-key",
        })
        self.assertEqual(chosen, ("gemini", "fake-gem-key", pr_review.DEFAULT_GEMINI_MODEL))

    def test_falls_back_to_anthropic_and_respects_model_override(self):
        chosen = pr_review.select_provider({
            "ANTHROPIC_API_KEY": "fake-anth-key",
            "ANTHROPIC_REVIEW_MODEL": "claude-haiku-4-5",
        })
        self.assertEqual(chosen, ("anthropic", "fake-anth-key", "claude-haiku-4-5"))

    def test_returns_none_when_no_key_is_configured(self):
        self.assertIsNone(pr_review.select_provider({}))
        self.assertIsNone(pr_review.select_provider({"GEMINI_API_KEY": "   "}))


class PromptAndFormatTests(unittest.TestCase):
    def test_truncates_large_diffs_with_note(self):
        big = "a" * 500
        short = pr_review.truncate_diff(big, limit=100)
        self.assertTrue(short.startswith("a" * 100))
        self.assertIn("400 characters omitted", short)
        self.assertEqual(pr_review.truncate_diff("small", limit=100), "small")

    def test_build_user_prompt_includes_title_rules_and_diff(self):
        prompt = pr_review.build_user_prompt("Fix thing", "Body text", "a.py | 2 +-", "+x = 1", "Rule 1")
        self.assertIn("Title: Fix thing", prompt)
        self.assertIn("Body text", prompt)
        self.assertIn("Rule 1", prompt)
        self.assertIn("+x = 1", prompt)

    def test_format_comment_includes_marker_and_strips_em_dashes(self):
        comment = pr_review.format_comment("Looks good \u2014 ship it.", "Gemini (test)", "1234567890abcdef")
        self.assertTrue(comment.startswith(pr_review.COMMENT_MARKER))
        self.assertIn("1234567", comment)
        self.assertNotIn("\u2014", comment)


class GeminiModelDiscoveryTests(unittest.TestCase):
    def test_picks_newest_standard_flash_model(self):
        payload = {
            "models": [
                {"name": "models/gemini-2.5-flash", "supportedGenerationMethods": ["generateContent"]},
                {"name": "models/gemini-3.5-flash-lite", "supportedGenerationMethods": ["generateContent"]},
                {"name": "models/gemini-3.8-flash-preview", "supportedGenerationMethods": ["generateContent"]},
                {"name": "models/gemini-3.8-flash", "supportedGenerationMethods": ["generateContent"]},
                {"name": "models/gemini-3.8-flash-image", "supportedGenerationMethods": ["generateContent"]},
                {"name": "models/gemini-4.0-pro", "supportedGenerationMethods": ["generateContent"]},
            ]
        }
        self.assertEqual(pr_review.pick_gemini_flash_model(payload), "gemini-3.8-flash")

    def test_gemini_falls_back_on_404(self):
        calls = []

        def fake_http(url, headers, payload=None, method=None, timeout=90):
            calls.append((url, headers))
            if "old-flash:generateContent" in url:
                return 404, {"error": {"message": "not found"}}
            if url.endswith("/v1beta/models"):
                return 200, {"models": [{"name": "models/gemini-3.8-flash", "supportedGenerationMethods": ["generateContent"]}]}
            return 200, {"candidates": [{"content": {"parts": [{"text": "**Looks good to merge.**"}]}}]}

        with mock.patch.object(pr_review, "_http_json", fake_http):
            label, text = pr_review.call_gemini("key123", "old-flash", "review me")
        self.assertEqual(label, "Gemini (gemini-3.8-flash)")
        self.assertIn("Looks good to merge", text)
        self.assertEqual(calls[0][1].get("x-goog-api-key"), "key123")
        self.assertNotIn("key123", calls[0][0])

    def test_gemini_retries_503_and_falls_back_to_alternate_flash_model(self):
        attempts = []

        def fake_http(url, headers, payload=None, method=None, timeout=90):
            attempts.append(url)
            if "gemini-3.8-flash:generateContent" in url:
                return 503, {"error": {"status": "UNAVAILABLE"}}
            if url.endswith("/v1beta/models"):
                return 200, {"models": [
                    {"name": "models/gemini-3.8-flash", "supportedGenerationMethods": ["generateContent"]},
                    {"name": "models/gemini-3.5-flash-lite", "supportedGenerationMethods": ["generateContent"]},
                ]}
            return 200, {"candidates": [{"content": {"parts": [{"text": "**Looks good to merge.**"}]}}]}

        with mock.patch.object(pr_review, "_http_json", fake_http), \
                mock.patch.object(pr_review, "RETRY_DELAYS", (0,)):
            label, text = pr_review.call_gemini("key123", "gemini-3.8-flash", "review me")
        self.assertEqual(label, "Gemini (gemini-3.5-flash-lite)")
        self.assertIn("Looks good to merge", text)
        self.assertGreaterEqual(len(attempts), 4)

    def test_gemini_retries_without_thinking_on_max_tokens(self):
        budgets = []

        def fake_http(url, headers, payload=None, method=None, timeout=90):
            cfg = (payload or {}).get("generationConfig") or {}
            budget = (cfg.get("thinkingConfig") or {}).get("thinkingBudget")
            budgets.append(budget)
            if budget != 0:
                return 200, {"candidates": [{"finishReason": "MAX_TOKENS", "content": {"parts": [{"text": "Wait!"}]}}]}
            return 200, {"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "**Looks good to merge.**"}]}}]}

        with mock.patch.object(pr_review, "_http_json", fake_http):
            label, text = pr_review.call_gemini("key123", "gemini-3.8-flash", "big diff")
        self.assertEqual(budgets, [1024, 0])
        self.assertEqual(text, "**Looks good to merge.**")

    def test_extract_gemini_text_skips_thought_parts(self):
        data = {
            "candidates": [{
                "content": {
                    "parts": [
                        {"text": "internal thinking...", "thought": True},
                        {"text": "**Looks good to merge.**"},
                    ]
                }
            }]
        }
        self.assertEqual(pr_review._extract_gemini_text(data), "**Looks good to merge.**")

    def test_fetch_pr_from_github_returns_metadata_stat_and_diff(self):
        def fake_json(url, headers, payload=None, method=None, timeout=90):
            if url.endswith("/pulls/17"):
                return 200, {"title": "Add HTTPS", "body": "Details", "head": {"sha": "abc12345"}}
            if "/files?" in url:
                return 200, [{"filename": "dashboard.py", "additions": 10, "deletions": 2}]
            raise AssertionError(url)

        def fake_text(url, headers, timeout=90):
            self.assertEqual(headers["Accept"], "application/vnd.github.v3.diff")
            return 200, "diff --git a/dashboard.py b/dashboard.py\n+ok\n"

        with mock.patch.object(pr_review, "_http_json", fake_json), \
                mock.patch.object(pr_review, "_http_text", fake_text):
            title, body, sha, stat, diff = pr_review.fetch_pr_from_github("owner/repo", 17, "tok")
        self.assertEqual((title, body, sha), ("Add HTTPS", "Details", "abc12345"))
        self.assertIn("dashboard.py (+10/-2)", stat)
        self.assertIn("+ok", diff)


class AnthropicAndCommentTests(unittest.TestCase):
    def test_call_anthropic_parses_text_blocks(self):
        def fake_http(url, headers, payload=None, method=None, timeout=90):
            self.assertEqual(headers["x-api-key"], "anth-key")
            return 200, {"content": [{"type": "text", "text": "**Looks good to merge.**"}]}

        with mock.patch.object(pr_review, "_http_json", fake_http):
            label, text = pr_review.call_anthropic("anth-key", "claude-sonnet-4-6", "diff")
        self.assertEqual(label, "Claude (claude-sonnet-4-6)")
        self.assertIn("Looks good to merge", text)

    def test_upsert_creates_then_updates_single_sticky_comment(self):
        existing = []

        def fake_http(url, headers, payload=None, method=None, timeout=90):
            if method is None and "comments?per_page=100" in url:
                return 200, list(existing)
            if method == "POST":
                existing.append({"id": 77, "body": payload["body"]})
                return 201, existing[-1]
            if method == "PATCH":
                self.assertTrue(url.endswith("/issues/comments/77"))
                existing[0]["body"] = payload["body"]
                return 200, existing[0]
            raise AssertionError((method, url))

        body1 = pr_review.format_comment("First review", "Gemini", "aaaaaaa")
        body2 = pr_review.format_comment("Second review", "Gemini", "bbbbbbb")
        with mock.patch.object(pr_review, "_http_json", fake_http):
            self.assertEqual(pr_review.upsert_pr_comment("owner/repo", 9, "tok", body1), "created")
            self.assertEqual(pr_review.upsert_pr_comment("owner/repo", 9, "tok", body2), "updated")
        self.assertEqual(len(existing), 1)
        self.assertIn("Second review", existing[0]["body"])

    def test_main_skips_cleanly_without_api_key(self):
        clean_env = {k: v for k, v in os.environ.items()
                     if k not in ("GEMINI_API_KEY", "ANTHROPIC_API_KEY", "GITHUB_STEP_SUMMARY")}
        with mock.patch.dict(os.environ, clean_env, clear=True), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            code = pr_review.main(["--dry-run"])
        self.assertEqual(code, 0)
        self.assertIn("GEMINI_API_KEY", out.getvalue())


if __name__ == "__main__":
    unittest.main()
