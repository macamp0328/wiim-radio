"""Stations for the tests, found by name.

The lineup changes from time to time, so a test that is about one station asks for it here and never by its
slot. A station that has left is still found: it is on the shelf, whole, and so is the test that is about it.
"""
from onair.stations import SHELF, STATIONS, Station


def named(start: str) -> Station:
    """The station whose name starts so, on the air or on the shelf."""
    return next(st for st in STATIONS + SHELF if st.name.startswith(start))
