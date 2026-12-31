"""What is on air now: the latest answer from every station, how each feed is doing, and the
programme guide's part in both.

`NowPlayingCache` keeps all of it in memory and refreshes it in the background, for a server that
stays up (the Mac dashboard). The functions above it are its rules on their own, each worked out
from what it is handed, for a server that starts afresh for every round and keeps the state in a
store of its own (the hosted poller and API). For each station that state is two plain dicts, as
`settle` and `settle_health` return them, with times as ordinary numbers:

    entry   {"info": the card's answer, "heard": the feed's own answer, "at": when, "stale": bool,
             "song": the last song's title and artist, "since": when that song was first heard,
             "sources": what the feed and the stream have named lately, where both are read (`choose`), or for a
                        stream that falls back "guide", the guide's show that it has named too, and "lines", the
                        songs it has named lately (`_came_back`), and "hidden", those left out by the guide, and
                        "told", when it last named the piece on the card. "just_in" is the look that came upon
                        its song only on reading on (`nowplaying.read_icy`), and "looked_up" the start of a
                        song whose length is the catalogue's and not the station's,
             "line": when the card's song reached the live end of the stream, and the card before it (`with_timing`)}
    health  {"good": when it last answered, "heard": when it last named something,
             "failing_since": when, "error": why}

A third thing to keep is the station's badges: hand what `badges.station_badges` returned last
time back to it, with the end of the station's song log.

Standard library only.
"""
import re
import statistics
import threading
import time
import zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from typing import Callable, Dict, Iterable, List, Optional, Tuple

from onair import art, badges, history, nowplaying, picking, schedule, traits
from onair.stations import Station

REFRESH_SECONDS = 20     # how fresh station data is kept while someone is looking
NEARLY = 2               # seconds after which a page may ask for a round that is under way
LOG_SECONDS = 60         # how often the stations are asked when nobody is, so the song log has no holes
STALE_AFTER = 300        # keep showing the last good answer this long when a feed fails
SELDOM_SECONDS = 60      # and how long an answer from a source that is asked gently is kept (nowplaying.SELDOM)
SONG_GRACE = 30          # how long past its end a song stays on the card; a page asks again every 30 s
BEFORE = ("title", "artist", "album", "show", "art", "kind", "started", "duration")     # kept of the card before
TYPICAL_LENGTH = 5 * 60  # what a song with no length at all is taken to run
SOURCE_SONGS = 4         # of a station's feed and its stream, the last songs each has named, to tell which is behind
WIDEST = 90              # seconds between two looks beyond which a change between them has no known time
NOT_YET = 8              # a song the stream has not come to is taken to be this far off (8 did best of 0 to 30 in 60 replays),
HELD = 90                # and is waited for this long at most: a stream may be stuck
AHEAD_SONGS = 3          # a feed's lead on the stream is taken from this many of its last songs (1, 3 and 5 did alike)
AHEAD_KEPT = 60 * 60     # seconds for which that counts: it was 80 s and 150 s within one morning on WYEP
AHEAD_MOST = 150         # a start time farther off than this is wrong, and so is a longer lead (WYEP named a song up to 139 s before)
FARTHEST = 90            # the farthest behind the live end a listener is taken to be (web/src/api/behind.ts)
UNDER_WAY = 30           # seconds from either end of a song by its feed's times within which it may not be the one on
SHOW_CHANGES = 15 * 60   # before the guide's show ends, a line that names another may be the next one, come early
SHORTEST = 120           # seconds: where a feed's times leave the stream's song less than this, they name one song twice
LINES_KEPT = 60          # songs of a stream that falls back to an old one: its last ten hours or so (WKCR)
LONG_PAST = 60 * 60      # a line first named longer ago is no piece still on: WKCR's longest was 43 min, its old lines 94 and 131
STILL_NAMED = 180        # a stream that named a piece this lately is taken to name it still: three looks
DROPPED = 45             # seconds: with more than this of a song still to be heard, a feed that no longer names it has lost it (KUTX,
                         # #568). Of 90 to 0 tried, the least that leaves no finished song up for longer


# ---- the rules, one station at a time ----------------------------------------------
def ask(st: Station) -> dict:
    """The feed's own answer. Tried twice, since most failures are a dropped connection; raises when
    both tries fail. A source that is asked only seldom is not asked again at once."""
    try:
        return nowplaying.now_playing(st)
    except Exception:
        if nowplaying.seldom(st):
            raise
        return nowplaying.now_playing(st)


def listen_again(st: Station) -> dict:
    """What `ask` gives, from a look at the stream alone, where it is read beside a feed (`nowplaying.now_playing`)."""
    return nowplaying.now_playing(st, page=False)


def _is_song(info: dict) -> bool:
    return bool(info.get("title") and info.get("artist")) and info.get("kind") != nowplaying.PROGRAMME


def _named(before: Optional[dict], song: dict, at: float) -> dict:
    """What a source has named lately, after a look: its last songs, the newest last, when it came to that one,
    and whether it names it still. `sure` is the last look that named any: one that found a line about the station
    in place of a song (KUTX takes turns between the two) does not say that the next song had not begun."""
    kept = before or {"songs": [], "at": at}
    if not song:
        return {**kept, "on": False, "looked": at}
    songs = kept["songs"]
    if songs and nowplaying.same_song(songs[-1], song):
        return {**kept, "on": True, "looked": at, "sure": at}
    songs = [old for old in songs if not nowplaying.same_song(old, song)]
    return {"songs": [*songs, {"title": song["title"], "artist": song["artist"]}][-SOURCE_SONGS:], "at": at,
            "from": before and before.get("sure"), "on": True, "looked": at, "sure": at}


def _is_behind(source: dict, other: dict) -> bool:
    """Is the song one source names one that the other has named and gone on from?"""
    if not source["songs"] or not other["songs"]:
        return False
    song = source["songs"][-1]
    return not nowplaying.same_song(song, other["songs"][-1]) and any(
        nowplaying.same_song(song, old) for old in other["songs"][:-1])


def guide_show(guide: Optional["schedule.Guide"], st: Station, at: float) -> Optional[dict]:
    """The show on air for `choose`, where the station needs it: none that is a guess from last week."""
    if not guide or st.trait("falls_back") != traits.YES:
        return None
    on = guide.on_now(st, at)
    return on if on and not on.get("always") and not on.get("usual") else None


def _of_this_show(previous: Optional[dict], heard: dict, on: Optional[dict], at: float) -> Tuple[dict, Optional[dict]]:
    """`heard` without its song, where that is an old line from another show. WKCR's stream went back to one song of
    one show again and again through a festival of days (24 and 25 Dec 2026, #415). The guide's word is taken only
    once the stream has named the guide's show too: until then the two may only call one show by two names."""
    if not on or not heard.get("show"):
        return heard, None
    show = " ".join(nowplaying.words(on["title"]))
    if " ".join(nowplaying.words(heard["show"])) == show:
        return heard, {"guide": show}
    agreed = ((previous or {}).get("sources") or {}).get("guide") == show
    if agreed and _is_song(heard) and at < on["end"] - SHOW_CHANGES:
        return {"note": nowplaying.NOTHING}, None       # and the guide's show goes on the card (`with_guide_show`)
    return heard, None


