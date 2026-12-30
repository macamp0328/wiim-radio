#!/usr/bin/env python3
"""The change log, pending fragments in changelog.d/, and GitHub releases.

Pull requests do not edit CHANGELOG.md or pick a version number. Instead, a PR that changes
behavior adds a small unnumbered fragment file in changelog.d/ (e.g. changelog.d/my-change.md):

    # Short plain-English title

    - New: what Miles would notice.
    - Fixed: something else.

When the PR merges to main, GitHub Actions (Auto Release) runs `python3 release.py auto`, which
assigns the next sequential version (v1, v2, ...), stamps today's date, prepends the entry to
CHANGELOG.md, deletes the fragment, pushes the release commit, and publishes the GitHub Release.

A fragment may end with a few words for the page's own "What changed" (#573):

    For listeners: Loud stations play softer
    Some stations shout. Now they come in nearer the rest.

The release puts them at the top of LISTENERS, with the date and the version, instead of in CHANGELOG.md. That
file is part of web/, so the page is built again in the same push, for the Mac and for the public site.

The same job builds the new page: when web/ (or the Node pin) has changed since the build committed in
house/static/next/, it runs `npm ci` and `npm run build` there and commits the result as `Build web/ ...`,
pushed together with the release commits, so the Mac takes the merge and its build in one restart. A pull
request never commits built files. When the build fails, the release still ships (stamped and published),
the old build stays, and the job ends red; the next release builds again. See house/webbuild.py.
The build runs other people's code (npm packages), so it runs in a sandbox that cannot reach the token
this job pushes with: see SANDBOX below.

    python3 release.py                          # list versions on GitHub and any pending fragments
    python3 release.py check                    # validate CHANGELOG.md and changelog.d/ offline
    python3 release.py stamp                    # locally stamp changelog.d/ into CHANGELOG.md (no git/gh)
    python3 release.py auto                     # CI: stamp, commit, push, and publish pending fragments; build web/ when it changed
    python3 release.py web-stale                # prints stale=true when web/ has to be built: changed since its build, or about to be by a fragment's words for listeners
    python3 release.py publish                  # publish the newest entry at GitHub's main
    python3 release.py publish v3 --at ca7e422  # publish or correct an older one at a named commit

`publish` on a version that is already on GitHub rewrites that release's title and text and
leaves its tag where it is. Publishing needs the GitHub command line tool `gh`, signed in.
Standard library only, Python 3.14 (pinned in .python-version).
"""
import argparse
import io
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tarfile
import tempfile
from datetime import date, datetime
from pathlib import Path, PurePosixPath
from typing import Callable, Dict, Iterable, List, NamedTuple, Optional, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from house import webbuild

HERE = Path(__file__).resolve().parent.parent
CHANGELOG = HERE / "CHANGELOG.md"
FRAGMENTS_DIR = HERE / "changelog.d"
HEADING = re.compile(r"^## v(\d+) \((\d{1,2} [A-Z][a-z]{2} \d{4})\): (\S.*)$")   # ## v7 (18 Dec 2026): Title
FRAGMENT_TITLE = re.compile(r"^# (\S.*)$")                                        # # Short title
VERSION_PREFIX = re.compile(r"^v\d+(?:[\s:(]|$)", re.I)
SAFE_FRAGMENT_NAME = re.compile(r"^[a-z0-9][a-z0-9._-]*\.md$")
LISTENERS = "web/src/features/changes/entries.json"      # what the page's "What changed" shows, newest first
LISTENERS_TITLE = re.compile(r"^For listeners: (\S.*)$")                          # For listeners: Short title
LISTENERS_MEANT = re.compile(r"^\W*for listeners\s*:", re.I)                     # the same, perhaps not written right
LISTENERS_MARKUP = re.compile(r"`|\*\*|\]\(|<|#\d|^[-*>] ")                       # the page draws plain words
LISTENERS_KEYS = {"date", "version", "title", "lines", "draft"}                  # "draft": Miles has not approved the words yet
TITLE_WORDS, LINE_WORDS, LINES_AT_MOST = 8, 20, 2
RELEASE_TZ = "America/New_York"
PUSH_ATTEMPTS = 3

# How the release job pushes to main (#125). GitHub lets nothing onto main but tested pull requests, except the holder of
# this key: a deploy key that `python3 -m tools.protect` makes, in an environment only main may use. Without one, the push
# is made with the job's own token, which works for as long as main has no such rule.
KEY = "RELEASE_KEY"                        # the variable, and the secret's name
REPO = "macamp0328/wiim-radio"
KEY_USED = "Pushed to main with the release key."      # tools/protect.py looks for this before it closes main
# GitHub's own, from https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints
GITHUB_HOST = "github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl"
# A push with a key starts workflows, which one with the job's token does not. CI would cancel the checks of the merge itself,
# which the public site waits for. GitHub starts nothing for a push that has this in a commit's message. It is in the
# body and not the subject, so that a revert, which quotes the subject, is checked like anything else.
QUIET = "[skip ci]"
BUILD_WAIT = 300                           # seconds the install and the build together may take before they count as failed

