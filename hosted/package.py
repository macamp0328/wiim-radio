"""Make the Lambda bundle: `hosted/` and `onair/`, and nothing to install.

    python3 -m hosted.package

writes hosted/build/bundle/ (what template.yaml deploys) and the same files as
hosted/build/onair-hosted.zip. boto3 is not in it: the Lambda runtime has it.
"""
import shutil
import sys
import zipfile
from pathlib import Path
from typing import List, Optional

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "hosted" / "build"
PACKAGES = ("onair", "hosted")
LEFT_OUT = ("hosted/tests/", "hosted/build/", "hosted/package.py")


def sources(root: Path = ROOT) -> List[str]:
    """What goes in the bundle, as paths from `root`."""
    found = (path.relative_to(root).as_posix() for package in PACKAGES for path in (root / package).rglob("*.py"))
    return sorted(rel for rel in found if not rel.startswith(LEFT_OUT))


def build(out: Path = BUILD, root: Path = ROOT) -> Path:
    """Write out/bundle/ and out/onair-hosted.zip afresh. Returns the zip."""
    bundle, packed = out / "bundle", out / "onair-hosted.zip"
    shutil.rmtree(bundle, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(packed, "w", zipfile.ZIP_DEFLATED) as archive:
        for rel in sources(root):
            data = (root / rel).read_bytes()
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
