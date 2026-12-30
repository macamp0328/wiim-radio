# Going live

How On Air goes on the internet at `impressivelyadequate.com` (#94), what each step makes, what it costs
and how to undo it. **It is live since 22 Dec 2026, and open without a password since 23 Dec 2026.** To have merges go live by themselves, see "Once"; for all else, "Afterwards". How it works inside is in
[`hosted/README.md`](../hosted/README.md).

Two companies are involved. **Cloudflare** has your domain and will hand out the page. **AWS** will run
three small programs: one asks the stations what they play every minute, one reads their schedules, one
answers the page. The music itself never goes through either: a phone gets it straight from the station.

## What it costs

**Expect $0 a month.** It is not a promise:

- **Cloudflare cannot send a bill** for this on its free plan. After 100,000 questions in a day the songs stop
  changing until midnight UTC (7 PM Eastern in winter); the music goes on. That is about 400 people listening two hours each.
- **AWS can.** It has no "stop at $0" switch. Normal use stays inside what is always free. Somewhere past 130
  people listening two hours a day it costs cents: at most about 45 cents a month, because Cloudflare's daily limit comes first.
- **The worst case is a stranger who finds the hidden AWS address** and floods it on purpose. A cap on how many
  copies run at once holds that to about $2 a day, or about $5 a day on a new AWS account, where AWS sets the cap itself.
  AWS tells the budget alert about costs only every 8 to 12 hours, so a few dollars could be gone before the
  email comes. Then `python3 -m hosted.deploy off` stops it.
- **On a new AWS account, that limit can grow.** AWS raises it by itself as the account is used, and then a flood
  could cost more than $5 a day. The site can have its own, lower caps once the limit is 108 or more: ask AWS for a
  higher one (free: Service Quotas, AWS Lambda, Concurrent executions), then run `python3 -m hosted.deploy api` again.
  It says "too few to divide up" for as long as the limit is too low. AWS may also pass 108 by itself, so until the
  caps are set, run it again once a month or so. In a flood, use `off`.
- The code's storage is a fraction of a cent a year. The domain costs what it does today.

## Choices to make first

1. **Which AWS account?** One you have, or a new one? The free amounts are for the whole account, so anything
   else you run there shares them. The budget alert counts only the kinds of service On Air uses, so other things in the
   account do not set it off, unless they cost money for the same kinds. Look at last month's bill first
   (Billing and Cost Management, Bills): Lambda, DynamoDB, CloudWatch, CloudWatch Events, S3, Data Transfer.
   - *Made before 15 July 2025:* nothing to choose. What this site uses is free for good.
   - *Made since then:* AWS asks "free plan" or "paid plan". **The free plan closes the account after 6 months**
     (or when its credits run out), and the site goes with it. Take the **paid plan**: the always-free amounts are
     the same, and you pay only for what goes past them.
2. **The password** for the site: 12 characters or more. Four unrelated words are good. You will give it to people.
3. **`www.impressivelyadequate.com` too?** Suggested: no, not now.

Settled already: the site starts without a YouTube key, so Share sends the song's name, the station and the site's address.
The table at the end says how to add one.

## Part 1: only you can do these

Do them in this order. Nothing here costs anything.

1. **Sign in to AWS.** In a terminal, then follow the browser:

   ```bash
   aws login
   ```

   *Makes:* a sign-in on this Mac that runs out by itself. *Undo:* `aws logout`. Use a user that may manage
   everything; if the account has only its main (root) sign-in, turn on two-step sign-in for it first.

   *If this Mac already has AWS keys for something else,* give this sign-in a name of its own, and put
   `AWS_PROFILE=onair` before every `python3 -m hosted.` command below:

   ```bash
   aws login --profile onair
   ```

   ```bash
   AWS_PROFILE=onair python3 -m hosted.deploy first
   ```

   *Undo:* `aws logout --profile onair`; without the name it signs out the other one. Every `hosted.deploy` command
   starts by saying which account it is in.

2. **Sign in to Cloudflare**, with the account that has the domain:

   ```bash
   npx wrangler@4.177.0 login
   ```

   *Makes:* a sign-in on this Mac. The tool runs from a cache and is not installed. *Undo:* the same with `logout`.

## Part 2: you run these, and a session checks

Each command shows what it will do and waits for your answer. A session gives you each command, explains it and checks the result from outside, but does not run it;
the typing is yours. They run from a clean copy of `main`.

3. **The budget alert, before anything else:**

   ```bash
   python3 -m hosted.deploy first
   ```

   It asks for the last four digits of the AWS account number (top right in the AWS console) and the email
   address for the alerts, which is written in no file here.
   *Makes:* an alert at 10 cents, at $1, and when the month is heading past $1, for the kinds of service On Air uses; and an
   empty, private storage bucket for the code. Run again later, it brings the alert up to date and asks for no address. *Costs:* nothing. *Undo:* `python3 -m hosted.deploy down --everything`.

4. **The site:**

   ```bash
   python3 -m hosted.deploy
   ```

   It asks for the new password twice, shows AWS's list of what will be made, and asks. Then it does the same for
   Cloudflare. About five minutes.
   *Makes on AWS:* a table for songs and schedules, three functions, two timers, three logs kept for 14 days, and
   the permissions between them. *Makes on Cloudflare:* a Pages project with an address ending in `.pages.dev`.
   *Costs:* see above. *Undo:* `python3 -m hosted.deploy down`.

5. **Check it, while only we know the address.** Wait two minutes for the first round, then use the address that
   step 4 ended with:

   ```bash
   python3 -m hosted.check_site --site https://THE-ADDRESS.pages.dev
   ```

   It only reads, asks for the password, and says `ok` or `WRONG` for each thing. "http leads to https" may be wrong
   until step 7. Once "The other door" (step 8) is shut, this address says `WRONG` for the door, and that is right: check the domain
   instead (step 9).

## Part 3: only you again, in Cloudflare's website

6. **The domain.** Workers & Pages, the project `impressivelyadequate`, Custom domains, Set up a custom domain,
   `impressivelyadequate.com`, then confirm.
   *Makes:* one DNS record and a certificate, in a few minutes. If the domain shows something today, this replaces
   it: look first. *Costs:* nothing. *Undo:* remove it on the same page.

7. **Always https.** The domain, SSL/TLS, Edge Certificates, Always Use HTTPS: on. *Undo:* off.

8. **One brake (worth it, not needed).** The domain, Security, rate limiting rules: when the path starts with `/api/`,
   more than 100 requests in 10 seconds from one address, block. The free plan has one such rule. It slows down one
   person who would use up the day's 100,000; it does not make that impossible. *Undo:* delete the rule. On since 23 Dec 2026, blocking for 10 seconds, the only
   length the free plan has. A fast test from one computer meets it too: the answer is then 429.

   **More, all free, the first ones set on 23 Dec 2026** (#281):
   - **Only the USA for now: kept, and off** since the site opened to every country (Miles, 30 Dec 2026, #307). Security rules, custom
     rule "Only the USA for now": while it is on, everything at `impressivelyadequate.com` is blocked when
     `ip.src.country ne "US" and ip.src.asnum ne 8075`. AS8075 is Microsoft's network, where GitHub's machines run:
     without it, a check after a deploy from a machine abroad would fail and take a good deploy back. When to use it
     again: "Opening to the world, and shutting it again", below.
   - **Both this rule and the brake cover `impressivelyadequate.com` only,** not the Pages project's own addresses (the one
     ending in `.pages.dev`, and one for each deployment), which are Cloudflare's. There the site keeps strangers out
     itself, once you have done "The other door" below.
   - **No email comes from this domain.** Three TXT records under DNS (SPF, DKIM and DMARC) tell mail services to
     refuse any that claims to. Change them first if the domain is ever to send email. *Undo:* delete the three.
   - **DNSSEC** (DNS, Settings), so that nobody can forge the domain's address. *Undo:* disable it there, and do that
     well before moving the domain to another company.

   - **AI training programs are turned away** (Miles, 30 Dec 2026). The domain, Security, Settings, "AI Crawler and Agent
     access policies", the gear: Training on **Disallow**, and **Bot Preference Sync** on. Search and Agents stay on
     Allow: those are search engines, and assistants that a person sent (#345). Programs that only train get 403 (GPTBot,
     ClaudeBot, CCBot, Bytespider and Amazonbot did that day), and Cloudflare writes lines of its own above our `robots.txt`.
     Those also ask two search engines to stay away that ours lets in: Baidu (China) and Huawei's Petal Search.
     **Never put Training on Block:** the crawlers of Google, Bing and Apple serve search and training both, so Block would
     take the site out of search. Those are only asked not to train. *Undo:* Training on Allow, and the switch off.
   - **Meta's training program is blocked by name** (Miles, 30 Dec 2026), because the setting above let it in. AI Crawl Control,
     Security, the switch of Meta-ExternalAgent. Cloudflare keeps it as a custom rule, "AI Crawl Control - Block AI bots by User
     Agent", one of the five the free plan has. Link previews on Facebook come from another program and still work. *Undo:* the switch off.

   **The other door (once, about two minutes, free, #310).** At a `.pages.dev` address the page still opens, but its stations and songs
   answer only GitHub's check after a deploy, which sends a secret. You make that secret, and nobody sees it, you included.
   Any order is safe, before or after the merge that brought this; before is best, because that merge then puts it in force.

   1. Sign in to Cloudflare, if it has run out. A browser opens: Allow. The terminal then says "Successfully logged in".

      ```bash
      npx wrangler@4.177.0 login
      ```

   2. Make the secret and store it in both places. It is one line, and it shows no secret.

      ```bash
      S=$(openssl rand -hex 32) && printf %s "$S" | gh secret set ONAIR_CHECK_SECRET --env public-site --repo macamp0328/wiim-radio && printf %s "$S" | npx wrangler@4.177.0 pages secret put ONAIR_CHECK_SECRET --project-name impressivelyadequate; unset S
      ```

      You will see two lines that say it worked: GitHub's "Set Actions secret ONAIR_CHECK_SECRET", then Cloudflare's "Success! Uploaded secret
      ONAIR_CHECK_SECRET". If either is missing, run the same line again: it makes a new secret for both.

   3. Nothing changes yet: Cloudflare gives a secret only to a page put up after it. The next merge that changes the site does that.
      To have it now, once the change itself is merged, run this from a clean copy of `main` and answer its questions as in step 4:

      ```bash
      python3 -m hosted.deploy
      ```

   4. Look at it. Open `https://impressivelyadequate.pages.dev/api/now`: it says `On Air is at https://impressivelyadequate.com`.
      Then open the site itself: everything plays as before.

   *If one of the two is missing or they differ,* the site itself is as always, and no deploy is taken back for it. With none at Cloudflare the
   `.pages.dev` addresses stay open, as before. With none at GitHub, or another one, a run that Cloudflare challenges says **NOT CHECKED**: do number 2
   again. *A new secret:* the same, and number 3. *Undo:* the line below, then number 3.

   ```bash
   npx wrangler@4.177.0 pages secret delete ONAIR_CHECK_SECRET --project-name impressivelyadequate
   ```

   *What stays open:* each page put up before this keeps an address of its own (eight random characters, then `.impressivelyadequate.pages.dev`), and
   its old code answers there. They are hard to guess, and nothing of ours shows them. `python3 -m hosted.deploy --new-secret` shuts them all at once: the site
   itself is without songs for the minute it takes, and the page can then not be rolled back to one from before.
   Someone at a `.pages.dev` address still uses up the day's 100,000 with each refused request.

9. **Check the real address:**

   ```bash
   python3 -m hosted.check_site
   ```

## On your phone: Wi-Fi off, on mobile data

The first three are for while the site wants its password. Once it is open, the deck comes at once instead.

- [ ] Open `https://impressivelyadequate.com` in Chrome. The sleeping deck and the password field show.
- [ ] Type a wrong password once: it says so. Type the right one: the deck wakes and no key moves.
- [ ] Reload, then close Chrome and open it again: no password is asked.
- [ ] Play each of the 18 stations for a few seconds. Each makes sound.
- [ ] Play one and lock the phone. After five minutes it still plays, with the station on the lock screen.
- [ ] Pause and play from the lock screen, and from Bluetooth earphones or the car if you have them.
- [ ] While it plays, turn Wi-Fi on and off again. The music comes back by itself.
- [ ] The song on the card changes within a minute or two of the music.
- [ ] Last 10, the Guide, the Map and Status open and are filled. The map puts you roughly where you are.
- [ ] Share a song to someone. The text names the song, the station and the address, and the address opens the site.
- [ ] No Save key shows anywhere. While you play a station, its key says how many are listening.
- [ ] Add it to the home screen and open it from there.
- [ ] Someone with an iPhone: play, lock for five minutes, then pause and play from the lock screen.
- [ ] The next day: no email from AWS, and Billing in the AWS console says $0.00.

## Opening to the world, and shutting it again

**The site is open to every country** (Miles, 30 Dec 2026): it limits nobody, and each station decides for its own stream.
This is how it was opened, and how to shut it in a hurry. Only you do this,
in Cloudflare's website (#307). It costs nothing and takes a minute. No code and no deploy is involved, and the password door (`hosted.deploy open` and `shut`) is another thing: leave it alone.

**Before the first time:** the newest version should be live (`python3 -m hosted.autodeploy wait`), so that a
station that does not reach a listener says so in words.

**To open:**

1. Sign in at <https://dash.cloudflare.com> and choose the domain `impressivelyadequate.com`.
2. **Security**, then **Security rules**. Find the custom rule **Only the USA for now**.
3. Switch it **off** (disable it). **Do not delete it**: off, it is kept for the way back.

**Straight afterwards, check from outside:**

- [ ] The rule shows as off, and the rate limiting rule ("One brake") still shows as on. It now covers the world.
- [ ] `python3 -m hosted.check_site` says `All well.` This is a check from the USA: it shows that nothing broke
      at home, and cannot show what someone abroad gets.
- [ ] Someone in another country, on their own connection, opens `https://impressivelyadequate.com`: the deck
      comes, a few stations make sound, and the Map shows their house under their city's name (on an island in the sea if they are off the map). Ask
      which stations stay silent.
      If you know nobody to ask, Cloudflare's Analytics for the domain shows
      visits by country.
- [ ] A day or two later: no email from AWS, and `python3 -m hosted.totals` looks like listeners and not like a
      machine (a jump to many at once, all on one station).

**Shut it again** if any of these happens:

- A station, a stream host, a music rights company or a lawyer asks you to, or writes about listeners abroad.
- Cloudflare says the day's 100,000 questions are nearly used up, or the songs stop changing in the evening.
- AWS's cost alert arrives. (For a flood that is costing money, `python3 -m hosted.deploy off` is the harder stop.)
- Cloudflare's Security events show a flood from somewhere, more than the brake holds back.

One station that is silent in one country is not a reason: the page says so, and the others play.

**To shut:** the same place, and switch **Only the USA for now** back **on**. A page
already open abroad keeps playing the music it has, which comes straight from the station, but gets no new songs.
Then check: the rule shows as on, and `python3 -m hosted.check_site` still says `All well.`

*If the rule was deleted,* make it again: Security rules, custom rule, the name above, when
`ip.src.country ne "US" and ip.src.asnum ne 8075`, action Block.

**The deploy check is right either way.** It runs on GitHub's machines (AS8075, let in by the rule) or on your
Mac. Run by hand from another country while the rule is on, `check_site` says `WRONG` for a page that answers
403: that is the rule, not a fault.

## Once: let GitHub put merges live by itself

After this, a merge that changes the site is on the internet a few minutes later and you do nothing. It costs nothing. About five minutes, once.

1. **Sign in**, if it has run out: `aws login`, and `npx wrangler@4.177.0 login` (Part 1).

2. **From a clean copy of `main`:**

   ```bash
   python3 -m hosted.deploy github
   ```

   It says what it will do and asks (`y`). Then it shows AWS's list, which should be two things to make, a role and
   GitHub's name as one who may ask (`OIDCProvider`), and asks again (`y`).

3. **It shows a web address for Cloudflare.** Open it. Choose the account. The page should already say
   **Account, Cloudflare Pages, Edit**, and nothing else. Then: Continue to summary, Create Token, Copy.

4. **Paste it in the terminal**, where nothing shows, and press Enter. It says "Done". Close the web page: nobody needs the token again.

| It makes | Where | Undo |
| --- | --- | --- |
| The environment `public-site`, which only `main` may use, with the three things below in it | GitHub | The repository, Settings, Environments, delete it |
| The role GitHub may take for an hour, for this site and nothing else. No key is stored. | AWS, stack `onair-github` | AWS: CloudFormation, `onair-github`, Delete (`down --everything` does it too) |
| A token that can change Cloudflare Pages and nothing else | Cloudflare | Cloudflare: Manage Account, Account API Tokens, delete it |
| The switch `PUBLIC_SITE_DEPLOYS`, on | GitHub | `gh variable set PUBLIC_SITE_DEPLOYS --body off` |

**Then one rehearsal**, which a session can start with your yes. It puts the newest version up, fails the last check on purpose and
takes all of it back, so that the way back has been tried before it is needed. It ends red, and that is right:

```bash
gh workflow run deploy.yml -f rehearse=true
```

**What still waits for you:** anything that would delete or replace something, touch the table with the song log, or change who may
do what. Then nothing goes up, the run says **HELD** and what it is about, and a session tells you. To let it through, run
`python3 -m hosted.deploy` from a clean copy of `main` and read AWS's list before you say yes.

**If a new version does not work** on the live site, the one before it comes back by itself within minutes.

**If the run says NOT TAKEN BACK**, it also says what to do. For the page that is a rollback at Cloudflare. Otherwise AWS could not be put back by itself and still runs the new version. Run
`python3 -m hosted.deploy back` and choose the one the run names. Not `python3 -m hosted.deploy`: that puts the newest up again.

**A new token** (you deleted it, or think someone saw it): the same command again.

## Afterwards

| To | Do |
| --- | --- |
| Put a new version up | Nothing: a merge does it, once the part above is done. By hand, any time: `python3 -m hosted.deploy`, from a clean copy of `main`. |
| Stop merges from going live for a while | `gh variable set PUBLIC_SITE_DEPLOYS --body off`, and `on` again. A deploy that has already started still finishes. |
| See how many listened, and for how long | `python3 -m hosted.totals`, or with `--days 30`. It only reads. Visitors are on Cloudflare's own dashboard. |
| Open the site to everyone, with no password | `python3 -m hosted.deploy open`. AWS's list should have `ApiFunction` to change, and nothing to make or DELETE. A later merge keeps it open. |
| Shut it again | `python3 -m hosted.deploy shut`. The old password works again. Music that plays goes on. |
| Check it, open or shut | `python3 -m hosted.check_site`, signed in to AWS: that is how it knows which way the door is meant to be. It asks for the password only when the site wants one. |
| Change the password (logs everyone out) | `python3 -m hosted.deploy api --new-password` |
| Add song links to Share | `python3 -m hosted.deploy api --youtube-key`, with a search-only key from Google Cloud |
| Go back a version on AWS | `python3 -m hosted.deploy back`. The next merge that changes the site puts the newest up again, so stop merges first. |
| Go back a version of the page | Cloudflare: the project, Deployments, the three dots, Rollback. Not to one from before a `--new-secret`. |
| Stop AWS at once | `python3 -m hosted.deploy off`. Only `on` undoes it: a new deploy does not, and merges are held meanwhile. On a new AWS account, run `python3 -m hosted.deploy api` after `on`. |
| Make sure the alert counts (once, a few days after the start) | AWS: Billing and Cost Management, Cost Explorer, grouped by Service. The names it shows for Lambda, DynamoDB, CloudWatch, CloudWatch Events, S3 and Data Transfer must be those in `hosted/first.yaml`, letter for letter: the alert says nothing about a name it does not know. |
| Take it all down | Remove the custom domain in Cloudflare, `python3 -m hosted.deploy down`, then delete the Pages project |

Taking it down loses the song log and the listener totals, and nothing else.