# What the build of web/ runs in, on GitHub's runner. Taking the token out of npm's environment is not
# enough there: the runner's user can read the environment of this process, and with its password-free
# sudo the memory of the runner itself, which holds the token for the whole job. So systemd runs the
# build as a throwaway user (DynamicUser: no sudo, no way into another user's processes, every process
# ended with it, a private /tmp) that sees the machine read-only and /home, where the checkout is, not at
# all. The read-only part matters too: /opt, where Node is and which PATH looks in first, is open to
# every user on the runner, so a build could otherwise leave a `git` there for this process to run.
# The source goes in and the built files come out as tar streams, so the two share no folder.
SANDBOX = ("sudo", "-n", "systemd-run", "--quiet", "--pipe", "--wait", "--collect", "--expand-environment=no",
           "--property=DynamicUser=yes", "--property=ProtectSystem=strict", "--property=ProtectHome=yes",
           "--property=ProtectProc=invisible", "--property=InaccessiblePaths=-/run/docker.sock",
           f"--property=RuntimeMaxSec={BUILD_WAIT}", "--")
# `npm ci --ignore-scripts`: no package's install script runs. Only `npm run build`, not the tests: CI has
# run those on the pull request. npm talks on stderr, because stdout carries the built files.
def build_script(task: str = "build", made: str = "dist") -> str:
    return f"""
work=$(mktemp -d) && trap 'rm -rf "$work"' EXIT && export HOME="$work" && cd "$work" && tar -xf - && cd web || exit 70
npm ci --no-audit --no-fund --ignore-scripts </dev/null >&2 || exit 71
npm run {task} </dev/null >&2 || exit 72
tar -cf - -C {made} . || exit 73
"""


BUILD_SCRIPT = build_script()                                                    # the Mac's page
HOSTED_BUILD_SCRIPT = build_script("build:hosted", "../hosted/build/page")       # the public site's (hosted/autodeploy.py)
BUILD_STEPS = {70: "unpacking web/", 71: "`npm ci`", 72: "`npm run build`", 73: "packing web/dist"}   # by exit code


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


class ForListeners(NamedTuple):
    title: str
    lines: List[str]


class Fragment(NamedTuple):
    path: Path
    title: str
    body: str
    listeners: Optional[ForListeners] = None


def format_date(day: date) -> str:
    """Format a date the way CHANGELOG.md writes it: '20 Dec 2026' (no leading zero)."""
    return f"{day.day} {day.strftime('%b %Y')}"


def today_date() -> date:
    """Today's calendar date in Miles's local timezone (falls back to system local date)."""
    try:
        return datetime.now(ZoneInfo(RELEASE_TZ)).date()
    except ZoneInfoNotFoundError:
        return datetime.now().date()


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


def _is_ignored_fragment_name(name: str) -> bool:
    return name.startswith(".") or name.lower() == "readme.md"


def fragment_files(fragments_dir: Path = FRAGMENTS_DIR) -> List[Path]:
    """Return sorted pending markdown fragment files in changelog.d/ (ignoring README.md and dotfiles)."""
    if not fragments_dir.is_dir():
        return []
    return sorted(
        p for p in fragments_dir.iterdir()
        if p.is_file() and p.suffix == ".md" and not _is_ignored_fragment_name(p.name)
    )


def take_listeners(body: str) -> Tuple[str, List[ForListeners]]:
    """A fragment's body without what it says for listeners, and that: a `For listeners: Title` line and the lines right
    under it, up to an empty one."""
    kept: List[str] = []
    found: List[ForListeners] = []
    inside = False
    for line in body.splitlines():
        match = LISTENERS_TITLE.match(line)
        if match:
            found.append(ForListeners(match.group(1).strip(), []))
            inside = True
        elif inside and line.strip():
            found[-1].lines.append(line.strip())
        else:
            inside = False
            kept.append(line)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(kept)).strip(), found


def wording_problems(title: str, lines: List[str]) -> List[str]:
    """What is wrong with one entry for listeners. The release puts it on the page with no check after it, so it is all here."""
    wrong = []
    if len(title.split()) > TITLE_WORDS:
        wrong.append(f"the title for listeners has more than {TITLE_WORDS} words: {title!r}")
    if not 1 <= len(lines) <= LINES_AT_MOST:
        wrong.append(f"{title!r} for listeners needs one or {LINES_AT_MOST} lines right under it, and has {len(lines)}")
    wrong += [f"a line for listeners has {len(line.split())} words, more than {LINE_WORDS}: {line!r}"
              for line in lines if len(line.split()) > LINE_WORDS]
    wrong += [f"words for listeners are plain: no bullet, link, code, bold or issue number: {line!r}"
              for line in (title, *lines) if LISTENERS_MARKUP.search(line)]
    return wrong


