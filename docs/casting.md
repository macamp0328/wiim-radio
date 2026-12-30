# Casting to a TV, for everyone

How On Air's Cast app (#334) is published with Google, what Google asks of it, and how the page answers that. How it works
inside is in [`web/README.md`](../web/README.md), "Casting to a TV" and "The TV's page".

**Where it stands (30 Dec 2026): built and live, not published.** Until it is, only the TVs registered in the console can be
cast to. The developer account is there and paid for, and the app exists: id `99145731`, the `cast` of `web/site.json`.
So there is no account to make, nothing to pay and no code to change on the day.

## The day: about 40 minutes

Do them in this order. Publishing comes last because it is the one step the public sees.

### 1. Put the newest page up (5 minutes)

Merge the pull request that brought this file, then:

```bash
python3 -m hosted.autodeploy wait
```

It says when the merge is live. On the phone, close On Air's tab and open it again.
<https://impressivelyadequate.com/privacy> must open: Google's terms want a privacy policy, so do not publish without it.

### 2. Try it from the phone (25 minutes)

Chrome on Android, on the same Wi-Fi as the TV. Use the newer TV first. **A row marked "must" that fails stops the launch**; any other
is written down and can follow.

| # | Do | Right when | |
| --- | --- | --- | --- |
| 1 | Play KEXP on the phone. Tap **Cast**, top right, and choose the TV | Chrome's list has the TV. The TV shows the boombox, then the screensaver. The sound moves, and the phone falls silent | must |
| 2 | Tap three other stations, quickly | The TV ends on the last one | must |
| 3 | Tap **Cast** again, and move **TV volume** | It starts where the TV is, the TV follows, and nothing jumps back. On a TV that plays through a stereo (the SHIELD), the fader makes way for a line about the TV's own remote within some 5 seconds | must |
| 4 | Change the volume with the TV's own remote. Then mute it there, and nudge the fader up | The fader on the phone follows. The TV comes out of mute at the fader's level, with no loud moment | |
| 5 | Press the phone's volume keys | Write down whether the TV follows. Google does not say, for a web page | |
| 6 | Tap **Stop**, then a station | Silence with the picture still up; then sound | must |
| 7 | Lock the phone for 5 minutes, then unlock it | The TV played on. The phone says "On (the TV)" again within half a minute | must |
| 8 | Reload the page in the middle of a cast | It finds the TV again by itself | |
| 9 | Turn the phone's Wi-Fi off for 20 seconds, and on | The TV plays on, and the phone finds it | |
| 10 | Open the page on a second device and tap **Cast**, same TV | It takes up the station that is on, and does not stop it | |
| 11 | Open **More**, tap **Cast to a TV** | The TV goes back to what it was. The phone holds the station, silent | must |
| 12 | Cast KALX or WFMU for 3 minutes | It plays. A small skip now and then is known | |
| 13 | The same as 1 on the second generation Chromecast | A plain card: station, song, cover. It can be read from the sofa, and the sound plays | must |
| 14 | *A session does this one from the Mac, with the TV on: a phone is offered only its own state's station.* WUAL 91.5 or KUOW 94.9 for 3 minutes, on each TV | It sounds within a few seconds and does not drop out (#523) | |
| 15 | On the best TV, leave WYEP on for 15 minutes while you do step 3 | No gap you can hear | |

If something sounds wrong, or the phone loses the TV, this reads the TV's own diary while it is still casting: its streams, how
many phones it has, and what it was asked for (with no address it lists the TVs):

```bash
python3 -m tools.cast_trail
```

Rows 12 to 14 are also what #523 waits for: tick them off there.

### 3. Fill in the form (5 minutes)

<https://cast.google.com/publish>, signed in as the account that owns the app. **Applications**, then **Edit** beside `99145731`
(not `15E58E6A`, the test rig, which is never published).

| Field | Put | Now |
| --- | --- | --- |
| Name | `On Air` | `On Air test` |
| Receiver Application URL | leave: `https://impressivelyadequate.com/tv` | right |
| Guest Mode | leave ticked | ticked |
| Google Cast for Audio | **leave unticked** (see "Choices") | unticked |
| Android TV: Package Name | leave empty: there is no Android TV app | empty |
| Sender Details: Android, iOS | leave empty: there are no such apps | empty |
| Sender Details: **Chrome**, Website URL | `https://impressivelyadequate.com` | empty, and at least one sender is needed |
| Listing: discover your app on Google properties | **yes** | yes |
| Category | `Music & Audio` | not chosen |
| Countries | `All countries` | all |
| Title (50 at most) | `On Air` | empty |
| Description (80 at most) | `Live radio from stations across the country. Your phone is the remote.` (70) | empty |
| Graphics: Icon, 512x512 | `web/public/icon-512.png` | empty |
| Additional Translations | leave: Google translates by itself | none |

