# Claude Code Guide

@AGENTS.md

## Claude Code specifics

- Slash commands in `.claude/commands/` (`/check`, `/dashboard`, `/add-station`, `/ship`, `/orchestrate`) wrap the shared skills in `.agents/skills/`. Edit the `SKILL.md` file there so Antigravity and Claude stay in sync.
- Tool permissions live in `.claude/settings.json`. It pre-approves staging, committing, pushing to non-`main` branches, and creating or updating PRs without prompting, while denying pushes to `main`, force-pushes, and `--no-verify`, and still asking before `gh pr merge`.
