"""The station lineup: single source of truth for presets and the dashboard.

The order is Miles's (docs/station-research.md says what it balances). Slots 1 to 12 are WiiM presets, in
the order the WiiM Pro's front Preset button cycles through.
Stations with slot > 12 are dashboard-only extra stations: they are not written to the streamers'
preset tables, and Play starts them by handing their stream address directly to the leader.
A station that leaves goes to SHELF, below the lineup, and is never deleted: it may come back. Everything kept
about a station is kept by its `name`, which is therefore never reworded.
`feed` names a now-playing source in nowplaying.FEEDS; `feed_arg` is its parameter.

`web_url` is the address a web page plays instead of `url`, for a station whose `url` will not play in every
browser. It must carry the same sound (KALX's is the same programme in a smaller format, which `web_quality`
names). The streamers never get it: `url` is what the presets hold and what
`BY_URL` knows a playing streamer by, so changing `url` would leave every streamer looking out of date.
Ask with `st.page_url`, and hand that to a page only.

`web_logo` is the picture a web page draws instead of `logo`, for a station whose `logo` is on an outside
company's server (TuneIn, Apple, SecureNet), which would see every visitor before they play anything (#556). It is a
small copy of the same picture that the page holds itself, in `web/public/logos/`, named as the page finds it
("logos/kutx.webp"). The presets keep `logo`: changing it would leave every streamer looking out of date.
Ask with `st.page_logo`.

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
OFF_AIR = 0         # the slot of a station on the shelf, which has none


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
    web_quality: str = ""                                                 # its bitrate and codec, where they differ
    web_logo: str = ""                                                    # for a web page: our own copy of `logo`

    @property
    def page_url(self) -> str:
        """The stream address for a web page to play. Never for a streamer: see `web_url` above."""
        return self.web_url or self.url

    @property
    def page_quality(self) -> str:
        """The bitrate and codec of what `page_url` plays."""
        return self.web_quality or self.quality

    @property
    def page_logo(self) -> str:
        """The picture for a web page to draw: an address, or a file of the page's own. See `web_logo` above."""
        return self.web_logo or self.logo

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
ADDED = "2026-12-23"        # the day the eight stations that came in with #257 were looked at
COUNTED = "2026-12-25"      # the day opening clips were counted for those nobody had looked at for them (#250)


def _advert(seen: int, seconds: int = 0) -> Seen:
    """Whether a fresh connection opened with a flagged advert, out of that day's three looks."""
    return Seen(SOMETIMES if seen else NOT_SEEN, LOOKED, seen, 3, f"an advert of {seconds} s" if seconds else "")


def _counted(looks: int = 5, on: str = COUNTED) -> Seen:
    """No opening clip in any of the rounds of tools/opening_clips.py on the day `on`, each two connections 10 s
    apart, the rounds spread over nine hours (#250, #451). Nobody listened by ear."""
    return Seen(NOT_SEEN, on, 0, looks, "none in rounds of two connections, from one Mac")


def _delay(seconds: int, how: str) -> Seen:
    return Seen(seconds, LOOKED, how=how)


def _behind(seconds: int) -> Seen:
    return Seen(seconds, "2026-12-24", how="new connections from one Mac")


def _lag(seconds: int) -> Seen:
    return Seen(seconds, "2026-12-24", how="new connections every 3 or 4 s after a title changed on an open one")


