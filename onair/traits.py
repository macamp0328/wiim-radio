#!/usr/bin/env python3
"""Station traits: one list of the ways the stations differ from each other.

    python3 -m onair.traits     print the grid, stations down the side and traits across

The stations differ in many small ways, and each difference applies to only a few of them, so
there are no tidy families. Every difference is a trait: it has a name, a plain meaning, the
values it can take and a default. A station (in stations.py) states only the traits where it
differs from the default. Code asks about a trait, never about a station's name:
`st.trait("scraped")`, not "is this WFUV?".

Two kinds:

  stated     a fact written down by hand, such as the order of title and artist in a stream.
  observed   something only learned by watching, such as whether a stream opens with an advert.
             It is given as a `Seen`, which carries the date and how often it was seen. Nothing
             here expires an observation; the grid shows its date so an old one can be seen.

"Unknown" is an answer of its own, separate from "no": a station nobody has checked must not be
treated as free of adverts. A trait whose default is unknown says so in the grid with a "?".

A bundle supplies a set of traits to the stations that truly share them (the three on NPR's
Cadence platform). A station's own value wins over its bundle's.

A trait earns its place when a rule reads it. `read_by` says what does; an empty one is a fact
recorded for a future feature.
"""
from dataclasses import dataclass
from typing import Any, Dict, Iterable, List, Mapping, Optional, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

UNKNOWN = "unknown"
PULSES = ("breathe", "beat", "swing", "swell", "shimmer", "steady")   # the light's gentle motion while a station plays
LOOK = ("hue", "lightness", "pulse", "pulse_period", "latitude", "longitude", "time_zone")  # what makes up a station's look
FM_BAND = (87.5, 108.0)       # MHz, the FM broadcast band in the United States
NOT_APPLICABLE = "n/a"       # the question does not arise: a delay for a feed that gives no start times
YES, NO, SOMETIMES = "yes", "no", "sometimes"
NOT_SEEN = "not_seen"        # looked for and not seen. Weaker than "no": see how many looks it rests on


@dataclass(frozen=True)
class Seen:
    """An observed answer: what was seen, on which day, and how much it rests on."""
    value: Any
    on: str              # the day it was observed, "2026-12-18"
    seen: int = 0        # how many of the looks showed it
    looks: int = 0       # how many looks there were; 0 when it was not counted that way
    how: str = ""        # what the answer rests on, in a few words


@dataclass(frozen=True)
class Trait:
    name: str
    heading: str                         # the column heading in the grid
    meaning: str
    values: Optional[Tuple[str, ...]]    # the answers it can take; None for a number or a free name
    default: Any
    observed: bool = False
    read_by: str = ""                    # what reads it today; empty when nothing does yet


