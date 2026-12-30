# Pending change log fragments

Pull requests that change what On Air does, how it is run, or the rules for working on it add a
small `.md` file here instead of editing `CHANGELOG.md` directly. That way parallel pull requests
never fight over `CHANGELOG.md` or guess version numbers in advance.

Pick any short lowercase filename ending in `.md` (for example `station-badges.md`) and write:

```markdown
# Short plain-English title

- New: what Miles would notice, in plain words.
- Changed: something that works differently now.
- Fixed: a bug that was fixed.
```

Rules:

- Do not put a version number or date in the filename or heading.
- Keep it plain English for Miles, not a list of commits. Reference the GitHub issue number (for
  example `#33`) when one was completed.
- No `##` subheadings inside a fragment, and no em dashes.
- Pull requests that only tidy wording do not need a fragment.

## Words for listeners

The page has a list of its own, "What changed" (`#/changes`, #573), for people who listen. Most fragments have nothing
for it. **An entry goes on if a stranger on the public site could see it, hear it or use it today**, or if it changes what
is kept about them or says what On Air stands for. Then end the fragment with this, after an empty line:

```markdown
For listeners: Loud stations play softer
Some stations shout. Now they come in nearer the rest, so changing station is less of a jump.
Want the shouting back? There is a switch in More.
```

- `For listeners:` and a title of 8 words at most, then one or two lines right under it, each 20 words at most.
- Plain words: no bullets, links, bold, code or issue numbers. No date and no version either.
- The list keeps only the latest word on a thing. If yours replaces an entry in `web/src/features/changes/entries.json`,
  take the old one out in the same pull request. Never add one there by hand.

`python3 release.py check` says what is wrong with it. On the merge the block goes to the top of that file, with the date
and the version, and not into `CHANGELOG.md`; the page is then built again for the Mac and for the public site.

When the pull request merges to `main`, GitHub Actions (`Auto Release`) automatically assigns the
next sequential version (`v1`, `v2`, ...), stamps today's date, prepends the entry to
`CHANGELOG.md`, deletes the fragment file, and publishes the GitHub Release.
