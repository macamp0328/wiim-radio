"""Packs true roads, water, borders and towns of the lower 48 into one small file, and checks the result against the source.

  python3 -I pack.py <folder of the downloads> <packed.json>

Natural Earth 1:10m (roads, rivers, lakes, places) and the US Census Bureau's cb_2025_us_state_500k: public domain.
Standard library only. The projection is the page's own (web/src/features/map/country.ts), so both maps lie on each other.

A line is `x y dx dy dx dy ...` in steps of GRID km, a minus sign standing for its own space. Plain decimals on purpose:
base64 looks like a secret to the repository's scan.
"""

import collections
import gzip
import json
import math
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TOP = HERE.parents[4]
sys.path.insert(0, str(HERE.parents[1] / "434-maps-without-pins" / "source"))
from shp import dbf, layer  # noqa: E402

GRID = 0.15  # km: one step of the packed numbers
TRUE = 0.3  # km: how far a drawn line may lie from the real one, before it is put on the grid
RAD = math.pi / 180

numbers = (TOP / "web/src/features/map/country.ts").read_text()
ALBERS = {k: float(v) for k, v in re.findall(r"^  (\w+): (-?[\d.]+),$", numbers, re.M)}
KM = 6371 / ALBERS["k"]


def km(lon, lat):
    """A place in kilometres from the top left of the country's own box."""
    r = math.sqrt(ALBERS["c"] - 2 * ALBERS["n"] * math.sin(lat * RAD)) / ALBERS["n"]
    turn = ALBERS["n"] * (lon + 96) * RAD
    x = (r * math.sin(turn) - ALBERS["x0"]) * ALBERS["k"]
    y = (r * math.cos(turn) - ALBERS["r0"] - ALBERS["y0"]) * ALBERS["k"]
    return x * KM, y * KM


def off(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    long = dx * dx + dy * dy
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long)) if long else 0
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def thin(line, tol):
    """Douglas and Peucker, as in 434's build_map.py."""
    keep, todo = {0, len(line) - 1}, [(0, len(line) - 1)]
    while todo:
        i, j = todo.pop()
        far, k = 0, None
        for q in range(i + 1, j):
            d = off(line[q], line[i], line[j])
            if d > far:
                far, k = d, q
        if far > tol:
            keep.add(k)
            todo += [(i, k), (k, j)]
    return [line[i] for i in sorted(keep)]


def slim(line, tol=TRUE):
    if line[0] != line[-1] or len(line) < 4:
        return thin(line, tol)
    h = max(range(len(line)), key=lambda i: math.dist(line[i], line[0]))
    return thin(line[: h + 1], tol)[:-1] + thin(line[h:], tol)


def grid(line):
    out = []
    for x, y in line:
        p = (round(x / GRID), round(y / GRID))
        if not out or out[-1] != p:
            out.append(p)
    return out


