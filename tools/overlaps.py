#!/usr/bin/env python3
"""Which files are being changed in more than one place right now? Look before work starts, not when it conflicts.

    python3 -m tools.overlaps                          every file that two or more open branches change
    python3 -m tools.overlaps house/dashboard.py web/  who is changing these files or folders

It reads the open pull requests on GitHub and every worktree on this Mac, with what is not committed there yet.
It changes nothing. The same file in two places is not always a conflict, but it is where one comes from.

Standard library only.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Set

from tools.dev import HERE, parse_worktrees
from tools.release import REPO

# One new file for each pull request: never shared.
APART = ("changelog.d/",)


def _run(*args: str, cwd: Path = HERE) -> Optional[str]:
    """What a command says, or None when it failed."""
    try:
        done = subprocess.run(args, cwd=cwd, capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return done.stdout if done.returncode == 0 else None


def _warn(what: str) -> None:
    """Somebody may be missing from the answer: say so, or "nobody" would be believed."""
    print(what, file=sys.stderr)


def from_github() -> Optional[Dict[str, Set[str]]]:
    """Branch -> files, for the open pull requests. A fork's are left out: nothing here is built on them."""
    said = _run("gh", "pr", "list", "--repo", REPO, "--state", "open", "--limit", "100",
                "--json", "number,headRefName,isCrossRepository,changedFiles,files")
    if said is None:
        return None
    found: Dict[str, Set[str]] = {}
    for pr in json.loads(said):
        if pr["isCrossRepository"]:
            continue
        files = {f["path"] for f in pr["files"]}
        if len(files) < pr["changedFiles"]:          # that list stops at 100 files
            whole = _run("gh", "api", "--paginate", f"repos/{REPO}/pulls/{pr['number']}/files?per_page=100", "--jq", ".[].filename")
            if whole is None:
                _warn(f"#{pr['number']}: only {len(files)} of its {pr['changedFiles']} files could be read")
            files |= set((whole or "").splitlines())
        found[f"#{pr['number']} {pr['headRefName']}"] = files
    return found


def not_committed(status: str) -> Set[str]:
    """The paths in `git status --porcelain -z`. A renamed file is there under both its names."""
    found: Set[str] = set()
    parts = iter(status.split("\0"))
    for part in parts:
        if not part:
            continue
        found.add(part[3:])
        if "R" in part[:2] or "C" in part[:2]:
            found.add(next(parts, ""))
    return found - {""}


def from_worktrees(root: Path = HERE, main: str = "origin/main") -> Dict[str, Set[str]]:
    """Branch -> files that differ from main or are not committed, for every worktree but the first."""
    found: Dict[str, Set[str]] = {}
    for entry in parse_worktrees(_run("git", "worktree", "list", "--porcelain", cwd=root) or "")[1:]:
        folder = Path(entry["worktree"])
        if not folder.is_dir():
            continue
        ahead = _run("git", "diff", "--name-only", "-z", "--no-renames", f"{main}...HEAD", cwd=folder)
        status = _run("git", "status", "--porcelain", "-z", "-uall", cwd=folder)
        if ahead is None or status is None:
            _warn(f"{folder}: git could not say all that changed there")
        files = {name for name in (ahead or "").split("\0") if name} | not_committed(status or "")
        if files:
            found.setdefault(entry.get("branch", str(folder)).removeprefix("refs/heads/"), set()).update(files)
    return found


def together(pulls: Dict[str, Set[str]], trees: Dict[str, Set[str]]) -> Dict[str, Set[str]]:
    """One entry for each branch: a pull request and the worktree it is built in are the same work."""
    work = {name: set(files) for name, files in pulls.items()}
    names = {name.split(" ", 1)[1]: name for name in pulls}
    for branch, files in trees.items():
        work.setdefault(names.get(branch, branch), set()).update(files)
    return work


def by_file(work: Dict[str, Set[str]], wanted: Sequence[str] = ()) -> Dict[str, List[str]]:
    """File -> the branches that change it. All that touch `wanted`, or without it only files with two or more."""
    found: Dict[str, List[str]] = {}
    for name in sorted(work):
        for path in work[name]:
            if not path.startswith(APART):
                found.setdefault(path, []).append(name)
    if wanted:
        folders = [one.removeprefix("./").rstrip("/") for one in wanted]
        return {p: who for p, who in sorted(found.items()) if any(p == f or p.startswith(f"{f}/") for f in folders)}
    return {p: who for p, who in sorted(found.items()) if len(who) > 1}


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.overlaps", description="Which files are being changed in more than one place?")
    parser.add_argument("paths", nargs="*", help="files or folders, from the top of the repository (default: only what is shared)")
    args = parser.parse_args(argv)
    pulls = from_github()
    if pulls is None:
        _warn("GitHub could not be asked: these are the worktrees on this Mac only.")
    found = by_file(together(pulls or {}, from_worktrees()), args.paths)
    for path, who in found.items():
        print(path)
        for name in who:
            print(f"    {name}")
    if not found:
        print("Nobody is changing these." if args.paths else "No file is being changed in two places.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
