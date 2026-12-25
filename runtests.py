#!/usr/bin/env python3
"""The offline tests, one process per test file, several at a time.

    python3 runtests.py                 # every tests/test_*.py
    python3 runtests.py --also hosted/tests     # and the hosted site's, as dev.py check does
    python3 runtests.py --jobs 1        # one file at a time
    python3 runtests.py --times         # and how long each file took
    python3 runtests.py tests/test_service.py tests/test_cache.py

It runs the same tests as `python3 -m unittest discover tests` and fails when any of them does;
it only finishes sooner, because most of the suite's time is spent waiting (on git, on a test
web server, on a timeout that a test is about). Each file is found by unittest's own discovery,
so a test module is imported exactly as it is in a plain run.

Three things run it: `python3 dev.py check`, the test in tests/test_updater.py that proves the
suite passes in a bare copy, and the gate that tests new code on the Mac before the dashboard
updates itself (`service.preflight`). The gate runs tests/ alone: the Mac runs nothing in hosted/,
so a hosted test must not hold back its update. The gate reads the last line printed here as the reason
when it refuses a version, so the last line always says what happened.

Standard library only, like everything else here.
"""
import argparse
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import List, Optional, Sequence, Tuple

HERE = Path(__file__).resolve().parent
TESTS = "tests"
MOST_JOBS = 8        # more than this gains nothing: the longest file sets the time
FEWEST_JOBS = 4      # even on two processors, since a test file mostly waits

_RAN = re.compile(r"^Ran (\d+) tests? in ", re.M)
_SKIPPED = re.compile(r"skipped=(\d+)")
_FAULT = re.compile(r"^(?:FAIL|ERROR): (\w+)", re.M)
MOST_NAMED = 3       # failing tests named on the last line, which goes on the Status screen


def default_jobs() -> int:
    return max(FEWEST_JOBS, min(MOST_JOBS, os.cpu_count() or 1))


def test_files(root: Path = HERE, folders: Sequence[str] = (TESTS,)) -> List[str]:
    """Every test file, the biggest first: the long ones start at once and the short ones fill in."""
    found = [(folder, p) for folder in folders for p in (root / folder).glob("test_*.py")]
    found.sort(key=lambda pair: (-pair[1].stat().st_size, pair[1].name))
    return [f"{folder}/{p.name}" for folder, p in found]


def run_file(name: str, root: Path = HERE) -> Tuple[str, int, float, str]:
    """Run one test file in a process of its own. Returns (name, exit code, seconds, what it printed)."""
    began = time.monotonic()
    done = subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", str(Path(name).parent),
                           "-p", Path(name).name],
                          cwd=str(root), capture_output=True, text=True)
    return name, done.returncode, time.monotonic() - began, (done.stdout + done.stderr).strip()


def counts(output: str) -> Tuple[int, int]:
    """(tests run, tests skipped) as unittest reported them for one file."""
    ran = _RAN.search(output)
    last = output.splitlines()[-1] if output else ""
    skipped = _SKIPPED.search(last)
    return (int(ran.group(1)) if ran else 0), (int(skipped.group(1)) if skipped else 0)


def failing(outputs: List[str]) -> str:
    """The tests that failed, for the last line: the rest scrolls away, and a test that fails once on a
    busy Mac is found again only by its name (#393). They go after the files, since the gate keeps only
    the start of that line (`service.preflight`)."""
    tests = list(dict.fromkeys(name for output in outputs for name in _FAULT.findall(output)))
    more = f" and {len(tests) - MOST_NAMED} more" if len(tests) > MOST_NAMED else ""
    return f": {', '.join(tests[:MOST_NAMED])}{more}" if tests else ""


def run(names: List[str], jobs: int, times: bool = False, root: Path = HERE) -> int:
    began = time.monotonic()
    with ThreadPoolExecutor(max_workers=max(1, jobs)) as pool:
        results = list(pool.map(lambda name: run_file(name, root), names))
    took = time.monotonic() - began
    failed = [r for r in results if r[1] != 0]
    empty = [r[0] for r in results if r[1] == 0 and counts(r[3])[0] == 0]
    for name, _, _, output in failed:
        print(f"======== {name}\n{output}\n", flush=True)
    if times:
        for name, _, seconds, _ in sorted(results, key=lambda r: -r[2]):
            print(f"{seconds:6.1f}s  {name}")
    ran = sum(counts(r[3])[0] for r in results)
    skipped = sum(counts(r[3])[1] for r in results)
    print(f"Ran {ran} tests in {took:.1f}s ({len(names)} files, {max(1, jobs)} at a time)")
    if failed:
        print(f"FAILED in {', '.join(r[0] for r in failed)}{failing([r[3] for r in failed])}")
        return 1
    if not names or empty:
        # A file that ran nothing is a file that did not load, or a suite that was not found.
        print(f"FAILED: no tests ran in {', '.join(empty) or TESTS}")
        return 1
    print(f"OK (skipped={skipped})" if skipped else "OK")
    return 0


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Run the offline tests, one process per test file.")
    parser.add_argument("files", nargs="*", help="test files to run (default: every tests/test_*.py)")
    parser.add_argument("--also", action="append", default=[], metavar="FOLDER",
                        help="with no files named, run this folder's test_*.py too (dev.py check: hosted/tests)")
    parser.add_argument("--jobs", type=int, default=default_jobs(), help="how many files to run at once")
    parser.add_argument("--times", action="store_true", help="list how long each file took")
    args = parser.parse_args(argv)
    return run(args.files or test_files(folders=(TESTS, *args.also)), args.jobs, args.times)


if __name__ == "__main__":
    sys.exit(main())
