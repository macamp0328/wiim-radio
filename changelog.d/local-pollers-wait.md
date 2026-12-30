# The try-out pollers wait when the Mac has been refused

- Fixed: the two commands that try the public site's poller on the Mac (`hosted.poller` and
  `hosted.local`) asked Spinitron even while the dashboard there was waiting out its refusal. They now
  wait out what it had been refused when they started. Part of #539.
