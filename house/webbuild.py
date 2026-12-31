"""The built new page (web/ -> house/static/next/): which source it was built from, and whether it is whole.

The Mac has no Node, so it never builds anything. GitHub's `Auto Release` builds `web/` and commits the
result in `house/static/next/`, in the commit it already pushes; pull requests never commit built files.
This module is the one place that knows the shape of that folder, for the three that need it:

  - tools/release.py   builds, installs the build here, and writes `build.json` (the stamp)
  - house/service.py   sees from git alone whether a merge still has its build coming
  - house/dashboard.py serves the folder; tests/test_next.py checks it is whole (`service.preflight` runs that)

The stamp, `build.json`, says which source the files came from, and holds the checksum of every file, so
a half-copied, hand-edited or leftover folder is found. A folder with no `build.json` is valid too (a build
copied there by hand while trying the page). `problems` also calls an empty or missing folder valid, since
there is nothing in it to be wrong; the dashboard answers that with its "page is missing" words, and
tests/test_next.py refuses it for a committed version, because this folder is the front page.

Standard library only. Kept parseable by macOS /usr/bin/python3 (3.9), like service.py, which imports it.
"""
import hashlib
import json
import re
import shutil
from pathlib import Path
from typing import Dict, List, Optional

FOLDER = "house/static/next"           # inside the repository, relative to its root
STAMP = "build.json"                   # in that folder: written by the release, never by hand
KEEP = (".gitkeep",)                   # in that folder always, so it exists in a fresh clone and in a bare copy
SOURCE_PATHS = ("web", ".node-version")   # what a build is made from: the page's source, and the Node that builds it
ENTRY = "index.html"
LINK = re.compile(r"""\b(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')""", re.I)
CSS_URL = re.compile(r"""url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)""", re.I)


def source_id(listing: str) -> str:
    """Names the source of a build from `git ls-tree <commit> -- web .node-version`, whose lines hold the
    object names of those two (a tree and a file), so it changes exactly when anything in web/ does.
    "" when the commit has no web/ at all, which is a commit with nothing to build."""
    lines = sorted(line.strip() for line in listing.splitlines() if line.strip())
    if not any(line.endswith("\tweb") for line in lines):
        return ""
    return hashlib.sha256("\n".join(lines).encode("utf-8")).hexdigest()[:16]


def stamp_source(stamp_text: str) -> str:
    """The source a `build.json` says its files were built from, or "" when it says nothing usable."""
    try:
        data = json.loads(stamp_text)
    except ValueError:
        return ""
    source = data.get("source") if isinstance(data, dict) else None
    return source if isinstance(source, str) else ""


def is_stale(listing: str, stamp_text: str) -> bool:
    """Is the committed build older than the source? False when there is no web/ to build."""
    wanted = source_id(listing)
    return bool(wanted) and wanted != stamp_source(stamp_text)


def checksum(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def built_files(folder: Path) -> Dict[str, str]:
    """Every built file in `folder` (not the stamp, not dotfiles) and its checksum, by path with `/`."""
    found: Dict[str, str] = {}
    for path in sorted(folder.rglob("*")):
        rel = path.relative_to(folder)
        if path.is_file() and not any(part.startswith(".") for part in rel.parts) and rel.as_posix() != STAMP:
            found[rel.as_posix()] = checksum(path)
    return found


def install(dist: Path, folder: Path, source: str, commit: str = "", version: Optional[Dict[str, str]] = None) -> int:
    """Replace what is in `folder` with the build in `dist` and write its stamp. Returns the file count.
    `version` is the newest version of the change log and its date, which the page shows on "What changed" (#573).
    Refuses (ValueError) a `dist` with no entry page, before touching `folder`."""
    if not (dist / ENTRY).is_file():
        raise ValueError(f"{dist} has no {ENTRY}: the build did not produce a page")
    folder.mkdir(parents=True, exist_ok=True)
    for child in folder.iterdir():
        if child.name in KEEP:
            continue
        if child.is_dir() and not child.is_symlink():
            shutil.rmtree(child)
        else:
            child.unlink()
    for item in dist.iterdir():
        if item.is_dir():
            shutil.copytree(item, folder / item.name, symlinks=False)
        else:
            shutil.copy2(item, folder / item.name)
    files = built_files(folder)
    stamp = {**(version or {}), "source": source, "commit": commit, "files": files}
    (folder / STAMP).write_text(json.dumps(stamp, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    return len(files)


def _references(text: str, pattern: "re.Pattern") -> List[str]:
    return [next(g for g in match.groups() if g is not None) for match in pattern.finditer(text)]


def _local(reference: str) -> Optional[str]:
    """The file a link names, when it names one in the same folder tree: not a web address, an anchor, a data URL."""
    ref = reference.strip().split("#", 1)[0].split("?", 1)[0]
    if not ref or re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", ref) or ref.startswith("//"):
        return None
    return ref


def problems(folder: Path) -> List[str]:
    """What is wrong with a built folder, in words. Empty when it is whole, and when it is empty or
    missing (nothing in it to be wrong). Offline, and the same in a bare copy with no `.git`."""
    if not folder.is_dir():
        return []
    folder = root = folder.resolve()           # one spelling of the path (a temp folder on macOS has two)
    listed = {p.name for p in folder.iterdir()} - set(KEEP)
    if not listed:
        return []
    wrong: List[str] = []

    def inside(rel: str, base: Path) -> Optional[Path]:
        target = (base / rel).resolve()
        return target if target == root or root in target.parents else None

    entry = folder / ENTRY
    if not entry.is_file():
        return [f"{FOLDER}/{ENTRY} is missing, but the folder holds other files"]
    stamp = folder / STAMP
    if stamp.is_file():
        try:
            data = json.loads(stamp.read_text(encoding="utf-8"))
            listed_files = data["files"]
            if not isinstance(listed_files, dict):
                raise TypeError
        except (ValueError, KeyError, TypeError, OSError):
            wrong.append(f"{FOLDER}/{STAMP} cannot be read")
            listed_files = {}
        for rel, wanted in sorted(listed_files.items()):
            path = inside(rel, folder)
            if path is None or not path.is_file():
                wrong.append(f"{FOLDER}/{STAMP} lists {rel}, which is missing")
            elif checksum(path) != wanted:
                wrong.append(f"{FOLDER}/{rel} is not what the release built (its checksum differs from {STAMP})")
    # Every file the entry page names, and every file the style sheets it names name in turn.
    queue = [entry]
    seen = set()
    while queue:
        page = queue.pop()
        if page in seen:
            continue
        seen.add(page)
        try:
            text = page.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        refs = _references(text, LINK) if page.suffix == ".html" else _references(text, CSS_URL) if page.suffix == ".css" else []
        for reference in refs:
            rel = _local(reference)
            if rel is None:
                continue
            shown = page.relative_to(folder).as_posix()
            if rel.startswith("/"):
                wrong.append(f"{shown} names {reference}, an absolute path: a build's links are relative to its folder")
                continue
            target = inside(rel, page.parent)
            if target is None:
                wrong.append(f"{shown} names {reference}, which is outside the folder")
            elif not target.is_file():
                wrong.append(f"{shown} names {reference}, which is missing")
            elif target.suffix in (".html", ".css"):
                queue.append(target)
    return wrong