TRAITS: Dict[str, Trait] = {t.name: t for t in [
    Trait("feed_zone", "zone",
          "The station's own time zone, for a feed or a schedule that gives local clock times with no offset.",
          None, "", read_by="nowplaying: fetch_composer, fetch_wxpn; schedule: the readers that expand local times"),
    Trait("delay", "delay",
          "Seconds the audio stream runs behind the feed's clock. Shifts the pie and the times in the last 10.",
          None, UNKNOWN, observed=True, read_by="nowplaying.now_playing; the status page"),
    Trait("timing", "timing",
          "What the feed says about a song's timing: its start and length, one of the two only, or neither.",
          ("start_and_length", "start_only", "length_only", "none", UNKNOWN), UNKNOWN,
          read_by="nowplaying.fetch_icy, which reads the length beside a stream's title; the status page"),
    Trait("longest_piece", "longest",
          "For titles in a stream that come with no length: the most minutes one stays on the card while the "
          "stream still names it. Where the artist is the performer, Apple is asked for its length and that is gone by, unless the "
          "title names one part of a numbered work. "
          "Empty where it leaves after the usual five.",
          None, "", read_by="live.is_over and nowplaying.looks_up_length"),
    Trait("artist_is", "artist",
          "Who the feed means by a piece's artist: the performer, or the composer (classical music).",
          ("performer", "composer"), "performer", read_by="art.subject, which looks no art up for a composer"),
    Trait("art_first", "cover",
          "Whose cover art goes on a card: the station's own, or the one looked up, with the station's as the "
          "fallback, for a station that has sent another record's sleeve.",
          ("station", "lookup"), "station",
          read_by="art.subject, live.station_row and nowplaying.fetch_icy, which reads a stream's picture only for \"lookup\""),
    Trait("stream_text", "text",
          "What the text inside the audio stream carries: the song, nothing, or something else.",
          ("song", "empty", "other", UNKNOWN), UNKNOWN, observed=True),
    Trait("stream_text_order", "order",
          "How the stream's text is laid out: the artist or the title first, 'title by artist on show', "
          "'title by artist' alone, 'title-artist' with no spaces, or 'composer - work - performers - album - label'.",
          ("artist-title", "title-artist", "title-by-artist", "title-by-artist-alone", "title-hyphen-artist",
           "composer-work"), "artist-title",
          read_by="nowplaying: fetch_icy, stream_song, and the stream fallbacks of fetch_cadence and fetch_wqxr"),
    Trait("show_hosts", "shows",
          "Hosts whose name in the artist's place means their show is on, each with the show's name. Only for a "
          "\'title-hyphen-artist\' stream; a host listed here has no song of their own on that station.",
          None, (), read_by="nowplaying: fetch_icy and stream_song, which then give the show"),
    Trait("host_notes", "notes",
          "Whether the stream's text at times carries a message from a host where a song would be, signed with the "
          "host's first name or whole name. Such a line is no song (nowplaying.is_host_note).",
          (YES, NOT_SEEN), NOT_SEEN, observed=True, read_by="live.without_host_notes, with the guide's hosts"),
    Trait("falls_back", "falls",
          "Whether the stream's text at times goes back to an old line, or to none, while other music plays. Only "
          "for a station whose line names its show and whose guide has the same names.",
          (YES, NOT_SEEN), NOT_SEEN, observed=True,
          read_by="live.choose, which then goes by the guide or keeps the piece before; tools/grade_now_playing.py, "
                  "which then counts only a title it saw begin"),
    Trait("titles_from", "titles",
          "Where the song is read: the feed alone, or the stream's titles beside it. With both, the newest change "
          "wins (live.choose), and the stream is believed only until there has been one.",
          ("feed", "stream"), "feed", read_by="nowplaying.reads_both"),
    Trait("starts_behind", "behind",
          "Seconds behind the live end at which a new listener starts: the sound the server sends at once.",
          None, UNKNOWN, observed=True, read_by="live.station_row, for the page to show the song its listener hears"),
    Trait("look_lag", "lag",
          "Seconds after a title reached the live end of the stream that a new connection is first told it. Not the same "
          "as starts_behind on every server. Without it a stream's titles say nothing about when a song is heard.",
          None, UNKNOWN, observed=True, read_by="live.with_timing; nowplaying.fetch_icy, which reads on where it is long"),
    Trait("opens_with_advert", "advert",
          "Whether a new connection to the stream opens with an advert.",
          (YES, SOMETIMES, NOT_SEEN, UNKNOWN), UNKNOWN, observed=True,
          read_by="nowplaying.fetch_icy, which listens on until the advert is over; the status page"),
    Trait("marks_breaks", "breaks",
          "Whether the stream's text announces the station's own breaks.",
          (YES, NOT_SEEN, UNKNOWN), UNKNOWN, observed=True),
    Trait("loudness", "LUFS",
          "How loud the stream a web page plays is, as integrated loudness in LUFS (ITU-R BS.1770): the middle of "
          "samples taken at several times of day (tools/loudness.py, docs/station-loudness.md). Closer to zero is "
          "louder. Unknown where nobody has measured it, and then the station plays as it is.",
          None, UNKNOWN, observed=True, read_by="live.station_row, for the page to turn a loud station down"),
    Trait("guide", "guide",
          "Which reader in schedule.GUIDES gives the station's programme schedule. Empty when it has none.",
          None, "", read_by="schedule.Guide, for the cards and the guide grid"),
    Trait("spinitron", "spinitron",
          "The station's call sign as Spinitron's addresses write it, such as KALX. Stated, never read out of the "
          "station's name, which may be reworded. Needed by the spinitron guide.",
          None, "", read_by="schedule.fetch_spinitron"),
    Trait("scraped", "scraped",
          "Whether the information is read from a web page, which breaks when the site is redesigned.",
          (YES, NO), NO, read_by="the status page"),
    Trait("platform", "platform",
          "The information service the station's feed runs on, where it is one that others share.",
          None, "", read_by="the status page"),
    Trait("time_zone", "tz",
          "The time zone of the station's city, for the time shown there on the map. Always stated, unlike feed_zone, "
          "which is stated only where a feed or schedule needs local clock times.",
          None, UNKNOWN, read_by="Station.look, sent in /api/now"),
    Trait("hue", "hue",
          "The station's colour as an OKLCH hue in degrees (0 to 360). Its key, ON AIR light and map rings are all made from it. "
          "Neighbours on the tray must be at least 15 degrees apart.",
          None, UNKNOWN, read_by="Station.look, sent in /api/now"),
    Trait("lightness", "L",
          "How light the station's neon is, as an OKLCH lightness (0 to 1). Some hues need to be darker to glow.",
          None, UNKNOWN, read_by="Station.look, sent in /api/now"),
    Trait("pulse", "pulse",
          "The kind of gentle motion the station's light has while it plays: " + ", ".join(PULSES) + ". Steady is no motion.",
          PULSES + (UNKNOWN,), UNKNOWN, read_by="Station.look, sent in /api/now"),
    Trait("pulse_period", "secs",
          "Seconds one pulse takes. Not applicable to a steady light.",
          None, UNKNOWN, read_by="Station.look, sent in /api/now"),
    Trait("latitude", "lat",
          "The latitude of the station's city in degrees, the real one: the page projects it onto its own map.",
          None, UNKNOWN, read_by="Station.look, sent in /api/now"),
    Trait("longitude", "lon",
          "The longitude of the station's city in degrees, the real one.",
          None, UNKNOWN, read_by="Station.look, sent in /api/now"),
    Trait("frequency", "MHz",
          "The station's FM frequency in MHz, for where it sits on the page's tuning dial. Stated here, never read "
          "out of the station's name. A web-only channel gives its parent station's; a station with none says n/a.",
          None, UNKNOWN, read_by="Station.look, sent in /api/now"),
    Trait("own_signal", "signal",
          "Whether the station is on the air itself, for an antenna to catch. A web-only channel is not, "
          "whatever frequency it gives for the dial.",
          (YES, NO, UNKNOWN), UNKNOWN, read_by="Station.look, sent in /api/now for the page's antenna joke"),
]}

