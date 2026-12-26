"""Says which stations on the local NPR list (#38) no longer answer. Run by hand, never in CI.

    python3 -m tools.check_local            every entry
    python3 -m tools.check_local KCFR WUNC  only these

Each stream is asked for as Chrome on Android and Safari on iPhone would ask, followed to the end, and
must stay on https and send sound. A visitor in the state of a station that fails here gets a key that
does not play: find the station's new address on its own site, or take the entry out of the list.
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable, List, Optional

from hosted import check_site
from tools import try_station

LIST = Path(__file__).resolve().parent.parent / "web" / "src" / "api" / "local" / "stations.json"


def wrong_with(url: str, get: Optional[check_site.Fetch] = None) -> str:
    """What is wrong with this stream, or "". Asked twice before it is said: a server can miss once."""
    wrong = ""
    for _ in range(2):
        ask = get or try_station.Web().get          # Python's connection, curl where only that can
        for name, agent in check_site.BROWSERS:
            wrong = check_site.stream(url, ask, agent)
            if wrong:
                wrong = f"{name}: {wrong}"
                break
        else:
            return ""
    return wrong


def report(stations: List[dict], check: Callable[[str], str] = wrong_with,
           say: Callable[[str], None] = print) -> int:
    """One line for each station that fails, then a count. The number that failed."""
    with ThreadPoolExecutor(8) as pool:
        found = list(pool.map(lambda st: check(st["url"]), stations))
    failed = 0
    for st, wrong in zip(stations, found):
        if wrong:
            failed += 1
            say(f"{st['call']:6} {st['city']}: {wrong}\n       {st['url']}  (last checked {st['checked']})")
    say(f"{len(stations) - failed} of {len(stations)} answer.")
    return failed


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m tools.check_local", description=__doc__.splitlines()[0])
    parser.add_argument("calls", nargs="*", metavar="CALL", help="call letters; left out, every entry")
    args = parser.parse_args(argv)
    stations = json.loads(LIST.read_text(encoding="utf-8"))["stations"]
    if args.calls:
        wanted = {call.upper() for call in args.calls}
        unknown = wanted - {st["call"] for st in stations}
        if unknown:
            parser.error(f"not on the list: {', '.join(sorted(unknown))}")
        stations = [st for st in stations if st["call"] in wanted]
    return 1 if report(stations) else 0


if __name__ == "__main__":
    sys.exit(main())
