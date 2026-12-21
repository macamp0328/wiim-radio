# The signal map knows which city you are in

- New: the Mac now works out which city you are listening from, going by its internet address, so the redesigned page's signal map (#77, still to come) can draw the route to you (#106).
- Changed: one new outside request. At start and then once a day the dashboard asks ipwho.is where the house's public address is. Only the city and its position to about 11 km are kept, in memory, and the address is never stored or shown. Anyone who can open the dashboard can see the city.
- New: `"listener_place"` in `config.json` turns it off (`"off"`) or sets the place by hand.
