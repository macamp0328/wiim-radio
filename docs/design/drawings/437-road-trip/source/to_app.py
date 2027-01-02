"""Writes the packed roads (pack.py) as the page's own file, web/src/features/road/land.txt.

  python3 -I to_app.py <packed.json>

One section a layer, under a line that starts with "# ". A line of numbers is one road, as pack.py says; a town is its
name, then x, y and how many thousand live there.
"""

import json
import sys
from pathlib import Path

LAYERS = ("coast", "borders", "lakes", "rivers", "interstate", "federal", "state")
packed = json.loads(Path(sys.argv[1]).read_text())
parts = [f"# {name}\n{packed[name].strip()}\n" for name in LAYERS]
parts.append("# towns\n" + "".join(f"{name} {x} {y} {k}\n" for name, x, y, k in packed["towns"]))
to = Path(__file__).resolve().parents[5] / "web/src/features/road/land.txt"
to.write_text("".join(parts))
print(f"{to}: {to.stat().st_size / 1000:.0f} kB, on a grid of {packed['grid']} km")