BUNDLES: Dict[str, Dict[str, Any]] = {
    # What the stations' own web players call. It gives each song's start and length.
    # Its day-by-day schedule comes from the same service.
    "npr_cadence": {"platform": "NPR Cadence", "timing": "start_and_length", "guide": "cadence",
                    "feed_zone": "America/New_York"},
}


def answer(stated: Mapping[str, Any], bundles: Iterable[str], name: str) -> Any:
    """What a station says about one trait, as stated: its own answer, else a bundle's, else the
    trait's default. An observed answer comes back as its `Seen`. Raises KeyError for a name that
    is not a trait, so a misspelling cannot pass for the default."""
    trait = TRAITS[name]
    if name in stated:
        return stated[name]
    for bundle in bundles:
        if name in BUNDLES[bundle]:
            return BUNDLES[bundle][name]
    return trait.default


def value(stated: Mapping[str, Any], bundles: Iterable[str], name: str) -> Any:
    """The plain answer, with an observation's date and count left off."""
    found = answer(stated, bundles, name)
    return found.value if isinstance(found, Seen) else found


def problems(stated: Mapping[str, Any], bundles: Iterable[str] = ()) -> List[str]:
    """What is wrong with a station's traits, one line each. Empty when they are sound."""
    out = [f"no such bundle: {b}" for b in bundles if b not in BUNDLES]
    for name, given in stated.items():
        trait = TRAITS.get(name)
        if not trait:
            out.append(f"no such trait: {name}")
            continue
        if trait.observed and not isinstance(given, Seen):
            out.append(f"{name} is observed, so it needs a Seen with the date")
        if isinstance(given, Seen) and not trait.observed:
            out.append(f"{name} is stated by hand, not observed")
        plain = given.value if isinstance(given, Seen) else given
        if trait.values is not None and plain not in trait.values:
            out.append(f"{name} cannot be {plain!r}; it is one of {', '.join(trait.values)}")
        if name == "delay" and (isinstance(plain, bool) or not (isinstance(plain, (int, float)) or plain in (UNKNOWN, NOT_APPLICABLE))):
            out.append(f"delay cannot be {plain!r}; it is a number of seconds, {UNKNOWN!r} or {NOT_APPLICABLE!r}")
        if name in ("starts_behind", "look_lag") and plain != UNKNOWN and (isinstance(plain, bool) or not isinstance(plain, (int, float)) or not 0 <= plain <= 60):
            out.append(f"{name} cannot be {plain!r}; it is a number of seconds, or {UNKNOWN!r}")
        if name == "longest_piece" and (isinstance(plain, bool) or not isinstance(plain, (int, float)) or plain <= 0):
            out.append(f"longest_piece cannot be {plain!r}; it is a number of minutes")
        if name == "loudness" and plain != UNKNOWN and (isinstance(plain, bool) or not isinstance(plain, (int, float)) or not -60 <= plain < 0):
            out.append(f"loudness cannot be {plain!r}; it is a number of LUFS below zero, or {UNKNOWN!r}")
        out += _look_problems(name, plain)
        if isinstance(given, Seen) and (given.seen > given.looks or given.seen < 0):
            out.append(f"{name} was seen {given.seen} times in {given.looks} looks")
    if value(stated, [b for b in bundles if b in BUNDLES], "guide") == "spinitron" and not value(stated, (), "spinitron"):
        out.append("the spinitron guide needs the spinitron trait, the station's call sign there")
    return out


