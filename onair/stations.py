"""The station lineup: single source of truth for presets and the dashboard.

Slots 1 to 12 are WiiM presets (in the order the WiiM Pro's front Preset button cycles through).
Stations with slot > 12 are dashboard-only extra stations: they are not written to the streamers'
preset tables, and Play starts them by handing their stream address directly to the leader.
`feed` names a now-playing source in nowplaying.FEEDS; `feed_arg` is its parameter.

`web_url` is the address a web page plays instead of `url`, for a station whose `url` will not play in every
browser. It must carry the same sound. The streamers never get it: `url` is what the presets hold and what
`BY_URL` knows a playing streamer by, so changing `url` would leave every streamer looking out of date.
Ask with `st.page_url`, and hand that to a page only.

`traits` holds the ways a station differs from the others; the list of traits, what each means
and its default are in onair/traits.py, and `python3 -m onair.traits` prints the whole grid. A station states
only where it differs. Ask with `st.trait("delay")`; never test a station's name.

Stated traits are written as plain values. Observed ones are a `Seen`, with the day they were
observed and what they rest on. Two worth knowing here:

- `feed_zone` is the station's own time zone. It is needed when the feed reports song start
  times as local time with no UTC offset, or when the station's programme schedule gives local
  clock times, which most do.
- `hue`, `lightness`, `pulse`, `pulse_period`, `latitude`, `longitude` and `time_zone` are a station's look,
  stated for every station (a new one needs its colour and place, see the add-station skill). `look()` gathers
  them for `/api/now`. `time_zone` is the city's and is always stated; `feed_zone` stays for the feeds that need it.
- `own_signal` says whether the station is on the air itself (a web-only channel is not).
- `frequency` is the station's FM frequency, stated for every station too and sent with the look, so the page
  can put it where it is on a tuning dial. It is never read out of the name.
- `guide` names the reader in schedule.GUIDES that gives the station's programme schedule, for
  the "then ..." line on its card and for the guide grid. A station with none says nothing.
- `delay` is how many seconds the audio stream runs behind the feed's clock. It is measured, not
  guessed (see "Where the now-playing data comes from" in README). A station nobody has measured
  says nothing and is "unknown", which shifts nothing.

The stream observations of 18 Dec 2026 came from three looks at every stream that day, and from
timing eight streams' text against their feeds later the same day.
"""
from dataclasses import dataclass, field
from typing import Any, List, Mapping, Tuple

from onair import traits as _traits
from onair.traits import NOT_APPLICABLE, NOT_SEEN, SOMETIMES, NO, YES, Seen


PRESET_SLOTS = 12   # the WiiM app shows 12 presets, and the Pro's front button cycles them


@dataclass(frozen=True)
class Station:
    slot: int
    name: str
    city: str
    tag: str        # genre label; also drives the dashboard filter chips
    quality: str    # stream bitrate and codec, measured from the audio frames (the header label can be wrong)
    url: str        # direct stream URL (saved into the preset for slots 1-12, played directly for extras)
    feed: str
    feed_arg: str = ""
    logo: str = ""  # preset artwork in the WiiM app: a square PNG or JPEG, 150px or more
    traits: Mapping[str, Any] = field(default_factory=dict, hash=False)   # where it differs; see traits.py
    bundles: Tuple[str, ...] = ()                                         # shared sets of traits, from traits.BUNDLES
    web_url: str = ""                                                     # for a web page, where `url` will not do

    @property
    def page_url(self) -> str:
        """The stream address for a web page to play. Never for a streamer: see `web_url` above."""
        return self.web_url or self.url

    @property
    def is_preset(self) -> bool:
        """True for the 12 stations stored as presets on the WiiMs; False for extra dashboard-only stations."""
        return 1 <= self.slot <= PRESET_SLOTS

    def trait(self, name: str) -> Any:
        """This station's answer for one trait: its own, else a bundle's, else the default.
        Raises KeyError for a name that is not a trait."""
        return _traits.value(self.traits, self.bundles, name)

    def look(self):
        """The station's colour, pulse and place, as the page needs them, or None while any is missing.
        `lat` and `lon` are the real position of the city: the page projects them onto its own map.
        `pulse.period` is None for a steady light. `frequency` is None for a station with no FM
        frequency to give, and `signal` None where nothing says whether it is on the air; a look
        is complete without either."""
        found = {name: self.trait(name) for name in _traits.LOOK}
        if _traits.UNKNOWN in found.values():
            return None
        period = found["pulse_period"]
        frequency = self.trait("frequency")
        signal = self.trait("own_signal")
        return {"hue": found["hue"], "lightness": found["lightness"],
                "pulse": {"kind": found["pulse"], "period": None if period == NOT_APPLICABLE else period},
                "lat": found["latitude"], "lon": found["longitude"], "zone": found["time_zone"],
                "frequency": None if frequency in (_traits.UNKNOWN, NOT_APPLICABLE) else frequency,
                "signal": None if signal == _traits.UNKNOWN else signal == YES}

    def observation(self, name: str):
        """The `Seen` behind an observed trait (its date and count), or None if it was never observed."""
        found = _traits.answer(self.traits, self.bundles, name)
        return found if isinstance(found, Seen) else None


