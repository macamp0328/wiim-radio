#!/usr/bin/env python3
"""Automatic, low-noise AI pull request reviewer for wiim-radio.

Runs in GitHub Actions on every PR (or locally with --dry-run). Supports:
  - GEMINI_API_KEY    (free tier via Google AI Studio; checked first)
  - ANTHROPIC_API_KEY (cheap pay-per-use fallback via Anthropic Messages API)

If neither key is set, exits cleanly with a short setup hint so CI stays green.
Standard library only, targeting the Python version pinned in .python-version.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Dict, List, Optional, Tuple

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parent.parent
COMMENT_MARKER = "<!-- onair-pr-review -->"
DEFAULT_GEMINI_MODEL = "gemini-3.8-flash"
DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-6"
MAX_DIFF_CHARS = 60000
MAX_RULES_CHARS = 24000
HTTP_TIMEOUT = 90
ANTHROPIC_TIMEOUT = 300    # it thinks before it answers, and the answer comes all at once
TRANSIENT_STATUSES = (429, 500, 502, 503, 504)
RETRY_DELAYS = (5, 15)

SYSTEM_PROMPT = """You are reviewing a pull request for wiim-radio, a personal home music and radio project.
Keep the review short, practical, and friendly (not enterprise bureaucracy).

Focus ONLY on things that genuinely matter:
1. Real bugs, edge cases, race conditions, resource leaks, or security/secret exposure.
2. Python compatibility (pinned in .python-version) and the stdlib-only rule for `onair/`, `house/`, `tools/`, and root scripts (`onair/` must never import `house/`). Future hosted web apps in their own directory may use their own stack.
3. Live WiiM streamer safety (streamers are often switched off; never interrupt playback unexpectedly; back up presets before writing).
4. Sound quality first (no audio re-encoding; honest measured bitrates).
5. Project rules in AGENTS.md (docs kept current and a changelog.d/ fragment added instead of editing CHANGELOG.md or hardcoding a version number when behavior changes; no em dashes in docs or UI; mobile-first 390px UI).

Do NOT nitpick formatting, naming taste, or suggest speculative abstractions.
Do NOT claim that newer GitHub Action versions (such as @v7) or LLM model IDs do not exist based on older training data.
Never use em dashes in your response.

