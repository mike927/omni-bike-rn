# AGENTS.md: omni-bike-rn

The contract for every AI agent in this repo. Tool adapters (`CLAUDE.md`, `CODEX.md`) only say how one tool does a step; where they disagree with this file, this file wins.

## Project

Indoor cycling companion app: React Native / Expo, TypeScript, Drizzle + expo-sqlite, BLE FTMS trainer and heart rate, Apple Health, and an Apple Watch companion over WatchConnectivity.

## Where rules live

| Before                                                                     | Read                                                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| starting, building, reviewing or shipping a topic                          | [workflow](docs/agents/workflow.md)                                                  |
| writing or reviewing code                                                  | [architecture](docs/agents/architecture.md), [code style](docs/agents/code-style.md) |
| touching HR, rides, BLE, Watch lifecycle, persistence, uploads or app boot | [domain contracts](docs/domain-model.md)                                             |
| touching UI, design tokens or status labels                                | [DESIGN.md](DESIGN.md)                                                               |
| reviewing a diff                                                           | [REVIEW.md](REVIEW.md)                                                               |
| writing a spec or ticket                                                   | [issue tracker](docs/agents/issue-tracker.md), [domain docs](docs/agents/domain.md)  |
| a dependency change, a Release build or Watch connection recovery          | [verification](docs/development-verification.md)                                     |
| an on-device or manual check                                               | skill `manual-test-handoff`                                                          |
| changing a rule, skill, guard or tool adapter                              | [harness](docs/agents/harness.md)                                                    |

Codex: read [CODEX.md](CODEX.md) before the first step.

## Decisions

- The user decides two things only: merging a PR, and picking a mockup variant when you offer several.
- Everything else runs without asking, as the [workflow](docs/agents/workflow.md) says.
- When a skill asks for a choice, take its recommended answer and record it in the spec, ticket or PR body.
- Write specs, tickets, plans and reports to `.scratch/<slug>/`, never to a tracked path.

## Engineering principles

- **Canonical over clever.** Implement the recommended, documented approach: no workarounds, monkey-patches or one-off shims.
- **Rebuild over patch.** When a structure is wrong, redesign it cleanly, even from scratch, rather than layering fixes on the broken shape.
- **Simplest thing that holds.** No speculative abstraction or premature generality; solve the case in front of you.
- **Feasible on real transport.** Confirm a design works over the actual watch, app and bike connectivity before building it.
- **Idempotent teardown.** Release a resource by whether it exists, not by the current value of a mutable input that may have drifted since acquisition.

## Hard rules

- Never run `expo prebuild` for iOS, with or without `--clean`: it replaces `ios/`, Watch target included. Copy a config plugin's iOS output into the tracked project by hand; `npm run check:native-config` lists what is missing.
- The Strava client ID and secret live in `.env`. Never read or print them.
- Never hand-author or approximate icon SVG path data, mockups included. Fetch the real SVG from Ionicons (app), Streamline (onboarding), Lucide, Feather, Tabler or Heroicons and use it as-is.
- The app needs a custom dev client, not Expo Go. The iOS Simulator has no Bluetooth: BLE needs a physical device. A change under `modules/` needs a native rebuild.

## Dev loop

- Run scripts through `npm run <name>`; `package.json` lists them. `ci:gate` is the full gate; `db:generate` / `db:check` handle Drizzle migrations.
- **Tests:** `npm run test:changed` runs the tests affected since `origin/main`. Green means "changed tests pass", not "all"; the full suite is `ci:gate`'s job.
- **Metro:** run `npm run metro:status` first: it finds the Metro serving this checkout on ports 8081-8090. Reuse that one; never stop a Metro another checkout started. With none, start this checkout's own with `npm start -- --port <free port>`. `metro:reload` / `metro:menu` reach only this checkout's Metro.
- **Watch lifecycle:** `npm run test:watch-lifecycle` runs on the Mac only, outside `ci:gate`; lint-staged runs it when a Watch Swift file is committed. Run it after any other change to the Watch lifecycle.
- **Builds:** `npm run ios` when `xcrun devicectl list devices` shows an iPhone, otherwise `npm run ios:sim`. A Release build without Metro: `npm run ios:release`.
- **Roadmap:** keep the states in `ROADMAP.md` (`[ ] [~] [x] [-]`) current; open questions go to its Future Considerations section.