def listeners_problems(text: str) -> List[str]:
    """What is wrong with the list the page shows, in words. Empty when it is fine."""
    try:
        entries = json.loads(text)
    except ValueError as err:
        return [f"cannot be read: {err}"]
    if not isinstance(entries, list):
        return ["must be a list of entries"]
    wrong: List[str] = []
    days: List[date] = []
    for n, entry in enumerate(entries, 1):
        if (not isinstance(entry, dict) or not set(entry) <= LISTENERS_KEYS or not isinstance(entry.get("title"), str)
                or not isinstance(entry.get("lines"), list) or not all(isinstance(line, str) for line in entry["lines"])
                or not re.fullmatch(r"v\d+", str(entry.get("version")))):
            wrong.append(f"entry {n} is not a date, a version, a title and lines")
            continue
        wrong.extend(wording_problems(entry["title"], entry["lines"]))
        try:
            days.append(datetime.strptime(str(entry.get("date")), "%Y-%m-%d").date())
        except ValueError:
            wrong.append(f"entry {n}: {entry.get('date')!r} is not a date like 2026-12-30")
    if any(newer < older for newer, older in zip(days, days[1:])):
        wrong.append("the newest entry must come first")
    if "\u2014" in text:
        wrong.append("an em dash; the page does not use them")
    return wrong


def add_for_listeners(path: Path, entry: Entry, words: ForListeners) -> None:
    """Put a release's words for listeners at the top of the page's list. Raises ValueError when the list would not be right."""
    text = path.read_text(encoding="utf-8") if path.is_file() else "[]"
    wrong = listeners_problems(text)
    if not wrong:
        new = {"date": entry.day.date().isoformat(), "version": entry.tag, "title": words.title, "lines": words.lines}
        text = json.dumps([new, *json.loads(text)], indent=2, ensure_ascii=False) + "\n"
        wrong = listeners_problems(text)
    if wrong:
        raise ValueError(f"{LISTENERS}: " + "; ".join(wrong))
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def parse_fragment(text: str, path: Path) -> Optional[Fragment]:
    """Parse a single changelog.d/ fragment into a Fragment, or None if its title line is invalid."""
    lines = text.splitlines()
    idx = 0
    while idx < len(lines) and not lines[idx].strip():
        idx += 1
    if idx >= len(lines):
        return None
    match = FRAGMENT_TITLE.match(lines[idx])
    if not match:
        return None
    title = match.group(1).strip()
    body, listeners = take_listeners("\n".join(lines[idx + 1:]))
    return Fragment(path=path, title=title, body=body, listeners=listeners[0] if listeners else None)


def fragment_problems(text: str, name: str = "fragment.md") -> List[str]:
    """Validate one changelog.d/ fragment. Empty list when valid."""
    wrong: List[str] = []
    if not SAFE_FRAGMENT_NAME.match(name):
        wrong.append(f"{name}: filename must be lowercase letters, digits, hyphens, underscores or dots ending in .md")
    lines = text.splitlines()
    idx = 0
    while idx < len(lines) and not lines[idx].strip():
        idx += 1
    if idx >= len(lines):
        return wrong + [f"{name}: fragment is empty"]
    first = lines[idx]
    match = FRAGMENT_TITLE.match(first)
    if not match:
        wrong.append(f"{name}: first line must be '# Short title' (no version number or date), got {first!r}")
    else:
        title = match.group(1).strip()
        if VERSION_PREFIX.match(title):
            wrong.append(f"{name}: do not hardcode a version number in the title ({title!r}); versions are assigned on merge")
        body_lines = lines[idx + 1:]
        body, listeners = take_listeners("\n".join(body_lines))
        if not body:
            wrong.append(f"{name}: nothing written under the title" + (" but the words for listeners" if listeners else ""))
        if len(listeners) > 1:
            wrong.append(f"{name}: one 'For listeners:' at most")
        for words in listeners:
            wrong.extend(f"{name}: {p}" for p in wording_problems(words.title, words.lines))
        wrong.extend(f"{name}: write it as 'For listeners: Short title', with its lines right under it, not {line!r}"
                     for line in body.splitlines() if LISTENERS_MEANT.match(line))
        for line in body_lines:
            if line.startswith("## "):
                wrong.append(f"{name}: fragments must not contain '##' headings ({line!r})")
    if "\u2014" in text:
        wrong.append(f"{name}: contains an em dash; the docs do not use them")
    return wrong


def all_problems(changelog_text: str, fragments_dir: Path = FRAGMENTS_DIR, listeners: Path = HERE / LISTENERS) -> List[str]:
    """Validate CHANGELOG.md, every pending file in changelog.d/ and the page's list for listeners."""
    wrong = [f"CHANGELOG.md: {p}" for p in problems(changelog_text)]
    if listeners.is_file():
        wrong += [f"{LISTENERS}: {p}" for p in listeners_problems(listeners.read_text(encoding="utf-8"))]
    if fragments_dir.is_dir():
        for path in sorted(fragments_dir.iterdir()):
            if _is_ignored_fragment_name(path.name):
                continue
            if not path.is_file():
                wrong.append(f"changelog.d/{path.name}: unexpected subdirectory; place .md fragments directly in changelog.d/")
                continue
            if path.suffix != ".md":
                wrong.append(f"changelog.d/{path.name}: fragments must end in .md")
                continue
            text = path.read_text(encoding="utf-8")
            wrong.extend(f"changelog.d/{p}" for p in fragment_problems(text, path.name))
    return wrong


