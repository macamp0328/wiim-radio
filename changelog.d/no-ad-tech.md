# No ad tech, in writing

- New: the public site has a short privacy page at `/privacy`, linked at the bottom of More. It says what is kept (next to
  nothing), that nothing is sold, and which other companies a listener's browser meets.
- New: a `robots.txt` of our own. It turns away ad companies, data brokers and AI training programs by name. Search engines, and an
  AI assistant that a person sent, are welcome. It is a request: polite programs obey it, others need a setting at Cloudflare.
- New: `ads.txt` and `app-ads.txt` say that nobody may sell adverts in On Air's name, and three small files tell programs
  that visitors' data is not sold, that the pages may not be used for data mining, and where to report a security hole.
- New: `SECURITY.md` tells people who find a hole to report it privately.
- Changed: browsers now remember for a year, not 30 days, to visit the site only over a secure connection.
- New: `python3 -m hosted.check_site` looks at all of these on the live site.
