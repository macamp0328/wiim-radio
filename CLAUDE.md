# Claude Code Guide

@AGENTS.md

## Claude Code specifics

- Slash commands in `.claude/commands/` (`/check`, `/dashboard`, `/add-station`, `/ship`) wrap the shared skills in `.agents/skills/`. Edit the `SKILL.md` file there so Antigravity and Claude stay in sync.
- Tool permissions live in `.claude/settings.json`.
