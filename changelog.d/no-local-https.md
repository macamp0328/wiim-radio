# The certificate page and https://onair.local are gone

- Changed: the page on the Mac answers at plain http://onair.local only. The `/https` page, the
  certificate it handed out and https://onair.local are gone (#390).
- Changed: an On Air icon that was added from https://onair.local no longer opens. Remove it, and add
  one from https://impressivelyadequate.com instead: it opens full screen with nothing to set up.
- Changed: if you used https://onair.local, two things now work only on the public site: the
  screensaver keeping the screen awake, and the phone's own Share sheet. On the Mac's page the screen
  sleeps as usual, and Share copies the message.
- Changed: you can remove the On Air certificate from any phone or computer that has it, and delete the
  `certs/` folder on the Mac. The README says where to find the certificate on a phone.
- Changed: Status no longer has a part about HTTPS. Old `https`, `tls` and `trust_proxy` settings in
  `config.json` are ignored. YouTube Music sign-in works as before.
