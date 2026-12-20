# Workflow

How one topic goes from idea to merge. A topic is one feature, fix or change with its own branch, worktree and PR. The user merges; every other step runs without asking.

| #   | Step     | Done when                                                                                 |
| --- | -------- | ----------------------------------------------------------------------------------------- |
| 1   | Start    | the topic has its own worktree and branch off fresh `origin/main`                         |
| 2   | Plan     | the spec and tickets are in `.scratch/<slug>/`                                            |
| 3   | Build    | every ticket is implemented test-first and committed                                      |
| 4   | Gate     | `ci:gate` and `build:smoke` pass on the branch                                            |
| 5   | Review   | both reviews ran and every finding is triaged                                             |
| 6   | Device   | the change was checked on the simulator or device, or the pending checks are written down |
| 7   | Ship     | the branch is pushed and the PR is open                                                   |
| 8   | Merge    | **the user merges**                                                                       |
| 9   | Clean up | the topic's worktree and branch are gone                                                  |

## 1. Start

- One topic, one worktree, one branch: `<type>/<slug>` (`feat`, `fix`, `chore`, `docs`) off freshly fetched `origin/main`. When the session already runs in a worktree made for this topic, use it instead of creating another.
- Create it with `git fetch origin main`, then `git worktree add --no-track -b <type>/<slug> .claude/worktrees/<slug> origin/main`. Your tool's adapter says how to enter it.
- Run `npm run worktree:setup` in the new worktree before anything else; add `-- --native` before a native build. Reload the session afterwards so it finds the installed skills.
- Never edit on `main`: the pre-commit hook refuses a commit there.

## 2. Plan

- Pipeline: `/grill-with-docs`, `/to-spec`, `/to-tickets`, then build (step 3), then the PR body through the `pr` skill, then `/retro`.
- Every acceptance criterion names how it is proven: a test, or the log line or screen state a device check reads.
- When a change offers several mockup variants, stop and let the user pick one. This is the only stop before the PR.

## 3. Build

- Build each ticket with the `tdd` skill, or `/implement` for one ticket.
- `/implement-spec` may run the tickets in parallel; its integration branch is the topic branch, and its internal code review does not replace step 5.
- Commit without asking once `npm run test:changed` passes. Commit messages: one imperative line, no body.
- Never bypass hooks with `--no-verify`. When the pre-commit hook fails, fix the cause and make a new commit; never `--amend` it.

## 4. Gate

- `npm run ci:gate` and `npm run build:smoke` pass.
- `npm run test:watch-lifecycle` passes when `ios/OmniBikeWatch Watch App/` changed.
- A red gate is fixed before anything else; nothing is pushed while it is red.

## 5. Review

- After the gate is green, run `npm run review`: it fetches `origin/main` once and runs Claude Fable 5.2 (`code-review` skill) and Codex `gpt-6.3-astra` in parallel, both at high effort and read-only, writing `.scratch/<slug>/reviews/<reviewer>-<commit>.md`. `npm run review -- fable` or `-- astra` reruns one.
- Commit nothing while it runs: it fails when the branch moved during the review.
- A reviewer gets the branch diff against `origin/main` and [REVIEW.md](../../REVIEW.md), never your summary of the change.
- Triage every finding after reading the file and line it names:
  - **Fix** a real defect.
  - **Reject** a finding that is wrong, with the reason.
  - **Decision needed:** a change to a contract or rider-visible behaviour the spec does not cover, or a Critical finding you would reject. Do not fix it; list it in the PR body for the user to settle at merge.
- Commit the fixes as one commit, `Address the reviews of <topic>`, then rerun step 4 on that commit.
- Run the reviewers again only when a fix changed behaviour; after two rounds, list what is left as "Decision needed".

## 6. Device

- Check the change on the simulator, or on the device when it touches BLE, HealthKit, the Watch or background behaviour; the skill `manual-test-handoff` owns the procedure and reads the logs.
- A check only a device can prove does not block the PR: list it in the PR body, written with `manual-test-handoff`.
- Only one topic drives the devices at a time: the dev client talks to one Metro.

## 7. Ship

- Push and open the PR without asking once steps 4 to 6 are done. Write the body with the `pr` skill.
- The body lists: every acceptance criterion as met or unverified, a reviewer table (reviewer, model, reviewed commit, verdict, fixed and rejected findings), "Decision needed" items, and pending device checks.

## 8. Merge

- The user merges. Never merge yourself and never enable auto-merge.
- Dependabot PRs need only the CI gate, no reviews; the user merges them too.

## 9. Clean up

- After the merge, once `gh pr view <branch> --json state,headRefOid` shows `MERGED` and `headRefOid` equals the local branch tip, remove the topic's worktree and delete its local branch with `git branch -D` (a squash merge leaves it unmerged). GitHub deletes the remote branch.
- Then fast-forward the main checkout's `main`.
