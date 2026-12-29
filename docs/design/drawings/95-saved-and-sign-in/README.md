# Saved songs and signing in, on the public site (#95)

> **Where it stands:** picked by Miles, 28 Dec 2026, for later: **nothing is built, and nothing may be until he says so**, not even
> saving on the device. The deck: **A, five keys**. The saved list: **C, press a song**. Where signing in lives: **B, a screen of
> its own**, with a row in More. It is also in [`decisions.md`](../../decisions.md), section 18.
>
> Issue [#95](https://github.com/macamp0328/wiim-radio/issues/95). What he had chosen by then: Google sign-in for everyone, for
> saved songs only; a saved song opens a Bandcamp search and a YouTube Music search; a song can be taken off, on the public
> site only.

Every picture is the real page, at 427 px (yours) and checked at 390 px. The stations are real, the saved songs are made up.
**[`page.html`](page.html) is the one to touch:** open it from a checkout, on a phone or in a narrow window, and press "Drawing
#95" at the top right to change the options (what Miles picked is Keys A, List C, Sign-in B). It plays nothing and signs in to nothing.

**In all of them:** Save works at once with no sign-in, and keeps the song on that device. The page never asks anybody to sign in; the
way to it is with the list, or one row under it in More. Saved songs is the first row under More. A heart in Last 10 saves a song from any station's list.

## 1. The keys on the deck

<img src="img/deck.webp" width="900" alt="The deck with five keys and with four, and the Last 10 sheet with a heart on every song">

- **A. Five keys (picked by Miles, and my pick).** Save sits where it does at the house.
  - Gains: one press while the song you love is on. It has a word on it, as your rule for the basics asks (Tuning, Stop and Save).
  - Costs: each key is narrower: about 73 px in place of 93, and 65 in place of 83 on a small phone. All the words still fit.
- **B. Four keys, the most reduced.** The row stays as it is today, and the hearts are in Last 10 only.
  - Gains: wider keys, a calmer row.
  - Costs: two presses, and nobody is told that saving exists until they open Last 10.

On a small phone, 390 px: [picture](img/deck-390.webp).

## 2. The saved list

<img src="img/list.webp" width="900" alt="Ten saved songs in the three options">
<img src="img/list-one.webp" width="900" alt="One saved song in the three options, and the empty list">
<img src="img/list-off.webp" width="900" alt="The second song taken off, in the three options">

**Taking a song off is the same heart that saved it.** Press it and it empties, and the song is crossed out. Nothing asks "are you sure":
press again and it is back. It leaves the paper when you leave the screen.

- **A. Every key on every song.**
  - Gains: nothing to find out.
  - Costs: five songs on a screen, and the paper becomes a wall of keys.
- **B. Small keys on the line.**
  - Gains: one press, and about eight songs on a screen.
  - Costs: the day and Share have no room, and long names take three or four lines at 390 px ([picture](img/list-390.webp)). "YouTube"
    stands for YouTube Music.
- **C. Press a song, the most reduced (picked by Miles, and my pick).** Only writing. Press a line and its keys come out under it; the last one closes.
  - Gains: all ten songs on a screen, like a list somebody wrote. The newest starts open, so it shows what the others do.
  - Costs: two presses for any song but the newest.

The pictures on B's small keys are a record and a note, not the companies' own signs.

## 3. Where signing in lives

**A. A panel under the list**

<img src="img/sign-a.webp" width="1000" alt="Option A: signed out, signed in, with no songs, and inside another app">

- Gains: says plainly where the songs are and what signing in does.
- Costs: a Google button on the screen every time you look at your songs. With ten songs it is below the edge of the screen until you scroll.

**B. A screen of its own, one more row in More (picked by Miles)**

<img src="img/sign-b.webp" width="1000" alt="Option B: signed out, signed in, the question before deleting, and inside another app">
<img src="img/more.webp" width="600" alt="More, with and without the extra row">

- Gains: the list stays only a list, and each key has a line that says what it does.
- Costs: the furthest from the songs, and one more row in More, which you have cleared out before.

**C. One more line on the paper, the most reduced (my pick, not taken)**

<img src="img/sign-c.webp" width="1000" alt="Option C: signed out, the line pressed, signed in, and inside another app">

- Gains: says where the songs are in four words, and shows Google's button only to somebody who asks for it.
- Costs: the easiest to miss. Somebody with a new phone has to find it to get their list back.

A and C with ten songs, and the question before "Delete me":

<img src="img/sign-ten.webp" width="1000" alt="Options A and C at the foot of ten songs, and the question before deleting">

**The same in all three**

- **Signed out:** the list on that device is empty, so the next person on it sees nothing. The songs are safe in the account.
- **Sign out everywhere** does that on every device at once, for a phone that is lost or was lent. The songs stay in the account. It is a key
  you can still drop without changing the layout: without it, a lost phone stays signed in until its sign-in runs out.
- **Delete me** asks once, and says how many songs go.
- **Inside another app** Google refuses to sign people in, so there is no Google button there, only what to do about it. Saving still works.
- **The button** follows [Google's rules](https://developers.google.com/identity/branding-guidelines): its words, its white, its line and its G, all
  unchanged. Here its letters are the computer's own; the built one takes Google's.
- **No name or address is shown,** because none would be kept.

The words on the page are drafts, yours to change.
