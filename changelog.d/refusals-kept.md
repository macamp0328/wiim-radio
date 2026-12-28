# The Mac remembers that Spinitron refused it

- Fixed: the Mac's dashboard forgot Spinitron's "too many requests" each time an update restarted it, and asked
  at the full pace again at once. It now keeps that in a small file, `refusals.json`, so a restart keeps the
  wait and the slower pace (#524). Just after a restart in the slower pace, KXLU, WMSE and KALX may show no
  song for up to 3 minutes, until their pages are due.
