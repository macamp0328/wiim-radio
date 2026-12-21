# Each station has its colour, pulse and place as station data

- New: every station states its neon colour, the pulse of its light, and the real latitude, longitude and time zone of its city, as station traits. `python3 -m onair.traits` shows them as new columns.
- New: every station in `/api/now` carries these as one `look` object, ready for the redesigned page's keys, ON AIR light and map. Today's page does not use it yet and looks the same.
- Changed: the add-station runbook has a step to choose a new station's colour and place, and a test fails until a station has a complete look and a colour at least 15 degrees from every other.