**The icon is the moment you agree to Google's terms**: the form says that uploading a picture is agreeing to the
[Cast SDK terms](https://developers.google.com/cast/docs/terms). What they ask is below. Then **Save**.

**Settings**, at the left: your name and an email you read. Google writes there if something is wrong, and it may take an app down
without notice.

### 4. Publish (1 minute)

**Overview**, **Publish** beside `99145731`. It shows a preview, or names what is missing. Then **Publish**.

Google's pages mention no review and give no time. The status in the list turns from Unpublished to Published.

### 5. See that a stranger's TV can use it (5 minutes)

A registered TV proves nothing: it worked before. Use a friend's TV, or in the console **Devices**, **Remove** one of yours and restart it
(it can be added again; that takes about 15 minutes and a restart). Cast to it as in row 1.

- The TV is not in the list: restart the TV, and look again in an hour, then the next day.
- It is in the list and the page does not come: `python3 -m hosted.check_site` has a line for the TV's page.

### 6. Tell a session "the Cast app is published"

It changes the lines that say it is not (this file, `README.md`, `web/README.md`, `docs/agents/web.md`), closes #334 and files what the
table turned up.

## If it has to stop

- **In our hands, in minutes:** put `Cast` away by making `castOptions` in `web/src/api/castStart.ts` answer `undefined`, in a pull request. TVs that
  play go on.
- **In Google's:** the console has **Remove** beside the app. Do not use it for a pause: a new app has a new id. Google also says that an app *it*
  took down counts as a strike against the account, and must not be published again before the fault is put right.

A change to the form counts only after **Publish** again. A change to the page needs nothing at Google: the TV loads `/tv` afresh at each cast.

## Choices, and why

- **Speakers without a screen: not yet.** A Nest Mini could play On Air if the box were ticked. Nobody has tried it, Google wants no pictures
  sent to one, and every word here says "TV". It is #41's; ticking it later is a form and a Publish.
- **Listed: yes.** It costs nothing, and the site is open to everyone.
- **All countries**, as the site is since 30 Dec 2026 (#307).
- **The title is only the name.** Google forbids "Google Cast" in it. If the site gets a new name (#245), change Name, Title and the icon, and publish again.

## What Google asks, and where it is answered

Read on 30 Dec 2026: the [terms](https://developers.google.com/cast/docs/terms), the
[design checklist](https://developers.google.com/cast/docs/design_checklist) (which the terms want followed "reasonably") and the
[API terms](https://developers.google.com/terms). A change to casting must keep these.

| Asked | Answered by |
| --- | --- |
| The Cast button is Google's own, at the top level, on every page with something to cast (terms 5.1) | `CastButton`: in the header, and at the head of the map and the guide where they cover it. `CastIcon` has the shapes of Google's script |
| It shows that it is connecting, and that it is connected | Its waves move; its box is filled |
| A volume slider that follows the TV, and never sets a level by itself | `CastVolume`, in More while a TV plays (#395) |
| What is cast stays in sight, and can be stopped | The strip ("On Den TV"), Stop, and the row in More |
| The TV says which app it is while it loads, idles and plays | The boombox and the name (`tv.html`, `tv.css`); then the ON AIR sign |
| Protection against burn-in (terms 3.4.4) | The screensaver's drift, the plain card's steps, and the page closes itself |
| Works on every Cast device with a screen (terms 3.4.5) | The plain card on old TVs (#482) |
| Never casts by itself (terms 3.4.8) | Only a tap begins one. A reload finds the one that was on |
| Nothing kept on the TV, nobody's details in its log (terms 3.4.7, 3.4.10) | The TV's store has no storage; its diary holds what the streams did, how many phones there were and which stations were asked for, never who |
| A privacy policy that is true (API terms 3d) | `/privacy` (#555), linked from More |
| "Google Cast is a trademark of Google LLC" where the name is used to promote | The site does not use the name. An announcement that does needs the line |

**Left out on purpose:**

- *A tour that points at the button the first time.* The page asks Google nothing before a tap, so it cannot know that a TV is there; and the
  site lets people find things. The button says "Cast".
- *The Cast button on the screensaver.* Any touch there leads back to the deck, where it is.
- *A dialog of our own.* The button leads to the row in More, which says and does what Google's dialog would.
- *Google's media messages.* Play and Stop go over a channel of our own through Google's SDK, since the TV plays with our own player (#334).
  The terms ask for the SDK's "Play Control APIs", in words that a channel fits; the checklist means its media messages. If Google ever objects,
  this is the likeliest thing.
