"""The station lineup: single source of truth for presets and the dashboard.

Slot order is the order the WiiM Pro's front Preset button cycles through.
`feed` names a now-playing source in nowplaying.FEEDS; `feed_arg` is its parameter.
`tz` is only needed when that source reports song start times as local time with no UTC offset.
`delay` is how many seconds the audio stream runs behind the feed's clock. It is measured, not
guessed (see "Where the now-playing data comes from" in README), and left at 0 for a station
nobody has measured.
"""
from dataclasses import dataclass
from typing import List


@dataclass(frozen=True)
class Station:
    slot: int
    name: str
    city: str
    tag: str        # genre label; also drives the dashboard filter chips
    quality: str    # stream bitrate and codec, measured from the audio frames (the header label can be wrong)
    url: str        # direct stream URL saved into the preset
    feed: str
    feed_arg: str = ""
    logo: str = ""  # preset artwork in the WiiM app: a square PNG or JPEG, 150px or more
    tz: str = ""    # IANA zone name, e.g. "America/Chicago"
    delay: int = 0  # seconds the stream lags the feed; shifts the song progress pie


STATIONS: List[Station] = [
    Station(1, "KUTX 98.9", "Austin", "Indie / Texas", "192k MP3",
            "https://streams.kut.org/4428_192.mp3", "composer", "50ef24ebe1c8a1369593d032",
            "https://cdn-profiles.tunein.com/s32961/images/logod.png", tz="America/Chicago", delay=63),
    Station(2, "KEXP 90.3", "Seattle", "Indie / eclectic", "160k AAC",
            "https://kexp.streamguys1.com/kexp160.aac", "kexp", "",
            "https://www.kexp.org/apple-touch-icon.png", delay=40),
    Station(3, "KCRW Eclectic24", "Los Angeles", "Eclectic", "256k AAC",
            "https://streams.kcrw.com/e24_aac", "kcrw", "Music",
            "https://cdn-profiles.tunein.com/s25510/images/logod.png"),
    Station(4, "The Current", "Minneapolis", "Indie / AAA", "128k AAC",
            "https://current.stream.publicradio.org/current.aac", "current", "s20620",
            "https://www.thecurrent.org/images/the-current-default-social-image.png", delay=70),
    Station(5, "WXPN 88.5", "Philadelphia", "AAA", "128k MP3",
            "https://wxpnhi.xpn.org/xpnhi", "wxpn", "s24040",
            "https://xpn.org/wp-content/themes/astra-child/assets/images/wxpnSq150.jpg", delay=40),
    Station(6, "WFUV 90.7", "New York", "AAA", "128k MP3",
            "https://onair.wfuv.org/onair-hi", "wfuv", "s28907",
            "https://cdn-profiles.tunein.com/s28907/images/logod.png", delay=60),
    Station(7, "WYEP 91.3", "Pittsburgh", "AAA", "128k MP3",
            "https://ais-sa3.cdnstream1.com/2557_128.mp3", "cadence", "d969d497-6e65-4dba-9da9-637bb8006c44",
            "https://wyep.org/apple-touch-icon.png", delay=75),
    Station(8, "WWOZ 90.7", "New Orleans", "Jazz / roots", "128k MP3",
            "https://wwoz-sc.streamguys1.com/wwoz-hi.mp3", "wwoz", "",
            "https://www.wwoz.org/sites/default/files/favicons-bw/android-chrome-192x192.png"),
    Station(9, "WBGO 88.3", "Newark", "Jazz", "128k MP3",
            "https://ais-sa8.cdnstream1.com/3629_128.mp3", "cadence", "cdfdb56e-fb92-4c34-adbc-3797f96e98b0",
            "https://cdn-profiles.tunein.com/s27437/images/logod.jpg", delay=50),
    Station(10, "WNCU 90.7", "Durham", "Jazz", "128k MP3",
            "https://wncu.streamguys1.com/live", "icy", "title-artist",
            "https://www.wncu.org/wp-content/uploads/2026/08/512.png"),
    Station(11, "WQXR 105.9", "New York", "Classical", "128k MP3",
            "https://stream.wqxr.org/wqxr", "wqxr", "",
            "https://media.wnyc.org/i/500/500/c/80/1/wqxr_1_1.png", delay=50),
    Station(12, "WUNC 91.5", "Chapel Hill", "NPR news", "128k AAC",
            "https://wunc-ice.streamguys1.com/wunc-128-aac", "cadence", "2b05b6ee-036c-4249-ad97-a17145b59856",
            "https://www.wunc.org/apple-touch-icon.png"),
]

BY_SLOT = {s.slot: s for s in STATIONS}
BY_URL = {s.url: s for s in STATIONS}