def without_host_notes(guide: Optional["schedule.Guide"], st: Station, answer: dict) -> dict:
    """`answer` (what `ask` gave) less a line in which one of the station's hosts says something, where its stream
    carries such (the `host_notes` trait): it is no song, so it is not shown as one, logged, saved or shared. The
    card then says what it does between songs (`nowplaying.with_show`). The hosts are the guide's."""
    if not guide or st.trait("host_notes") != traits.YES:
        return answer
    hosts = guide.hosts(st)
    note = lambda info: _is_song(info) and nowplaying.is_host_note(info["artist"], info["title"], hosts)
    if answer.get("stream") and note(answer["stream"]):
        answer = {**answer, "stream": {}}
    return _without_song(answer) if note(answer) else answer


def _line_of(song: dict) -> int:
    """A song of a stream's as one number, for `_came_back`. By the text itself, which an old line repeats:
    `nowplaying.words` leaves out what is in brackets, and there one movement may be told from another."""
    return zlib.crc32(f"{song['title']}\n{song.get('artist')}".casefold().encode())


def _came_back(previous: Optional[dict], heard: dict, at: float) -> Tuple[bool, dict]:
    """Is the song in a stream that falls back an old line: one it had named before, with two others or more since?
    And what to remember: "lines", its last songs, each as one number, the newest last, "looks", how often each was
    named, and "first", when each was first named. WKCR's old line may carry the very show that is on: "Erfreut euch,
    ihr Herzen" came three times in two hours of BACHFEST on 28 Dec 2026 and is nowhere in the station's own list for
    those five days. A real piece came back like that once in 505.

    With one other since it may be the piece that an old line broke into, so it stands, unless it was named less often
    than that other. Only some connections are given the old line, so through one long piece the two take turns: that
    day it broke into a sonata of 43 minutes eight times, for a look or two each.

    The counts are turned round where a title has been left standing: new connections were told WKCR's new piece for a
    look or two only, and then again the line that had stood for 131 minutes (28 Dec 2026) and for 94 (29 Dec). So one
    that was first named longer ago than any piece lasts (LONG_PAST) is an old line, however often it was named."""
    kept = (previous or {}).get("sources") or {}
    lines, looks, first = list(kept.get("lines") or []), dict(kept.get("looks") or {}), dict(kept.get("first") or {})
    if not _is_song(heard):
        return False, {"lines": lines, "looks": looks, "first": first} if lines else {}
    line = _line_of(heard)
    looks[str(line)] = looks.get(str(line), 0) + 1
    first.setdefault(str(line), at)
    others = [one for one in lines if one != line]
    if line in lines[:-2] or line in lines[:-1] and at > first[str(line)] + LONG_PAST:
        old, lines = True, [*others[:-2], line, *others[-2:]]       # kept near the end, so that it is not forgotten
    elif line in lines[:-1] and looks[str(line)] < looks.get(str(others[-1]), 0):
        old = True
    else:
        old, lines = False, [*others, line][-LINES_KEPT:]
    of_these = lambda kept: {key: value for key, value in kept.items() if int(key) in lines}
    return old, {"lines": lines, "looks": of_these(looks), "first": of_these(first)}


def remembered(st: Station, previous: Optional[dict], log: List[dict]) -> Optional[dict]:
    """`previous` as `choose` wants it, for a server that has just started and knows of no line on this station yet: what
    `_came_back` keeps, out of the song log (`log`, newest first, which has the last `history.PER_STATION`). It has to be
    there before the first look is judged. Else a line that has stood for hours is a new one after every start, on the
    card and in the log itself."""
    if st.trait("falls_back") != traits.YES or (previous or {}).get("sources"):
        return previous
    first: Dict[str, float] = {}
    for line in (one for one in log if _is_song(one)):
        first[str(_line_of(line))] = line["seen"]               # the log may have it twice: the oldest counts
    if not first:
        return previous
    lines = [int(key) for key in first][::-1][-LINES_KEPT:]
    return {**(previous or {}), "sources": {"lines": lines, "looks": {}, "first": first}}


def _of_the_show_on(was: dict, on: Optional[dict]) -> bool:
    """Is `was` a piece of the guide's show that is on now, as far as anyone knows?"""
    return _is_song(was) and (not on or not was.get("show") or nowplaying.words(was["show"]) == nowplaying.words(on["title"]))


def _not_told(previous: Optional[dict], heard: dict, on: Optional[dict]) -> bool:
    """Is an answer without a title only a connection that was not told it, with the last piece still on? WKCR gave new
    connections an empty one for a minute or so at a time, 15 times in two hours of 29 Dec 2026, while one that was
    open had the piece all along. In 15 hours of open connections an empty one never came. Not once the guide has
    another show on than the piece's. A line that is no song and names no show gives the same answer, and would keep the
    piece too: in 262 recorded lines of WKCR's there was none."""
    if heard.get("title") or heard.get("note") != nowplaying.NOTHING:
        return False
    return _of_the_show_on((previous or {}).get("heard") or {}, on)


def _broken_into(previous: Optional[dict], on: Optional[dict], at: float) -> bool:
    """Is the last piece still on, now that an old line from another show was left out? Only some new connections are told
    that line, so the piece most likely plays on. On 30 and 31 Dec 2026 the show took its place 24 times, and 22 times the very
    same piece was back 20 to 180 seconds later (#567). Not for longer than STILL_NAMED after the stream last named it: by
    then nothing says that it is on."""
    before = previous or {}
    told = (before.get("sources") or {}).get("told") or 0
    return at - told <= STILL_NAMED and _of_the_show_on(before.get("heard") or {}, on)


def _dropped_early(st: Station, previous: Optional[dict], heard: dict, at: float) -> bool:
    """Has a feed let go of a song that is still being heard? KUTX's names none from the moment its programme changes until
    the next song, so on the hour it loses the one that plays on across it: four times in 22 hours of 30 and 31 Dec 2026, with 98 to
    190 seconds to come (#568). Only where the station itself gives start and length, and its times were measured: a length
    that was looked up may be another recording's, and would keep a finished song. Up to
    DROPPED seconds before the end by those the feed is believed: its songs often end sooner than their length says."""
    was = (previous or {}).get("heard") or {}
    if _is_song(heard) or not _is_song(was) or heard.get("note") not in (None, nowplaying.NOTHING):
        return False
    if st.trait("timing") != "start_and_length" or not _times_known(st):
        return False
    began, length = was.get("started"), was.get("duration")
    if not began or not length or (previous.get("sources") or {}).get("looked_up") == began:
        return False
    return at < began + length - DROPPED