def next_version(entries: List[Entry], existing_tags: Iterable[str] = ()) -> int:
    """Return the next sequential version number, refusing if git tags are ahead of CHANGELOG.md."""
    changelog_max = max((e.version for e in entries), default=0)
    tag_versions = [int(m.group(1)) for t in existing_tags if (m := re.fullmatch(r"v(\d+)", t.strip()))]
    tag_max = max(tag_versions, default=0)
    if tag_max > changelog_max:
        raise ValueError(
            f"git tag v{tag_max} already exists ahead of CHANGELOG.md (newest v{changelog_max}); "
            "resolve the mismatch before assigning the next version"
        )
    return changelog_max + 1


def prepend_entry(changelog_text: str, entry: Entry) -> str:
    """Insert a new numbered Entry ahead of the first existing '## ' entry in CHANGELOG.md."""
    block = f"## {entry.tag} ({entry.date}): {entry.title}\n\n{entry.body.strip()}\n"
    match = re.search(r"^## ", changelog_text, re.M)
    if match:
        prefix = changelog_text[:match.start()].rstrip("\n")
        suffix = changelog_text[match.start():]
        if prefix:
            return f"{prefix}\n\n{block}\n{suffix}"
        return f"{block}\n{suffix}"
    base = changelog_text.rstrip("\n")
    return f"{base}\n\n{block}" if base else block


def resolve_stamp_date(entries: List[Entry], day: Optional[date] = None) -> str:
    """Choose the date string for a newly stamped entry, never earlier than the previous entry."""
    chosen = day or today_date()
    if entries:
        newest_day = entries[0].day.date()
        if chosen < newest_day:
            chosen = newest_day
    return format_date(chosen)


def _git_tags(root: Path = HERE) -> List[str]:
    done = subprocess.run(["git", "tag", "--list", "v*"], cwd=root, capture_output=True, text=True)
    if done.returncode != 0:
        return []
    return [line.strip() for line in done.stdout.splitlines() if line.strip()]


def _order_fragments(paths: List[Path], root: Path = HERE) -> List[Path]:
    """Order pending fragments by when they landed on main (oldest first), breaking ties by filename."""
    def sort_key(path: Path) -> Tuple[int, str]:
        try:
            rel = path.relative_to(root).as_posix()
        except ValueError:
            rel = path.name
        done = subprocess.run(
            ["git", "log", "--first-parent", "-m", "--diff-filter=A", "--format=%ct", "-n", "1", "--", rel],
            cwd=root, capture_output=True, text=True,
        )
        raw = done.stdout.strip()
        ts = int(raw) if done.returncode == 0 and raw.isdigit() else sys.maxsize
        return (ts, path.name)

    return sorted(paths, key=sort_key)


def stamp_fragment(
    fragment_path: Path,
    changelog_path: Path = CHANGELOG,
    existing_tags: Iterable[str] = (),
    day: Optional[date] = None,
) -> Entry:
    """Stamp a single changelog.d/ fragment into CHANGELOG.md, and what it says for listeners into LISTENERS beside it,
    and delete the fragment file."""
    frag_text = fragment_path.read_text(encoding="utf-8")
    frag_wrong = fragment_problems(frag_text, fragment_path.name)
    if frag_wrong:
        raise ValueError("; ".join(frag_wrong))
    frag = parse_fragment(frag_text, fragment_path)
    if frag is None:
        raise ValueError(f"{fragment_path.name}: could not parse fragment")

    changelog_text = changelog_path.read_text(encoding="utf-8")
    cl_wrong = problems(changelog_text)
    if cl_wrong:
        raise ValueError("CHANGELOG.md is malformed: " + "; ".join(cl_wrong))
    entries = parse(changelog_text)

    ver = next_version(entries, existing_tags=existing_tags)
    date_str = resolve_stamp_date(entries, day=day)
    entry = Entry(version=ver, date=date_str, title=frag.title, body=frag.body)
    updated = prepend_entry(changelog_text, entry)
    after_wrong = problems(updated)
    if after_wrong:
        raise ValueError("stamped CHANGELOG.md failed validation: " + "; ".join(after_wrong))

    if frag.listeners:
        add_for_listeners(changelog_path.parent / LISTENERS, entry, frag.listeners)
    changelog_path.write_text(updated, encoding="utf-8")
    fragment_path.unlink()
    return entry


def stamp_all(
    changelog_path: Path = CHANGELOG,
    fragments_dir: Path = FRAGMENTS_DIR,
    existing_tags: Iterable[str] = (),
    day: Optional[date] = None,
    root: Path = HERE,
) -> List[Entry]:
    """Stamp all pending fragments in changelog.d/ into CHANGELOG.md in order."""
    paths = _order_fragments(fragment_files(fragments_dir), root=root)
    stamped: List[Entry] = []
    tags = list(existing_tags)
    for path in paths:
        entry = stamp_fragment(path, changelog_path=changelog_path, existing_tags=tags, day=day)
        tags.append(entry.tag)
        stamped.append(entry)
    return stamped


