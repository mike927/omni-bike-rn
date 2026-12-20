# CLAUDE.md

@AGENTS.md

How Claude Code does the generic steps. The rules live in `AGENTS.md` and the files it routes to.

| Step                     | In Claude Code                                                                                                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enter a topic worktree   | `EnterWorktree` with its `path`. In a worktree the app made for this topic, stay there.                                                                                                                                                       |
| Metro                    | the Terminal panel: `list_terminal_tabs` first and reuse a `Metro` tab that serves this checkout; otherwise `run_in_terminal` (`npm start`, title `Metro`), `read_terminal` to read it, `stop_terminal_tab` to stop one this session started. |
| Builds and long commands | Bash with `run_in_background: true`; read the log, report the result.                                                                                                                                                                         |
| Per-machine permissions  | `.claude/settings.local.json` (gitignored).                                                                                                                                                                                                   |
| Plugins                  | `.claude/settings.json` `enabledPlugins`.                                                                                                                                                                                                     |