def _was_hidden(previous: Optional[dict], heard: dict, said: dict, agreed: Optional[dict]) -> Tuple[bool, dict]:
    """Has the song `heard` been left out before as a line from another show? Then it is an old one after that show too:
    the guide goes on to the next, and the line has not become any newer. And what to remember: "hidden", the lines
    left out so (`said`, from `_of_this_show`), each as one number, the newest last. They are not counted among the
    "lines" of `_came_back`: an old line gathers more looks than the piece it breaks into, which would then be taken
    for the old one. A line from the very show that is on (`agreed`) is for `_came_back` to judge: the show may only
    have come before its time."""
    hidden = list(((previous or {}).get("sources") or {}).get("hidden") or [])
    if _is_song(heard) and not agreed:
        line = _line_of(heard)
        if line in hidden or not _is_song(said):
            return True, {"hidden": [*(one for one in hidden if one != line), line][-LINES_KEPT:]}
    return False, {}


def _not_an_old_line(st: Station, previous: Optional[dict], heard: dict, on: Optional[dict],
                     at: float) -> Tuple[dict, Optional[dict]]:
    """`choose` for a station whose stream falls back to old lines. One of those leaves the piece before it on the card:
    that is most likely still on. One from another show does so for a few minutes only (`_broken_into`), and then the guide's
    show comes. No line at all leaves the piece too (`_not_told`)."""
    if _not_told(previous, heard, on):
        return previous["heard"], previous.get("sources")
    said, agreed = _of_this_show(previous, heard, on, at)
    left_out, hidden = _was_hidden(previous, heard, said, agreed)
    if left_out:
        if _broken_into(previous, on, at):
            return previous["heard"], {**previous["sources"], **hidden}
        said = {"note": nowplaying.NOTHING}
    old, named = _came_back(previous, said, at)
    if old:
        was = (previous or {}).get("heard") or {}
        said = was if _is_song(was) else {"note": nowplaying.NOTHING}
    told = {"told": at} if _is_song(said) and not old else {}
    kept = {**((previous or {}).get("sources") or {}), **(agreed or {}), **named, **hidden, **told}
    return said, kept or None


def choose(st: Station, previous: Optional[dict], answer: dict, at: float,
           on: Optional[dict] = None) -> Tuple[dict, Optional[dict]]:
    """Whom to believe, where a station's feed and its stream are both read. `answer` is what `ask` gave.
    Returns the answer to go by, and the "sources" to keep in the entry (`settle`). `on` is the `guide_show`, for a
    station with one source that falls back to old lines.

    Which of the two is first differs from station to station and through a day, so nothing here goes by
    a fixed rule. The one that changed last is right: a source that is stuck does not change. But
    a change to a song that the other has already gone on from is only a late one, and does not count. When both
    are new to us, the stream is believed, but not over a song that is in its middle by the feed's own times: a
    stream's title may have been left standing for hours, as WYEP's was on 24 Dec 2026. Nor is a feed believed whose
    song leaves the stream's no time to have been played (`_in_its_place`). The feed's answer has the album, the art
    and the times, so it is the one used wherever both name the same song."""
    heard = dict(answer)
    song = heard.pop("stream", None)
    heard.pop("feed_error", None)               # for `settle_health`
    just_in = heard.pop("just_in", None)        # for `with_timing`
    looked_up = heard.pop("looked_up", None)    # for `_dropped_early`
    if st.trait("falls_back") == traits.YES:
        return _not_an_old_line(st, previous, heard, on, at)
    if not nowplaying.reads_both(st):
        if _dropped_early(st, previous, heard, at):     # its show may just have ended: the guide says which is on
            return {k: v for k, v in previous["heard"].items() if k != "show"}, None
        return heard, {"just_in": at} if just_in else {"looked_up": heard.get("started")} if looked_up else None
    entry = previous or {}
    before = entry.get("sources") or {}
    was = entry.get("heard") or {}
    failed = not heard.get("title") and not heard.get("note")
    named = _is_song(heard)
    feed = before.get("feed") if failed else _named(before.get("feed"), heard if named else {}, at)
    feed = feed or {"songs": [], "at": at, "on": False, "looked": at}
    stream = before.get("stream") if song is None else _named(before.get("stream"), song, at)
    sources = {"feed": feed, **({"stream": stream} if stream else {}),
               **({"ahead": before["ahead"]} if before.get("ahead") else {})}
    if not stream or at - stream["looked"] > STILL_NAMED:
        return _worded_as(was, heard), sources
    if named and _in_its_place(st, stream, feed, heard):
        feed["doubted"] = True                  # until it names another song (`_named`), or the stream this one
    if not stream["on"]:
        if failed:
            # Only the stream answered, and it names no song: a DJ is talking, most likely. The song on the card
            # stays for its time, unless the stream has gone on from it. Its show may be an old one by now.
            kept = _is_song(was) and not any(nowplaying.same_song(was, old) for old in stream["songs"][:-1])
            return ({key: value for key, value in was.items() if key != "show"} if kept
                    else {"note": nowplaying.NOTHING}), sources
        late = named and (feed.get("doubted") or _is_behind(feed, stream))
        return (_without_song(heard) if late else _worded_as(was, heard)), sources
    told = {**stream["songs"][-1], **{key: song[key] for key in ("duration", "genre") if song and key in song}}
    if named and nowplaying.same_song(heard, told):
        feed.pop("doubted", None)
        return _worded_as(was, heard), sources
    if named and not feed.get("doubted") and not _is_behind(feed, stream) and (_is_behind(stream, feed) or feed["at"] > stream["at"]
                                                  or _left_standing(st, stream, heard, at)):
        return heard, sources
    if (not named and was and feed["songs"] and not feed.get("doubted")
            and not nowplaying.same_song(feed["songs"][-1], told) and not _is_behind(feed, stream)):
        # The stream had been passed by, and a look without a song in the feed does not make its title any newer.
        if feed["at"] > stream["at"] or _is_behind(stream, feed) or _left_standing(st, stream, was, at):
            return (was if failed else heard), sources
    if _is_song(was) and nowplaying.same_song(was, told):
        return was, sources                     # the same song still, with all that was learnt about it
    show = _show_of(heard)
    return {**told, **({"show": show} if show else {})}, sources


def _times_known(st: Station) -> bool:
    """Are the station's start times measured against the sound? (nowplaying.ask_feed adds the `delay`.)"""
    return isinstance(st.trait("delay"), (int, float)) and st.trait("starts_behind") != traits.UNKNOWN


def _left_standing(st: Station, stream: dict, info: dict, at: float) -> bool:
    """Is the stream's title an old one? So it is taken to be when nobody here has seen it change, and it named
    another song while the feed's was in its middle by its own times. Earlier than that the stream may rightly name
    the song before, so a stuck title is still believed then."""
    began, length = info.get("started"), info.get("duration")
    if stream.get("from") or len(stream["songs"]) > 1 or not (_times_known(st) and began and length):
        return False
    return at >= began + UNDER_WAY and stream["at"] <= began + length - UNDER_WAY


