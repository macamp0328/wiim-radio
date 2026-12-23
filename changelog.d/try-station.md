# A command for trying out a new station

- New: `python3 -m tools.try_station <stream-url>` tells in about a minute what it takes to build a station: whether phones can play it, its codec and bitrate, the text in the stream, whether it opens with a clip, its loudness and the hues still free. With `--wiim` it also plays it on the house streamer, muted, and puts things back (#257).