def run(*command: str, feed: Optional[str] = None, cwd: Path = HERE) -> str:
    done = subprocess.run(command, cwd=cwd, input=feed, capture_output=True, text=True)
    if done.returncode:
        raise SystemExit(f"{' '.join(command[:3])} failed: {(done.stderr or done.stdout).strip()}")
    return done.stdout.strip()


def on_github(cwd: Path = HERE) -> Dict[str, str]:
    """Tag -> title of every release on GitHub."""
    listing = run("gh", "release", "list", "--limit", "1000", "--json", "tagName,name",
                  "--jq", ".[] | [.tagName, .name] | @tsv", cwd=cwd)
    return dict(line.split("\t", 1) for line in listing.splitlines() if "\t" in line)


def publish(entry: Entry, at: Optional[str], cwd: Path = HERE) -> str:
    """Create the release, or bring an existing one's title and text up to date."""
    if entry.tag in on_github(cwd=cwd):
        run("gh", "release", "edit", entry.tag, "--title", entry.name, "--notes-file", "-", feed=entry.body, cwd=cwd)
        return f"{entry.tag} was already on GitHub; its title and text now match CHANGELOG.md"
    run("git", "fetch", "--quiet", "origin", "main", cwd=cwd)
    main = run("git", "rev-parse", "origin/main", cwd=cwd)
    if at:
        commit = run("git", "rev-parse", "--verify", at + "^{commit}", cwd=cwd)
        if subprocess.run(["git", "merge-base", "--is-ancestor", commit, main], cwd=cwd).returncode:
            raise SystemExit(f"{at} is not part of main on GitHub, so it cannot be released")
    else:
        commit = main                          # the newest entry describes what was just pushed
        pushed = subprocess.run(["git", "show", f"{main}:CHANGELOG.md"], cwd=cwd, capture_output=True, text=True).stdout
        if entry not in parse(pushed):
            raise SystemExit(f"{entry.tag} is not in CHANGELOG.md on GitHub's main yet. Push first, then publish.")
    run("gh", "release", "create", entry.tag, "--target", commit, "--title", entry.name, "--notes-file", "-", feed=entry.body, cwd=cwd)
    run("git", "fetch", "--quiet", "origin", "tag", entry.tag, cwd=cwd)
    return f"{entry.tag} published at {commit[:7]}: {entry.title}"


def web_listing(root: Path = HERE, commit: str = "HEAD") -> str:
    """What the checked-out commit holds of the new page's source, as git names it (see webbuild.source_id)."""
    done = subprocess.run(["git", "ls-tree", commit, "--", *webbuild.SOURCE_PATHS], cwd=root, capture_output=True, text=True)
    return done.stdout if done.returncode == 0 else ""


def web_source(root: Path = HERE, commit: str = "HEAD") -> str:
    """One name for all that the page is built from at a commit. "" when it cannot be told."""
    return webbuild.source_id(web_listing(root, commit))


def web_stale(root: Path = HERE) -> bool:
    """Is the build committed in house/static/next/ older than web/ (or the Node pin) at this commit?
    The Mac asks the same of a commit it has not checked out (house.service._build_pending)."""
    stamp = subprocess.run(["git", "show", f"HEAD:{webbuild.FOLDER}/{webbuild.STAMP}"], cwd=root, capture_output=True, text=True)
    return webbuild.is_stale(web_listing(root), stamp.stdout if stamp.returncode == 0 else "")


def listeners_pending(root: Path = HERE) -> bool:
    """Will stamping what is pending change the page? Then it has to be built, though web/ is as it was."""
    found = (parse_fragment(path.read_text(encoding="utf-8"), path) for path in fragment_files(root / "changelog.d"))
    return any(frag and frag.listeners for frag in found)


def newest_version(root: Path = HERE) -> Dict[str, str]:
    """The newest version of the change log and its day, for the stamp of a build: the page says which version it is.
    {} when it cannot be read."""
    try:
        newest = parse((root / "CHANGELOG.md").read_text(encoding="utf-8"))[0]
        return {"version": newest.tag, "date": newest.day.date().isoformat()}
    except (OSError, ValueError, IndexError):
        return {}


def _tail(text: str, lines: int = 12) -> str:
    return "\n".join(text.strip().splitlines()[-lines:])


def unpack_build(packed: bytes, dist: Path, hidden: Tuple[str, ...] = ()) -> None:
    """Write the files of the build's tar stream into `dist`. The build wrote that stream, so it is not
    trusted: plain files and folders only (a link could name a file that only this process may read, such as
    /proc/self/environ, and publish it), and nothing hidden or outside, but for a folder at the top named in `hidden`.
    Raises ValueError for anything else."""
    try:
        with tarfile.open(fileobj=io.BytesIO(packed), mode="r:") as tar:
            for member in tar:
                rel = PurePosixPath(member.name)
                inside = rel.parts[1:] if rel.parts and rel.parts[0] in hidden else rel.parts
                if rel.is_absolute() or any(part.startswith(".") for part in inside):
                    raise ValueError(f"the build made {member.name!r}, a hidden file or one outside its folder")
                target = dist / rel
                if member.isdir():
                    target.mkdir(parents=True, exist_ok=True)
                elif member.isreg():
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(tar.extractfile(member).read())
                else:
                    raise ValueError(f"the build made {member.name!r}, which is not a plain file")
    except tarfile.TarError as err:
        raise ValueError(f"what the build sent back cannot be read: {err}") from err