def _in_its_place(st: Station, stream: dict, feed: dict, info: dict) -> bool:
    """Does the feed name another song for the very one that the stream has just come to? On 25 Dec 2026 WYEP's feed
    did so more than once under its automation, and the sound had the stream's. By its own times the
    feed's song follows so soon that the stream's would have been over in less than SHORTEST. Only a title that was
    seen to change is taken for right in this: of any other nobody knows how old it is. A real song that short costs
    nothing, since the stream names the next one too."""
    began, since = info.get("started"), stream.get("from")
    if not (_times_known(st) and began and since) or nowplaying.same_song(stream["songs"][-1], info):
        return False
    if stream["at"] - since > WIDEST or _is_behind(stream, feed):
        return False
    lag = st.trait("look_lag")
    came = (since + stream["at"]) / 2 - (0 if lag == traits.UNKNOWN else lag)
    return began - st.trait("starts_behind") < came + SHORTEST


def _show_of(info: dict) -> str:
    """The show an answer names, beside a song or in place of one."""
    if info.get("kind") != nowplaying.PROGRAMME:
        return info.get("show") or ""
    return info["title"] + (f" with {info['artist']}" if info.get("artist") else "")


def _without_song(info: dict) -> dict:
    show = _show_of(info)
    return nowplaying.with_show({"note": nowplaying.NOTHING}, show)


def _worded_as(was: dict, heard: dict) -> dict:
    """The feed's answer about a song that is on the card already. Where it spells it otherwise than by capitals
    and accents the card's wording stays, so that the song log does not have one play twice."""
    key = lambda info: sorted(nowplaying.words(info["title"]) + nowplaying.words(info["artist"]))
    if _is_song(was) and _is_song(heard) and nowplaying.same_song(was, heard) and key(was) != key(heard):
        return {**heard, "title": was["title"], "artist": was["artist"]}
    return heard


def with_guide_show(guide: Optional["schedule.Guide"], st: Station, info: dict, at: float) -> dict:
    """The feed's answer with the guide's show on air added, for a feed that names none."""
    on = guide.on_now(st, at) if guide else None
    if on and not on.get("always"):     # one programme all day is the station, not a show
        return nowplaying.with_show(info, schedule.label(picking.people_only(st.name, on)))
    return info


def _utc_day(at: float) -> date:
    """The day a record's age is counted to: UTC's, which matters only as it grows too old."""
    return datetime.fromtimestamp(at, timezone.utc).date()


def on_and_next(guide: Optional["schedule.Guide"], st: Station, at: float) -> dict:
    """What the programme guide has on now and next, for the card's "Until 5:00 PM, then ..."
    line. Nothing at all for a station whose schedule is unknown or is one programme all day.
    A host that is not a person's name is left out, and `on_now` has "picks" where its host can be said
    to be choosing the music: the station's record says a person is (picking.py), and the show is no
    guess from last week."""
    if not guide:
        return {}
    on, coming = guide.now_and_next(st, at)
    if on and on.get("always"):
        return {}
    shows = {key: picking.people_only(st.name, show) for key, show in (("on_now", on), ("up_next", coming)) if show}
    host = shows.get("on_now", {}).get("host")
    if host and not on.get("usual") and picking.now(st.name, on, _utc_day(at)) == picking.PERSON:
        shows["on_now"]["picks"] = True
    return shows


def during_advert(guide: Optional["schedule.Guide"], st: Station, previous: Optional[dict], at: float) -> dict:
    """What the card says after a look that `nowplaying.AdvertAgain` passed up. A song stays
    (`song_is_over` takes it off). A programme or a note has no end of its own, and this can go on for
    half an hour, so the guide is asked afresh which show is on now. Not for `guest.NotYet`: that is over in
    a few minutes, and the card is left just as it was."""
    before = previous or {}
    heard = before.get("heard") or {}
    if heard.get("title") and heard.get("kind") != nowplaying.PROGRAMME:
        return before["info"]
    now = with_guide_show(guide, st, {"note": nowplaying.NOTHING}, at)
    return now if now.get("title") or not heard.get("title") else heard


def settle(previous: Optional[dict], at: float, info: dict, heard: dict, error: Optional[Exception] = None,
           sources: Optional[dict] = None) -> dict:
    """The station's entry after a look at `at`. `heard` is the feed's own answer and `info` the
    same with the guide's show. A look that failed (`error`) keeps the previous answer for STALE_AFTER.
    One passed up (`nowplaying.PASSED_UP`: the stream's advert, or a site asked less often) is no failure: the previous
    answer stands for as long as that goes on, with `info` (from `during_advert`, for the advert) on the card when it
    is given.

    The last song and when it was first heard outlast an empty answer and a failing feed, so
    that a title a station is stuck on does not come back as a new song after either. So do `sources`,
    from `choose`: a failed look says nothing new of them."""
    before = previous or {}
    last = {"song": before.get("song"), "since": before.get("since")}
    if sources or before.get("sources"):
        last["sources"] = sources or before["sources"]
    if error is None:
        if heard.get("title") and heard.get("kind") != nowplaying.PROGRAMME:
            song = [heard["title"], heard.get("artist")]        # a list, as a store gives it back
            if song != last["song"]:
                # Where the stream falls back to old lines, a piece that comes back after one did not start again.
                first = (sources or {}).get("first") or {}
                last.update(song=song, since=first.get(str(_line_of(heard)), at))
        return {"info": info, "heard": heard, "at": at, "stale": False, **last}
    if isinstance(error, nowplaying.PASSED_UP):
        stands = previous or {"info": {"note": nowplaying.NOTHING}, "at": at, "stale": False, **last}
        return {**stands, "info": info or stands["info"]}
    if previous and at - previous["at"] < STALE_AFTER:
        return {**previous, "stale": True}
    return {"info": {"note": "Feed unavailable"}, "at": 0, "stale": False, **last}


def picked_up(previous: Optional[dict], heard: dict, at: float, log: List[dict]) -> Optional[dict]:
    """`previous` as `settle` wants it, for a server that knows of no song on this station yet: it has just started. If
    its song log (`log`, newest first) ends with the song now named, that song was first heard then, and not now.
    Otherwise a title left standing in a stream would be a new song after every start (#458). The last three
    lines are looked at, as `history.is_new_play` does."""
    if (previous or {}).get("song") or not heard.get("title") or heard.get("kind") == nowplaying.PROGRAMME:
        return previous
    now = history.entry_for("", heard, at)
    seen = next((line["seen"] for line in log[:3]
                 if now and history.kind_of(line) == history.SONG and history.same_play(line, now)), None)
    return {**(previous or {}), "song": [heard["title"], heard.get("artist")], "since": seen} if seen else previous


