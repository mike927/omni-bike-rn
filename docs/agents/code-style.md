# Code style

How code is written here, for what ESLint and `tsc` cannot check. Read it before writing or reviewing code; where a file goes is in [architecture](architecture.md). Lint owns everything else: `npm run lint` is the rule, so it is not restated here.

## Comments

- Comment only a constraint a reader would otherwise break: device or platform behaviour, a protocol contract, an ordering that matters. Never describe what the code does.
- No JSDoc prose on internal code. Leave existing comments alone unless the code they describe changes.
- Everything committed is in English: identifiers, comments, log and error messages.

## Naming

- Name a value by what it holds in domain terms (`latestBikeMetrics`, `watchActiveKcal`), never a repeat of its type.
- A lookup is `<value>By<key>` (`samplesBySessionId`); a boolean reads as a question (`isBusy`, `hasBikePower`); a function is a verb plus object (`deriveRideHero`, `loadUserProfile`).
- Storage functions `load`, `save`, `remove` or `mark`. A store action named `set<Thing>` only changes memory; one that also writes storage `persist`s, `remove`s or `mark`s, or is named for the rider's step (`completeOnboarding`).
- A callback parameter is named as the element (`device`, `sample`), a store selector's as `state`. A predicate with logic in it gets a name (`isLikelyHrCandidate`) before it goes to `.filter`, `.find`, `.some` or `.every`.
- Reuse the vocabulary of [domain-model](../domain-model.md) and the status labels of [DESIGN.md](../../DESIGN.md); don't coin a synonym.

## Modules

- Export only what another file imports.
- One exported component per file; private subcomponents may share it.
- Styles go through `StyleSheet.create` with tokens from `src/ui/theme.ts`; a colour, font or spacing value that is not a token needs one in `theme.ts` and [DESIGN.md](../../DESIGN.md) first. ESLint reports a colour literal outside `theme.ts`.
- A hook is named for the effect it owns. A screen hook is effect-free; a global effect lives in one `use<Thing>Lifecycle` hook mounted once from boot ("Session ownership" in [domain-model](../domain-model.md)).
- A store holds state and setters; logic it runs is a pure function in `src/services/` that the store calls.
- What a screen shows is computed by pure `derive*` functions in its `<screen>ViewModel.ts`, tested without rendering.

## Expressions

- Pass a call, spread, conditional or multi-step chain as a function argument through a named variable first, so the call reads as a sentence. A single call as an object value stays inline: the key names it.
- A membership check is a `Set` with `.has()`; a keyed lookup is a `Map` or a `Record`.
- A reading the device did not send is `null` or absent, never `0` ("Missing reading" in [domain-model](../domain-model.md)).
- A guard, branch, retry or fallback needs a spec line or a failure a real caller can trigger ([REVIEW.md](../../REVIEW.md)).

## Errors

- Handle a caught error at the owner of the operation, or rethrow it. An empty `catch` carries a comment saying why the failure is safe to ignore.
- Turn off a lint rule only on the line that needs it: `// eslint-disable-next-line <rule> -- <reason>`. Never disable a rule for a whole file; the one exception is the "Pending" block in `eslint.config.mjs`, for hits in a file an open PR edits, each entry naming that PR and deleted when it merges.

## Tests

- A new test file's top-level `describe` is the unit under test by its bare name; a case reads `test('<outcome> when <condition>')`.
- Assert on the outcome: the returned value, the store state, what rendered, the error thrown. Never assert that a logger or `console` was called.
- `toHaveBeenCalledWith` stands alone. Add `toHaveBeenCalledTimes` only when the count is the point: deduplication, ownership, exactly one call.
- A fixture holds values in their real shape: a UUID where the code expects one, a BLE payload as real bytes.
- A bug fix starts with a test that fails without the fix.
