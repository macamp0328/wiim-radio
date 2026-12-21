#!/usr/bin/env python3
"""Does this push to a pull request bring new code for the reviewers to read?

    python3 .github/scripts/review_needed.py --base origin/main --head <sha> [--before <sha>]

The Claude and Gemini reviewers cost money and quota on every run, and on 21 Dec 2026 eight of
thirteen pushes had nothing new for them: five only merged main in and three changed only docs.
Miles's choice that day: review only pushes with code changes.

So this compares the pull request's own change to everything that is not a doc, before the push
and after it. "Its own change" is what the branch adds on top of the point where it last left
main, so merging main in, or rebasing onto it, changes nothing. Docs are `.md` files and the
`changelog.d/` folder. The two are compared with `git patch-id`, which does not mind line numbers
moving. When it cannot tell (a commit is missing, git fails) the answer is yes: a review too many
costs a little, a change nobody reviewed could cost more.

Prints the answer and why, and writes `review=true|false` to $GITHUB_OUTPUT when that is set.
Standard library only.
"""
import argparse
import os
import subprocess
import sys
from pathlib import Path
from typing import List, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parents[2]
NOT_DOCS = [".", ":(exclude)*.md", ":(exclude)changelog.d"]    # `*.md` matches in every folder


def _git(args: List[str], root: Path, stdin: Optional[str] = None) -> Tuple[int, str]:
    done = subprocess.run(["git", "-C", str(root), *args], input=stdin, capture_output=True, text=True)
    return done.returncode, done.stdout


def code_change(base: str, head: str, root: Path = REPO_ROOT) -> Optional[str]:
    """A fingerprint of what `head` changes outside the docs since it left `base`. "" when it
    changes nothing there, None when it cannot be worked out."""
    code, fork = _git(["merge-base", base, head], root)
    if code != 0 or not fork.strip():
        return None
    code, diff = _git(["diff", "--no-color", "--no-ext-diff", fork.strip(), head, "--", *NOT_DOCS], root)
    if code != 0:
        return None
    if not diff.strip():
        return ""
    code, patch = _git(["patch-id", "--stable"], root, stdin=diff)
    if code != 0 or not patch.strip():
        return None
    return patch.split()[0]


def _has(commit: str, root: Path) -> bool:
    return _git(["cat-file", "-e", f"{commit}^{{commit}}"], root)[0] == 0


def decide(base: str, head: str, before: str = "", root: Path = REPO_ROOT) -> Tuple[bool, str]:
    """(review?, why). `before` is where the branch was before this push; empty for a pull
    request that has just been opened."""
    now = code_change(base, head, root)
    if now is None:
        return True, "could not work out what this pull request changes, so it is reviewed"
    if now == "":
        return False, "this pull request changes only docs"
    if not before.strip("0"):
        return True, "a first look at this pull request"
    if not _has(before, root):
        _git(["fetch", "--quiet", "origin", before], root)       # a force push leaves the old commit out of reach
    if not _has(before, root):
        return True, "what was there before the push cannot be seen (a force push), so it is reviewed"
    was = code_change(base, before, root)
    if was is not None and was == now:
        return False, "this push brought no new code: it merged main in, rebased, or changed only docs"
    return True, "this push changed code"


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Does this push bring new code for the reviewers?")
    parser.add_argument("--base", required=True, help="the branch the pull request is against, e.g. origin/main")
    parser.add_argument("--head", required=True, help="the pull request's newest commit")
    parser.add_argument("--before", default="", help="its newest commit before this push, if any")
    args = parser.parse_args(argv)
    review, why = decide(args.base, args.head, args.before, REPO_ROOT)
    print(f"review={'true' if review else 'false'}: {why}")
    for name, line in (("GITHUB_OUTPUT", f"review={'true' if review else 'false'}\n"),
                       ("GITHUB_STEP_SUMMARY", f"AI review {'will run' if review else 'skipped'}: {why}.\n")):
        if os.environ.get(name):
            with open(os.environ[name], "a", encoding="utf-8") as out:
                out.write(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
