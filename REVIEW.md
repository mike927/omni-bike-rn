# Review rules

Judgement calls a reviewer checks on every diff: the branch against `origin/main`, committed or
not. The domain contracts in [docs/domain-model.md](docs/domain-model.md), the
[architecture](docs/agents/architecture.md) and the [code style](docs/agents/code-style.md) apply
too; mechanical rules live in ESLint and `npm run ci:gate`. How reviews run and are triaged:
[workflow](docs/agents/workflow.md) step 5.

- **The spec is met.** Every acceptance criterion of the topic's spec or ticket is covered, or the
  PR body names it as unverified. Flag work the spec does not ask for.
- **No over-building.** A guard, branch, retry or fallback needs a spec line or a failure a real
  caller can trigger; flag one that names neither.
- **Missing is not zero.** Flag any `?? 0`, default `0` or `0` placeholder that turns a value a
  device did not send into a reading the rider sees (a tile, a chart point, an export). See
  "Missing reading" in the domain model.
- **A failed read never becomes defaults in a write.** A read-modify-write of a persisted record
  aborts when the read throws; only a missing or unparseable record starts from defaults.
- **Accessibility reaches both platforms.** `accessibilityLiveRegion` is Android-only: a change
  VoiceOver must hear also needs `AccessibilityInfo.announceForAccessibility` on iOS.
- **Config plugins reach the tracked iOS project.** A new or changed plugin in `app.config.ts`
  comes with the matching edit under `ios/`. `npm run check:native-config` covers Info.plist,
  entitlements and fonts; check any other native output (build phases, Podfile) by hand.