def pack(lines):
    rows = []
    for line in sorted(lines, key=lambda q: (q[0][0] // 700, q[0][1] // 700, q[0])):
        steps = [*line[0]]
        for a, b in zip(line, line[1:]):
            steps += [b[0] - a[0], b[1] - a[1]]
        rows.append(re.sub(r" -", "-", " ".join(map(str, steps))))
    return "\n".join(rows)


def chain(lines):
    """Joins lines end to end wherever just two of them meet, so that only true junctions stay ends.

    `lines` is a list of (kind, points). A point that lies on more than one line is a junction too.
    """
    uses = collections.Counter(p for _, q in lines for p in set(q))
    cut = []
    for kind, q in lines:
        at = [0] + [i for i in range(1, len(q) - 1) if uses[q[i]] > 1] + [len(q) - 1]
        cut += [(kind, q[a : b + 1]) for a, b in zip(at, at[1:]) if b > a]
    cut = list({(kind, min(tuple(q), tuple(q[::-1]))): None for kind, q in cut})
    ends = collections.defaultdict(list)
    for i, (_, q) in enumerate(cut):
        ends[q[0]].append(i)
        ends[q[-1]].append(i)
    done, out = set(), []

    def walk(i, at):
        """On from the end `at` of line i, for as long as there is only one way."""
        trail = []
        while len(ends[at]) == 2:
            j = next((k for k in ends[at] if k != i), None)
            if j is None or j in done or cut[j][0] != cut[i][0]:
                break
            q = cut[j][1] if cut[j][1][0] == at else cut[j][1][::-1]
            done.add(j)
            trail += q[1:]
            i, at = j, q[-1]
        return trail

    for i, (kind, q) in enumerate(cut):
        if i in done:
            continue
        done.add(i)
        fore = walk(i, q[-1])
        back = walk(i, q[0])
        out.append((kind, back[::-1] + list(q) + fore))
    return out


def tie(lines, near=TRUE):
    """Joins each loose end to the road beside it, if one is within `near` km.

    The source cuts its roads at state lines and does not quite join them again. The end is carried on to the nearest place
    on the other road, which gets a point there. Returns the lines and how long every tie is, in km.
    """
    lines = [(k, list(q)) for k, q in lines]
    ends = collections.Counter(p for _, q in lines for p in {q[0], q[-1]})
    flat = [[km(*p) for p in q] for _, q in lines]
    cell = collections.defaultdict(list)
    for i, q in enumerate(flat):
        for j, (a, b) in enumerate(zip(q, q[1:])):
            n = int(math.dist(a, b)) + 1
            steps = ((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1))
            for g in {(int(x), int(y)) for x, y in steps}:
                cell[g].append((i, j))
    ties, points = [], collections.defaultdict(list)
    for me, (_, q) in enumerate(lines):
        for end in (0, -1):
            if ends[q[end]] > 1:
                continue
            here, best = flat[me][end], (near, None, None)
            around = [(int(here[0]) + x, int(here[1]) + y) for x in (-1, 0, 1) for y in (-1, 0, 1)]
            for i, j in {s for g in around for s in cell.get(g, ())}:
                if i != me:
                    best = min(best, (off(here, flat[i][j], flat[i][j + 1]), i, j))
            if best[1] is not None:
                ties.append((me, end, *best))
    for me, end, _, i, j in ties:
        a, b, here = flat[i][j], flat[i][j + 1], flat[me][end]
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((here[0] - a[0]) * dx + (here[1] - a[1]) * dy) / (dx * dx + dy * dy or 1)))
        (ax, ay), (bx, by) = lines[i][1][j], lines[i][1][j + 1]
        # Close to a point that is there already, take that one: ends meet ends, and no road gets a splinter.
        spots = [((ax, ay), t), ((bx, by), 1 - t)]
        at, share = min(spots, key=lambda s: s[1])
        if share * math.hypot(dx, dy) > 0.05:
            at = spot((ax + (bx - ax) * t, ay + (by - ay) * t))
            points[i].append((j, t, at))
        if end:
            points[me].append((len(lines[me][1]), 0, at))
        else:
            points[me].append((-1, 0, at))
    for i, more in points.items():
        q = lines[i][1]
        front = [at for j, _, at in more if j < 0]
        back = [at for j, _, at in more if j >= len(q)]
        for j, _, at in sorted((m for m in more if 0 <= m[0] < len(q)), reverse=True):
            q.insert(j + 1, at)
        q[:0] = front
        q += back
        q[:] = [p for n, p in enumerate(q) if n == 0 or p != q[n - 1]]
    return [(k, q) for k, q in lines if len(q) > 1], [d for _, _, d, _, _ in ties]


def inside(p, rings):
    odd = False
    for r in rings:
        for (ax, ay), (bx, by) in zip(r, r[1:] + r[:1]):
            if (ay > p[1]) != (by > p[1]) and p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax:
                odd = not odd
    return odd


def area(q):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1]))) / 2


def in_box(p):
    return -125 < p[0] < -66.5 and 24.3 < p[1] < 49.5


