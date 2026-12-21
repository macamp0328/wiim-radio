#!/usr/bin/env python3
"""CLI entrypoint for Mac service management (`house.service`).

Kept parseable by macOS /usr/bin/python3 (3.9) for Hammerspoon's onair.lua.
"""
import sys

from house.service import main

if __name__ == "__main__":
    sys.exit(main(sys.argv))