# What each numeric trait of a look may be: lowest, highest, and whether the highest itself is allowed
# (a hue of 360 is a hue of 0, so it is not).
_RANGES = {"hue": (0, 360, False), "lightness": (0, 1, True), "latitude": (-90, 90, True), "longitude": (-180, 180, True)}


def _look_problems(name: str, plain: Any) -> List[str]:
    """What is wrong with one stated trait of a station's look. Empty for any other trait."""
    is_number = isinstance(plain, (int, float)) and not isinstance(plain, bool)
    if name in _RANGES:
        low, high, inclusive = _RANGES[name]
        if not is_number or not (low <= plain <= high if inclusive else low <= plain < high):
            return [f"{name} cannot be {plain!r}; it is a number from {low} to {high}"]
    elif name == "pulse_period":
        if not (is_number and plain > 0) and plain != NOT_APPLICABLE:
            return [f"pulse_period cannot be {plain!r}; it is a number of seconds or {NOT_APPLICABLE!r}"]
    elif name == "frequency":
        if not (is_number and FM_BAND[0] <= plain <= FM_BAND[1]) and plain != NOT_APPLICABLE:
            return [f"frequency cannot be {plain!r}; it is a number of MHz from {FM_BAND[0]} to {FM_BAND[1]}, or {NOT_APPLICABLE!r}"]
    elif name == "time_zone":
        try:
            ZoneInfo(plain)
        except (ZoneInfoNotFoundError, ValueError, TypeError):
            return [f"time_zone cannot be {plain!r}; it is a time zone name such as America/Chicago"]
    return []


# ---- the grid ----------------------------------------------------------------
_BRIEF = {"": ".", NO: ".", UNKNOWN: "?", NOT_APPLICABLE: "n/a", NOT_SEEN: "not seen",
          "start_and_length": "start+length", "start_only": "start", "length_only": "length", "artist-title": ".",
          "title-artist": "title first", "title-by-artist": "by", "composer-work": "composer"}


def cell(found: Any) -> str:
    """One box of the grid. "." is no or nothing, "?" is unknown; 2/3 is seen on 2 of 3 looks."""
    plain = found.value if isinstance(found, Seen) else found
    text = _BRIEF.get(plain, str(plain))
    if isinstance(plain, tuple):                    # show_hosts: the hosts are enough for one box
        text = ", ".join(host for host, _ in plain) or "."
    if text.startswith("America/"):
        text = text[len("America/"):]
    if isinstance(found, Seen) and found.looks:
        text += f" {found.seen}/{found.looks}"
    return text


def grid(stations) -> str:
    """Stations down the side, traits across."""
    names = list(TRAITS)
    rows = [["", ""] + [TRAITS[n].heading for n in names]]
    for st in stations:
        label = str(st.slot) if getattr(st, "is_preset", True) else "-"
        rows.append([label, st.name] + [cell(answer(st.traits, st.bundles, n)) for n in names])
    widths = [max(len(row[i]) for row in rows) for i in range(len(rows[0]))]
    lines = []
    for row in rows:
        lines.append("  ".join([row[0].rjust(widths[0])] + [text.ljust(widths[i + 1]) for i, text in enumerate(row[1:])]).rstrip())
    return "\n".join(lines)


def legend(stations) -> str:
    """What each column means and what reads it, then what the observations rest on."""
    lines = ['"." is no or nothing, "?" is unknown, 2/3 is seen on 2 of 3 looks.', ""]
    for trait in TRAITS.values():
        kind = "observed" if trait.observed else "stated"
        lines.append(f"{trait.heading:<9} {trait.meaning}")
        lines.append(f"{'':<9} {kind}; read by {trait.read_by or 'nothing yet'}")
    notes = []
    for st in stations:
        for name in TRAITS:
            found = st.traits.get(name)
            if isinstance(found, Seen) and found.how:
                notes.append(f"{st.name:<16} {TRAITS[name].heading:<7} {found.on}  {found.how}")
    if notes:
        lines += ["", "What the observations rest on:"] + notes
    return "\n".join(lines)


def main() -> int:
    from onair.stations import STATIONS      # here, not at the top: stations.py imports this module
    print(grid(STATIONS))
    print()
    print(legend(STATIONS))
    return 0


if __name__ == "__main__":
    import sys
    from onair import traits      # the copy stations.py imports: a `Seen` made there must be this module's `Seen`
    sys.exit(traits.main())
