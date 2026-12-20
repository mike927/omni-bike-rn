# Issue tracker: Local Markdown

Issues and specs for this repo live as markdown files in `.scratch/` (gitignored, local to this machine). It lives in the main checkout; `npm run worktree:setup` links it into a worktree, so every path stays `.scratch/<slug>/`.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`
- Implementation issues are one file per ticket at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never a single combined tickets file
- Triage state is a `Status:` line near the top of each issue file: `ready-for-agent`, `ready-for-human`, `done`
- Comments and conversation history append to the bottom of the file under a `## Comments` heading
- Close a ticket by setting `Status: done` once its work is merged into the integration branch

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/` (creating the directory if needed).

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the issue number directly.

## Legacy specs

Specs and plans written before this tracker live in `docs/superpowers/specs/` and `docs/superpowers/plans/` (also gitignored). Read them when a ticket refers to earlier work.
