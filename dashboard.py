#!/usr/bin/env python3
"""CLI entrypoint for the local On Air dashboard (`house.dashboard`)."""
from house.dashboard import _leave, main

if __name__ == "__main__":
    # Not sys.exit: that waits for every station, schedule and streamer read still in flight (up
    # to about 10 seconds) before the process ends, and whoever restarts the dashboard only starts
    # the next copy once this one is gone. `_leave` waits for what must not be cut short, then goes.
    _leave(main())