def _build_in_sandbox(root: Path, script: str) -> Tuple[bytes, str]:
    """What `script` made of the checked-out commit's web/ in the SANDBOX, as a tar stream, and why there is
    none. Nothing is raised. Where there is no sandbox to be had (no systemd), nothing is built: it never
    falls back to building without one."""
    if not (root / "web" / "package.json").is_file():
        return b"", "web/package.json is missing"
    npm = shutil.which("npm")
    if not npm:
        return b"", "npm is not installed here (the workflow sets Node up when web/ changed; main moved on while it ran?)"
    # `env -i`: the build starts from an empty environment, whatever the sandbox passes on.
    command = [*SANDBOX, "/usr/bin/env", "-i", f"PATH={Path(npm).parent}:/usr/local/bin:/usr/bin:/bin", "CI=true",
               "COPYFILE_DISABLE=1",           # only matters to a Mac's tar, in the tests: no "._" files
               "/bin/sh", "-c", script]
    try:
        source = subprocess.run(["git", "archive", "--format=tar", "HEAD", "--", *webbuild.SOURCE_PATHS],
                                cwd=root, capture_output=True, check=True).stdout
        # No timeout here: this user may not stop what sudo started. RuntimeMaxSec ends it.
        done = subprocess.run(command, input=source, cwd=root, capture_output=True)
    except (OSError, subprocess.SubprocessError) as err:
        return b"", f"the build could not run: {err}"
    if done.returncode:
        step = BUILD_STEPS.get(done.returncode, f"the build's sandbox (exit code {done.returncode}, or it took over {BUILD_WAIT} seconds)")
        return b"", f"{step} failed:\n{_tail(done.stderr.decode('utf-8', 'replace'))}"
    return done.stdout, ""


def build_hosted(out: Path, root: Path = HERE) -> Optional[str]:
    """Build the public site's page in the SANDBOX into `out`, which is made afresh. None when it worked, else why not."""
    packed, wrong = _build_in_sandbox(root, HOSTED_BUILD_SCRIPT)
    if wrong:
        return wrong
    try:
        shutil.rmtree(out, ignore_errors=True)
        unpack_build(packed, out, hidden=(".well-known",))      # where the standards want security.txt (web/hosted/)
    except (OSError, ValueError) as err:
        return f"the build could not be put in {out}: {err}"
    return None if (out / webbuild.ENTRY).is_file() else f"the build made no {webbuild.ENTRY}"


def build_web(root: Path = HERE) -> Optional[str]:
    """Build web/ in the SANDBOX and put the result in house/static/next/, with its stamp. None when it
    worked, else why not. A failure here must never stop the release, so nothing is raised."""
    packed, wrong = _build_in_sandbox(root, BUILD_SCRIPT)
    if wrong:
        return wrong
    try:
        with tempfile.TemporaryDirectory() as tmp:
            dist = Path(tmp) / "dist"
            unpack_build(packed, dist)
            head = run("git", "rev-parse", "HEAD", cwd=root)
            webbuild.install(dist, root / webbuild.FOLDER, webbuild.source_id(web_listing(root)), head[:7], newest_version(root))
    except (OSError, ValueError, SystemExit) as err:
        return f"the build could not be put in {webbuild.FOLDER}: {err}"
    return None


def commit_build(root: Path = HERE) -> str:
    """Commit what build_web wrote. Returns the commit, or "" when there is nothing new to commit."""
    run("git", "add", "-A", "--", webbuild.FOLDER, cwd=root)
    if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=root).returncode == 0:
        return ""
    source = webbuild.source_id(web_listing(root))
    run("git", "commit", "-m", f"Build web/ into house/static/next/ ({source[:8]})", "-m", QUIET, cwd=root)
    return run("git", "rev-parse", "HEAD", cwd=root)


class BuildFailed(Exception):
    """The release went out, but the new page's build failed. `messages` is what the release did."""

    def __init__(self, why: str, messages: List[str]):
        super().__init__(why)
        self.why, self.messages = why, messages


def push_main(root: Path = HERE, key: str = "") -> "subprocess.CompletedProcess[str]":
    """Push HEAD to main: with the release key when there is one, else with the job's token.

    The key goes by standard input into an ssh-agent that lives as long as this one push, so it is never in a file or on a
    command line. The build of web/ has ended by then."""
    if not key:
        return subprocess.run(["git", "push", "origin", "HEAD:refs/heads/main"], cwd=root, capture_output=True, text=True)
    with tempfile.TemporaryDirectory() as tmp:
        hosts = Path(tmp) / "known_hosts"
        hosts.write_text(GITHUB_HOST + "\n", encoding="utf-8")
        ssh = ["ssh", "-F", "none", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
               "-o", f"UserKnownHostsFile={hosts}", "-o", "GlobalKnownHostsFile=none"]
        done = subprocess.run(
            ["ssh-agent", "/bin/sh", "-c", 'ssh-add -q - && exec git push "$0" HEAD:refs/heads/main', f"ssh://git@github.com/{REPO}.git"],
            cwd=root, input=key.strip() + "\n", capture_output=True, text=True, env={**os.environ, "GIT_SSH_COMMAND": shlex.join(ssh)})
    if done.returncode == 0:
        print(f"::notice title=Auto Release::{KEY_USED}")
    return done


