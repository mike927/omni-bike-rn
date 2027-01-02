# ROADMAP — omni-bike-rn

## Tech Stack Upgrade — September 2026

- [x] Upgrade Expo 54 → 55 → 56 → 57 and align React Native, React and native dependencies.
- [x] Update compatible stable development tooling and CI; verify installation and quality gate.
- [x] Update and build iOS while preserving the Apple Watch companion target.
- [x] Add phone-only, Watch-only and combined Release update commands with bounded device retries; verify combined build and installation on both physical devices.
- [x] Add release preflight checks for native setup, signing and live physical-device readiness, with a check-only command and actionable failures before building.
- [x] Add reusable Watch diagnostics, validate attached startup evidence, and streamline device preflight and build output after the companion-availability incident.
- [x] Resolve diagnostic review findings: reject unignored report paths before writes and preserve milliseconds in native startup headers.
- [x] Adopt Expo's scene lifecycle support for Xcode 27, align its SDK 57 companion-package patches, and verify standalone Release launch on the physical iPhone.
- [ ] Verify BLE, HealthKit and WatchConnectivity on physical devices after the upgrade.

Versions, verification evidence and remaining upstream diagnostics: [tech stack](docs/tech-stack.md).

Active development roadmap. Update states as work progresses.

## Localization

- [x] Bundle typed English and Polish catalogs, verify plural forms and placeholders in CI, and localize startup, recovery, tab labels and the Zipro demo for development. English remains the only released language.
- [x] Default to the primary system language or English and remember the language chosen in Settings.
- [ ] Localize setup, Home, gear and profile, including decimal input.
- [ ] Complete live Training, History, integrations, the Watch and native permissions before releasing Polish.

## Calm Noir navigation and training

- [x] Apply the shared dark navigation theme and Liquid Glass controls across the phone app.
- [x] Apply the Ready to Ride design to shared buttons, panels, borders, and form controls throughout the phone app.
- [x] Keep Home, History, and Settings in a fixed floating bar with directional transitions and Reduce Motion support.
- [~] Move the live power trend into the Training dashboard. Verify the chart and its controls during a ride on a physical iPhone.
- [~] Let the rider pick the featured metric (Power, Heart rate, Cadence, Speed) with a glass picker that supports press-hold-scrub. Verify the gesture, small-iPhone fit and large Dynamic Type on a physical iPhone.
- [ ] Haptic tick while scrubbing the featured-metric picker (needs `expo-haptics`).
- [~] Switch the phone app's typeface to Manrope (chosen in the featured-metric mockups); the Watch stays on the system font. Verify on a physical iPhone.
- [~] Restyle Summary (Recap: 64 pt distance, whole-ride power chart, one effort panel, share rows) and Home (This week headline, gear chips, floating Start) in the Training glass language. Verify both on a physical iPhone.
- [ ] Carry the Training glass language to History, Settings, User Profile, Onboarding and Provider Gear Link.

## Dependency security remediation — November 2026

- [~] Upgrade to the supported Expo SDK 58 matrix and remove high/critical dependency findings. [Review and remaining blockers](docs/audits/2026-11-03-dependencies.md).
- [x] Replace the legacy HealthKit bridge with profile reads and write-authorization diagnostics in the existing local Expo module; the signed iPhone Release build passes on SDK 58.
- [~] Verify SDK 58 phone/Watch behavior on physical devices: standalone Release builds, installation and startup pass on both with Expo 58.0.23, not yet with 58.1.5; ride, BLE and HealthKit functional checks remain pending.
- [x] Check permissions for the data in each Apple Health export and name any blocked write categories.

## Codebase Audit Remediation — September 2026

- [~] Resolve or explicitly disposition the [2026-09-05 audit issues](docs/audits/2026-09-05/README.md) (A01 to A12). Per-issue status and ownership live in each ticket; use `[~]` here when remediation starts and `[x]` only when every issue has a documented outcome. Still `[~]`: A01, A02, A04, A06 and A07 are Done, but A03, A05, A08, A09 and A10 hold unticked device-only acceptance boxes, A11 is Blocked on the same hardware, and A12 (filed during this run) is Not started.

