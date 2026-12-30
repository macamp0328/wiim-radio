"""Do the roads join up well enough to drive along? Prints the numbers in the README.

python3 -I joins.py <folder of the downloads>
"""

import collections
import heapq
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pack import chain, roads, tie  # noqa: E402
from shp import layer  # noqa: E402

MILE = 1.609344
EARTH = 6371.0


def far(a, b):
    """Kilometres over the ground between two places in degrees. (The map keeps areas true, not lengths.)"""
    la, lb = math.radians(a[1]), math.radians(b[1])
    h = math.sin((lb - la) / 2) ** 2 + math.cos(la) * math.cos(lb) * math.sin(math.radians(b[0] - a[0]) / 2) ** 2
    return 2 * EARTH * math.asin(math.sqrt(h))


def long(q):
    return sum(far(a, b) for a, b in zip(q, q[1:]))


def look(word, lines):
    """How many pieces a set of lines falls into, and how much of the length is in the largest."""
    root = {}

    def top(p):
        while root.setdefault(p, p) != p:
            root[p] = p = root[root[p]]
        return p

    for q in lines:
        root[top(q[0])] = top(q[-1])
    size = collections.Counter()
    for q in lines:
        size[top(q[0])] += long(q)
    whole = sum(size.values())
    ends = collections.Counter(p for q in lines for p in (q[0], q[-1]))
    print(
        f"  {word}: {whole / MILE:,.0f} miles, {len(size)} pieces, {size.most_common(1)[0][1] / whole:.1%} of the length in the"
        f" largest, {sum(n == 1 for n in ends.values())} loose ends"
    )


def way(graph, a, b):
    best, came, todo = {a: 0.0}, {}, [(0.0, a)]
    while todo:
        d, p = heapq.heappop(todo)
        if p == b:
            break
        if d > best[p]:
            continue
        for q, cost, real, kind in graph[p]:
            if d + cost < best.get(q, 1e18):
                best[q] = d + cost
                came[q] = (p, real, kind)
                heapq.heappush(todo, (d + cost, q))
    if b not in came:
        return None
    total, kinds = 0.0, collections.Counter()
    while b != a:
        b, real, kind = came[b]
        total += real
        kinds[kind] += real
    return total / MILE, {k: f"{v / total:.0%}" for k, v in kinds.items()}


def main(folder):
    given = chain(roads(folder))
    tied, ties = tie(given)
    lines = chain(tied)
    ties.sort()
    for word, some in (("as they come", given), ("loose ends tied to the road within 300 m", lines)):
        print(word)
        look("interstates alone", [q for k, q in some if k == "interstate"])
        look("with US highways", [q for k, q in some if k != "state"])
        look("with large state roads (all that is drawn)", [q for _, q in some])
    at = [round(ties[int(len(ties) * s)] * 1000, 1) for s in (0.5, 0.9, 0.99)]
    print(
        f"{len(ties)} ties: half within {at[0]} m, 90% within {at[1]} m, 99% within {at[2]} m, longest {ties[-1] * 1000:.0f} m"
    )
    graph = collections.defaultdict(list)
    for kind, q in lines:
        real = long(q)
        # A slower road costs more, so that a trip goes by the interstate, as a driver's would.
        cost = real * {"interstate": 1.0, "federal": 1.35, "state": 1.6}[kind]
        graph[q[0]].append((q[-1], cost, real, kind))
        graph[q[-1]].append((q[0], cost, real, kind))
    places = {
        "Chapel Hill": (-79.056, 35.913),
        "New York": (-74.006, 40.713),
        "Los Angeles": (-118.243, 34.052),
        "Pittsburgh": (-79.996, 40.441),
        "Philadelphia": (-75.165, 39.953),
        "Seattle": (-122.332, 47.606),
    }
    at = {name: min(graph, key=lambda p: far(p, spot)) for name, spot in places.items()}
    for name in list(places)[1:]:
        got = way(graph, at["Chapel Hill"], at[name])
        print(f"Chapel Hill to {name}:", f"{got[0]:,.0f} miles, {got[1]}" if got else "NO WAY THROUGH")
    whole = collections.Counter()
    for a, parts in layer(folder, "ne_10m_roads_north_america"):
        if a["class"] == "Interstate" and a["country"] == "United States":
            for n in a["number"].replace("/", " ").replace(",", " ").split():
                whole[n] += sum(long(q) for q in parts) / MILE
    print({n: round(whole[n]) for n in ("40", "95", "80", "10", "5")})


if __name__ == "__main__":
    main(sys.argv[1])
