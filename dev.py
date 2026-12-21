#!/usr/bin/env python3
"""CLI entrypoint for developer and agent guardrails (`tools.dev`)."""
import sys

from tools.dev import main

if __name__ == "__main__":
    sys.exit(main())