A11 tracks the remaining physical verification already listed in Tech Stack Upgrade; it is the same acceptance work, not a second device campaign. One run of the [consolidated device pass](docs/audits/2026-09-05/device-verification.md) settles A11 and the residual of A01 to A10 together; A12 needs its own remediation before this item can go `[x]`.

## HR Source Status Clarity

- [x] Separate readiness from HR source selection on Home and Settings; replace Watch idle copy with `Waiting for ride · Start on iPhone`.
- [x] Verify the updated labels on the iPhone and Apple Watch (user confirmed).

Device check: [HR status clarity](docs/hr-status-device-check.md).

**States:**
- `[ ]` — Not started
- `[~]` — In progress
- `[x]` — Done
- `[-]` — Dropped / deferred

Exploratory items that aren't committed work yet live in the **Future Considerations** section at the bottom. They move up into the active roadmap with state `[ ]` when they become real work.

## Product Flow Notes

- Onboarding should not require provider login. Provider authentication belongs in Integrations and upload flows.
- App navigation should use bottom tabs for `Home`, `History`, and `Settings`. `Training` and post-workout `Summary` remain focused non-tab screens.
- Permissions should be requested just-in-time when the user starts a relevant action (for example scan/connect gear, enable live activities, or connect a health/watch integration).
- Manual in-app pause takes precedence over automatic bike-driven resume. Bike-reported stop should freeze the workout and prompt the user to finish rather than auto-completing immediately.
- Completed workouts should use simple upload states: `ready to upload`, `uploading`, `uploaded`, `failed`.

---

## Screen Logic Revision

Consolidates remaining Phase 3 finish flow and Phase 5 onboarding into a single revision that simplifies the screen flow end-to-end. Branch: `feature/screen-logic-revision`.

- [x] First-launch onboarding gate (preferences storage, swipeable intro, root layout gate)
- [x] Streamlined finish flow (single Finish action: complete + disconnect + auto-navigate to Summary)
- [x] DB-driven Summary screen with Discard / Save actions
- [x] Simplified Home screen (Quick Start button, bike tile, HR tile, latest workout card)
- [x] Screen architecture diagram update
- [x] Unit tests for new flows

## Phase 1 — Foundation & BLE Core

- [x] Expo project scaffold, TypeScript, ESLint, Prettier (Enforce New Architecture/JSI)
- [x] CI pipeline (GitHub Actions: lint, typecheck, test)
- [x] Domain-driven folder structure (`/src/features`, `/src/services`, etc.)
- [x] BLE scanning & connection to Zipro Rave
- [x] Raw metric parsing (FTMS Indoor Bike Data + Machine Status)
- [x] BLE HR monitor support (standard HR Service `0x180D`)
- [x] Add comprehensive unit tests covering various test cases

## Phase 2 — App Shell, Onboarding & Gear Setup

Functional UI only in this phase: focus on usable layouts, controls, and required page elements; defer visual polish to the final phase.
Bike-first product UX in this phase: support a single main bike for now, while keeping the gear model extensible for future FTMS equipment types such as treadmills.

- [x] App shell and bottom-tab navigation (`Home`, `History`, `Settings`) with dedicated `Training` and `Summary` screens
- [x] Functional home / setup screen (resume interrupted session, My Bike, Heart Rate, Start training, History / Settings entry points)
- [x] Functional gear setup flow for the single main bike
- [x] Support standard Bluetooth HR sensors (for example chest straps such as Garmin HRM-Dual)
- [x] Validate selected bike devices during gear setup against the required sensor mode
- [x] Validate HR devices during gear setup against the required sensor mode
- [x] Explain unsupported or incompatible bike devices clearly and prevent saving gear that does not provide the required live data mode
- [x] Explain unsupported or incompatible HR devices clearly and prevent saving gear that does not provide the required live data mode
- [x] Require live bike metrics before saving preferred gear
- [x] Require live HR signal before saving preferred HR source
- [x] Remember selected main bike
- [x] Remember preferred Bluetooth HR source
- [x] Auto-reconnect saved main bike on app launch / setup screen
- [x] Auto-reconnect saved preferred Bluetooth HR source on app launch / setup screen
- [x] Inline reconnect failure states on Home / My Gear with actions such as `Retry`, `Choose another device`, and `Forget device`
- [x] Minimal My Gear management in Settings for saved bike
- [x] Minimal My Gear management in Settings for saved HR source
- [x] Extensible gear model for future FTMS equipment types (bike first, treadmill later)
- [x] Functional Settings screen
- [x] Just-in-time permission UX for Bluetooth scanning / connection
- [x] Add comprehensive unit tests covering various test cases