def _due(st: Station, info: dict, sources: dict, between: Optional[List[float]], at: float) -> Optional[float]:
    """When the song in `info` reaches the live end, by the feed's start time and by how much later than such a time
    the last songs came. The measured `delay` is in the start time already, and is all there is to go by at first. It
    does not hold through a day: on 28 Dec 2026 WYEP's songs came 80 s after the feed's time at ten in the morning
    and 120 to 155 s after it from half past, and its cards went over a minute or two early. `between`, the times
    between which the stream came to the song, is learnt from where the feed had named it first: under WYEP's
    automation the feed is the later one, and its times say nothing about the next song. Both must have come to it
    from the same song too, or a title left standing that gives way in the middle of a song would count as a lead."""
    if not (_times_known(st) and _is_song(info) and info.get("started")):
        return None
    start = info["started"] - st.trait("starts_behind")         # `started` is when a new listener hears it
    if start > at + AHEAD_MOST:
        return None
    ahead = [one for one in sources.get("ahead") or [] if one[0] != start and abs(start - one[0]) < AHEAD_KEPT]
    due = start + (statistics.median(late for _, late in ahead) if ahead else 0)
    feed, stream = sources["feed"], sources["stream"]
    if (between and feed["at"] <= stream["at"] and len(feed["songs"]) > 1 < len(stream["songs"])
            and nowplaying.same_song(feed["songs"][-2], stream["songs"][-2])):
        late = sum(between) / 2 - start
        if late <= AHEAD_MOST:                                  # else the stream stood still for a while
            sources["ahead"] = [*ahead, [start, late]][-AHEAD_SONGS:]
    return min(due, at + AHEAD_MOST)


def with_timing(st: Station, previous: Optional[dict], entry: dict, at: float, looked: Optional[float] = None,
                cover: Optional[str] = None) -> dict:
    """`entry`, fresh from `settle`, with its "line".

    A listener hears a song some seconds after it reaches the live end of the stream: 2 on some stations and 32 on
    others, and more after every stall. So a page is told when the card's song reached the live end, and what was on the
    card before, and goes over to it when that listener does. `looked` is when the station was last asked, where that
    is later than the entry says, and `cover` the art that was looked up for the card before.

    That time is halfway between the look at the stream that did not have the song and the one that did, less the
    `look_lag` of a look. Until the stream has come to it, or where it has stood still while the feed went on, that is
    worked out from the feed's start time instead (`_due`). Where neither says, the card changes at once."""
    was = previous or {}
    looked = looked if looked and looked < at else None
    info, old, line = entry["info"], was.get("info") or {}, was.get("line") or {}
    card = lambda x: [x.get(key) for key in ("title", "artist", "kind", "note")]
    # The feed may spell a song otherwise than the stream that named it first: that is no new song. By the words
    # alone, since `same_song` takes two movements of one work for the same.
    in_words = lambda x: sorted(nowplaying.words(x["title"]) + nowplaying.words(x["artist"]))
    same = card(info) == card(old) or (_is_song(info) and _is_song(old) and in_words(info) == in_words(old))
    if entry["at"] != at or entry["stale"]:             # nothing was learnt
        kept = {key: value for key, value in entry.items() if key != "line"}
        return {**kept, **({"line": line} if line and same else {})}
    if same:
        before = line.get("before")
    elif not old.get("title") or was.get("stale") or is_over(st, was, at):
        before = None
    else:
        before = {key: old[key] for key in BEFORE if old.get(key)}
        if cover and art.subject(st, old):
            before["art"] = cover
    stream = (entry.get("sources") or {}).get("stream")
    between = None                                      # the times between which it reached the live end
    lag = st.trait("look_lag")
    if lag == traits.UNKNOWN:
        pass                                            # a stream that cannot be read so says nothing of when
    elif stream:
        if looked and stream["at"] == at and stream.get("from"):
            stream["from"] = max(stream["from"], looked)        # (a look that changed nothing named the song before)
        if _is_song(info) and stream["songs"] and stream.get("from") and nowplaying.same_song(stream["songs"][-1], info):
            between = [stream["from"] - lag, stream["at"] - lag]
    elif st.feed == "icy" and not nowplaying.reads_both(st):
        last = max(was.get("at") or 0, looked or 0)
        if same:
            between = line.get("between")
        elif (entry.get("sources") or {}).get("just_in") == at:
            between = [at - lag, at]                    # it came after what a look is told first (`nowplaying.read_icy`)
        else:
            between = [last - lag, at - lag] if last and not was.get("stale") else None
    if between and between[1] - between[0] > WIDEST:
        between = None
    reached = None
    due = _due(st, info, entry["sources"], between, at) if stream else None
    if between:
        reached = sum(between) / 2
    elif (stream and lag != traits.UNKNOWN and stream["on"] and before and _is_song(before) and _is_song(info)
          and nowplaying.same_song(stream["songs"][-1], before) and at - (entry.get("since") or 0) < HELD):
        reached = at - lag + NOT_YET                    # the feed is early: the stream still has the song before
        if due:
            reached = max(reached, due)
    elif (stream and lag != traits.UNKNOWN and due
          and not (stream["songs"] and nowplaying.same_song(stream["songs"][-1], info))):
        reached = due if due >= at - WIDEST else None
    line = {key: value for key, value in (("between", between), ("reached", reached), ("before", before)) if value}
    return {**entry, **({"line": line} if line else {})}


def _on_the_line(st: Station, entry: dict, at: float, worn: Iterable[dict] = ()) -> dict:
    """The part of `station_row` by which a page goes over to a song when its listener does."""
    start, line = st.trait("starts_behind"), entry.get("line") or {}
    row: dict = {} if start == traits.UNKNOWN else {"starts_behind": start}
    if line.get("reached"):
        row["live_at"] = round(line["reached"])
        if line.get("before") and at < line["reached"] + FARTHEST:
            large = art.larger(line["before"].get("art"))
            row["before"] = {**line["before"], **({"art_large": large} if large else {})}
            # A badge may be the new song's own: said only where the two differ.
            theirs = badges.with_song_on(worn, line["before"], False, at)
            if theirs != badges.with_song_on(worn, entry["info"], entry["stale"], at):
                row["before"]["badges"] = theirs
    return row


def song_is_over(info: dict, since: Optional[float], at: float) -> bool:
    """Is the song in `info` over, so that the card must stop presenting it as on now?

    Nobody should pick a station for a song that has finished, so it goes SONG_GRACE after its
    end. It is counted from the feed's start time, or where the feed gives none from `since`,
    when this server first heard it. The length is the feed's or the one looked up, and
    TYPICAL_LENGTH where there is neither. A take longer than that length leaves the card while
    it is still playing: the lesser fault of the two."""
    if info.get("note") or not info.get("title") or info.get("kind") == nowplaying.PROGRAMME:
        return False
    began = info.get("started") or since
    if not began:
        return False
    return at > began + (info.get("duration") or TYPICAL_LENGTH) + SONG_GRACE


