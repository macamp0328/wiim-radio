# The site can be opened without its password

- New: `python3 -m hosted.deploy open` lets everyone in without the password, and `python3 -m hosted.deploy shut` asks for it again, the same one as before (#280). Until you run the first, nothing changes: the site stays shut. A later merge keeps it the way you left it.
- Changed: the check after each deploy knows which way the door is meant to be, and takes back a version that leaves it open by mistake. `python3 -m hosted.check_site` asks for no password on an open site.
- Fixed: `python3 -m hosted.autodeploy wait` no longer says that a merge changes nothing when its new page is only slow to arrive (#286).
