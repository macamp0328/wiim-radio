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

When the pull request merges to `main`, GitHub Actions (`Auto Release`) automatically assigns the
next sequential version (`v1`, `v2`, ...), stamps today's date, prepends the entry to
`CHANGELOG.md`, deletes the fragment file, and publishes the GitHub Release.
