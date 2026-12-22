#!/usr/bin/env python3
"""Say so on the pull request when Claude could not review it, so nobody waits for a review.

    python3 .github/scripts/review_notice.py --repo owner/name --pr 12 --since 2026-12-22T15:00:00Z

The last step of the Claude PR Review workflow. It looks for the review itself, not at how the
run ended, so it covers every way of ending up without one: the membership's limit is used up, the
token is missing or has run out, the run failed, or it finished and posted nothing.

Standard library and the `gh` command only.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import List, Optional

REVIEW_TITLE = "Automatic Code Review: Claude"      # what the workflow's prompt tells Claude to start with
NOTICE_TITLE = "### Automatic code review did not run"


def _gh(args: List[str], stdin: Optional[str] = None) -> str:
    return subprocess.run(["gh", *args], input=stdin, capture_output=True, text=True, check=True).stdout


def was_reviewed(repo: str, pr: int, since: str) -> bool:
    """Is there a review comment on the pull request from this run?"""
    comments = json.loads(_gh(["api", f"repos/{repo}/issues/{pr}/comments?since={since}&per_page=100"]))
    return any(REVIEW_TITLE in (c.get("body") or "") and c.get("created_at", "") >= since for c in comments)


def reason(token_set: bool, log: str) -> str:
    """Why there is no review, in Claude Code's own words when its log has them."""
    if not token_set:
        return "The `CLAUDE_CODE_OAUTH_TOKEN` secret is not set (`claude setup-token` makes one)."
    try:
        entries = json.loads(Path(log).read_text(encoding="utf-8"))
        last = [e for e in entries if e.get("type") == "result"][-1]
        if last.get("is_error"):
            said = " ".join(str(last.get("result") or last.get("subtype") or "").split())[:300]
            if said:
                return f"Claude Code said: `{said.replace('`', chr(39))}`"
    except (OSError, ValueError, AttributeError, IndexError, TypeError):
        pass
    return "The run's log may say why; a used-up membership limit is the usual cause."


def notice(pr: int, why: str, run_url: str) -> str:
    return (
        f"{NOTICE_TITLE}\n\n"
        f"Claude did not review this push. {why}\n\n"
        "**Do not wait for a review.** Nothing will try again by itself. The next push with new code "
        "asks for one, or ask by hand once Claude is available:\n\n"
        f"```sh\ngh workflow run \"Claude PR Review\" -f pr_number={pr}\n```\n\n"
        f"[Run log]({run_url})\n"
    )


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Comment on a pull request that Claude could not review.")
    parser.add_argument("--repo", required=True, help="owner/name")
    parser.add_argument("--pr", required=True, type=int, help="pull request number")
    parser.add_argument("--since", required=True, help="when this run started, e.g. 2026-12-22T15:00:00Z")
    parser.add_argument("--token-set", default="true", help="false when there is no Claude token")
    parser.add_argument("--log", default="", help="Claude Code's execution file, if it wrote one")
    parser.add_argument("--run-url", default="", help="link to this run")
    args = parser.parse_args(argv)
    if was_reviewed(args.repo, args.pr, args.since):
        print("Claude posted its review.")
        return 0
    body = notice(args.pr, reason(args.token_set == "true", args.log), args.run_url)
    _gh(["pr", "comment", str(args.pr), "--repo", args.repo, "--body-file", "-"], stdin=body)
    print("Claude posted no review, so the pull request now says that.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