Format your review concisely in Markdown:
- Start with a 1-line verdict: either **Looks good to merge.** or **A few things to check before merging.**
- If there are real issues, add a **Must fix** bullet list with `file:line` references.
- Add a short **Worth considering** bullet list only if there is a clear, practical improvement (omit this section if empty).
- Keep the entire review under 350 words unless there are multiple serious bugs."""


def _http_json(
    url: str,
    headers: Dict[str, str],
    payload: Optional[dict] = None,
    method: Optional[str] = None,
    timeout: int = HTTP_TIMEOUT,
) -> Tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req_method = method or ("POST" if payload is not None else "GET")
    req_headers = dict(headers)
    if data is not None:
        req_headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=req_method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", "replace")
            return resp.status, json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        try:
            parsed = json.loads(body) if body.strip() else {"error": body}
        except ValueError:
            parsed = {"error": body[:500]}
        return e.code, parsed
    except (TimeoutError, urllib.error.URLError, OSError) as e:
        return 504, {"error": f"network/timeout error: {e}"}


def git_diff(base: str, head: str, root: Path = REPO_ROOT) -> Tuple[str, str]:
    """Return (diff_stat, unified_diff) between base and head."""
    stat = subprocess.run(
        ["git", "-C", str(root), "diff", "--stat", f"{base}...{head}"],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    diff = subprocess.run(
        ["git", "-C", str(root), "diff", "--unified=3", f"{base}...{head}"],
        capture_output=True, text=True, check=True,
    ).stdout
    return stat, diff


def truncate_diff(diff: str, limit: int = MAX_DIFF_CHARS) -> str:
    if len(diff) <= limit:
        return diff
    omitted = len(diff) - limit
    return diff[:limit] + f"\n\n... [diff truncated: {omitted} characters omitted] ...\n"


def read_rules(root: Path = REPO_ROOT, limit: int = MAX_RULES_CHARS) -> str:
    for name in ("AGENTS.md", "CLAUDE.md"):
        guide = root / name
        if guide.is_file():
            text = guide.read_text(encoding="utf-8")
            if len(text) > limit:
                return text[:limit] + f"\n... [{name} truncated] ...\n"
            return text
    return ""


def build_user_prompt(title: str, body: str, stat: str, diff: str, rules: str) -> str:
    parts = [f"## Pull Request\nTitle: {title or '(untitled)'}"]
    if body and body.strip():
        parts.append(f"Description:\n{body.strip()[:3000]}")
    if stat:
        parts.append(f"## Changed Files\n```\n{stat}\n```")
    if rules:
        parts.append(f"## Project Rules (AGENTS.md)\n{rules}")
    parts.append(f"## Diff\n```diff\n{truncate_diff(diff)}\n```")
    return "\n\n".join(parts)


def ranked_gemini_flash_models(models_payload: dict) -> List[str]:
    """Return available Gemini Flash models supporting generateContent, newest first."""
    candidates: List[Tuple[Tuple[int, ...], int, int, str]] = []
    for item in models_payload.get("models") or []:
        name = str(item.get("name") or "")
        if name.startswith("models/"):
            name = name[len("models/"):]
        methods = item.get("supportedGenerationMethods") or []
        if "generateContent" not in methods:
            continue
        low = name.lower()
        if "gemini" not in low or "flash" not in low:
            continue
        if any(skip in low for skip in ("image", "tts", "audio", "live", "embedding", "thinking")):
            continue
        nums = tuple(int(n) for n in re.findall(r"\d+", low)) or (0,)
        not_lite = 0 if "lite" in low else 1
        not_preview = 0 if ("preview" in low or "exp" in low) else 1
        candidates.append((nums, not_lite, not_preview, name))
    candidates.sort(reverse=True)
    return [item[3] for item in candidates]


def pick_gemini_flash_model(models_payload: dict) -> Optional[str]:
    """Pick the newest available Gemini Flash model supporting generateContent."""
    ranked = ranked_gemini_flash_models(models_payload)
    return ranked[0] if ranked else None


def _post_with_retries(
    url: str, headers: Dict[str, str], payload: dict, timeout: int = HTTP_TIMEOUT,
    retry_on: Tuple[int, ...] = TRANSIENT_STATUSES,
) -> Tuple[int, dict]:
    status, data = _http_json(url, headers, payload, timeout=timeout)
    for delay in RETRY_DELAYS:
        if status not in retry_on:
            break
        time.sleep(delay)
        status, data = _http_json(url, headers, payload, timeout=timeout)
    return status, data


def _extract_gemini_text(data: dict) -> str:
    for cand in data.get("candidates") or []:
        parts = (cand.get("content") or {}).get("parts") or []
        texts = [str(p.get("text") or "") for p in parts if p.get("text") and not p.get("thought")]
        if texts:
            return "\n".join(texts).strip()
    return ""


def _gemini_finish_reason(data: dict) -> str:
    for cand in data.get("candidates") or []:
        if cand.get("finishReason"):
            return str(cand["finishReason"])
    return ""


def _build_gemini_payload(user_prompt: str, thinking_budget: Optional[int] = 1024) -> dict:
    gen_cfg: Dict[str, object] = {"temperature": 0.2, "maxOutputTokens": 8192}
    if thinking_budget is not None:
        gen_cfg["thinkingConfig"] = {"thinkingBudget": thinking_budget}
    return {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": gen_cfg,
    }


def _call_gemini_model(url: str, headers: Dict[str, str], user_prompt: str) -> Tuple[int, dict]:
    payload = _build_gemini_payload(user_prompt, thinking_budget=1024)
    status, data = _post_with_retries(url, headers, payload)
    if status == 400 and "thinking" in json.dumps(data).lower():
        status, data = _post_with_retries(url, headers, _build_gemini_payload(user_prompt, thinking_budget=None))
    if status == 200 and _gemini_finish_reason(data) == "MAX_TOKENS":
        retry_status, retry_data = _post_with_retries(url, headers, _build_gemini_payload(user_prompt, thinking_budget=0))
        if retry_status == 200 and _extract_gemini_text(retry_data):
            return retry_status, retry_data
    return status, data


def call_gemini(api_key: str, model: str, user_prompt: str) -> Tuple[str, str]:
    """Call Gemini generateContent, retrying transient errors and falling back to another Flash model."""
    headers = {"x-goog-api-key": api_key}
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    status, data = _call_gemini_model(url, headers, user_prompt)
    if status == 404 or status in TRANSIENT_STATUSES:
        m_status, m_data = _http_json("https://generativelanguage.googleapis.com/v1beta/models", headers)
        fallbacks = [m for m in (ranked_gemini_flash_models(m_data) if m_status == 200 else []) if m != model]
        for alt in fallbacks[:2]:
            alt_url = f"https://generativelanguage.googleapis.com/v1beta/models/{alt}:generateContent"
            status, data = _call_gemini_model(alt_url, headers, user_prompt)
            if status == 200:
                model = alt
                break
    if status != 200:
        raise RuntimeError(f"Gemini API error ({status}): {json.dumps(data)[:400]}")
    text = _extract_gemini_text(data)
    if not text:
        raise RuntimeError("Gemini API returned an empty review.")
    return f"Gemini ({model})", text


def call_anthropic(api_key: str, model: str, user_prompt: str) -> Tuple[str, str]:
    headers = {
        "x-api-key": api_key,
        "anthropic-version": "2023-06-01",
    }
    # Sonnet 5.6 always thinks, and its thinking counts towards max_tokens. It refuses `temperature`.
    payload = {
        "model": model,
        "max_tokens": 16000,
        "output_config": {"effort": "medium"},
        "system": SYSTEM_PROMPT,
        "messages": [{"role": "user", "content": user_prompt}],
    }
    # 504 is also what _http_json calls a timeout: asking again could wait, and pay, three times over.
    status, data = _post_with_retries(
        "https://api.anthropic.com/v1/messages", headers, payload, timeout=ANTHROPIC_TIMEOUT,
        retry_on=tuple(s for s in TRANSIENT_STATUSES if s != 504))
    if status != 200:
        raise RuntimeError(f"Anthropic API error ({status}): {json.dumps(data)[:400]}")
    if data.get("stop_reason") in ("refusal", "max_tokens"):
        raise RuntimeError(f"Anthropic API stopped before finishing the review ({data['stop_reason']}).")
    texts = [str(b.get("text") or "") for b in (data.get("content") or []) if b.get("type") == "text"]
    text = "\n".join(texts).strip()
    if not text:
        raise RuntimeError("Anthropic API returned an empty review.")
    return f"Claude ({model})", text


def select_provider(env: Dict[str, str]) -> Optional[Tuple[str, str, str]]:
    """Return (provider_name, api_key, model) or None when no API key is configured."""
    gemini_key = (env.get("GEMINI_API_KEY") or "").strip()
    if gemini_key:
        model = (env.get("GEMINI_REVIEW_MODEL") or "").strip() or DEFAULT_GEMINI_MODEL
        return ("gemini", gemini_key, model)
    anthropic_key = (env.get("ANTHROPIC_API_KEY") or "").strip()
    if anthropic_key:
        model = (env.get("ANTHROPIC_REVIEW_MODEL") or "").strip() or DEFAULT_ANTHROPIC_MODEL
        return ("anthropic", anthropic_key, model)
    return None


def format_comment(review_text: str, provider_label: str, head_sha: str) -> str:
    short_sha = head_sha[:7] if head_sha else "unknown"
    clean = review_text.replace("\u2014", ", ").strip()
    return (
        f"{COMMENT_MARKER}\n"
        f"### Automatic Code Review: {provider_label}\n\n"
        f"{clean}\n\n"
        f"---\n"
        f"*Reviewed commit `{short_sha}` against `AGENTS.md` rules.*"
    )


def _github_headers(token: str, accept: str = "application/vnd.github+json") -> Dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Accept": accept,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "wiim-radio-pr-review",
    }


def _http_text(url: str, headers: Dict[str, str], timeout: int = HTTP_TIMEOUT) -> Tuple[int, str]:
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")


def fetch_pr_from_github(repo: str, pr_number: int, token: str) -> Tuple[str, str, str, str, str]:
    """Fetch (title, body, head_sha, stat, diff) for a PR via GitHub REST API."""
    pr_url = f"https://api.github.com/repos/{repo}/pulls/{pr_number}"
    status, data = _http_json(pr_url, _github_headers(token))
    if status != 200:
        raise RuntimeError(f"Failed to fetch PR #{pr_number} ({status}): {json.dumps(data)[:300]}")
    title = str(data.get("title") or "")
    body = str(data.get("body") or "")
    head_sha = str((data.get("head") or {}).get("sha") or "")

    d_status, diff = _http_text(pr_url, _github_headers(token, accept="application/vnd.github.v3.diff"))
    if d_status != 200:
        raise RuntimeError(f"Failed to fetch diff for PR #{pr_number} ({d_status}): {diff[:300]}")

    files_url = f"{pr_url}/files?per_page=100"
    f_status, files_data = _http_json(files_url, _github_headers(token))
    stat_lines: List[str] = []
    if f_status == 200 and isinstance(files_data, list):
        for item in files_data:
            stat_lines.append(f"{item.get('filename', '?')} (+{item.get('additions', 0)}/-{item.get('deletions', 0)})")
    return title, body, head_sha, "\n".join(stat_lines), diff


def post_pr_comment(repo: str, pr_number: int, token: str, body: str) -> str:
    """Post a fresh review comment on the PR so every push leaves a clear history trail."""
    headers = _github_headers(token)
    post_url = f"https://api.github.com/repos/{repo}/issues/{pr_number}/comments"
    c_status, c_data = _http_json(post_url, headers, {"body": body}, method="POST")
    if c_status not in (200, 201):
        raise RuntimeError(f"Failed to post PR comment ({c_status}): {json.dumps(c_data)[:300]}")
    return "created"


def _write_summary(text: str) -> None:
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        try:
            with open(summary_path, "a", encoding="utf-8") as f:
                f.write(text.rstrip() + "\n")
        except OSError:
            pass


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Automatic PR code reviewer for wiim-radio.")
    parser.add_argument("--base", default=os.environ.get("BASE_SHA", ""), help="base ref or SHA")
    parser.add_argument("--head", default=os.environ.get("HEAD_SHA", ""), help="head ref or SHA")
    parser.add_argument("--pr", default=os.environ.get("PR_NUMBER", ""), help="pull request number")
    parser.add_argument("--dry-run", action="store_true", help="print the review to stdout instead of posting to GitHub")
    args = parser.parse_args(argv)

    chosen = select_provider(dict(os.environ))
    if not chosen:
        msg = (
            "Skipped automatic PR review: set repository secret `GEMINI_API_KEY` "
            "(free via Google AI Studio) or `ANTHROPIC_API_KEY` to enable it."
        )
        print(msg)
        _write_summary(msg)
        return 0

    repo = os.environ.get("GITHUB_REPOSITORY", "")
    token = os.environ.get("GITHUB_TOKEN", "")
    pr_raw = str(args.pr or "").strip()

    if args.base and args.head:
        title = os.environ.get("PR_TITLE", "")
        body = os.environ.get("PR_BODY", "")
        stat, diff = git_diff(args.base, args.head, REPO_ROOT)
        head_sha = subprocess.run(
            ["git", "-C", str(REPO_ROOT), "rev-parse", args.head],
            capture_output=True, text=True,
        ).stdout.strip() or args.head
    elif repo and pr_raw.isdigit() and token:
        title, body, head_sha, stat, diff = fetch_pr_from_github(repo, int(pr_raw), token)
    else:
        base_ref = args.base or "origin/main"
        head_ref = args.head or "HEAD"
        title = os.environ.get("PR_TITLE", "")
        body = os.environ.get("PR_BODY", "")
        stat, diff = git_diff(base_ref, head_ref, REPO_ROOT)
        head_sha = subprocess.run(
            ["git", "-C", str(REPO_ROOT), "rev-parse", head_ref],
            capture_output=True, text=True,
        ).stdout.strip() or head_ref

    if not diff.strip():
        print("Empty diff; nothing to review.")
        return 0

    prompt = build_user_prompt(
        title=title,
        body=body,
        stat=stat,
        diff=diff,
        rules=read_rules(REPO_ROOT),
    )

    provider, api_key, model = chosen
    if provider == "gemini":
        try:
            label, review = call_gemini(api_key, model, prompt)
        except RuntimeError:
            anth_key = (os.environ.get("ANTHROPIC_API_KEY") or "").strip()
            if not anth_key:
                raise
            anth_model = (os.environ.get("ANTHROPIC_REVIEW_MODEL") or "").strip() or DEFAULT_ANTHROPIC_MODEL
            label, review = call_anthropic(anth_key, anth_model, prompt)
    else:
        label, review = call_anthropic(api_key, model, prompt)

    comment = format_comment(review, label, head_sha)

    if args.dry_run:
        print(comment)
        return 0

    if not (repo and pr_raw.isdigit() and token):
        print("Missing GITHUB_REPOSITORY, PR_NUMBER, or GITHUB_TOKEN; printing review instead:\n")
        print(comment)
        return 0

    action = post_pr_comment(repo, int(pr_raw), token, comment)
    print(f"PR review comment {action} on {repo}#{pr_raw} using {label}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
