# CODEX.md

How Codex does the generic steps. `AGENTS.md` sends you here; the rules live there and in the files it routes to.

| Step                   | In Codex                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enter a topic worktree | start Codex in the worktree's directory with `--add-dir <main checkout>/.scratch`, so the shared `.scratch/` is writable from the sandbox.               |
| Merge                  | `gh pr merge` is forbidden (`.codex/rules/pr-merge.rules`): tell the user the PR is ready to merge.                                                      |
| Ask Claude for advice  | the `claude-advisor` MCP server (`.codex/config.toml`): send the branch diff, the smallest unchanged context that traces it, and the checks already run. |
| Plugins                | install and enable them through official Codex plugin mechanisms only, never by editing `.codex/config.toml`.                                            |