## Phase 3 — Core Training UX & Persistence

- [x] Zustand store + Metronome engine (1 Hz sampling, JSI optimized)
- [x] Training state machine (Idle → Active → Paused → Finished)
- [x] Auto-pause/resume via FTMS Machine Status (pause when bike detects no pedaling)
- [x] Functional training dashboard screen (Time, Speed, HR, Power, Calories)
- [x] Portrait and landscape training layouts - closed by product decision: app remains portrait-only
- [x] Local DB schema + session persistence (Drizzle + expo-sqlite)
- [x] Finish flow from app: confirmation before completing, then navigate to summary and require an explicit save-or-discard choice when tapping `Done` — addressed in Screen Logic Revision
- [x] Finished workout summary screen (save, discard, deferred upload entry points) — addressed in Screen Logic Revision
- [-] Bike stop handling: freeze the session and prompt the user to finish instead of auto-completing immediately - deferred by product decision
- [x] Parse and use bike-reported calories from FTMS Energy field (Zipro Rave Bit 10) as an alternative calorie source
- [x] Crash recovery / interrupted session restore

## Phase 4 — Workout History & Management

- [x] Functional session history list + detail view with summary statistics
- [x] Session deletion
- [x] Minimal UI elements needed for history flows
- [x] Add comprehensive unit tests covering various test cases

## Phase 5 — First-Launch Onboarding

- [x] Add a replayable Zipro Rave sample ride and recap on Welcome, empty Home and Settings, available without pairing.

Lightweight onboarding shown only on first launch: a Welcome screen followed by a setup checklist (Smart Bike, heart rate, Apple Health on iOS, body profile). Only the Smart Bike is needed to ride; every row can be skipped and changed later in Settings. Continue lands on the Home screen.

- [x] First-launch detection and persistence (show once, remember dismissal) — addressed in Screen Logic Revision
- [x] Swipeable onboarding screen with 2-3 pages (connect bike → optional HR → start training) — addressed in Screen Logic Revision
- [x] Modern, visually polished design (animations, illustrations, smooth transitions)
- [x] Skip and Done actions — addressed in Screen Logic Revision
- [x] Confirm successful Smart Bike pairing in onboarding. Pairing returns the user to “See your ride in real time” without a visible confirmation. Show the paired bike’s name and make the next step clear. (Checklist row shows the paired name with live status.)
- [x] Onboarding redesign: Welcome + setup checklist (Smart Bike, Heart rate, Apple Health, Body profile)

## Phase 6 — Integrations & External Provider Sync

- [x] External training provider contract / adapter architecture for finished session uploads
- [x] First provider integration: Strava OAuth + finished session upload
- [x] Gate Strava UI actions behind a build-time feature flag. Strava is currently disabled.
- [x] Upload flow for completed workouts with states: `ready to upload`, `uploading`, `uploaded`, `failed`
- [x] Retry flow for failed uploads
- [x] Provider connection management (connect, disconnect, sync status)
- [ ] Settings option to automatically upload saved workouts to a connected provider
- [x] Manual upload action from the workout history list or workout detail view
- [x] Functional Integrations screen
- [x] Generic export payload mapping for completed training sessions
- [ ] Garmin Connect as additional upload provider (OAuth + .FIT upload, sitting alongside Strava via the existing provider-adapter contract; depends on Phase 7 .FIT export)
- [ ] If a user taps `Upload` from history without a connected provider, redirect to the relevant provider connection flow
- [x] Minimal UI elements needed for integrations, export, and provider sync flows
- [x] Strava webhook is not working for "localhost" once oauth is agreed - it hangs on "accounts.google.com"

## Phase 7 — Extras & Platform Features

- [ ] Live Activities & Dynamic Island integration (`react-native-activity-kit`)
- [x] Apple Health export via `react-native-health` (completed sessions only)
- [ ] Raw `.FIT` binary file export generation

