# Merging main into a pull request no longer trips the built-page guard

- Fixed: the pre-commit hook refused any commit that staged files in `house/static/next/`, and that included a merge of `main`, which brings the release job's own build with it. A merge may now bring in exactly what the other branch holds; a built file added or changed by hand is still refused.