# A part of a larger work, told by the work's number with the part's name after it: "Mass in B Minor, BWV 232/Gloria".
A_PART = re.compile(r"\b(?:BWV|BuxWV|HWV|TWV|RV|KV|WoO|(?:K|D|Op)\.) ?\d+\w*\b.*(?::\s|/\s*[^\W\d])", re.IGNORECASE)


def is_over(st: Station, entry: dict, at: float) -> bool:
    """`song_is_over` for a station's entry. Where the stream gives no lengths and its pieces may be long
    (the `longest_piece` trait), one stays past the typical length: up to its own length where that was looked up,
    and else for as long as the stream still names it, up to that trait's limit, since a title may be left standing
    for hours. A looked-up length takes none off before the typical one: it may be another recording's. Nor does
    one movement's take off a work of several (`A_PART`): hosts name the whole by the one it begins with."""
    info, since = entry["info"], entry.get("since")
    if not song_is_over(info, since, at):
        return False
    longest = st.trait("longest_piece")
    if not longest or info.get("started") or not since:
        return True
    named = at <= since + longest * 60 and at <= entry["at"] + STILL_NAMED
    if info.get("duration") and at <= since + max(info["duration"], TYPICAL_LENGTH) + SONG_GRACE:
        return False
    return not named or bool(info.get("duration") and not A_PART.search(info["title"]))


def after_the_song(on: dict) -> dict:
    """What a card says in place of a song that is over: the guide's show (`on` is what
    `on_and_next` said), and with no show, that nothing is reported. Nothing of the old song
    is kept. The song log is not told: the song keeps its place there."""
    show = schedule.label(on.get("on_now"))
    return {"title": show, "kind": nowplaying.PROGRAMME} if show else {"note": nowplaying.NOTHING}


def named_in(answer: dict, heard: dict) -> dict:
    """What `settle_health` is told of a look: `heard`, as `choose` settled it, but not a piece that was only kept on
    the card while the station named nothing (`_not_told`). Else a stream gone blank would never show there."""
    return heard if answer.get("title") or answer.get("stream") else answer


def settle_health(previous: Optional[dict], at: float, heard: Optional[dict] = None,
                  error: Optional[Exception] = None, broken: str = "") -> dict:
    """The feed's health after the same look. `broken` is the "feed_error" of an answer in which the stream
    stood in for a feed that failed (`nowplaying.now_playing`): the card is well and the feed is not."""
    h = dict(previous or {"good": None, "heard": None, "failing_since": None, "error": ""})
    if isinstance(error, nowplaying.PASSED_UP):
        return h                        # nothing was learnt about the feed, good or bad
    if error is None and broken:
        h.update(failing_since=h["failing_since"] or at, error=" ".join(broken.split())[:160])
        if (heard or {}).get("title"):
            h["heard"] = at             # not where the stream stood in and named no song
    elif error is None:
        h.update(good=at, failing_since=None, error="")
        if (heard or {}).get("title"):
            h["heard"] = at             # a feed can answer and still name nothing: a scraper gone quiet
    else:
        why = " ".join(f"{type(error).__name__}: {error}".split())
        h.update(failing_since=h["failing_since"] or at, error=why[:160])
    return h


def health_row(st: Station, entry: Optional[dict], h: Optional[dict]) -> dict:
    """How a station's feed is doing, for the status page. `state` is "ok", "stale" (failing,
    and the card still shows the last good answer), "failing", or "waiting" (not asked yet).
    `good` is when it last answered and `heard` when it last named a song or programme. `said` is
    the station's last real answer, and empty when there is none: never the card's own stand-in."""
    info = entry.get("heard", entry["info"]) if entry and entry["at"] else {}
    if not h or not (h.get("good") or h["failing_since"]):    # not asked yet, or every look so far was passed up
        state = "waiting"
    elif h["failing_since"]:
        state = "stale" if entry and entry["stale"] else "failing"
    else:
        state = "ok"
    said = " / ".join(filter(None, [info.get("artist"), info.get("title")])) or info.get("note", "")
    return {"slot": st.slot, "name": st.name, "state": state, "said": said, **(h or {})}


def station_row(st: Station, entry: Optional[dict], on: dict, at: float, worn: Iterable[dict] = (),
                cover: Optional[str] = "") -> dict:
    """A station's line in /api/now. `on` is what `on_and_next` said, and `at` the time the line
    is for (now). A song long over (`is_over`) gives way to `after_the_song`. `worn` is the
    station's badges, as `badges.station_badges` said from its song log, to which the song on the
    card may add one (`badges.with_song_on`), and `cover` the art looked
    up (art.py) for the song in `entry`, used only where the card still shows that song and
    `art.subject` still asks for one: it has none of its own, or its station's comes second. There
    a `cover` of None, not found out yet, keeps the station's picture off the card for art.HOLD
    seconds from when the song was first heard, so that a wrong one does not show first."""
    entry = entry or {"info": {}, "stale": False}
    info = entry["info"]
    worn = list(worn)
    line = _on_the_line(st, entry, at, worn)
    if is_over(st, {"at": at, **entry}, at):
        info = after_the_song(on)
        line = {key: value for key, value in line.items() if key == "starts_behind"}
    if art.subject(st, info):
        if cover:
            info = {**info, "art": cover}
        elif cover is None and info.get("art") and at - (entry.get("since") or 0) < art.HOLD:
            info = {key: value for key, value in info.items() if key != "art"}
    large = art.larger(info.get("art"))
    loudness = st.trait("loudness")
    return {"slot": st.slot, "preset": st.is_preset, "name": st.name, "city": st.city, "tag": st.tag,
            "quality": st.quality, "page_quality": st.page_quality, "url": st.page_url, "logo": st.page_logo,
            "look": st.look(), **({} if loudness == traits.UNKNOWN else {"loudness": loudness}),
            "stale": entry["stale"], **info, **({"art_large": large} if large else {}), **on, **line,
            "badges": badges.with_song_on(worn, info, entry["stale"], at)}