## Phase 8 — Advanced HR Sources & Watch Integration

Standard Bluetooth HR sensors are expected to work via the BLE HR flow before this phase. Broadcast-capable watches such as Garmin or Polar stay on that same Bluetooth HR path when they expose the standard BLE HR service. Apple Watch is a separate native integration and must only be surfaced on iPhone, never on Android. During this phase the app remains the owner of the workout session; watches act as HR sensors unless a later native watch integration explicitly says otherwise.

- [x] HR priority scaffold + Bluetooth HR UX cleanup
- [~] Extend gear setup and Settings to support native watch-based HR sources
- [x] Support Apple Watch as an iPhone-only native selectable HR source
- [x] Support compatible broadcast-capable watches (for example Garmin or Polar) as Bluetooth HR sources when the watch can transmit HR without owning the workout — runtime HR path (`StandardHrAdapter`, `validateHrDevice`, `isLikelyHrCandidate`) is vendor-agnostic and routes solely on `0x180D` / `0x2A37` + wearable vendor Company ID allowlist (Garmin 0x0087, Polar 0x006B, Suunto, COROS, Amazfit, Wahoo); hardware-verified negative on Venu gen 1 fw 7.80 (Broadcast feature is ANT+ only on this model, watch never emits a BLE advertisement in any broadcast variant — see `docs/vendor/garmin/hr-broadcast/README.md` Compatibility section); expected to work unmodified on Venu 2+ / Fenix 6+ / Forerunner 245+ / Vivoactive 4+ per Garmin's public support matrix
- [ ] Garmin Connect IQ companion app for one-tap start/stop sync between the iOS app and a Garmin watch (Monkey C; store-distributed; mirror of the Apple Watch companion task above)
- [x] Native WatchOS companion app (SwiftUI + HealthKit workout session)
- [x] Real-time HR streaming via WatchConnectivity
- [x] HR source priority logic (Watch > BLE HR monitor > Bike pulse)
- [ ] Background recording with BLE + Watch
- [~] Just-in-time permission UX for watch / health integrations. [Apple Watch pre-ride readiness spec](docs/apple-watch/pre-ride-readiness-spec.md).
- [ ] Remove the diagnostic Watch → iPhone connection probe (`probePhoneConnection`, `WatchProbeRetry`, the iPhone's `connectionProbe` reply) once the physical-pair evidence has decided the start protocol.
- [x] Minimal UI elements needed for watch status and source visibility

## Phase 9 — Calorie Accuracy & User Profile

Three-part initiative to align our calorie numbers with Apple Fitness and Strava, and make the app accurate for users outside Apple's ecosystem.

### Part A: Live calories on dashboard + Watch-computed source

- [x] Add live Calories tile to training dashboard
- [x] Enable Watch-side collection of active calories during the workout session
- [x] Stream Watch-computed calories alongside HR via WatchConnectivity
- [x] Source priority: Watch > existing power-based formula
- [x] Fallback when no Watch connected: keep current power-based calculation

### Part B: Active vs. Total split in Apple Health upload

- [x] Post-session HealthKit query for basal energy over the workout interval
- [x] Native module accepts separate active + basal calorie parameters
- [x] Emit two samples (active + basal) per saved workout so Apple Fitness shows distinct Active / Total values
- [x] Strava upload unchanged — still receives a single Total value

### Part C: User Profile for personalized calorie calculation

- [x] User Profile screen in Settings (sex, date of birth, weight, height)
- [x] On-demand sync from Apple Health via explicit button (replaces planned auto-fill on connect; overwrites all returned fields, leaves omitted fields untouched)
- [x] Keep profile sync buttons stable during a request, show progress, and block repeat taps while a sync is pending.
- [x] On-demand sync from Strava via explicit button (weight + sex only; same omit-preserves semantics)
- [x] Per-field source indicator ("Apple Health" / "Strava" / "Manual")
- [x] Local persistence; manual edits stay until the user taps Clear or triggers a sync (sync is now explicit, so provider always wins on user request)
- [x] HR-based formula (Keytel) when external HR + profile both available
- [x] Basal fallback: Mifflin–St Jeor when HealthKit returns no samples (depends on user profile)
- [x] Final source priority: Watch > HR + profile (Keytel) > power-based > bike-reported
- [x] Graceful degradation: missing profile never blocks calorie calculation

## Phase 10 — UX & Visual Design Polish

- [ ] Visual design pass across training, history, and sync screens
- [x] Separate the gear swipe actions from the device card and from each other with rounded buttons and spacing.
- [ ] Refine dashboard information hierarchy, spacing, and responsiveness
- [ ] Polish empty, loading, error, paused, and finished states
- [ ] Add motion, typography, theming, and interaction polish
- [x] Wire onboarding pairing CTAs to real pairing flow — `Search for Bike` and `Pair Device` currently just advance the carousel. Likely shape: modal-present `GearSetupScreen` on top of onboarding so dismiss returns to the same step. Decide between (a) modal, (b) deeplink + back, (c) inline mini-pairing UI before implementation.
- [ ] Final cross-screen QA for portrait and iOS live surfaces

## Android Parity (Deferred)

Android is not actively supported today — the product is iOS-first (watchOS companion, HealthKit, Apple Watch HR). Android scaffolding exists in `app.config.ts`, but platform-specific regressions are tracked here for a future pass.

- [ ] Strava OAuth on Android: `WebBrowser.openBrowserAsync` resolves with `{ type: 'opened' }` immediately on Android (the runtime cannot observe the Chrome Custom Tab close), so the iOS-focused fix in PR [#56](https://github.com/mike927/omni-bike-rn/pull/56) rejects the auth flow before the deep link can arrive. Fix: add a `Platform.OS` split — keep the new `openBrowserAsync` + `Linking` flow on iOS, restore `openAuthSessionAsync` on Android.

---

## Development verification

- [x] Check the Expo matrix and installed dependency tree before builds and in CI; reuse `.nvmrc` for Node selection.
- [x] Record source-bound Release build/install receipts, invalidate stale native caches, and retain untested launch status.
- [x] Save signed Release artifacts for deferred installation and detect missing Expo SQLite build inputs before compilation.
- [x] Install the iPhone build's embedded Watch app in paired Release runs and require companion recognition to verify the pair.
- [x] Report dependency advisories by identity and path, fail on unavailable audit data, and exclude nested worktrees from lint.
- [x] Restore pinned agent skills during local npm installs without rewriting the project skill lockfile.

## Future Considerations

- Remediate inherited dependency audit findings while preserving the supported Expo matrix. The 2026-11-03 online comparison reports 69 findings after the Expo patch versus 72 on `main`, with no new vulnerable package names or advisory IDs; both retain the critical `shell-quote` advisory. See [tech stack diagnostics](docs/tech-stack.md#known-upstream-diagnostics).

- Validate the [audit hypotheses H01/H02](docs/audits/2026-09-05/hypotheses.md): cross-ride delayed Watch commands and reconnect distance fallback. These are unconfirmed; promote evidence-backed defects to individual audit issues before scheduling remediation.

- Move Strava OAuth token exchange and refresh behind a backend or other secure server-side flow so the client app no longer ships the Strava client secret.
- Align the Strava OAuth callback route with the configurable callback host. The expo-router handler added in PR [#56](https://github.com/mike927/omni-bike-rn/pull/56) is hardcoded at `app/localhost/oauth/callback.tsx`, but `STRAVA_REDIRECT_URI` uses the configurable `stravaCallbackDomain` from `app.config.ts` (env: `STRAVA_CALLBACK_DOMAIN`). In any environment that overrides the domain, expo-router will fall back to `+not-found`. Fix: either hardcode `localhost` everywhere (remove the env override) or switch to a dynamic segment (`app/[callbackDomain]/oauth/callback.tsx`). No immediate action needed — `localhost` is the only domain in use.
- Programmatic Watch app wake-on-start from iPhone (`HKHealthStore.startWatchApp` + `workoutSessionMirroringStartHandler`) — canonical WWDC23 flow implemented but Watch never wakes on our sideload install; leading suspect is the free-account `devicectl` install path bypassing HealthKit's wake broker. Current UX requires the user to open the Watch app manually before training. Full findings and next experiments: `docs/apple-watch/wake-on-start.md`.
