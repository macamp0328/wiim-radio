# Cast to a TV, for trying out

- New: More has a "Cast to a TV" key on the public site, in a browser that has opened `/?cast=test` once (`/?cast=off` takes it away). Everybody else sees no change, and Google is asked for nothing until the key is tapped. (#334)
- New: while a TV plays, the strip says which one, Stop and the station keys work the TV, and tapping the key again lets go of it.
- Changed: the public site's security rule lets the page load Google's Cast script, from three folders and nowhere else.
- Fixed: on a TV, the "Also on air" bar moves a whole number of pixels at every frame, for a steadier scroll.
