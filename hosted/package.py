"""Make the Lambda bundle: `hosted/` and `onair/`, and nothing to install.

    python3 -m hosted.package

writes hosted/build/onair-hosted.zip (what deploy.py uploads) and the same files, to look at, in
hosted/build/bundle/. boto3 is not in it: the Lambda runtime has it.
"""
import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path
from typing import List, Optional

from tools import release

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "hosted" / "build"
PACKAGES = ("onair", "hosted")
LEFT_OUT = ("hosted/tests/", "hosted/build/", "hosted/package.py", "hosted/local.py", "hosted/deploy.py",
            "hosted/check_site.py")
VERSION = "hosted/version.json"        # written into the bundle: what /api/version says


def sources(root: Path = ROOT) -> List[str]:
    """What goes in the bundle, as paths from `root`."""
    found = (path.relative_to(root).as_posix() for package in PACKAGES for path in (root / package).rglob("*.py"))
    return sorted(rel for rel in found if not rel.startswith(LEFT_OUT))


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


def build(out: Path = BUILD, root: Path = ROOT) -> Path:
    """Write out/bundle/ and out/onair-hosted.zip afresh. Returns the zip."""
    bundle, packed = out / "bundle", out / "onair-hosted.zip"
    shutil.rmtree(bundle, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(packed, "w", zipfile.ZIP_DEFLATED) as archive:
        files = [(rel, (root / rel).read_bytes()) for rel in sources(root)]
        files.append((VERSION, json.dumps(version(root), ensure_ascii=False).encode("utf-8")))
        for rel, data in files:
            (bundle / rel).parent.mkdir(parents=True, exist_ok=True)
            (bundle / rel).write_bytes(data)
            info = zipfile.ZipInfo(rel)                    # dated 1980, so the same code makes the same zip
            info.external_attr = 0o100644 << 16            # Lambda cannot read a file that is not readable by all
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)
    return packed


def main(argv: Optional[List[str]] = None) -> int:
    packed = build()
    print(f"{packed.relative_to(ROOT)}: {len(sources())} files, {packed.stat().st_size // 1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