# ---- the store ---------------------------------------------------------------------
class NowPlayingCache:
    """Keeps the latest answer per station, refreshed in the background.

    Requests never wait on station websites (except the very first), and one slow or
    broken feed cannot hold up the others or blank its own card straight away.

    Every good answer is also offered to `history` (the song log), when there is one. The log is
    also where each station's badges come from (badges.py), so with no log there are none.

    `finder` (art.py) looks up cover art, in its own time, for the songs whose station sends none;
    with none, only the stations' own art is shown.

    `guide` (the programme guide) names the show on air for the feeds that do not, before the
    answer reaches the card or the log. It is asked from memory: no station is contacted for it.

    A round asks everyone at once, but for two kinds of station (nowplaying.py says which). One whose
    source is asked `seldom` is left out of a round that comes within SELDOM_SECONDS of its last
    answer. Those that wait their turn at a site they share (`spaced`), and those whose stream may
    hold a look while it plays an advert, are asked `apart`: one after another on a thread of their
    own, so a round, and a page's first load, never waits for them.
    """

    def __init__(self, stations: List[Station], history: Optional["history.History"] = None,
                 guide: Optional["schedule.Guide"] = None, finder: Optional["art.Finder"] = None):
        self.finder = finder
        self.stations = stations
        self.history = history
        self.guide = guide
        self._entries: Dict[int, dict] = {}
        self._lock = threading.Lock()
        self._refreshing = False
        self._updated = 0.0
        self._answered: Dict[int, float] = {}  # per station: when the last look at it ended, on the monotonic clock
        self._walker: Optional[threading.Thread] = None     # asks the stations that nobody waits for
        self._walked: Optional[float] = None   # when it last set out, on the monotonic clock
        self._health: Dict[int, dict] = {}     # per station: how its feed has been doing, for the status page
        self._guide_said = ""                  # the guide's last fault as logged, so it is said once
        self._badges: Dict[int, list] = {}     # per station: the badges it had at the last look

    def _fetch(self, st: Station) -> None:
        info: dict = {}
        heard: dict = {}
        answer: dict = {}
        sources: Optional[dict] = None
        error: Optional[Exception] = None
        try:
            answer, at = ask(st), time.time()
            answer = self._without_notes(st, answer)
            started = remembered(st, self._entries.get(st.slot), self._log_of(st))
            heard, sources = choose(st, started, answer, at, self._guide_show(st, at))
            info = heard                            # `heard` is the feed's own answer, for its health
            info = self._with_show(st, info, at)
            if self.history:
                self.history.note(st, info, at)
        except Exception as e:
            error, at = e, time.time()
            if isinstance(e, nowplaying.AdvertAgain):
                try:
                    info = during_advert(self.guide, st, self._entries.get(st.slot), at)
                except Exception as fault:
                    self._guide_fault(fault)
        with self._lock:                            # the card and its health change together, so the
                                                    # status page never sees one without the other
            self._answered[st.slot] = time.monotonic()
            self._badges_now(st, at)                # kept up while nobody is looking, too
            before = self._entries.get(st.slot)
            known = picked_up(before, heard, at, self._log_of(st)) if error is None else before
            self._entries[st.slot] = with_timing(st, before, settle(known, at, info, heard, error, sources), at,
                                                 cover=self._cover(st))
            self._note_health(st.slot, at, info=named_in(answer, heard), error=error, broken=answer.get("feed_error", ""))
            entry = self._entries[st.slot]
            over = is_over(st, entry, time.time())
            song = None if over else art.subject(st, entry["info"])
        if self.finder:
            self.finder.want(st.name, song)

    def _log_of(self, st: Station) -> List[dict]:
        """The end of the station's song log, newest first. A fault in it costs the card nothing."""
        try:
            return self.history.recent(st.name) if self.history else []
        except Exception:
            return []

    def _note_health(self, slot: int, at: float, info: Optional[dict] = None, error: Optional[Exception] = None,
                     broken: str = "") -> None:
        """Call it with the lock held."""
        self._health[slot] = settle_health(self._health.get(slot), at, heard=info, error=error, broken=broken)

    def health(self) -> List[dict]:
        """How each station's feed is doing, for the status page (see `health_row`)."""
        with self._lock:
            return [health_row(st, self._entries.get(st.slot), self._health.get(st.slot)) for st in self.stations]

    def _due(self, st: Station) -> bool:
        """May this station be asked now? Always, but for one whose source is asked seldom."""
        last = self._answered.get(st.slot)
        return last is None or not nowplaying.seldom(st) or time.monotonic() - last >= SELDOM_SECONDS

    @staticmethod
    def _apart(st: Station) -> bool:
        return nowplaying.spaced(st) or nowplaying.waits_for_advert(st)

    def _walk(self) -> None:
        """Ask the stations that nobody waits for, one after another. Every one of them, each time:
        how often is settled by when the walk sets out (`_set_out`), not by when each last answered,
        which the wait between two of them would put later for every one after the first."""
        for st in self.stations:
            if self._apart(st):
                self._fetch(st)

    def _set_out(self) -> None:
        """Start a walk, unless one is under way or the last set out within SELDOM_SECONDS."""
        if (self._walker and self._walker.is_alive()) or not any(map(self._apart, self.stations)):
            return
        now = time.monotonic()
        if self._walked is not None and now - self._walked < SELDOM_SECONDS:
            return
        self._walked = now
        self._walker = threading.Thread(target=self._walk, daemon=True)
        self._walker.start()

    def wait_for_everyone(self, seconds: float) -> None:
        """Wait until the stations that take turns have been asked too: for `--check`, not for a page."""
        if self._walker:
            self._walker.join(seconds)

    def refresh(self) -> None:
        try:
            self._set_out()
            now = [st for st in self.stations if not self._apart(st) and self._due(st)]
            with ThreadPoolExecutor(max_workers=max(1, len(now))) as pool:
                list(pool.map(self._fetch, now))
        finally:
            with self._lock:
                self._updated, self._refreshing = time.time(), False

    def refresh_if_older(self, seconds: float) -> bool:
        """Ask every station again unless that was done within `seconds` or is under way. True if asked."""
        with self._lock:
            due = time.time() - self._updated >= seconds and not self._refreshing
            if due:
                self._refreshing = True
        if due:
            self.refresh()
        return due

    def keep_fresh(self, every: float = LOG_SECONDS) -> None:
        """Keep asking for as long as the dashboard is up, whether or not anyone has the page open.
        A page that is open asks more often than this by itself (REFRESH_SECONDS)."""
        while True:
            time.sleep(5)
            try:
                self.refresh_if_older(every)
            except Exception:
                pass                    # a bad round must not end the log

    def _badges_now(self, st: Station, at: float) -> list:
        """The station's badges as of `at`, going by its song log. Call it with the lock held.
        A badge is a nicety: whatever goes wrong, the card goes without it."""
        try:
            entries = self._log_of(st)
            self._badges[st.slot] = badges.station_badges(entries, at, self._badges.get(st.slot, ()))
        except Exception:
            self._badges[st.slot] = []
        return self._badges[st.slot]

    def _cover(self, st: Station) -> Optional[str]:
        """The art found for the song on the station's card, "" for none, or None while it is looked
        for. Call it with the lock held."""
        entry = self._entries.get(st.slot)
        if not (self.finder and entry):
            return ""
        return self.finder.known(art.subject(st, entry["info"]))

    def _with_show(self, st: Station, info: dict, at: float) -> dict:
        """The feed's answer with the guide's show on air added. A fault in the guide costs the
        show and nothing else: the card and the song log still get what the feed said."""
        try:
            return with_guide_show(self.guide, st, info, at)
        except Exception as e:
            self._guide_fault(e)
            return info

    def _without_notes(self, st: Station, answer: dict) -> dict:
        try:
            return without_host_notes(self.guide, st, answer)
        except Exception as e:
            self._guide_fault(e)
            return answer

    def _guide_show(self, st: Station, at: float) -> Optional[dict]:
        try:
            return guide_show(self.guide, st, at)
        except Exception as e:
            self._guide_fault(e)
            return None

    def _guide_now(self, st: Station) -> dict:
        """`on_and_next`, or nothing at all when the guide itself goes wrong."""
        try:
            return on_and_next(self.guide, st, time.time())
        except Exception as e:
            self._guide_fault(e)
            return {}

    def _guide_fault(self, e: Exception) -> None:
        """Say in the log that the guide went wrong, once for each kind of fault and not once a look."""
        said = f"{type(e).__name__}: {e}"
        if said != self._guide_said:
            self._guide_said = said
            print(f"{time.strftime('%H:%M')}  The programme guide went wrong, so cards go without its show: {said}", flush=True)

    def snapshot(self) -> dict:
        with self._lock:
            first_run = not self._entries
            due = time.time() - self._updated > REFRESH_SECONDS and not self._refreshing
            if due:
                self._refreshing = True
        if first_run and due:
            self.refresh()
        elif due:
            threading.Thread(target=self.refresh, daemon=True).start()
        with self._lock:
            now = time.time()
            rows = [station_row(st, self._entries.get(st.slot), self._guide_now(st), now, self._badges_now(st, now),
                                self._cover(st))
                    for st in self.stations]
            # "age" lets the page see it was handed an old answer (it had been away) and ask again
            # shortly for the one being fetched now, without comparing its clock to this one.
            # Until the first round has finished, "updated" is 0 and the age is enormous, which
            # has the same effect: a page that arrives mid-round asks again for the full answer.
            # "now" lets the page measure song progress by this clock, not the phone's.
            # "next_look" is in how many seconds it pays to ask again: soon while a round is under way, else
            # when the next is due, which that ask then sets off.
            age = now - self._updated
            coming = NEARLY if self._refreshing else max(0.0, REFRESH_SECONDS - age)
            return {"updated": self._updated, "age": round(age, 1), "now": now, "next_look": round(coming, 1),
                    "stations": rows}


