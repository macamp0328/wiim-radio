# The new page loads with less to download

- Changed: the Mac now sends the new page at `/next/` compressed (gzip) to browsers that accept it, so
  the first load after a release is much smaller (part of #137). Today's page, the station data and
  the streams are sent as before.
