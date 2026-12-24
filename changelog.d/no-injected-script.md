# No more script error on the public site

- Fixed: every visit to the public site logged an error in the browser's console, because Cloudflare put its own bot detection script into the page and the site's security rules refused it. The page now asks Cloudflare to leave it as it is. The security rules are as strict as before, and nothing has to be changed at Cloudflare (#374).
