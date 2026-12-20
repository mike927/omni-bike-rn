# CLAUDE.md

@AGENTS.md

How Claude Code does the generic steps. The rules live in `AGENTS.md` and the files it routes to.

| Step                     | In Claude Code                                                                                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enter a topic worktree   | `EnterWorktree` with its `path`. In a worktree the app made for this topic, stay there.                                                                                                                              |
| Metro                    | `npm run metro:status` decides (`AGENTS.md`). Run Metro with `run_in_terminal` in a Terminal panel tab titled `Metro`, read it with `read_terminal`, and stop only a tab this session started (`stop_terminal_tab`). |
| Builds and long commands | Bash with `run_in_background: true`; read the log, report the result.                                                                                                                                                |
| Settings                 | `.claude/settings.json` holds permissions, hooks, plugins and MCP servers; it is committed, so every worktree gets it. No `settings.local.json`.                                                                     |
