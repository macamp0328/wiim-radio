#!/usr/bin/env python3
"""The change log, and the GitHub releases made from it.

CHANGELOG.md is the record of what changed, one entry per version shipped to main. This tool
checks that file and publishes its entries as GitHub releases (a tag such as v7 on the shipped
commit, with the entry's text), so the Releases page on GitHub says what the file says.

    python3 release.py                          # list the versions, and which are on GitHub
    python3 release.py check                    # is CHANGELOG.md well formed? Works offline
    python3 release.py publish                  # publish the newest entry at the commit GitHub's main is at
    python3 release.py publish v3 --at ca7e422  # publish or correct an older one at a named commit

`publish` on a version that is already on GitHub rewrites that release's title and text and
leaves its tag where it is. Publishing needs the GitHub command line tool `gh`, signed in.
Standard library only, Python 3.14 (pinned in .python-version).
"""
import argparse
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from typing import Dict, List, NamedTuple, Optional

HERE = Path(__file__).resolve().parent
CHANGELOG = HERE / "CHANGELOG.md"
HEADING = re.compile(r"^## v(\d+) \((\d{1,2} [A-Z][a-z]{2} \d{4})\): (\S.*)$")   # ## v7 (18 Dec 2026): Title


class Entry(NamedTuple):
    version: int
    date: str
    title: str
    body: str

    @property
    def tag(self) -> str:
        return f"v{self.version}"

    @property
    def name(self) -> str:                     # the release's title on GitHub
        return f"{self.tag}: {self.title}"

    @property
    def day(self) -> datetime:
        return datetime.strptime(self.date, "%d %b %Y")


def parse(text: str) -> List[Entry]:
    """The entries of a change log, in the order written. Text above the first one is ignored."""
    entries, found, lines = [], None, []
    for line in text.splitlines() + ["## end"]:
        if line.startswith("## "):
            if found:
                entries.append(Entry(int(found.group(1)), found.group(2), found.group(3).strip(), "\n".join(lines).strip()))
            found, lines = HEADING.match(line), []
        elif found:
            lines.append(line)
    return entries


def problems(text: str) -> List[str]:
    """What is wrong with a change log, in words. Empty when it is fine."""
    wrong = [f"heading not in the form '## v7 (18 Dec 2026): Title': {line!r}"
             for line in text.splitlines() if line.startswith("## ") and not HEADING.match(line)]
    entries = parse(text)
    if not entries:
        return wrong + ["no entries"]
    if [e.version for e in entries] != list(range(len(entries), 0, -1)):
        wrong.append("versions must count down to v1, newest first, with none missing or repeated: "
                     + ", ".join(e.tag for e in entries))
    for entry in entries:
        try:
            entry.day
        except ValueError:
            wrong.append(f"{entry.tag}: {entry.date!r} is not a date")
        if not entry.body:
            wrong.append(f"{entry.tag}: nothing written under the heading")
    try:
        if any(newer.day < older.day for newer, older in zip(entries, entries[1:])):
            wrong.append("dates must not go forwards as the versions go back")
    except ValueError:
        pass                                   # already reported above
    if "\u2014" in text:
        wrong.append("an em dash; the docs do not use them")
    return wrong


def run(*command: str, feed: Optional[str] = None) -> str:
    done = subprocess.run(command, cwd=HERE, input=feed, capture_output=True, text=True)
    if done.returncode:
        raise SystemExit(f"{' '.join(command[:3])} failed: {(done.stderr or done.stdout).strip()}")
    return done.stdout.strip()


def on_github() -> Dict[str, str]:
    """Tag -> title of every release on GitHub."""
    listing = run("gh", "release", "list", "--limit", "1000", "--json", "tagName,name",
                  "--jq", ".[] | [.tagName, .name] | @tsv")
    return dict(line.split("\t", 1) for line in listing.splitlines() if "\t" in line)


def publish(entry: Entry, at: Optional[str]) -> str:
    """Create the release, or bring an existing one's title and text up to date."""
    if entry.tag in on_github():
        run("gh", "release", "edit", entry.tag, "--title", entry.name, "--notes-file", "-", feed=entry.body)
        return f"{entry.tag} was already on GitHub; its title and text now match CHANGELOG.md"
    run("git", "fetch", "--quiet", "origin", "main")
    main = run("git", "rev-parse", "origin/main")
    if at:
        commit = run("git", "rev-parse", "--verify", at + "^{commit}")
        if subprocess.run(["git", "merge-base", "--is-ancestor", commit, main], cwd=HERE).returncode:
            raise SystemExit(f"{at} is not part of main on GitHub, so it cannot be released")
    else:
        commit = main                          # the newest entry describes what was just pushed
        pushed = subprocess.run(["git", "show", f"{main}:CHANGELOG.md"], cwd=HERE, capture_output=True, text=True).stdout
        if entry not in parse(pushed):
            raise SystemExit(f"{entry.tag} is not in CHANGELOG.md on GitHub's main yet. Push first, then publish.")
    run("gh", "release", "create", entry.tag, "--target", commit, "--title", entry.name, "--notes-file", "-", feed=entry.body)
    run("git", "fetch", "--quiet", "origin", "tag", entry.tag)
    return f"{entry.tag} published at {commit[:7]}: {entry.title}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Check CHANGELOG.md and publish it as GitHub releases.")
    parser.add_argument("command", nargs="?", default="list", choices=["list", "check", "publish"])
    parser.add_argument("version", nargs="?", help="for publish: which version, such as v3 (default: the newest)")
    parser.add_argument("--at", help="for publish: the commit the version was shipped at (default: GitHub's main)")
    args = parser.parse_args()

    text = CHANGELOG.read_text(encoding="utf-8")
    wrong, entries = problems(text), parse(text)
    for line in wrong:
        print("CHANGELOG.md:", line)
    if args.command == "check" or wrong:
        if not wrong:
            print(f"CHANGELOG.md is fine: {len(entries)} versions, newest {entries[0].tag}")
        return 1 if wrong else 0

    if args.command == "publish":
        wanted = [e for e in entries if e.tag == (args.version or entries[0].tag)]
        if not wanted:
            raise SystemExit(f"no {args.version} in CHANGELOG.md")
        print(publish(wanted[0], args.at))
        return 0

    there = on_github()
    for entry in entries:
        state = "on GitHub" if there.get(entry.tag) == entry.name else "title differs on GitHub" if entry.tag in there else "NOT on GitHub yet"
        print(f"{entry.tag:>4}  {entry.date:<12} {state:<24} {entry.title}")
    missing = [e.tag for e in entries if e.tag not in there]
    if missing:
        print(f"To publish the newest: python3 release.py publish   (missing: {', '.join(missing)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