def _loudness(lufs: float, samples: int) -> Seen:
    """The middle level of that many samples of the stream a web page plays, taken at different times on 28 and 29
    Dec 2026, the first of 3 minutes and the others of 6 (tools/loudness.py; the figures behind it are in
    docs/station-loudness.md)."""
    return Seen(lufs, "2026-12-29", how=f"middle of {samples} samples over 28 and 29 Dec, from one Mac")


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
            traits={**_look(28, 0.74, "breathe", 3.2, 30.27, -97.74, "America/Chicago", 98.9, own_signal=YES), "loudness": _loudness(-14.0, 6), "starts_behind": _behind(32), "platform": "NPR Composer", "feed_zone": "America/Chicago", "timing": "start_and_length",
                    "guide": "composer",
                    "delay": _delay(63, "5 songs, 60 to 82 s"),
                    "stream_text": Seen("song", LOOKED), "stream_text_order": "title-artist",
                    "marks_breaks": Seen(YES, LOOKED, how='said "this station will continue after this break"'),
                    "opens_with_advert": _advert(0)},
            web_logo="logos/kutx.webp"),
    Station(2, "WFMU 91.1", "Jersey City", "Freeform", "256k AAC",
            "https://stream0.wfmu.org/freeform-best-available", "icy", "",
            "https://cdn-profiles.tunein.com/s28808/images/logod.jpg",
            traits={**_look(147, 0.8, "shimmer", 3.6, 40.73, -74.08, "America/New_York", 91.1, own_signal=YES), "loudness": _loudness(-20.3, 6), "starts_behind": _behind(2), "look_lag": _lag(2), "feed_zone": "America/New_York", "timing": "none", "guide": "wfmu",
                    "delay": Seen(NOT_APPLICABLE, ADDED, how="the text in its stream gives no start times"),
                    # Its DJs play whole sides and long works: "In C" was 47 minutes of unbroken music (28 Dec 2026, #273). While they
                    # talk its text says so, and in 11 hours no song's title was left standing over talk for more than 5 minutes.
                    "longest_piece": 60,
                    "stream_text": Seen("song", ADDED, how='also "Your DJ speaks over ..." while the DJ talks'), "stream_text_order": "title-by-artist",
                    "opens_with_advert": _counted()},
            web_logo="logos/wfmu.webp"),
    Station(3, "KEXP 90.3", "Seattle", "Indie / eclectic", "160k AAC",
            "https://kexp.streamguys1.com/kexp160.aac", "kexp", "",
            "https://www.kexp.org/apple-touch-icon.png",
            traits={**_look(58, 0.78, "beat", 1.4, 47.61, -122.33, "America/Los_Angeles", 90.3, own_signal=YES), "loudness": _loudness(-12.6, 6), "starts_behind": _behind(10), "timing": "start_only", "guide": "kexp", "feed_zone": "America/Los_Angeles",
                    "delay": _delay(40, "6 songs, 37 to 46 s, heard by a listener that stays connected"),
                    "stream_text": Seen("song", LOOKED, how="but often nothing to a new connection, so it cannot say when a song is heard"), "opens_with_advert": _advert(1, 15)}),
    Station(4, "WWOZ 90.7", "New Orleans", "Jazz / roots", "128k MP3",
            "https://wwoz-sc.streamguys1.com/wwoz-hi.mp3", "wwoz", "",
            "https://www.wwoz.org/sites/default/files/favicons-bw/android-chrome-192x192.png",
            traits={**_look(262, 0.64, "swing", 1.7, 29.95, -90.07, "America/Chicago", 90.7, own_signal=YES), "loudness": _loudness(-16.7, 6), "starts_behind": _behind(10), "timing": "start_and_length", "guide": "wwoz", "feed_zone": "America/Chicago",
                    "stream_text": Seen("empty", LOOKED, how="no titles, so its delay cannot be timed this way"),
                    "opens_with_advert": _advert(0)}),
    Station(5, "WFMT 98.7", "Chicago", "Classical", "256k AAC",
            "https://wfmt.streamguys1.com/main-source", "icy", "",
            "https://www.wfmt.com/wp-content/uploads/2018/07/cropped-wfmt-favicon_512-192x192.png",
            traits={**_look(350, 0.68, "swell", 7, 41.88, -87.63, "America/Chicago", 98.7, own_signal=YES), "loudness": _loudness(-14.0, 5), "starts_behind": _behind(10), "look_lag": _lag(10), "feed_zone": "America/Chicago", "timing": "none", "guide": "one_programme", "artist_is": "composer",
                    "longest_piece": 90,     # a long symphony; a title left standing goes after that
                    "delay": Seen(NOT_APPLICABLE, ADDED, how="the text in its stream gives no start times"),
                    "stream_text": Seen("song", ADDED, how="a piece with its performers, or a programme's name alone"), "stream_text_order": "composer-work",
                    "opens_with_advert": _counted()}),
    Station(6, "WXYC 89.3", "Chapel Hill", "Freeform", "128k MP3",
            "https://audio-mp3.ibiblio.org/wxyc.mp3", "wxyc", "",
            "https://wxyc.org/apple-touch-icon.png",
            traits={**_look(243, 0.7, "shimmer", 4.6, 35.91, -79.06, "America/New_York", 89.3, own_signal=YES), "loudness": _loudness(-17.0, 5), "starts_behind": _behind(4), "feed_zone": "America/New_York", "timing": "start_only", "guide": "wxyc",
                    "stream_text": Seen("empty", ADDED, how="no titles, so its delay cannot be timed this way"),
                    "opens_with_advert": _counted()}),
    Station(7, "The Current", "Minneapolis", "Indie / AAA", "128k AAC",
            "https://current.stream.publicradio.org/current.aac", "current", "",
            "https://www.thecurrent.org/images/the-current-default-social-image.png",
            traits={**_look(128, 0.8, "breathe", 2.6, 44.98, -93.27, "America/Chicago", 89.3, own_signal=YES), "loudness": _loudness(-12.7, 5), "starts_behind": _behind(10), "look_lag": _lag(10), "scraped": YES, "timing": "start_and_length", "guide": "current", "feed_zone": "America/Chicago",
                    "delay": _delay(70, "12 songs, 64 to 74 s"),
                    "stream_text": Seen("song", LOOKED), "stream_text_order": "title-hyphen-artist", "titles_from": "stream",
                    "opens_with_advert": _advert(0)}),
    Station(8, "WKCR 89.9", "New York", "Jazz", "160k MP3",
            "https://wkcr.streamguys1.com/live", "icy", "",
            "https://cdn-profiles.tunein.com/s30119/images/logod.jpg",
            traits={**_look(297, 0.64, "swing", 2.5, 40.81, -73.96, "America/New_York", 89.9, own_signal=YES), "loudness": _loudness(-21.4, 5), "starts_behind": _behind(3), "look_lag": _lag(2), "feed_zone": "America/New_York", "timing": "none", "guide": "spinitron", "spinitron": "WKCR",
                    "delay": Seen(NOT_APPLICABLE, ADDED, how="the text in its stream gives no start times"),
                    "falls_back": Seen(YES, "2026-12-25", how="'Again by Fetty Wap on Offbeat', at least 6 times in 16 hours of BACHFEST"),
                    # A host names a whole suite by one movement, and a night may pass without a new name. Of 37 titles that
                    # stood for 7 minutes or more, by the lengths of the works at Apple: past 15 minutes one was over more often than on.
                    "longest_piece": 15,
                    "stream_text": Seen("song", ADDED), "stream_text_order": "title-by-artist",
                    "opens_with_advert": _counted()},
            web_logo="logos/wkcr.webp"),
    Station(9, "WUNC 91.5", "Chapel Hill", "NPR news", "128k AAC",
            "https://wunc-ice.streamguys1.com/wunc-128-aac", "cadence", "2b05b6ee-036c-4249-ad97-a17145b59856",
            "https://www.wunc.org/apple-touch-icon.png", bundles=("npr_cadence",),
            traits={**_look(12, 0.59, "steady", None, 35.91, -79.06, "America/New_York", 91.5, own_signal=YES), "loudness": _loudness(-16.4, 6), "timing": "none",
                    "delay": Seen(NOT_APPLICABLE, LOOKED, how="it plays programmes, and gives no song start times"),
                    "opens_with_advert": _advert(2, 35)},
            # Asked as Safari, the host answers 302 to plain http, which an https page may not play. With this on
            # the address it answers with the same stream over https (23 Dec 2026, #252).
            web_url="https://wunc-ice.streamguys1.com/wunc-128-aac?_ic2=1"),
    Station(10, "KXLU 88.9", "Los Angeles", "College / punk", "320k MP3",
            "https://kxlu.streamguys1.com/kxlu-hi", "spinitron", "KXLU",
            "https://kxlu.com/content/uploads/2019/02/kxlusplatblack.png",
            traits={**_look(90, 0.85, "beat", 1.5, 34.05, -118.24, "America/Los_Angeles", 88.9, own_signal=YES), "loudness": _loudness(-14.0, 5), "starts_behind": _behind(2), "platform": "Spinitron", "feed_zone": "America/Los_Angeles", "timing": "start_only", "guide": "kxlu", "scraped": YES,
                    "stream_text": Seen("empty", ADDED, how="no titles, so its delay cannot be timed this way"),
                    "opens_with_advert": _counted()}),
    Station(11, "WYEP 91.3", "Pittsburgh", "AAA", "128k MP3",
            "https://ais-sa3.cdnstream1.com/2557_128.mp3", "cadence", "d969d497-6e65-4dba-9da9-637bb8006c44",
            "https://wyep.org/apple-touch-icon.png", bundles=("npr_cadence",),
            traits={**_look(225, 0.7, "beat", 1.9, 40.44, -80.0, "America/New_York", 91.3, own_signal=YES), "loudness": _loudness(-15.6, 6), "starts_behind": _behind(32), "look_lag": _lag(28), "delay": Seen(88, "2026-12-24", how="15 songs by the stream's titles, 71 to 102 s; about 95 to 102 s in the sound of 7 that afternoon"),
                    "stream_text": Seen("song", LOOKED), "titles_from": "stream", "opens_with_advert": _advert(0)}),
    Station(12, "WNCU 90.7", "Durham", "Jazz", "128k MP3",
            "https://wncu.streamguys1.com/live", "icy", "",
            "https://www.wncu.org/wp-content/uploads/2026/08/512.png",
            traits={**_look(325, 0.68, "swing", 2.9, 35.99, -78.9, "America/New_York", 90.7, own_signal=YES), "loudness": _loudness(-11.7, 6), "starts_behind": _behind(4), "look_lag": _lag(2), "timing": "length_only", "guide": "wncu", "feed_zone": "America/New_York",
                    "delay": Seen(NOT_APPLICABLE, LOOKED, how="its feed gives no start times"),
                    "stream_text": Seen("song", LOOKED), "stream_text_order": "title-artist",
                    "opens_with_advert": _advert(0)}),
    # Extra stations beyond the 12 presets (played by direct stream URL, not written to WiiM presets).
    # 64k HE-AAC v2 stereo (measured 64,056 bps via afinfo): the only direct stream 104.5 Dave FM offers.
    Station(13, "104.5 Dave FM", "Helena", "Hits / variety", "64k AAC",
            "https://ice6.securenetsystems.net/KIMOHD2", "securenetsystems", "streamdb4web/KIMOHD2",
            "https://cdnrf.securenetsystems.net/file_radio/stations_large/KIMOHD2/v5/favicon.png",
            traits={**_look(43, 0.78, "beat", 1.6, 46.59, -112.04, "America/Denver", 104.5, own_signal=YES), "loudness": _loudness(-11.2, 5), "platform": "SecureNet Systems", "timing": "start_only", "guide": "one_programme", "art_first": "lookup",
                    "stream_text": Seen("empty", "2026-12-20", how="StreamTitle was empty on two looks; now playing comes from SecureNet XML"),
                    "opens_with_advert": _counted()},
            web_logo="logos/dave-fm.webp"),
    Station(14, "WMSE 91.7", "Milwaukee", "Eclectic", "128k MP3",
            "https://wmse.streamguys1.com/wmselivemp3", "spinitron", "WMSE",
            "https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/6a/a8/3e/6aa83e66-0c42-e78e-0f04-1871c67a3555/AppIcon-0-0-1x_U007epad-0-1-85-220.png/512x512bb.jpg",
            traits={**_look(280, 0.68, "beat", 1.8, 43.04, -87.91, "America/Chicago", 91.7, own_signal=YES), "loudness": _loudness(-9.9, 6), "starts_behind": _behind(4), "look_lag": _lag(2), "platform": "Spinitron", "feed_zone": "America/Chicago", "timing": "start_only", "guide": "wmse", "scraped": YES,
                    "stream_text": Seen("song", "2026-12-24", how='"song by artist", and the show\'s name between songs'),
                    "stream_text_order": "title-by-artist-alone", "titles_from": "stream",
                    "opens_with_advert": _counted()},
            web_logo="logos/wmse.webp"),
    Station(15, "WXPN 88.5", "Philadelphia", "AAA", "128k MP3",
            "https://wxpnhi.xpn.org/xpnhi", "wxpn", "",
            "https://xpn.org/wp-content/themes/astra-child/assets/images/wxpnSq150.jpg",
            traits={**_look(165, 0.78, "breathe", 3.8, 39.95, -75.17, "America/New_York", 88.5, own_signal=YES), "loudness": _loudness(-11.8, 6), "starts_behind": _behind(10), "feed_zone": "America/New_York", "timing": "start_only", "guide": "wxpn",
                    "delay": _delay(40, "3 programme segments, 37 to 38 s (no songs were on air)"),
                    "stream_text": Seen("song", "2026-12-24", how="and programme segments by name"),
                    "opens_with_advert": _advert(2, 16)}),
    Station(16, "KALX 90.7", "Berkeley", "College / indie", "425k FLAC",
            "https://stream.kalx.berkeley.edu:8443/kalx.flac", "kalx", "",
            "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/27/27/5c/27275cdf-2886-cd42-659b-31b494e268a2/AppIcon-0-0-1x_U007emarketing-0-5-85-220.png/512x512bb.jpg",
            traits={**_look(73, 0.8, "breathe", 3.4, 37.87, -122.27, "America/Los_Angeles", 90.7, own_signal=YES), "loudness": _loudness(-16.2, 5), "starts_behind": _behind(2), "feed_zone": "America/Los_Angeles", "timing": "none", "guide": "spinitron", "spinitron": "KALX", "scraped": YES,
                    "delay": Seen(NOT_APPLICABLE, "2026-12-30", how="its song comes with no start time"),
                    "stream_text": Seen("empty", ADDED, how="no titles in the AAC stream, so its delay cannot be timed this way"),
                    # 4 rounds, not 4 of each stream: the page's AAC was compared in 3 (rounds 1, 3 and 5), the
                    # FLAC the speakers play in only 2 (rounds 1 and 4).
                    "opens_with_advert": _counted(4)},
            # The house gets the lossless stream (16-bit, 44.1 kHz, about 425k to 500k). A page gets the 320k AAC:
            # FLAC in Ogg does not play in every browser and uses more of a phone's data.
            web_url="https://stream.kalx.berkeley.edu:8443/kalx-320.aac", web_quality="320k AAC",
            web_logo="logos/kalx.webp"),
    Station(17, "WNXP 91.1", "Nashville", "Indie / AAA", "96k AAC",
            "https://wpln.streamguys1.com/wnxpfm.aac", "icy", "",
            "https://wnxp.org/wp-content/uploads/2025/08/cropped-WNXP-logo-full-color-scaled-1-192x192.png",
            traits={**_look(200, 0.78, "breathe", 2.9, 36.16, -86.78, "America/Chicago", 91.1, own_signal=YES), "loudness": _loudness(-13.7, 6), "starts_behind": _behind(10), "feed_zone": "America/Chicago", "timing": "none", "guide": "wnxp",
                    "delay": Seen(NOT_APPLICABLE, ADDED, how="the text in its stream gives no start times"),
                    "stream_text": Seen("song", ADDED, how="empty while the opening advert plays"),
                    "opens_with_advert": Seen(SOMETIMES, ADDED, how="12 to 18 s on a first connection; none on those a minute after it"),
                    "host_notes": Seen(YES, "2026-12-26", how="'Celia - Back to encore broadcast of TS' and two like it, each for minutes")}),
    # KUVO's HD2 channel, on the air at 104.7 through a translator of its own (K284CI, 250 W), as Dave FM is at 104.5.
    # Its site turns AI programs away by name, so nothing is read there: the songs come from its stream.
    Station(18, "The Drop 104.7", "Denver", "Hip-hop / R&B", "128k AAC",
            "https://kuvo.streamguys1.com/kuvohd2-aac-128", "icy", "",
            "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/69/02/1c/69021cc4-822c-afd1-82f5-4af26fc1fe44/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png/512x512bb.jpg",
            traits={**_look(109, 0.82, "beat", 1.7, 39.74, -104.99, "America/Denver", 104.7, own_signal=YES), "loudness": _loudness(-17.2, 6), "starts_behind": _behind(10), "look_lag": _lag(14), "timing": "none", "guide": "one_programme",
                    "delay": Seen(NOT_APPLICABLE, "2026-12-24", how="the text in its stream gives no start times"),
                    "stream_text": Seen("song", "2026-12-25", how='between songs "THE DROP-", or the show with its host; overnight (25 Dec 2026) the show with a long blurb about it'), "stream_text_order": "title-hyphen-artist",
                    # "Super Soni*Dos-La Molly" comes between songs (26 Dec 2026, #481): her show's promo
                    "show_hosts": (("La Molly", "Super Sonido"),),
                    "opens_with_advert": _counted(on="2026-12-26"),
                    "art_first": "lookup"},    # its pictures: 5 of 12 the song's sleeve, the rest another or maybe a photo, 25 Dec 2026
            web_logo="logos/the-drop.webp"),
]

