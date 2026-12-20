# Harness

Where each rule of the agent harness lives and how the harness changes. Read it before adding, moving or rewording a rule, a skill, a guard or a tool adapter.

## One home per rule

A rule lives in the first layer that can hold it, written once; every other file points to it.

| Layer          | Holds                                                                            | Files                                                                           |
| -------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Guard          | what a hook, script or permission can block; its refusal says what to do instead | `.githooks/`, `scripts/agent-guards/`, `.claude/settings.json`, `.codex/rules/` |
| Lint and types | what ESLint or `tsc` can check                                                   | `eslint.config.mjs`, `tsconfig.json`                                            |
| Core           | what every session needs and only judgement enforces                             | `AGENTS.md`                                                                     |
| Conventions    | judgement for one kind of work, reached from the `AGENTS.md` router              | `docs/agents/*.md`, `REVIEW.md`, `DESIGN.md`, `docs/domain-model.md`            |
| Skills         | procedures; they point to rules, never restate them                              | `skills-lock.json`, `ai/skills/`                                                |
| Adapters       | how one tool does a generic step                                                 | `CLAUDE.md`, `CODEX.md`, `GEMINI.md`                                            |
| State          | facts about one topic                                                            | `.scratch/<slug>/`, `ROADMAP.md`                                                |

A tool's own memory never holds a project rule: another tool would not see it.

## Changing the harness

1. A finding from a review, a retro or an incident is a candidate. It becomes a change on its second occurrence, or at once when the user asks or it touched something irreversible.
2. Take the first home that fits:
   1. fix or delete the existing rule the finding shows was wrong;
   2. a guard or lint rule that enforces it;
   3. a step in the one skill that does this work;
   4. a line in the convention file for this topic;
   5. `AGENTS.md`, when every session needs it and nothing above can hold it.
3. Edit instruction files with the `writing-agent-instructions` skill.
4. Keep `AGENTS.md` under about 900 words and each adapter under about 250: an addition removes as many words as it adds.
5. A line that works around one tool's quirk ends with its date, `(quirk, 2026-12-20)`, so it can be retired.
6. Add a router row in `AGENTS.md` in the same change that adds the file it points to. `npm run test:tooling` fails on a broken relative link in any harness file or skill.

## Guards

| Rule                                                       | All tools              | Claude Code                                                      | Codex                                                                                                                                          |
| ---------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| No commit on `main`                                        | `.githooks/pre-commit` |                                                                  |                                                                                                                                                |
| Only the user merges                                       |                        | `permissions.ask` on `gh pr merge`                               | `forbidden` in `.codex/rules/pr-merge.rules`                                                                                                   |
| No `expo prebuild` for iOS                                 |                        | hook `scripts/agent-guards/expo-prebuild.mjs` (Android allowed)  | `forbidden` in `.codex/rules/expo-prebuild.rules` (all platforms; Android builds run on EAS; misses a versioned `expo@<x>` or an `env` prefix) |
| Instruction-file edits follow `writing-agent-instructions` |                        | hook `scripts/agent-guards/instruction-file-edit.mjs` (reminder) |                                                                                                                                                |

The Claude prebuild hook reads a command as the shell does (quotes, escapes, substitutions, heredocs, `sh -c`, `eval`) and stops ordinary runs; text in quotes or a quoted heredoc is data. It misses a command assembled from variables or piped into a shell. `ios/` is tracked: `git checkout HEAD -- ios` restores it.

A new guard is a new row, filled for every tool in the same change, with a test in `scripts/__tests__/`. Check a Codex rule with `npx codex execpolicy check --rules <file> -- <command>`.

## Skills

- External skills are pinned in `skills-lock.json`; repo-owned skills live in `ai/skills/<name>/SKILL.md`.
- `npm run skills:install` (also run by `npm ci`) installs both into each tool's discovery folder. Those folders are generated: never edit or commit them.
- Run it after changing `skills-lock.json` or adding or removing a skill. Editing an existing `ai/skills/` file needs only a session reload.
- A skill names the step, not one tool's tool names.

## Adding a tool

1. Add `<TOOL>.md` at the root. If the tool loads it and supports imports, start it with `@AGENTS.md`; otherwise add a "read `<TOOL>.md`" line under the `AGENTS.md` router, as for Codex.
2. Add the tool's skill folder to `discoveryRoots` in `scripts/install-skills.mjs`.
3. Fill the tool's column in "Guards".
4. Write its adapter as a step table: how it starts a topic, enters a worktree, runs long commands and is stopped from merging. Fill it only once the tool is in use.

## Non-goals

- A pre-push `ci:gate` hook: pre-commit and CI already gate.
- A PR template or a CI drift check while the team is one person.
- Adapter content for a tool not in use.
