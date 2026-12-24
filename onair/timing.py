"""How long after a feed's start time a song reaches the live end of the station's stream, learnt from the songs
themselves (#273).

It differs between stations, and for one station from day to day (WXPN: about 160 seconds on 23 Dec 2026 and 32 on the
24th), so no number is written down for it. Each song that both the feed and the stream have named gives one
observation. A stream is only looked at now and then, so an observation is not a number but the two between which the gap
must lie: the last look that did not have the song yet, and the first that did. A steady gap lies between
both for every song, and where they all overlap is narrower than any one of them.

An observation is [least, most, the song's title], in seconds, as a store gives it back. Standard library only.
"""
from typing import List, Optional

KEPT = 10           # observations: about the last 40 minutes, so that it follows a change of host or programme
ENOUGH = 5          # and how few say nothing
SLACK = 4           # seconds by which one may miss the rest and still agree with them
MOST = 0.8          # the share of them that must agree
VAGUE = 24          # seconds: where what they agree on is wider than this, it is not known well enough to go by
SENSE = (-120, 300) # a gap outside this is a wrong start time and no gap


def learn(kept: List[list], title: str, least: float, most: float) -> List[list]:
    """`kept` with one more observation. A song counts once: the first time says it."""
    if most < SENSE[0] or least > SENSE[1] or (kept and kept[-1][2] == title):
        return kept
    return [*kept, [round(least), round(most), title]][-KEPT:]


def agreed(kept: List[list]) -> Optional[float]:
    """The gap that the observations agree on, or None: too few, scattered (somebody types the songs in
    by hand), or too vague."""
    if len(kept) < ENOUGH:
        return None
    spans = [(least - SLACK, most + SLACK) for least, most, _ in kept]
    inside = lambda point: sum(low <= point <= high for low, high in spans)
    # The most overlap begins where one of them begins and ends where one ends.
    start = max((low for low, _ in spans), key=inside)
    if inside(start) < MOST * len(spans):
        return None
    end = min(high for low, high in spans if low <= start <= high)
    if end - start > VAGUE + 2 * SLACK:
        return None
    return (start + end) / 2