# Stations that were on the air here and have left. Each keeps its whole entry, what was measured included, so
# that bringing one back is moving its entry into STATIONS and giving it a slot (the add-station skill). Nobody
# asks their feeds, and neither a page nor a preset gets them. A colour here is free for others to take.
SHELF: List[Station] = [
    # Eclectic24 is a web-only channel with no frequency of its own, so it sits on the tuning dial at KCRW's 89.9.
    Station(OFF_AIR, "KCRW Eclectic24", "Los Angeles", "Eclectic", "256k AAC",
            "https://streams.kcrw.com/e24_aac", "kcrw", "Music",
            "https://cdn-profiles.tunein.com/s25510/images/logod.png",
            traits={**_look(88, 0.85, "shimmer", 5, 34.05, -118.24, "America/Los_Angeles", 89.9, own_signal=NO), "timing": "start_only", "guide": "one_programme",
                    "stream_text": Seen("empty", LOOKED, how="no titles, so its delay cannot be timed this way"),
                    "opens_with_advert": _advert(0)}),
    Station(OFF_AIR, "WFUV 90.7", "New York", "AAA", "128k MP3",
            "https://onair.wfuv.org/onair-hi", "wfuv", "",
            "https://cdn-profiles.tunein.com/s28907/images/logod.png",
            traits={**_look(195, 0.78, "shimmer", 4.2, 40.86, -73.89, "America/New_York", 90.7, own_signal=YES), "scraped": YES, "timing": "start_only", "guide": "wfuv", "feed_zone": "America/New_York",
                    "delay": _delay(60, "7 songs, 32 to 80 s; its feed gives start times to the minute only"),
                    "stream_text": Seen("song", LOOKED), "opens_with_advert": _advert(1, 7)}),
    Station(OFF_AIR, "WBGO 88.3", "Newark", "Jazz", "128k MP3",
            "https://ais-sa8.cdnstream1.com/3629_128.mp3", "cadence", "cdfdb56e-fb92-4c34-adbc-3797f96e98b0",
            "https://cdn-profiles.tunein.com/s27437/images/logod.jpg", bundles=("npr_cadence",),
            traits={**_look(295, 0.64, "swing", 2.3, 40.74, -74.17, "America/New_York", 88.3, own_signal=YES), "delay": _delay(50, "2 songs, 49 and 52 s"),
                    "stream_text": Seen("song", LOOKED, how='2 songs while its delay was timed; the three looks all showed "return to program"'),
                    "stream_text_order": "title-artist",    # 4 songs matched against its feed, 22 Dec 2026
                    "marks_breaks": Seen(_traits.UNKNOWN, LOOKED, how='"return to program" on every look, which may be a stuck value and not a signal'),
                    "opens_with_advert": _advert(0)}),
    Station(OFF_AIR, "WQXR 105.9", "New York", "Classical", "128k MP3",
            "https://stream.wqxr.org/wqxr", "wqxr", "",
            "https://media.wnyc.org/i/500/500/c/80/1/wqxr_1_1.png",
            traits={**_look(350, 0.68, "swell", 7, 40.71, -74.0, "America/New_York", 105.9, own_signal=YES), "timing": "start_and_length", "guide": "wqxr", "feed_zone": "America/New_York", "artist_is": "composer",
                    "delay": _delay(50, "3 pieces, 45 to 69 s"),
                    "stream_text": Seen("song", LOOKED), "opens_with_advert": _advert(0)}),
]

PRESETS: List[Station] = [s for s in STATIONS if s.is_preset]
BY_SLOT = {s.slot: s for s in STATIONS}
BY_URL = {s.url: s for s in STATIONS}
