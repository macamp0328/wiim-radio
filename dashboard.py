#!/usr/bin/env python3
"""CLI entrypoint for the local On Air dashboard (`house.dashboard`)."""
import sys

from house.dashboard import main

if __name__ == "__main__":
    sys.exit(main())