def stamp_and_push(root: Path = HERE, day: Optional[date] = None, attempts: int = PUSH_ATTEMPTS,
                   build: Optional[Callable[[Path], Optional[str]]] = None,
                   report: Optional[List[Tuple[str, str]]] = None, key: str = "") -> List[Tuple[Entry, str]]:
    """Stamp each pending fragment on main into its own release commit and push to origin/main.

    With `build` (what `build_web` is), also builds the new page when web/ has changed since the build
    committed in house/static/next/, as one more commit pushed together with the release commits, so
    the Mac takes them in one restart. A build that fails does not stop the release: the fragments are
    still stamped and pushed, the old build stays, and `report` gets ("failed", why). A pushed build
    adds ("built", commit) to `report`.

    Retries cleanly if another PR merges to origin/main between checkout and push (the build is made
    again from the newer main). Returns [(Entry, commit_sha), ...] in the order created, or [] when no
    fragments are pending.
    """
    changelog_path = root / "CHANGELOG.md"
    fragments_dir = root / "changelog.d"

    if run("git", "status", "--porcelain", cwd=root):
        raise SystemExit("working tree has uncommitted changes; refusing to auto-release")

    for attempt in range(1, attempts + 1):
        run("git", "fetch", "--quiet", "--tags", "origin", "+refs/heads/main:refs/remotes/origin/main", cwd=root)
        remote_main = run("git", "rev-parse", "origin/main", cwd=root)
        head = run("git", "rev-parse", "HEAD", cwd=root)
        if head != remote_main:
            if subprocess.run(["git", "merge-base", "--is-ancestor", head, remote_main], cwd=root).returncode != 0:
                raise SystemExit("local HEAD is not an ancestor of origin/main; refusing to overwrite commits")
            run("git", "reset", "--hard", "--quiet", remote_main, cwd=root)

        paths = _order_fragments(fragment_files(fragments_dir), root=root)
        if not paths and not (build and web_stale(root)):
            return []

        tags = _git_tags(root)
        created: List[Tuple[Entry, str]] = []
        for path in paths:
            try:
                entry = stamp_fragment(path, changelog_path=changelog_path, existing_tags=tags, day=day)
            except ValueError as err:
                run("git", "reset", "--hard", "--quiet", remote_main, cwd=root)
                raise SystemExit(f"cannot stamp {path.name}: {err}") from err
            tags.append(entry.tag)
            rel_frag = path.relative_to(root).as_posix()
            page_list = [LISTENERS] if (root / LISTENERS).is_file() else []
            run("git", "add", "--", "CHANGELOG.md", rel_frag, *page_list, cwd=root)
            run("git", "commit", "-m", f"Release {entry.tag}: {entry.title}", "-m", QUIET, cwd=root)
            commit = run("git", "rev-parse", "HEAD", cwd=root)
            created.append((entry, commit))

        notes: List[Tuple[str, str]] = []
        built = ""
        if build and web_stale(root):
            why = build(root)
            if why is None:
                built = commit_build(root)
            else:
                notes.append(("failed", why))
        if not created and not built:
            if report is not None:
                report.extend(notes)
            return []

        pushed = push_main(root, key)
        if pushed.returncode == 0:
            if report is not None:
                report.extend(notes + ([("built", built)] if built else []))
            return created

        # Another PR landed on main while we were stamping; reset to origin/main and retry.
        run("git", "reset", "--hard", "--quiet", remote_main, cwd=root)
        if attempt == attempts:
            err_msg = (pushed.stderr or pushed.stdout).strip()
            raise SystemExit(f"git push failed after {attempts} attempts: {err_msg}\n"
                             f"If GitHub refused {'the release key' if key else 'the push because of a rule, there was no release key'}: "
                             "\"What may reach main\" in docs/agents/shipping.md")

    return []


def _commit_for_entry(entry: Entry, root: Path = HERE) -> Optional[str]:
    """Find the first commit on main that introduced `## vN (` in CHANGELOG.md."""
    done = subprocess.run(
        ["git", "log", "--first-parent", "-m", "--format=%H", "--reverse",
         "-S", f"## {entry.tag} (", "--", "CHANGELOG.md"],
        cwd=root, capture_output=True, text=True,
    )
    if done.returncode != 0:
        return None
    commits = [line.strip() for line in done.stdout.splitlines() if line.strip()]
    return commits[0] if commits else None


