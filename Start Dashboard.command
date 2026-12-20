#!/bin/zsh
cd "$(dirname "$0")"
PY="/opt/homebrew/bin/python3.14"
[ -x "$PY" ] || PY="/usr/local/bin/python3.14"
[ -x "$PY" ] || PY="python3"
exec "$PY" dashboard.py
