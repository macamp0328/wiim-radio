"""Make the Lambda bundle: `hosted/` and `onair/`, and nothing to install.

    python3 -m hosted.package

writes hosted/build/onair-hosted.zip (what deploy.py uploads) and the same files, to look at, in
hosted/build/bundle/. Beside it onair-poller.zip, for the poller and the refresher: only what they run, and no version,
so that AWS leaves them running through a deploy that changes nothing of theirs (`poller_key`). boto3 is not in it: the Lambda runtime has it.
"""
import hashlib
import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path
from typing import Dict, List, Mapping, Optional, Tuple

from tools import release

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "hosted" / "build"
PACKAGES = ("onair", "hosted")
LEFT_OUT = ("hosted/tests/", "hosted/build/", "hosted/wrangler/", "hosted/package.py", "hosted/local.py", "hosted/deploy.py",
            "hosted/autodeploy.py", "hosted/check_site.py", "hosted/totals.py")
NOT_POLLING = ("hosted/api.py", "hosted/auth.py")     # only the API runs these
POLLER_ZIP, POLLER_KEY = "onair-poller.zip", "poller-"     # its name here, and how its names in the bucket begin
VERSION = "hosted/version.json"        # written into the bundle: what /api/version says
RECORD = "build.json"                  # written beside the page: which code is live, for anyone to read (no password)
TEMPLATE = "hosted/template.yaml"
PROXY = ("web/functions", "web/wrangler.jsonc")     # goes to Cloudflare with the page, and is not in its build


def sources(root: Path = ROOT) -> List[str]:
    """What goes in the bundle, as paths from `root`."""
    found = (path.relative_to(root).as_posix() for package in PACKAGES for path in (root / package).rglob("*.py"))
    return sorted(rel for rel in found if not rel.startswith(LEFT_OUT))


def poller_sources(root: Path = ROOT) -> List[str]:
    """What goes in the poller's own bundle."""
    return [rel for rel in sources(root) if rel not in NOT_POLLING]


def version(root: Path = ROOT) -> dict:
    """Which code is being packed: its commit, and the newest entry of the change log beside it.
    Whatever cannot be read is left out, as in a copy with no .git folder."""
    found = {}
    try:
        newest = max(release.parse((root / "CHANGELOG.md").read_text(encoding="utf-8")), key=lambda e: e.version)
        found.update(name=newest.tag, date=newest.date, title=newest.title)
    except (OSError, ValueError):
        pass
    try:
        commit = subprocess.run(["git", "-C", str(root), "rev-parse", "--short", "HEAD"],
                                capture_output=True, text=True, timeout=5).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        commit = ""
    if commit:
        found["commit"] = commit
    return found


def _name(files: Dict[str, Path]) -> str:
    """One short name for these files: another as soon as a byte or a path of them is."""
    lines = (f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {rel}\n" for rel, path in sorted(files.items()))
    return hashlib.sha256("".join(lines).encode("utf-8")).hexdigest()[:16]


def api_id(root: Path = ROOT) -> str:
    """Names all that the AWS half is made of: the files of the bundle and the template. Not the version in the
    bundle, which is another for every commit."""
    return _name({rel: root / rel for rel in [*sources(root), TEMPLATE]})


def poller_key(root: Path = ROOT) -> str:
    """The name of the poller's bundle in the bucket, by what is in it: the same until a file of it changes, whatever
    the commit. A new instance of the poller has another address, and WNXP may take it for a new listener (README.md, "A stream
    that opens with an advert"). So one is not made for nothing."""
    return f"{POLLER_KEY}{_name({rel: root / rel for rel in poller_sources(root)})}.zip"


def page_id(page: Path, root: Path = ROOT) -> str:
    """Names all that the Cloudflare half is made of: the built page, and the proxy as it is written."""
    files = {f"page/{path.relative_to(page).as_posix()}": path for path in page.rglob("*")
             if path.is_file() and path != page / RECORD}
    for start in PROXY:
        found = [root / start] if (root / start).is_file() else (root / start).rglob("*")
        files.update((path.relative_to(root).as_posix(), path) for path in found if path.is_file())
    return _name(files)


def record(page: Path, root: Path = ROOT, api: Optional[str] = None) -> dict:
    """Write the page's RECORD: the version and its date (the page shows them, #573), the commit, and what each half is made of. `api` is what AWS runs, when that is not
    this commit's ("" when nobody knows)."""
    commit = subprocess.run(["git", "-C", str(root), "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    found = {**release.newest_version(root), "commit": commit, "api": api_id(root) if api is None else api, "source": release.web_source(root),
             "page": page_id(page, root)}
    (page / RECORD).write_text(json.dumps(found, indent=1) + "\n", encoding="utf-8")
    return found


def _pack(packed: Path, files: List[Tuple[str, bytes]]) -> None:
    with zipfile.ZipFile(packed, "w", zipfile.ZIP_DEFLATED) as archive:
        for rel, data in files:
            info = zipfile.ZipInfo(rel)                    # dated 1980, so the same code makes the same zip
            info.external_attr = 0o100644 << 16            # Lambda cannot read a file that is not readable by all
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)


def build(out: Path = BUILD, root: Path = ROOT, more: Optional[Mapping[str, str]] = None) -> Path:
    """Write out/bundle/, out/onair-hosted.zip and, beside it, the poller's POLLER_ZIP afresh. Returns the first zip.
    `more` goes in the version."""
    bundle, packed = out / "bundle", out / "onair-hosted.zip"
    shutil.rmtree(bundle, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    files = [(rel, (root / rel).read_bytes()) for rel in sources(root)]
    _pack(out / POLLER_ZIP, [(rel, data) for rel, data in files if rel not in NOT_POLLING])
    files.append((VERSION, json.dumps({**version(root), **(more or {})}, ensure_ascii=False).encode("utf-8")))
    for rel, data in files:
        (bundle / rel).parent.mkdir(parents=True, exist_ok=True)
        (bundle / rel).write_bytes(data)
    _pack(packed, files)
    return packed


def main(argv: Optional[List[str]] = None) -> int:
    packed = build()
    print(f"{packed.relative_to(ROOT)}: {len(sources())} files, {packed.stat().st_size // 1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
