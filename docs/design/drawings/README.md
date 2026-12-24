# Drawings: the options for looks that were still open

Drawn on 22 and 23 Dec 2026, so that Miles could choose by eye. Each folder is one issue: what the
options are, what each gains and costs, every picture, and where it stands.

**A drawing is not a decision, and nothing here is shipped code.** What Miles settled is in
[`decisions.md`](../decisions.md); the issue is newer than what a folder says. Where nothing is picked, show
him the picture and ask before building.

Each folder is named after its issue, and the top of its `README.md` says where it stands. To see them all:

```sh
grep -r "Where it stands" docs/design/drawings
```

There is no list here on purpose: every new drawing had to add a line to it, and pull requests that had nothing
else in common stopped each other.

- `README.md` in each folder has all the words and pictures. "I" and "my pick" there are the agent
  that drew it, and "you" is Miles.
- `page.html` is the page he was shown. Open it from a checkout in a browser and press a Touch
  button: the real page opens with that option built in, on sample songs, and plays nothing. It
  holds a whole built page, so do not read it as text.
- Pictures are WebP, in `img/`. The songs and the sleeves in them are made up.

**New drawings go here too**, in a folder named after the issue: a `README.md` that opens
with a `> **Where it stands:**` line, as the others do, and pictures as WebP (`cwebp -q 82`), each stored once. The repository
is public and keeps every picture for good, so no private details and no full-size PNGs. When Miles
picks, change that line and write his words in `decisions.md`.
