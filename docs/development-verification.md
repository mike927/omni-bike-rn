# Development verification

Use Node 24 (`fnm use`, `nvm use`, or your version manager's equivalent). CI reads `.nvmrc`.

## Worktrees and review

After creating a worktree, install dependencies with `npm ci`; the committed `.githooks/pre-commit` runs in every worktree and fails without them. Run `npm run prepare` once per clone to point `core.hooksPath` at `.githooks`. ESLint checks code and Prettier formats it, as two separate tools: run `npm run lint:fix`, then `npm run format`, in that order, because a fix can add lines Prettier has to lay out. Prettier's options live in `.prettierrc.json`; `eslint-config-prettier` only turns off the lint rules that would fight it.

For Claude Advisor review, open the Codex session in the Omni Bike checkout so it loads `.codex/config.toml`. Send the branch diff and the smallest unchanged context needed to trace it, such as the caller, state owner, or transport contract. Include checks already run and identify behaviour that still needs a device test.

## Dependency changes

1. Install with `npm ci` after changing the lockfile.
2. Run `npm run check:dependencies` before native builds. It checks the installed Expo matrix without loading local environment files and validates the installed dependency tree. The bundled matrix check is deterministic; it does not query for new releases.
3. Run `npm run ci:gate` and `npm run build:smoke` against the final files. Local worktrees, Pods, and generated build output are excluded from lint.
4. Run `npm run audit:report` with network access. Reports go to `logs/audits/`; missing network access fails the command. The summary groups underlying advisories and dependency paths. The command fails for high/critical advisories; `-- --baseline <saved-summary.json>` checks for new high/critical advisory/severity pairs while retaining all existing findings in the output. An accepted baseline is not a security fix.

Inspect summaries before full dependency trees. Save verbose build and package-manager output to a log, then read the relevant failure or final result.

## Physical Release builds

Run `npm run ios:release` to update the iPhone and Apple Watch together. The iPhone scheme builds the Watch target and embeds its app. The combined command installs the iPhone app first, then installs that exact embedded companion directly on the Watch. Both artifacts must exist before installation starts.

Use `ios:release:phone` or `ios:release:watch` for deliberate single-device updates. A phone-only run updates the phone and leaves the Watch installation to iOS. Use the combined command when checking Watch connectivity after a new Release.

To build while a device is locked or away, use the same command with `-- --build-only`. Build-only uses generic physical iOS and watchOS destinations. Device-specific Xcode destination overrides apply to build-and-install runs. Once the device is unlocked, use the same target with `-- --install-from` and the printed build receipt path. The installer checks the source fingerprint and the saved artifact's SHA-256 digest. The artifact includes the environment values used at build time. Rebuild after changing local build configuration.

```sh
npm run ios:release:phone -- --build-only
npm run ios:release:phone -- --install-from logs/releases/BUILD_RECEIPT.json
```

Immediately before updating either device, the combined run checks every pending device again. It also reads each saved app's embedded provisioning profile and stops before the first install if a profile has expired or does not list its device's UDID; the error names the fix (rebuild, signing in to Xcode first if the build reports No Accounts, or one Xcode build for the missing device to register it). A build or install also warns when a profile expires within a day, since a development app stops launching at expiry, and repeats that warning after the closing receipt line. Personal Team profiles last 7 days. If one device updates and the other fails, resume with `--install-from` and the failure receipt printed by that run. It preserves a completed installation when the selected device is the same. Open both apps after the pair is complete to capture fresh startup evidence.

Keep the build receipt and its artifact directory together until installation and verification are complete. Remove old artifact directories once you no longer need to reinstall those builds. Run `npm run ios:release:check` to check build and device prerequisites without building or installing, or pass `-- --check` to a single-device command.

| Prerequisite | Automatic check / action |
| --- | --- |
| Node 24.3+ on the 24 line; healthy installed dependency tree aligned with Expo | Dependency validation; run `npm ci` after lockfile changes |
| Full Xcode selected, initial setup and license completed | `xcodebuild -version`; select the full Xcode installation with `xcode-select` |
| Pods match the lockfile and Expo SQLite's generated sources exist | After `npm ci`, run `cd ios && pod install --no-repo-update` to regenerate the C source, header, and CocoaPods header link |
| Checked-in workspace and requested shared schemes exist | Query Xcode schemes; restore missing checked-in native files with `git checkout`, never prebuild |
| Valid code-signing identity in the keychain | Query valid signing identities; configure the project team in Xcode → Settings → Accounts |
| Requested physical devices paired with this Mac; Developer Mode enabled | Query each requested device; after enabling Developer Mode, restart and confirm Turn On |
| Requested devices unlocked and reachable | Live lock-state query with a 15-second timeout; unlock and keep awake until installation finishes |

Keep the iPhone connected by USB when possible and the Watch nearby. Keep both devices unlocked through installation and log verification, which can take several minutes. If Auto-Lock interrupts the run, temporarily select iOS Settings → Display & Brightness → Auto-Lock → Never, and restore the previous setting afterward. Trust this Mac on the devices. Xcode must be signed in to the correct project team; provisioning renewal can still need network access. The devices must meet the configured deployment targets, and Xcode must support their installed OS versions. Developer-certificate trust on the device, matching provisioning profiles, OS/destination compatibility and continued connectivity are established by the subsequent build/install/launch operations, not guaranteed by this preflight. Metro is not needed or started by these Release commands.

Preflight prints the current stage and device query. A transient device-query timeout or transport reset gets one retry; locked devices, signing failures, unpaired devices, and disabled Developer Mode require their stated corrective action. Detailed compiler and dependency output goes to logs linked from each receipt step. Terminal output contains progress and bounded failure excerpts; inspect the linked log when an excerpt is insufficient.

For a Watch-only build, the shared Watch scheme uses `generic/platform=watchOS`, which compiles for physical Watch hardware without waiting for a device tunnel. Installation still requires the paired Watch to be unlocked and reachable. `OMNI_WATCH_XCODE_DESTINATION` can override the build destination; `OMNI_WATCH_DEVICE` selects the installation device independently.

When native inputs, regenerated SQLite files, or Xcode and Node versions change, the build clears the release directory's Clang module cache and runs Xcode clean. A clean refreshes compiled products. The release script allows one build per DerivedData directory through artifact capture. After a force-stop, confirm the build has exited before removing the empty lock directory reported by the script.

Each run writes a receipt under `logs/releases/` with the source commit and hashes, tool versions, artifacts, and stage outcomes. `builtAt` records compilation, `result: installed` records device installation, and startup evidence is added after launch. Local `.env` and certificate files are excluded from source hashing. An input change during a build stops installation.

After installation, open OmniBike on each requested device, then run `npm run watch:diagnose -- --receipt <receipt.json>`. It captures and attaches native startup evidence to that receipt. Check it with `npm run ios:release:evidence -- <receipt.json>`: `current` describes whether the source still matches; `launchVerified` requires logs from every requested device showing startup and successful WCSession activation after installation. Evidence includes the selected device, bundle ID, capture time and log hash. Missing, modified, mismatched, or pre-installation evidence fails verification. Older receipts containing only a manual `verified` flag or a bare log path need a fresh capture. For a combined run, `releaseVerified` also requires the iPhone to report that the paired companion is installed. The check exits nonzero until all required observations pass.

Native startup headers include ISO 8601 milliseconds after rebuilding the phone and Watch apps. Older whole-second headers remain supported when they establish launch order. If an older header falls within the installation's final second, relaunch the app after that second and capture its new log.

`companionVerified` separately checks that the iPhone's captured log recognizes the paired, installed Watch companion. Successful startup alone does not establish companion detection, live reachability, HR streaming, or ride behavior.

For manual startup, HR, BLE, WatchConnectivity, or background tests, use `ai/skills/manual-test-handoff/SKILL.md`. That procedure owns the handoff and evidence requirements.

## Watch connection recovery

Start with `npm run watch:diagnose`. It reads installed-app identities, device readiness and native WC logs, plus the iPhone's HealthKit access log (`Documents/health.log`, kept across launches: write statuses and whether iOS would show the permission sheet), and inspects available local Release bundle IDs and signing teams. It does not launch apps, install builds, start workouts, or load `.env`. It saves raw logs and a JSON report under `logs/watch-diagnostics/`, and prints a short summary. Device choices follow the Release commands' `OMNI_IOS_DEVICE` / `OMNI_WATCH_DEVICE` overrides; `--phone <device>`, `--watch <device>` and `--output <directory>` override them for one run. With `--receipt`, selections default to that receipt's devices.

Custom output directories must be outside the repository or Git-ignored. The command resolves filesystem aliases and checks generated file paths before creating reports or querying devices. An unignored destination is rejected before it can invalidate a receipt's source fingerprint.

The report separates three axes:

| Axis | Evidence | Meaning |
| --- | --- | --- |
| Mac transport | Live device queries | Whether the Mac can inspect each device; a failed Watch tunnel does not establish companion absence |
| Companion detection | Last iPhone `emitCompanionState` entry | `paired && installed` determines app availability; an installed Watch app with `installed=false` indicates a companion-recognition mismatch worth checking |
| Live reachability | Last iPhone reachability entry | Foreground messaging readiness; `false` is normal when an installed companion is idle |

WC state is a captured log observation, not a live OS-property query. Check the report's capture and log-start timestamps; open the apps and repeat if fresh activation evidence is needed. Exit codes are 0 for a log reporting companion availability, 1 for companion unavailability or unverified receipt startup, and 2 when no companion observation is available. A Watch tunnel failure is reported separately even when the iPhone confirms its companion.

For a companion-recognition mismatch, check the report's installed bundle IDs and local built-pair metadata. A matched Release refresh uses `npm run ios:release` for both devices. If a Watch tunnel blocks the combined preflight, build with `-- --build-only` and install the same saved pair once the Watch is reachable. `npm run ios` installs the phone dev client; it does not perform the Release script's separate Watch installation. Re-capture logs to establish whether the refresh resolved detection.

For a Mac-to-Watch transport failure, unlock both devices, confirm Developer Mode, connect the iPhone by USB, and check Device Hub. For a lost Mac pairing, select the Mac and Pair on the Watch's Developer Mode screen. Confirm the requested physical Watch responds before retrying. Signing/trust and OS compatibility errors need their own diagnosis; repeated tunnel retries do not resolve them.
