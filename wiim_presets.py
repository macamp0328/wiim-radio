#!/usr/bin/env python3
"""CLI entrypoint for managing WiiM streamer presets (`house.presets`)."""
import sys

from house import wiim
from house.presets import main

if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv))
    except wiim.WiiMError as e:
        sys.exit(str(e))