def auto_release(root: Path = HERE, day: Optional[date] = None, build: Optional[Callable[[Path], Optional[str]]] = None,
                 key: str = "") -> List[str]:
    """CI entry point: stamp any pending fragments on main, build the new page when its source changed
    (when `build` is given), and publish GitHub Releases.

    When no fragments are pending (e.g. a retry after a publish hiccup, a manual typo fix in
    CHANGELOG.md, or workflow_dispatch), publishes any CHANGELOG.md entries missing on GitHub
    (oldest first, at the commit that introduced each heading) or otherwise syncs the newest entry.
    A push that only changed web/ pushes just the build commit and syncs nothing.

    Raises BuildFailed, after everything else is done, when the build failed: the release is out and the
    old build stays.
    """
    report: List[Tuple[str, str]] = []
    created = stamp_and_push(root=root, day=day, build=build, report=report, key=key)
    messages = _publish_all(created, report, root)
    failed = [why for kind, why in report if kind == "failed"]
    if failed:
        raise BuildFailed(failed[0], messages)
    return messages


def _publish_all(created: List[Tuple[Entry, str]], report: List[Tuple[str, str]], root: Path) -> List[str]:
    messages: List[str] = []
    for kind, what in report:
        if kind == "built":
            messages.append(f"Built the new page into {webbuild.FOLDER}/ (commit {what[:7]})")
    if created:
        for entry, commit in created:
            messages.append(publish(entry, at=commit, cwd=root))
        return messages
    if messages or any(kind == "failed" for kind, _ in report):
        return messages                        # a web-only push: nothing to publish, and nothing else to sync

    changelog_text = (root / "CHANGELOG.md").read_text(encoding="utf-8")
    wrong = problems(changelog_text)
    if wrong:
        raise SystemExit("CHANGELOG.md is malformed: " + "; ".join(wrong))
    entries = parse(changelog_text)
    if not entries:
        return ["No changelog entries to publish."]

    existing = on_github(cwd=root)
    missing = [e for e in reversed(entries) if e.tag not in existing]
    if missing:
        for entry in missing:
            at = _commit_for_entry(entry, root=root)
            messages.append(publish(entry, at=at, cwd=root))
        return messages

    messages.append(publish(entries[0], at=None, cwd=root))
    return messages


def _parse_cli_date(raw: Optional[str]) -> Optional[date]:
    if not raw:
        return None
    try:
        return datetime.strptime(raw, "%d %b %Y").date()
    except ValueError as err:
        raise SystemExit(f"--date must look like '20 Dec 2026', got {raw!r}") from err


def main() -> int:
    parser = argparse.ArgumentParser(description="Check CHANGELOG.md and changelog.d/, and publish GitHub releases.")
    parser.add_argument("command", nargs="?", default="list", choices=["list", "check", "stamp", "auto", "publish", "web-stale"])
    parser.add_argument("version", nargs="?", help="for publish: which version, such as v3 (default: the newest)")
    parser.add_argument("--at", help="for publish: the commit the version was shipped at (default: GitHub's main)")
    parser.add_argument("--date", help="for stamp/auto: override the release date (e.g. '20 Dec 2026')")
    args = parser.parse_args()

    if args.command == "web-stale":            # for the workflow: set Node up only when there is a build to make
        print(f"stale={'true' if web_stale(HERE) or listeners_pending(HERE) else 'false'}")
        return 0

    text = CHANGELOG.read_text(encoding="utf-8")
    wrong = all_problems(text, FRAGMENTS_DIR)
    entries = parse(text)
    pending = fragment_files(FRAGMENTS_DIR)

    for line in wrong:
        print(line)
    if args.command == "check" or wrong:
        if not wrong:
            frag_note = f", {len(pending)} pending fragment{'s' if len(pending) != 1 else ''} in changelog.d/" if pending else ""
            print(f"CHANGELOG.md is fine: {len(entries)} versions, newest {entries[0].tag}{frag_note}")
        return 1 if wrong else 0

    if args.command == "stamp":
        if not pending:
            print("No pending fragments in changelog.d/.")
            return 0
        stamped = stamp_all(CHANGELOG, FRAGMENTS_DIR, existing_tags=_git_tags(HERE), day=_parse_cli_date(args.date), root=HERE)
        for entry in stamped:
            print(f"Stamped {entry.tag} ({entry.date}): {entry.title}")
        return 0

    if args.command == "auto":
        key = os.environ.pop(KEY, "")          # so that no command started from here is handed it
        try:
            lines = auto_release(root=HERE, day=_parse_cli_date(args.date), build=build_web, key=key)
        except BuildFailed as err:
            for line in err.messages:
                print(line)
            print(f"The release is out, but the new page was not built, so {webbuild.FOLDER}/ keeps its old build.\n"
                  f"{err.why}", file=sys.stderr)
            return 1
        for line in lines:
            print(line)
        return 0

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
    if pending:
        print("\nPending fragments in changelog.d/ (assigned a version on merge to main):")
        for path in pending:
            frag = parse_fragment(path.read_text(encoding="utf-8"), path)
            title = frag.title if frag else "(unparsed)"
            print(f"  - {path.name}: {title}")
    missing = [e.tag for e in entries if e.tag not in there]
    if missing:
        print(f"To publish the newest: python3 release.py publish   (missing: {', '.join(missing)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
