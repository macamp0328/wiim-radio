"""How many listened to the public site, and for how long, against the launch goal (#270, #283).

    python3 -m hosted.totals                the last 7 days
    python3 -m hosted.totals --days 30      or more, up to the year that is kept

It reads the totals that listeners.py keeps, with the `aws` command as it is signed in (docs/going-live.md),
and changes nothing. Days are those of this computer's clock.
"""
import argparse
import json
import sys
from collections import Counter
from datetime import date, datetime, timedelta, timezone, tzinfo
from typing import Callable, Dict, List, Optional, Sequence, Tuple

from hosted import listeners
from hosted import store as storage
from hosted.deploy import SITE, Deploy, Stop

DAYS = 7
VISITORS, LONG_LISTENS = 50, 10         # Miles's goal for the launch, 23 Dec 2026 (#283)
SHORT, LONGER, LONGEST = listeners.MARKS

Total = Tuple[float, str, object]


class AwsTable:
    """Enough of a table for `Store.totals`, through the `aws` command: nothing is installed for it."""

    def __init__(self, deploy: Deploy, name: str):
        self.deploy, self.name = deploy, name

    def query(self, pk: str) -> List[storage.Item]:
        found = self.deploy.aws("dynamodb", "query", "--table-name", self.name, "--key-condition-expression", "pk = :pk",
                                "--expression-attribute-values", json.dumps({":pk": {"S": pk}}))
        return [storage.DynamoTable._item(item) for item in found.get("Items", [])]


class Sums:
    """What some quarters come to together: a day, or all the days."""

    def __init__(self) -> None:
        self.plays: Counter = Counter()             # by station
        self.long: Counter = Counter()              # by mark
        self.looks = 0
        self.heard: Counter = Counter()             # by station, "" for all: the sum of every look
        self.most: Dict[str, int] = {}

    def add(self, what: str, value) -> None:
        kind, _, which = what.partition("#")
        if kind == storage.PLAYS:
            self.plays[which] += value
        elif kind == storage.LONG:
            self.long[int(which)] += value
        elif kind == storage.CROWD:
            self.looks += value["looks"]
            for name, (heard, most) in [("", value["all"]), *value["stations"].items()]:
                self.heard[name] += heard
                self.most[name] = max(self.most.get(name, 0), most)

    def average(self, name: str = "") -> str:
        return f"{self.heard[name] / self.looks:.1f}" if self.looks else "-"


def by_day(store: storage.Store, days: int, now: float, zone: Optional[tzinfo] = None) -> Dict[date, Sums]:
    """The last `days` days by the clock of `zone` (this computer's), today included. A day with nothing kept
    is left out: it was not counted, which is not the same as nobody."""
    today = datetime.fromtimestamp(now, zone).date()
    first = today - timedelta(days=days - 1)
    found: Dict[date, Sums] = {}
    # a day here is a part of two days of UTC, and which two depends on where here is
    last = datetime.fromtimestamp(now, timezone.utc).date()
    day = first - timedelta(days=1)
    while day <= last:
        for at, what, value in store.totals(day.isoformat()):
            here = datetime.fromtimestamp(at, zone).date()
            if first <= here <= today:
                found.setdefault(here, Sums()).add(what, value)
        day += timedelta(days=1)
    return dict(sorted(found.items()))


def _rows(rows: Sequence[Sequence[str]]) -> List[str]:
    """Columns under each other: the first to the left, numbers to the right."""
    wide = [max(len(row[i]) for row in rows) for i in range(len(rows[0]))]
    return ["  ".join(text.ljust(wide[i]) if i == 0 else text.rjust(wide[i]) for i, text in enumerate(row)).rstrip()
            for row in rows]


def report(days: Dict[date, Sums]) -> str:
    if not days:
        return "Nothing has been counted in these days."
    whole = Sums()
    for sums in days.values():
        whole.plays += sums.plays
        whole.long += sums.long
        whole.looks += sums.looks
        whole.heard += sums.heard
        for name, most in sums.most.items():
            whole.most[name] = max(whole.most.get(name, 0), most)

    def line(name: str, sums: Sums) -> List[str]:
        return [name, str(sums.plays.total()), *(str(sums.long[mark]) for mark in listeners.MARKS),
                str(sums.most.get("", 0)), sums.average()]

    out = _rows([["Day", "Plays", "3 min", "30 min", "2 hours", "Most at once", "Average"],
                 *(line(f"{day:%a} {day.day} {day:%b}", sums) for day, sums in days.items()),
                 line("Together", whole)])
    names = sorted({*whole.plays, *whole.most} - {""}, key=lambda name: (-whole.heard[name], -whole.plays[name], name))
    if names:
        out += ["", *_rows([["Station", "Plays", "Most at once", "Average"],
                            *([name, str(whole.plays[name]), str(whole.most.get(name, 0)), whole.average(name)]
                              for name in names)])]
    out += ["", f"The goal: {VISITORS} visitors, about {LONG_LISTENS} of them staying for a longer listen.",
            f"  Past 3 minutes: {whole.long[SHORT]}. Past 30 minutes: {whole.long[LONGER]}. "
            f"Past 2 hours: {whole.long[LONGEST]}. Goal: about {LONG_LISTENS}.",
            "  Visitors: not counted here. Cloudflare's dashboard has them, bots included.",
            "A play goes on until Stop, through any change of station, so one person can be several plays. 3 min, 30 min and",
            "2 hours are the plays that lasted at least that long. How many listen at once is looked at once a minute."]
    return "\n".join(out)


def main(argv: Optional[Sequence[str]] = None, deploy: Optional[Deploy] = None,
         clock: Callable[[], float] = lambda: datetime.now().timestamp(), zone: Optional[tzinfo] = None) -> int:
    parser = argparse.ArgumentParser(prog="python3 -m hosted.totals", description=(__doc__ or "").split("\n\n")[0])
    parser.add_argument("--days", type=int, default=DAYS, choices=range(1, 366), metavar="N", help="default: 7")
    args = parser.parse_args(argv)
    deploy = deploy or Deploy()
    try:
        deploy.right_account()
        site = deploy.stack(SITE)
        if not site or not site["outputs"].get("TableName"):
            raise Stop("The site is not on AWS yet. Make it with: python3 -m hosted.deploy")
        store = storage.Store(AwsTable(deploy, site["outputs"]["TableName"]), clock)
        print("\n" + report(by_day(store, args.days, clock(), zone)))
    except Stop as e:
        print(e, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
