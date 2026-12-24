# Tests that push stay off GitHub

- Fixed: a test of the release's push could try to reach the real `main` where git rewrites GitHub addresses, as in Claude's cloud sessions. The tests that push to GitHub's address read no git settings from outside (#348).