LOOKED = "2026-12-18"       # the day of the three looks at every stream, and of the delay timings


def _advert(seen: int, seconds: int = 0) -> Seen:
    """Whether a fresh connection opened with a flagged advert, out of that day's three looks."""
    return Seen(SOMETIMES if seen else NOT_SEEN, LOOKED, seen, 3, f"an advert of {seconds} s" if seconds else "")


def _delay(seconds: int, how: str) -> Seen:
    return Seen(seconds, LOOKED, how=how)


def _look(hue: int, lightness: float, pulse: str, period, latitude: float, longitude: float, zone: str,
          frequency: float,
          *, own_signal: str) -> dict:
    """The traits that make a station's look: its colour, the pulse of its light, its city's place and time zone, and
    its FM frequency, and whether it is on the air itself. `period` is the seconds of one pulse, or None for a steady light, which has none."""
    return {"hue": hue, "lightness": lightness, "pulse": pulse,
            "pulse_period": NOT_APPLICABLE if period is None else period,
            "latitude": latitude, "longitude": longitude, "time_zone": zone, "frequency": frequency,
            "own_signal": own_signal}


STATIONS: List[Station] = [
    Station(1, "KUTX 98.9", "Austin", "Indie / Texas", "192k MP3",
            "https://streams.kut.org/4428_192.mp3", "composer", "50ef24ebe1c8a1369593d032",
            "https://cdn-profiles.tunein.com/s32961/images/logod.png",
            traits={**_look(28, 0.74, "breathe", 3.2, 30.27, -97.74, "America/Chicago", 98.9, own_signal=YES), "platform": "NPR Composer", "feed_zone": "America/Chicago", "timing": "start_and_length",
                    "guide": "composer",
                    "delay": _delay(63, "5 songs, 60 to 82 s"),
                    "stream_text": Seen("song", LOOKED), "stream_text_order": "title-artist",
                    "marks_breaks": Seen(YES, LOOKED, how='said "this station will continue after this break"'),
                    "opens_with_advert": _advert(0)}),
    Station(2, "KEXP 90.3", "Seattle", "Indie / eclectic", "160k AAC",
            "https://kexp.streamguys1.com/kexp160.aac", "kexp", "",
            "https://www.kexp.org/apple-touch-icon.png",
            traits={**_look(58, 0.78, "beat", 1.4, 47.61, -122.33, "America/Los_Angeles", 90.3, own_signal=YES), "timing": "start_only", "guide": "kexp", "feed_zone": "America/Los_Angeles",
                    "delay": _delay(40, "6 songs, 37 to 46 s, heard by a listener that stays connected"),
                    "stream_text": Seen("song", LOOKED), "opens_with_advert": _advert(1, 15)}),
    # Eclectic24 is a web-only channel with no frequency of its own, so it sits on the tuning dial at KCRW's 89.9.
    Station(3, "KCRW Eclectic24", "Los Angeles", "Eclectic", "256k AAC",
            "https://streams.kcrw.com/e24_aac", "kcrw", "Music",
            "https://cdn-profiles.tunein.com/s25510/images/logod.png",
            traits={**_look(88, 0.85, "shimmer", 5, 34.05, -118.24, "America/Los_Angeles", 89.9, own_signal=NO), "timing": "start_only", "guide": "one_programme",
                    "stream_text": Seen("empty", LOOKED, how="no titles, so its delay cannot be timed this way"),
                    "opens_with_advert": _advert(0)}),
    Station(4, "The Current", "Minneapolis", "Indie / AAA", "128k AAC",
            "https://current.stream.publicradio.org/current.aac", "current", "",
            "https://www.thecurrent.org/images/the-current-default-social-image.png",
            traits={**_look(128, 0.8, "breathe", 2.6, 44.98, -93.27, "America/Chicago", 89.3, own_signal=YES), "scraped": YES, "timing": "start_and_length", "guide": "current", "feed_zone": "America/Chicago",
                    "delay": _delay(70, "12 songs, 64 to 74 s"),
                    "stream_text": Seen("song", LOOKED), "stream_text_order": "title-artist",
                    "opens_with_advert": _advert(0)}),
    Station(5, "WXPN 88.5", "Philadelphia", "AAA", "128k MP3",
            "https://wxpnhi.xpn.org/xpnhi", "wxpn", "",
            "https://xpn.org/wp-content/themes/astra-child/assets/images/wxpnSq150.jpg",
            traits={**_look(165, 0.78, "breathe", 3.8, 39.95, -75.17, "America/New_York", 88.5, own_signal=YES), "feed_zone": "America/New_York", "timing": "start_only", "guide": "wxpn",
                    "delay": _delay(40, "3 programme segments, 37 to 38 s (no songs were on air)"),
                    "stream_text": Seen("other", LOOKED, how="named programme segments while its delay was timed; no song was on air to see"),
                    "opens_with_advert": _advert(2, 16)}),
    Station(6, "WFUV 90.7", "New York", "AAA", "128k MP3",
            "https://onair.wfuv.org/onair-hi", "wfuv", "",
            "https://cdn-profiles.tunein.com/s28907/images/logod.png",
            traits={**_look(195, 0.78, "shimmer", 4.2, 40.86, -73.89, "America/New_York", 90.7, own_signal=YES), "scraped": YES, "timing": "start_only", "guide": "wfuv", "feed_zone": "America/New_York",
                    "delay": _delay(60, "7 songs, 32 to 80 s; its feed gives start times to the minute only"),
                    "stream_text": Seen("song", LOOKED), "opens_with_advert": _advert(1, 7)}),
    Station(7, "WYEP 91.3", "Pittsburgh", "AAA", "128k MP3",
            "https://ais-sa3.cdnstream1.com/2557_128.mp3", "cadence", "d969d497-6e65-4dba-9da9-637bb8006c44",
            "https://wyep.org/apple-touch-icon.png", bundles=("npr_cadence",),
            traits={**_look(225, 0.7, "beat", 1.9, 40.44, -80.0, "America/New_York", 91.3, own_signal=YES), "delay": _delay(75, "13 songs, 70 to 86 s"),
                    "stream_text": Seen("song", LOOKED), "opens_with_advert": _advert(0)}),
    Station(8, "WWOZ 90.7", "New Orleans", "Jazz / roots", "128k MP3",
            "https://wwoz-sc.streamguys1.com/wwoz-hi.mp3", "wwoz", "",
            "https://www.wwoz.org/sites/default/files/favicons-bw/android-chrome-192x192.png",
            traits={**_look(262, 0.64, "swing", 1.7, 29.95, -90.07, "America/Chicago", 90.7, own_signal=YES), "timing": "start_and_length", "guide": "wwoz", "feed_zone": "America/Chicago",
                    "stream_text": Seen("empty", LOOKED, how="no titles, so its delay cannot be timed this way"),
                    "opens_with_advert": _advert(0)}),
    Station(9, "WBGO 88.3", "Newark", "Jazz", "128k MP3",
            "https://ais-sa8.cdnstream1.com/3629_128.mp3", "cadence", "cdfdb56e-fb92-4c34-adbc-3797f96e98b0",
            "https://cdn-profiles.tunein.com/s27437/images/logod.jpg", bundles=("npr_cadence",),
            traits={**_look(295, 0.64, "swing", 2.3, 40.74, -74.17, "America/New_York", 88.3, own_signal=YES), "delay": _delay(50, "2 songs, 49 and 52 s"),
                    "stream_text": Seen("song", LOOKED, how='2 songs while its delay was timed; the three looks all showed "return to program"'),
                    "stream_text_order": "title-artist",    # 4 songs matched against its feed, 22 Dec 2026
                    "marks_breaks": Seen(_traits.UNKNOWN, LOOKED, how='"return to program" on every look, which may be a stuck value and not a signal'),
                    "opens_with_advert": _advert(0)}),
    Station(10, "WNCU 90.7", "Durham", "Jazz", "128k MP3",
            "https://wncu.streamguys1.com/live", "icy", "",
            "https://www.wncu.org/wp-content/uploads/2026/08/512.png",
            traits={**_look(325, 0.68, "swing", 2.9, 35.99, -78.9, "America/New_York", 90.7, own_signal=YES), "timing": "none", "guide": "wncu", "feed_zone": "America/New_York",
                    "delay": Seen(NOT_APPLICABLE, LOOKED, how="its feed gives no start times"),
                    "stream_text": Seen("song", LOOKED), "stream_text_order": "title-artist",
                    "opens_with_advert": _advert(0)}),
    Station(11, "WQXR 105.9", "New York", "Classical", "128k MP3",
            "https://stream.wqxr.org/wqxr", "wqxr", "",
            "https://media.wnyc.org/i/500/500/c/80/1/wqxr_1_1.png",
            traits={**_look(350, 0.68, "swell", 7, 40.71, -74.0, "America/New_York", 105.9, own_signal=YES), "timing": "start_and_length", "guide": "wqxr", "feed_zone": "America/New_York", "artist_is": "composer",
                    "delay": _delay(50, "3 pieces, 45 to 69 s"),
                    "stream_text": Seen("song", LOOKED), "opens_with_advert": _advert(0)}),
    Station(12, "WUNC 91.5", "Chapel Hill", "NPR news", "128k AAC",
            "https://wunc-ice.streamguys1.com/wunc-128-aac", "cadence", "2b05b6ee-036c-4249-ad97-a17145b59856",
            "https://www.wunc.org/apple-touch-icon.png", bundles=("npr_cadence",),
            traits={**_look(12, 0.59, "steady", None, 35.91, -79.06, "America/New_York", 91.5, own_signal=YES), "timing": "none",
                    "delay": Seen(NOT_APPLICABLE, LOOKED, how="it plays programmes, and gives no song start times"),
                    "opens_with_advert": _advert(2, 35)},
            # Asked as Safari, the host answers 302 to plain http, which an https page may not play. With this on
            # the address it answers with the same stream over https (23 Dec 2026, #252).
            web_url="https://wunc-ice.streamguys1.com/wunc-128-aac?_ic2=1"),
    # Extra stations beyond the 12 presets (played by direct stream URL, not written to WiiM presets).
    # 64k HE-AAC v2 stereo (measured 64,056 bps via afinfo): the only direct stream 104.5 Dave FM offers.
    Station(13, "104.5 Dave FM", "Helena", "Hits / variety", "64k AAC",
            "https://ice6.securenetsystems.net/KIMOHD2", "securenetsystems", "streamdb4web/KIMOHD2",
            "https://cdnrf.securenetsystems.net/file_radio/stations_large/KIMOHD2/v5/favicon.png",
            traits={**_look(43, 0.78, "beat", 1.6, 46.59, -112.04, "America/Denver", 104.5, own_signal=YES), "platform": "SecureNet Systems", "timing": "start_only", "guide": "one_programme",
                    "stream_text": Seen("empty", "2026-12-20", how="StreamTitle was empty on two looks; now playing comes from SecureNet XML")}),
]

PRESETS: List[Station] = [s for s in STATIONS if s.is_preset]
BY_SLOT = {s.slot: s for s in STATIONS}
BY_URL = {s.url: s for s in STATIONS}
