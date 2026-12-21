#!/usr/bin/env python3
"""CLI entrypoint for CHANGELOG.md, changelog.d/, and GitHub releases (`tools.release`)."""
import sys

from tools.release import main

if __name__ == "__main__":
    sys.exit(main())
