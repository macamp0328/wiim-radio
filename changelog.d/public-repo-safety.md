# Safer to make the repository public

- New: agents take work only from your own issues and comments (and the station health check), and leave pull requests from forks alone.
- Changed: Claude Code now asks before checking out a pull request, starting a workflow by hand, editing repository settings or fetching a pull request's code.
- Changed: the automatic review refuses pull requests from forks.
- Fixed: a comment by anyone can no longer pass as the automatic review, and a station title can no longer break out of the health check's issue text.
- Removed: the workflow that would have merged Dependabot updates by itself.