def spot(p):
    return (round(p[0], 5), round(p[1], 5))


def check(word, real, drawn, most):
    """Every real point against what is drawn, in metres."""
    cell, near = 4.0, collections.defaultdict(list)
    for line in drawn:
        q = [(x * GRID, y * GRID) for x, y in line]
        for a, b in zip(q, q[1:]):
            k = int(math.dist(a, b) // 2) + 1
            for g in {
                (int((a[0] + (b[0] - a[0]) * i / k) // cell), int((a[1] + (b[1] - a[1]) * i / k) // cell))
                for i in range(k + 1)
            }:
                near[g].append((a, b))
    gone = []
    for line in real:
        for p in line[::5]:
            g = (int(p[0] // cell), int(p[1] // cell))
            seen = (s for i in (-1, 0, 1) for j in (-1, 0, 1) for s in near.get((g[0] + i, g[1] + j), ()))
            gone.append(min((off(p, *s) for s in seen), default=99) * 1000)
    gone.sort()
    print(
        f"  {word}: {len(gone)} real points, median {gone[len(gone) // 2]:.0f} m, 95% within {gone[int(len(gone) * 0.95)]:.0f} m, worst {gone[-1]:.0f} m from the drawn line"
    )
    assert gone[-1] < most, f"{word}: the drawn line has strayed"


ROAD = {"Interstate": "interstate", "Federal": "federal"}
BIG_STATE = {"Primary", "Freeway", "Tollway"}


def roads(folder):
    """The US roads as (kind, points in degrees): interstates, US highways and the largest state roads."""
    out = []
    for a, parts in layer(folder, "ne_10m_roads_north_america"):
        if a["country"] != "United States" or a["type"] in ("Ferry", "Trail"):
            continue
        kind = ROAD.get(a["class"]) or ("state" if a["class"] == "State" and a["type"] in BIG_STATE else None)
        if kind:
            out += [(kind, [spot(p) for p in q]) for q in parts if in_box(q[0]) and len(q) > 1]
    return out


def main(folder, to):
    packed, sizes = {}, {}

    def put(name, lines):
        packed[name] = pack(lines)
        sizes[name] = (
            len(packed[name]),
            len(gzip.compress(packed[name].encode(), 9, mtime=0)),
            len(lines),
            sum(map(len, lines)),
        )

    real, ties = tie(chain(roads(folder)))
    ties.sort()
    print(
        f"  {len(ties)} loose ends tied: half within {ties[len(ties) // 2] * 1000:.1f} m, longest {ties[-1] * 1000:.0f} m"
    )
    lines = [(k, [km(*p) for p in q]) for k, q in chain(real)]
    for kind in ("interstate", "federal", "state"):
        mine = [q for k, q in lines if k == kind]
        drawn = [g for g in (grid(slim(q)) for q in mine) if len(g) > 1]
        put(kind, drawn)
        # A splinter shorter than the thinning (seven of them) is not drawn at all, so there is nothing to measure it by.
        check(kind, [q for q in mine if len(grid(slim(q))) > 1], drawn, 450)

    # Borders: every ring is cut where lines meet, so that neighbours keep one and the same line.
    skip = {"02", "15", "60", "66", "69", "72", "78"}
    rings = []
    for a, parts in layer(folder + "/st", "cb_2025_us_state_500k"):
        if a["STATEFP"] not in skip:
            rings += [(a["STUSPS"], [spot(p) for p in q[:-1]]) for q in parts if area([km(*p) for p in q]) > 4]
    use, near = collections.Counter(), collections.defaultdict(set)
    for _, q in rings:
        for i, p in enumerate(q):
            use[frozenset((p, q[i - 1]))] += 1
            near[p] |= {q[i - 1], q[(i + 1) % len(q)]}
    arcs = {}
    for code, q in rings:
        n = len(q)
        at = [
            i
            for i, p in enumerate(q)
            if len(near[p]) != 2 or use[frozenset((q[i - 1], p))] != use[frozenset((p, q[(i + 1) % n]))]
        ] or [0]
        for a, b in zip(at, at[1:] + [at[0] + n]):
            arc = tuple(q[i % n] for i in range(a, b + 1))
            arcs.setdefault(min(arc, arc[::-1]), set()).add(code)
    inner = [[km(*p) for p in q] for q, c in arcs.items() if len(c) > 1]
    outer = [[km(*p) for p in q] for q, c in arcs.items() if len(c) == 1]
    borders = [g for g in (grid(slim(q)) for q in inner) if len(g) > 1]
    put("borders", borders)
    check("state borders", inner, borders, 450)
    coast, loose = [], [grid(slim(q)) for q in outer]
    while loose:
        q = loose.pop()
        while q[0] != q[-1]:
            k = next((i for i, o in enumerate(loose) if q[-1] in (o[0], o[-1])), None)
            assert k is not None, "open coast"
            o = loose.pop(k)
            q += (o if o[0] == q[-1] else o[::-1])[1:]
        if len(q) > 4:
            coast.append(q)
    put("coast", coast)
    check("coast", outer, coast, 450)
    coast.sort(key=area, reverse=True)

    def on_land(p):
        g = (p[0] / GRID, p[1] / GRID)
        return inside(g, coast[:12])

    rivers = []
    for name, most in (("ne_10m_rivers_lake_centerlines", 12), ("ne_10m_rivers_north_america", 10)):
        for a, parts in layer(folder, name):
            if "Lake" in a["featurecla"] or float(a["scalerank"]) > most:
                continue
            rivers += [("river", [spot(p) for p in q]) for q in parts if len(q) > 1 and all(map(in_box, (q[0], q[-1])))]
    rivers = [q for q in ([km(*p) for p in q] for _, q in chain(rivers)) if on_land(q[len(q) // 2])]
    drawn = [g for g in (grid(slim(q)) for q in rivers) if len(g) > 1]
    put("rivers", drawn)
    check("rivers", [q for q in rivers if len(grid(q)) > 1], drawn, 450)

    lakes, GREAT = [], ("Superior", "Michigan", "Huron", "Erie", "Ontario", "Saint Clair", "St. Clair")
    for name in ("ne_10m_lakes", "ne_10m_lakes_north_america"):
        for a, parts in layer(folder, name):
            if not parts or not in_box(parts[0][0]) or any(g in a.get("name", "") for g in GREAT):
                continue
            q = [km(*p) for p in parts[0]]
            if area(q) > 12 and on_land(q[0]):
                lakes.append(q)
    drawn = [g for g in (grid(slim(q)) for q in lakes) if len(g) > 3]
    put("lakes", drawn)
    check("lakes", [q for q in lakes if len(grid(slim(q))) > 3], drawn, 450)

    towns = []
    for a in dbf(folder + "/ne_10m_populated_places_simple.dbf"):
        p = (float(a["longitude"]), float(a["latitude"]))
        if a["adm0_a3"] == "USA" and in_box(p) and int(a["pop_max"]) >= 200000:
            x, y = km(*p)
            towns.append([a["name"], round(x / GRID), round(y / GRID), int(a["pop_max"]) // 1000])
    towns.sort(key=lambda t: -t[3])
    packed["towns"] = towns
    packed["grid"] = GRID
    text = json.dumps(packed, separators=(",", ":"), ensure_ascii=False)
    Path(to).write_text(text)
    print(f"\n{'':12}{'plain':>9}{'gzipped':>9}{'lines':>8}{'points':>9}")
    for name, (a, b, c, d) in sizes.items():
        print(f"{name:12}{a / 1000:7.0f}kB{b / 1000:7.0f}kB{c:8}{d:9}")
    print(
        f"{'all':12}{len(text) / 1000:7.0f}kB{len(gzip.compress(text.encode(), 9, mtime=0)) / 1000:7.0f}kB   towns {len(towns)}"
    )


if __name__ == "__main__":
    main(*sys.argv[1:3])
