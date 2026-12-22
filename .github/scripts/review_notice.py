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
import time
from pathlib import Path
from typing import List, Optional

REVIEW_TITLE = "Automatic Code Review: Claude"      # what the workflow's prompt tells Claude to start with
NOTICE_TITLE = "### Automatic code review did not run"
REVIEW_AUTHOR = "github-actions[bot]"               # anyone can write the title, only the workflow posts as this


LIST_TRIES = 3          # how many times to ask GitHub for the comments before saying we could not tell
LIST_WAIT = 5.0         # seconds between tries


def _gh(args: List[str], stdin: Optional[str] = None) -> str:
    return subprocess.run(["gh", *args], input=stdin, capture_output=True, text=True, check=True).stdout


def list_comments(repo: str, pr: int, since: str, tries: int = LIST_TRIES, wait: float = LIST_WAIT) -> Optional[list]:
    """The pull request's comments, or None when GitHub would not say after `tries` attempts."""
    for attempt in range(1, tries + 1):
        try:
            comments = json.loads(_gh(["api", f"repos/{repo}/issues/{pr}/comments?since={since}&per_page=100"]))
            if isinstance(comments, list):
                return comments
        except subprocess.CalledProcessError as error:
            # gh's own message (a 502, a rate limit, a permissions problem) is in its stderr, not in the error.
            said = " ".join(str(error.stderr or "").split())[:300] or f"exit status {error.returncode}"
            print(f"Listing the comments failed (try {attempt} of {tries}): {said}", file=sys.stderr)
        except (OSError, ValueError) as error:
            print(f"Listing the comments failed (try {attempt} of {tries}): {error}", file=sys.stderr)
        if attempt < tries:
            time.sleep(wait)
    return None


def was_reviewed(repo: str, pr: int, since: str, tries: int = LIST_TRIES, wait: float = LIST_WAIT) -> Optional[bool]:
    """Is there a review comment by the workflow itself from this run? None when the comments could not be listed."""
    comments = list_comments(repo, pr, since, tries, wait)
    if comments is None:
        return None
    return any(
        isinstance(c, dict) and (c.get("user") or {}).get("login") == REVIEW_AUTHOR
        and REVIEW_TITLE in (c.get("body") or "") and c.get("created_at", "") >= since
        for c in comments
    )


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
        "**Do not wait for a review.** Nothing will try again by itself. The next push "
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
    reviewed = was_reviewed(args.repo, args.pr, args.since)
    if reviewed is None:
        # Not a verdict either way: say so in the log, and never post "did not run" when we could not tell.
        print("::warning::Could not list the pull request's comments after several tries, so no notice was posted. "
              "Check the run log and the pull request by hand.")
        return 0
    if reviewed:
        print("Claude posted its review.")
        return 0
    body = notice(args.pr, reason(args.token_set == "true", args.log), args.run_url)
    _gh(["pr", "comment", str(args.pr), "--repo", args.repo, "--body-file", "-"], stdin=body)
    print("Claude posted no review, so the pull request now says that.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
