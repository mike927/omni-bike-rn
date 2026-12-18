# CODEX.md

Primary contract is `AGENTS.md`. This file covers Codex-specific project notes only.

## Merge

- Get the user's yes in chat before `gh pr merge`; the configured auto reviewer can approve the `.codex/rules/pr-merge.rules` prompt.

## Plugins

Install and enable Codex plugins through official Codex plugin mechanisms only.

Do not use `.codex/config.toml` to fake curated plugin installation or enablement; use an official repo-scoped plugin mechanism if Codex adds one.