# ---- in plain words, for the pages --------------------------------------------------
def _day(iso: str) -> str:
    """ "2026-12-18" as "18 Dec 2026"; anything else comes back as it was."""
    try:
        return time.strftime("%d %b %Y", time.strptime(iso, "%Y-%m-%d")).lstrip("0")
    except (TypeError, ValueError):
        return str(iso or "")


def feed_source(st: Station) -> str:
    """Where a station's now-playing information comes from, in plain words. Asked of its traits."""
    if st.trait("platform"):
        return st.trait("platform")
    if st.trait("scraped") == traits.YES:
        return "A web page"
    return "Text in the audio stream" if st.feed == "icy" else "The station's own feed"


def feed_notes(st: Station) -> List[str]:
    """What is worth knowing about a station's feed, one plain line each, from its traits."""
    notes = []
    if st.trait("scraped") == traits.YES:
        notes.append("Read from a web page, so it stops working when the site is redesigned.")
    timing, delay = st.trait("timing"), st.trait("delay")
    if timing == "start_only":
        notes.append("The feed gives no song lengths. They are looked up, so the pie is rough.")
    elif timing == "none":
        notes.append("The feed gives no start times, so there is no pie.")
    elif timing == "length_only":
        notes.append("The feed gives song lengths and no start times, so there is no pie.")
    if isinstance(delay, (int, float)) and not isinstance(delay, bool):
        seen = st.observation("delay")
        notes.append(f"The sound runs {delay} s behind the feed" + (f" (measured {_day(seen.on)})." if seen else "."))
    elif delay == traits.UNKNOWN and timing != "none":
        notes.append("Nobody has measured how far the sound runs behind the feed, so the pie probably fills early.")
    advert = st.observation("opens_with_advert")
    if advert and advert.value in (traits.YES, traits.SOMETIMES):
        often = f" on {advert.seen} of {advert.looks} looks" if advert.looks else ""
        notes.append(f"A new connection can open with an advert (seen{often}, {_day(advert.on)}).")
    return notes


def guide_notes(row: dict) -> List[str]:
    """What is worth knowing about a station's programme schedule, one plain line each. `row` is
    the station's line from `schedule.Guide.health`."""
    if row["state"] == "none":
        return ["It has no programme schedule to read."]
    notes = []
    if row["scraped"]:
        notes.append("The schedule is read from a web page, so it stops working when the site is redesigned.")
    if row["limit"]:
        notes.append(row["limit"])
    return notes


def picking_now(st: Station, on_now: Optional[Callable[[Station, float], Optional[dict]]], at: float) -> str:
    """Who picks the music on `st` at `at` (picking.py). `on_now` is `schedule.Guide.on_now`; with
    none, or one that goes wrong, only what holds at every hour is said."""
    try:
        show = on_now(st, at) if on_now else None
    except Exception:
        show = None
    return picking.now(st.name, show, _utc_day(at))


def feed_rows(stations: List[Station], healths: List[dict], guide_healths: List[dict],
              on_now: Optional[Callable[[Station, float], Optional[dict]]] = None,
              at: Optional[float] = None) -> List[dict]:
    """The status page's line for each station: its feed, who picks its music now under "picking"
    (`picking_now`, as of `at`), and its programme schedule under "guide".
    `healths` are the stations' `health_row`s in the same order, and `guide_healths` is what
    `schedule.Guide.health` gives."""
    guides = {row["slot"]: row for row in guide_healths}
    at = time.time() if at is None else at
    feeds = []
    for st, row in zip(stations, healths):
        feed = {**row, "preset": st.is_preset, "source": feed_source(st), "scraped": st.trait("scraped") == traits.YES,
                "notes": feed_notes(st), "picking": picking_now(st, on_now, at)}
        guide = guides.get(st.slot)
        if guide:
            feed["guide"] = {**{k: guide[k] for k in ("state", "source", "scraped", "shows", "good", "error")},
                             "notes": guide_notes(guide)}
        feeds.append(feed)
    return feeds


def guide_payload(guide: "schedule.Guide", now: Optional[float] = None) -> dict:
    """The programme guide: every station's shows from two hours ago to two days ahead, which
    covers the hour before now, where the grid opens, to the end of tomorrow wherever the phone
    is. Times are seconds since 1970; the page turns them into its own. `ready` is false until
    every schedule has been tried once after a start. It only reads what the guide already
    holds; it asks no station anything. A host that is not a person's name is left out, as on
    the cards."""
    now = time.time() if now is None else now
    rows = guide.window(now - schedule.BACK, now + schedule.AHEAD)
    for row in rows:        # copies: the guide keeps each show as it was given, for picking.now
        row["shows"] = [picking.people_only(row["name"], show) for show in row["shows"]]
    return {"now": now, "ready": guide.ready, "stations": rows}
