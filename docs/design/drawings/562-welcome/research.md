# The welcome module: research (#562)

What works and what annoys in a first-visit screen, and what that means for On Air. Words are in
`copy.md` and pictures in `page.html`, both from other sessions. Nothing here is built or decided.

**How to read the sources.** Every outside page was read on **30 Dec 2026**. A link marked *(search)*
was seen only as a search result, so trust it less. Numbered lists under "For On Air" are ranked, the
most important first. Where a line is my own judgement, no link follows it.

**Not read:** SomaFM, ICO, SAGE journals and the BPS digest turn Claude away (robots.txt or 403), and
I found no research on record shop staff cards. Nothing below rests on any of them.

**One fact to fix first:** the lineup has **18** stations today, not 17 (`onair/stations.py`). Take the
number from the lineup, never from a sentence somebody typed.

## 1. First-visit screens

### What is known

- In a test with 70 people on four iPhone apps, reading the tutorial did not help: task success 91%
  with it, 94% without. Readers rated the tasks as harder
  ([NN/g, mobile tutorials](https://www.nngroup.com/articles/mobile-tutorials/)).
- "Tutorials interrupt users, don't necessarily improve task performance, and are quickly forgotten"
  ([NN/g](https://www.nngroup.com/articles/onboarding-tutorials/)).
- Hints should be very short and about one thing. Many in a row get dismissed faster
  ([NN/g, overlays](https://www.nngroup.com/articles/mobile-instructional-overlay/)).
- People close popups without reading them. NN/g says never to show one before the visitor has seen
  any value, and suggests a thin banner that is easy to dismiss
  ([popups](https://www.nngroup.com/articles/popups/),
  [overlay overload](https://www.nngroup.com/articles/overlay-overload/)).
- The first 10 seconds decide whether someone stays
  ([NN/g](https://www.nngroup.com/articles/how-long-do-users-stay-on-web-pages/), 2011).
- People read about 20% of the words on an average page
  ([NN/g](https://www.nngroup.com/articles/how-little-do-users-read/), 2008).
- Adults read English non-fiction at about 238 words a minute
  ([Brysbaert 2019](https://www.gwern.net/doc/psychology/linguistics/2019-brysbaert.pdf), *(search)*).
  So 10 seconds is about **40 words**, if they read every one, which they will not.
- An empty state should say what is going on and give a way straight to the first task
  ([NN/g](https://www.nngroup.com/articles/empty-state-interface-design/)).

### The kinds, for this page

| Kind | Costs | For On Air |
| --- | --- | --- |
| Walkthrough, several steps | Taps before any radio | No. Miles ruled it out |
| Coach marks on the keys | Explains what already explains itself | No |
| Modal tour or full hero overlay | Hides the deck, the best thing we have | No |
| **One card over part of the deck** | A little room, one dismissal | **Yes** |
| **The empty state says it** | Easy to miss | **Yes, as the most reduced** |
| **A letter from the maker** | More words, so it must be short | Yes, if it fits on a phone |

### What Rozendaal adds

[`inspiration.md`](../../inspiration.md) says no instructions, the first touch always works, and
change the thing before adding a hint. So the welcome says **what this is** and never **how to use
it**. A boombox key already says "press me". The long press for Last 10 stays unexplained.

### For On Air

NN/g's "no popup before any value" cuts against a first-visit welcome. The way through is that it is
not a popup: the value (18 keys showing songs) is on the same screen and works.

1. **The deck is live behind it.** Pressing a station plays it and puts the welcome away, in one
   touch. That press is the best dismissal there is.
2. **40 words at most, headline 8 at most.** The first line alone must say "live radio, press one".
3. **It takes no room.** Nothing on the deck moves when it comes or goes (Miles's rule in
   [`decisions.md`](../../decisions.md) section 17, and `npm run check:entry` measures it).
4. **One thing on screen at a time.** No toast, figure question or install nudge on top of it.
5. **One close control, labelled, 40 px or more,** plus Escape. No "Next", no dots, no timer.
6. **Only two links,** quieter than the keys: the stations and what changed. (Counting may need a
   third, small one: section 5.)
7. **The most reduced concept is the empty state.** Today the card under the keys says "Nothing
   playing". On a first visit it can carry the whole welcome, with nothing to close.

## 2. Keeping the register

### What is known

- A grudge aimed at a company's practice can be short and checkable: DuckDuckGo's old billboard read
  "Google tracks you. We don't." ([about](https://duckduckgo.com/about)). Its copy blames companies,
  not the people using them.
- Harsher attacks on a competitor drew more counter-arguing and were believed less
  ([Jain and Posavac, 2004](https://www.researchgate.net/publication/228137310_Valenced_Comparisons),
  *(search)*).
- In a 2024 study of brands joking about each other, the friendly kind was the safest for the smaller
  one ([em-lyon on Béal and others](https://knowledge.em-lyon.com/en/what-kind-of-humor-should-be-used-on-social-networks/)).
- A sarcastic voice can wear thin: a Reddit ad by Oatly drew open hostility
  ([Creative Bloq](https://www.creativebloq.com/news/oatly-marketing), *(search)*).
- Mailchimp's rule: "forced humor can be worse than none at all"
  ([style guide](https://styleguide.mailchimp.com/voice-and-tone/)).
- In the US, naming a competitor in an advert is allowed, even encouraged, if it is clear and true
  ([FTC](https://www.ftc.gov/legal-library/browse/policy-statements/statement-policy-regarding-comparative-advertising)).
  On Air sells nothing and is open worldwide, so that is background and no more.
- NTS says it in one calm line: it will "prioritise human curation over algorithmic recommendations"
  ([about](https://www.nts.live/about)).

### Aim here, never there

| Fair target | Never |
| --- | --- |
| The algorithm, the infinite playlist, AI filler | The listener, their taste, what they pay for now |
| Rented music, subscriptions, engagement tricks | A station, including the commercial one |
| Our own stubbornness and small size | A named person, unless Miles writes it and checks it |

### For On Air

1. **Spite for the machine, warmth for the visitor.** Nobody reading it should feel caught.
2. **Name no company.** "Streaming" and "the algorithm" do the work. A name invites an argument
   about the company instead of a press on a key, and `inspiration.md` says any such claim is Miles's
   to write and check.
3. **One jab a screen.** The rest is plain.
4. **Follow the jab with the good thing:** a person picked this record.
5. **Claim only what is true of every station.** Not "every song picked by a person" (The Current uses
   a shared playlist, WUNC is mostly talk). Not "no adverts" (some stations play them, and the privacy
   page says so). "Most are paid for by listeners" is safe.
6. **Self-mockery is the safest joke.** A radio made out of spite is funny; a lecture is not.

## 3. Not blocking scrapers and previews

### What our site serves today

A plain fetch of `https://impressivelyadequate.com/` gets a full `<head>` (title, description,
`og:url`, an absolute `og:image` at 1200 by 630, `twitter:card`) and an **empty** `<div id="root">`.
There is no `<noscript>`. The relative `og:image` in `web/index.html` is made absolute by
`vite.hosted.ts`, so previews are fine.

### Who runs what

| Reader | Runs JavaScript | So the welcome |
| --- | --- | --- |
| Messages | No ([Apple](https://developer.apple.com/videos/play/tech-talks/205/)) | Is invisible to it |
| Discord | No ([docs](https://docs.discord.com/developers/link-previews/overview)) | Is invisible to it |
| Slack | Reads meta tags only ([robots](https://api.slack.com/robots)) | Is invisible to it |
| WhatsApp | Reads `og:` tags from the head ([Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/)) | Is invisible to it |
| Bluesky | No ([checker](https://opentweet.io/tools/bluesky-link-preview-checker), *(search)*) | Is invisible to it |
| Google | Yes, in headless Chromium ([basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)) | Is seen |
| Bing | Mostly, and suggests a pre-rendered copy for heavy sites ([2018](https://blogs.bing.com/webmaster/october-2018/bingbot-Series-JavaScript,-Dynamic-Rendering,-and-Cloaking-Oh-My), *(search)*) | Is probably seen |

### What Google says that matters here

- It keeps nothing between page loads: local storage, session storage and cookies are cleared
  ([fix JavaScript](https://developers.google.com/search/docs/crawling-indexing/javascript/fix-search-javascript)).
  **Googlebot is a first-time visitor every time.**
- It does not load content that needs a user's action
  ([mobile first](https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing)).
  So the deck must never wait for the welcome to be closed.
- It advises against full-page overlays that hide the content and suggests small banners instead
  ([interstitials](https://developers.google.com/search/docs/appearance/avoid-intrusive-interstitials)).
- Snippets come mainly from the page's own text, sometimes the meta description.
  `data-nosnippet` keeps a part out ([snippets](https://developers.google.com/search/docs/appearance/snippet)).
- Text hidden to fool search engines is spam; accordions and screen-reader text are fine
  ([spam policies](https://developers.google.com/search/docs/essentials/spam-policies)).

The deck is drawn from `/api/now`, the one `/api/` path our `robots.txt` lets crawlers ask.

### For On Air

1. **A card, not a curtain.** The deck stays in the page, visible around it, with no full-screen
   scrim. Then search loses nothing.
2. **Change nothing for robots.** No sniffing of user agents, no second version.
3. **Put a plain sentence first** ("Live radio from independent stations. Press one.") because it may
   become the search snippet. Mark the jabs `data-nosnippet` so none is quoted without its context.
4. **Do not pre-render for the welcome.** Previews already work. Pre-rendering needs a server-side
   build of the React app, and hiding it for returning visitors before first paint needs one more
   blocking script (the content policy allows no inline ones). Much work, little gain.
5. **Add a two line `<noscript>`** saying what On Air is and that it needs JavaScript. Cheap and honest.
6. **Separately, give the previews the voice.** The `description` and `og:description` are the only
   welcome a shared link ever shows. Today's line is flat.
7. **After launch, Miles can look** in Search Console's URL inspection at what Google rendered.

## 4. Showing it once

### What the device remembers

- `localStorage` has no expiry. A private window's copy goes when the last private tab closes, and a
  browser set to refuse storage throws an error
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)).
- Safari deletes it after 7 days of Safari use with no interaction with the site. A home screen app is
  exempt, and its storage is separate from Safari's
  ([WebKit](https://webkit.org/tracking-prevention/)).
- An installed app on Android shares Chrome's storage
  ([web.dev](https://web.dev/articles/webapks)). Miles uses Android.

So some people will meet it twice: iPhone visitors back after a while, a new iOS home screen icon,
private windows. That is acceptable if closing it costs one touch.

### Does it need consent?

This is my reading of the texts, not legal advice. The site is open to the UK and the EU.

- UK: storage that adapts the site to the visitor's preferences, or counts for statistics, needs no
  consent if the visitor is told and has a simple, free way to object. Each storage must have **that
  sole purpose**
  ([Data (Use and Access) Act 2025, Schedule 12](https://www.legislation.gov.uk/ukpga/2025/18/schedule/12),
  in force 5 Feb 2026).
- France: interface preferences are exempt, and so is some first-party audience measurement
  ([CNIL guidelines, paragraphs 49 to 51](https://www.cnil.fr/sites/default/files/atoms/files/lignes_directrices_de_la_cnil_sur_les_cookies_et_autres_traceurs.pdf)),
  which may include A/B testing if people are told, can object, and it lasts 13 months at most
  ([CNIL sheet 16](https://www.cnil.fr/en/sheet-ndeg16-use-analytics-your-websites-and-applications)).
- The EU's older advice is stricter: a preference may outlast the session where that is said plainly
  beside the control, and first-party counting is low risk but not exempt
  ([WP29 opinion 04/2012](https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2012/wp194_en.pdf),
  3.6 and 4.3).

### For On Air

1. **One key, `welcome-closed`, holding the date.** Set on a close or a station press, not on the
   first paint, so a page shut in two seconds still gets it next time. No cookie, no server record.
   A few words by the close control ("won't show again") meet the older EU advice.
2. **If it cannot be written, show nothing.** Otherwise it greets that person on every load.
3. **Nobody who already plays On Air is greeted.** A device with `last` or `figures-played` is not
   new. Look as the page starts; not at `figures-due`, which a first visit writes by itself.
4. **Public site only,** on the deck, never on the Mac's page, the TV, or a link to another screen.
5. **Never show it again by itself,** after an absence or a big change. A change is told by a small
   dot on "What changed" (one more key, `changes-seen`), which nobody has to close.
6. **Keep a way back:** a "What is this?" row in More.
7. **The privacy page's line,** added to "What stays on your device": *"whether you have closed the
   welcome, which welcome you were given, the day you first saw it, what it has already told us, and
   which of our changes you have seen"*. The middle three are section 5's counting. New date on the
   page, same pull request.

## 5. Which concept does better

### Assigning and counting, with nothing about anybody

- On the first visit the page draws a letter at random and keeps it in a second key,
  `welcome-count` (a second key, because of the sole-purpose rule above), with the day and which of
  the four below have been sent. From then on the device always gets the same letter. Nothing is
  derived from the browser or the address. (The letter also picks the design, so "for counting only"
  is arguable. The switch and the privacy lines are wanted either way.)
- Four things, **each sent once by each device**, so a regular does not outvote a newcomer:

| What | When the page says it | Why |
| --- | --- | --- |
| `shown` | The welcome is drawn, on the page's very first ask | The bottom of every fraction |
| `press` | A station was pressed within 60 seconds | Did it get them to try |
| `three` | A play passed 3 minutes (`MARKS` in `listeners.py`) | Did they really listen |
| `back` | The site is opened on a later day | Did it stick |

- "Closed it" is not worth counting: pressing a station closes it too, and a close says little.
- **How it travels.** `shown`, `press` and `back` go as one new header on the `/api/now` the page asks
  anyway, shaped `b.shown`. The proxy passes it on only in that shape, and the server adds one to a
  total. No id, no hash, kept a year like the other totals.
- **`shown` must not wait.** The page asks only every 3 to 60 seconds. If `shown` waited for the next
  ask, a welcome that drives people off would lose them from the bottom of its own fraction and look
  better for it. So it rides the first ask, made as the page loads, and `press` gets an ask of its own
  at once.
- **So `shown` goes before anyone can reach the "count me" switch in More.** The UK text wants people
  told and able to object. For the design session: a few words on the card ("we count, namelessly")
  with a privacy link where it can be turned off. Waiting for a first touch instead would bring back
  the bias above.
- **The three minutes use the server's clock, as now.** During the first visit the listening word
  grows from `<slot>.<id>` to `<slot>.<id>.b`, and where `listeners.py` tallies the 3 minute mark it
  tallies the letter's too. Once a play has run 3 minutes, no later play carries it. The pattern in
  both `web/functions/api/[[path]].ts` and `listeners.py` has to allow it.
- `hosted/totals.py` prints a row for each letter. `?welcome=a` shows any concept, uncounted.

### How many visitors it takes

Chance of seeing a real gap 8 times in 10, at the usual 95% bar, from a base of 20% (the launch
goal's own 10 in 50). My arithmetic, two-proportion test; three concepts have the bar split in three.

| The truth is | New devices per concept | Total, two concepts | Total, three |
| --- | --- | --- | --- |
| 20% against 40% | 82 | 164 | 327 |
| 20% against 30% | 294 | 588 | 1,176 |
| 20% against 25% | 1,094 | 2,188 | 4,380 |

**Two different numbers.** With 100 devices each, one concept has to be truly about 18 points better
(20% against 38%) to be caught 8 times in 10. The test itself passes on a *seen* gap of about 13
(20 devices against 33). Smaller true gaps will mostly be missed. Looking early and stopping at the
first good number makes luck look like a result; decide the number beforehand and wait
([Evan Miller](https://www.evanmiller.org/how-not-to-run-an-ab-test.html)).

Robots that render the page may send `shown`. The letters are random, so this waters all the concepts
down alike, and Google presses nothing.

### If that is too few

1. **Miles's eye, on his phone.** It was always going to decide; let it.
2. **Five people who have never seen it,** each on their own phone. After 10 seconds: "What is this?"
   Then watch the first touch. It finds what confuses; it does not rank concepts. (Five is the usual
   number, and [CXL](https://cxl.com/blog/ab-testing-alternatives) argues for far more, *(search)*.)
3. **The numbers as a smoke alarm:** a concept where hardly anyone presses a station is broken.
4. **One after another** (a fortnight each) is weakest: a shared link on one day swamps the rest.

### For On Air

1. **Launch two, not three,** if the numbers are to mean anything. Three is fine for the fun of it.
2. **Make them really different** (for instance no card, a card, a letter). Only big differences are
   likely to be caught.
3. **Write the rule down before launch:** judge on `three` over `shown`; look once, at 200 new devices
   or on 1 March 2027; call a winner only if the two-proportion test passes at 95% (at 100 each, a seen
   gap of about 13 points). Otherwise Miles picks.
4. **A "count me" switch in More,** off meaning no letter is stored or sent. The UK text asks for it.
5. **The privacy page's line,** under "What On Air keeps": *"**Which welcome works.** On your first
   visit your device picks one of our welcomes by chance. It tells us, once each, that it showed, that
   you pressed a station, that one played for three minutes, and that you came back another day. Only
   totals are kept, for a year, with no number, name or address. Turn this off in More."*
6. **Take it out when it has answered.** Remove the losers, the header and the line.

## 6. The stick figure

### What is known

- Animation should be "unobtrusive, brief, and subtle", for feedback more than delight
  ([NN/g](https://www.nngroup.com/articles/animation-purpose-ux/)).
- Clippy was hated for interrupting, for being unhelpful and for being hard to turn off
  ([Mental Floss](https://www.mentalfloss.com/article/504767/tragic-life-clippy-worlds-most-hated-virtual-assistant),
  *(search)*).
- Mailchimp's mascot "smiles, winks, and sometimes high-fives, but he does not talk"
  ([style guide](https://styleguide.mailchimp.com/voice-and-tone/)).
- Movement that starts by itself and lasts over 5 seconds beside other content needs a way to stop it
  ([WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide)).
- Movement set off by a touch should be able to be turned off, for instance by
  `prefers-reduced-motion`
  ([WCAG 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions)).

### For On Air

1. **One figure, one trick, once, under 5 seconds.** Then it rests or leaves. No loop.
2. **It answers the first touch** (it jumps, waves, ducks) and is gone before the song starts. That is
   the Rozendaal part: something answers, and nobody explained it.
3. **It never talks, points at what to do, or covers a key, Stop or the close control.** It has no hit
   area of its own, or one that steals nothing.
4. **Reduce motion:** it stands in a silly pose and does not move, as the figures do today.
5. **It is the device's first visitor,** not an extra one: book the next figure as usual
   (`figures-due`), so they stay rare ([section 19](../../decisions.md)).
6. **Make the trick about the welcome:** it can trip over the card, or shove it away when a station is
   pressed. A trick that would work anywhere is decoration.
7. **Drawn with the existing code** (`features/figures/draw.ts`), hidden from screen readers, no new
   dependency and no video.

## 7. The two linked pages

### Change log

- "Changelogs are for humans, not machines": newest first, dated, grouped by kind
  ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)).
- Well kept change logs write short lines under a date, many starting with a verb
  ([Things](https://culturedcode.com/things/releasenotes/),
  [Linear](https://linear.app/changelog), [Obsidian](https://obsidian.md/changelog/)).
- `CHANGELOG.md` holds **243 versions from 18 to 30 Dec, about 23,000 words**, much of it about the
  Mac, the tests and the deploy. It cannot be the page.

1. **A hand-written list for listeners,** by date, not by version number. Only what a visitor to the
   public site could notice.
2. **About 10 lines on screen,** each 20 words at most, newest first, older ones below.
3. **One joke at most.** The list shows care by being short and true.
4. **Keeping it fresh is the risk.** A line in the `changelog.d/` fragment marked for listeners would
   feed it; decide that when it is built.

### The stations

- NTS shows its 16 mixtapes as artwork, a name, one line and Play
  ([Infinite Mixtapes](https://www.nts.live/infinite-mixtapes)). No essay until you ask.
- Across 50 experiments, more choice did not reliably put people off, though results varied widely
  ([Scheibehenne and others](https://econpapers.repec.org/RePEc:oup:jconrs:v:37:y:2010:i:3:p:409-425)).
  18 is not too many if each can be told apart.
- We already have the parts: a line to choose by for all 18 (`web/src/stories/lines.ts`) and a story
  for each (about 400 to 900 words in `docs/station-stories/`).

1. **A wall, not a directory:** each station's own colour, name, city and its one line. No search box,
   no filters, no logos.
2. **The story unfolds on a tap,** and a labelled "Play" plays it. Nothing else tunes.
3. **Say who picks the music and who pays,** with the station's link to give where it has one (Dave
   FM sells adverts and asks for nothing). That is the point of the whole site.
4. **Do not call it "Guide".** That key is the programme schedule.

### Opening them without stopping the radio

| Way | Radio | Search | On a phone |
| --- | --- | --- | --- |
| **A screen in the app** (`#/stations`, `#/changes`) | Keeps playing | Not a page of its own | Back works, deck's frame |
| A plain page in a new tab, like `/privacy` | Keeps playing | Indexed | A new tab, clumsier |
| A plain page in the same tab | **Stops** | Indexed | Never do this |

Google advises against loading different content by `#` fragment
([fix JavaScript](https://developers.google.com/search/docs/crawling-indexing/javascript/fix-search-javascript)),
so a screen will not rank by itself.

1. **Screens in the app.** One feature folder each, plus their routes in the shell.
2. **Later, if Miles wants the station stories found by search,** build a static `/stations` page from
   the same files, opened in a new tab.

## Ten things for the design and copy sessions

1. **Say what it is, not how to use it.** The keys explain themselves.
2. **40 words at most,** headline 8, and the first line says "live radio, press one". If the welcomes
   are counted, a few of the words and a small privacy link say so.
3. **A card or the empty state, never a curtain.** The deck stays lit and works; nothing on it moves.
4. **Pressing a station is the main way out.** One labelled close beside it, and no steps.
5. **Spite at the machine, never at the listener or a station,** no company named, one jab a screen.
6. **Only true claims:** 18 stations, most paid for by listeners. Not "all human", not "no ads".
7. **One plain sentence first** for search; the jabs are `data-nosnippet`. Previews never see the
   welcome, so the `og:` line is its own small job.
8. **The figure does one silent trick, under 5 seconds,** answers a touch, holds still under reduce
   motion, and counts as its one rare visit.
9. **Make the two concepts very different.** At our size a true gap under about 18 points will
   likely be missed, so Miles's eye and five strangers' phones are the real test.
10. **Call the pages "The stations" and "What changed",** short and in the app, so the radio never
    stops.
