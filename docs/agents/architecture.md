# Architecture

Where code lives and which way imports point. Read it before adding a file or an import across folders. How the code inside a file is written: [code-style](code-style.md).

## Layers

```
app/                  routes: render one screen, read route params
  |
  v
src/bootstrap/        boot: hydration, providers, global lifecycle hooks
  |
  v
src/features/<name>/  screens, components, hooks, controllers of one feature
  |                        |
  v                        v
src/services/ <--> src/store/       src/ui/  src/config/
  |                                    |
  v                                    v
src/types/  <--------------------------+
```

An arrow is an allowed import direction, and it skips layers (a feature imports `src/types/` directly); nothing imports upward. The table is exact. `modules/` (native Expo modules) is imported by services, stores (types only) and features; `ios/` holds the native iOS app and the Watch app.

| Folder                   | Holds                                                          | Imports from `src/`                                |
| ------------------------ | -------------------------------------------------------------- | -------------------------------------------------- |
| `app/`                   | Expo Router routes; no logic beyond reading params             | anything                                           |
| `src/bootstrap/`         | `useAppInitialization` and the boot state                      | features, services, store, types                   |
| `src/features/<name>/`   | one feature's screens, components, hooks, controllers          | other features, services, store, ui, types, config |
| `src/services/<domain>/` | BLE, HR, Watch, health, export, storage, db, pure domain logic | services, store, types                             |
| `src/store/`             | zustand stores; they load and save through service storage     | services, store, types                             |
| `src/ui/`                | design tokens (`theme.ts`), shared components, hooks, tab bar  | ui, types                                          |
| `src/types/`             | types and constants shared by two or more layers               | types                                              |
| `src/config/`            | build-time switches (`featureFlags`)                           | nothing                                            |

ESLint enforces the last column and bans import cycles (`eslint.config.mjs`, "Architecture layers"); [lint-boundaries.test.mjs](../../scripts/__tests__/lint-boundaries.test.mjs) proves each zone still fails on a violation. Not enforced, and allowed: features importing each other, services and stores importing each other, features importing `modules/` directly.

## Where a new file goes

| Kind                            | Path                              | Name                                                                                                                                                  |
| ------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route                           | `app/<route>.tsx`                 | kebab-case, renders one screen                                                                                                                        |
| Screen                          | `src/features/<name>/screens/`    | `<Thing>Screen.tsx`                                                                                                                                   |
| Screen view model               | next to its screen                | `<thing>ViewModel.ts`, pure `derive<Part>` functions                                                                                                  |
| Feature component               | `src/features/<name>/components/` | `<Thing>.tsx`; props type in `<Thing>.types.ts` when another file imports it                                                                          |
| Hook                            | `src/features/<name>/hooks/`      | `use<Thing>.ts`; a global effect is `use<Thing>Lifecycle.ts`, mounted once from boot                                                                  |
| Command owner outliving screens | `src/features/<name>/`            | `<thing>Controller.ts`                                                                                                                                |
| Feature-only pure logic         | `src/features/<name>/`            | `<thing>.ts`                                                                                                                                          |
| Domain logic or device I/O      | `src/services/<domain>/`          | `<thing>.ts`; `<Thing>.ts` when it holds one class or interface of that name (`ZiproRaveAdapter.ts`); an external API's shapes in `<domain>.types.ts` |
| Persisted key-value data        | `src/services/<domain>/`          | `<thing>Storage.ts`                                                                                                                                   |
| SQLite access                   | `src/services/db/`                | `<thing>Repository.ts`; schema change through `npm run db:generate`                                                                                   |
| Store                           | `src/store/`                      | `<thing>Store.ts` exporting `use<Thing>Store`                                                                                                         |
| Shared component                | `src/ui/components/`              | `<Thing>.tsx`, only when two features use it                                                                                                          |
| Shared UI hook                  | `src/ui/hooks/`                   | `use<Thing>.ts`, no store or service behind it                                                                                                        |
| UI-only pure logic              | `src/ui/`                         | `<thing>.ts`, no component or hook in it                                                                                                              |
| Shared type                     | `src/types/`                      | `<domain>.ts`, only when two layers use it; otherwise it stays with its code                                                                          |
| Test                            | `__tests__/` beside the code      | `<file>.test.ts(x)`; tests of `scripts/*.mjs` in `scripts/__tests__/`, `<script>.test.mjs` (`node --test`) or `.test.ts` (jest)                       |
| Jest module mock                | `src/__mocks__/`                  | the module's name                                                                                                                                     |

- [source-layout.test.mjs](../../scripts/__tests__/source-layout.test.mjs) fails a file in `src/` or `app/` that breaks this table, so a new kind of file changes the table and that test together.
- A new feature is a new folder under `src/features/` with only the subfolders it needs.
- Put a new file beside its closest neighbour of the same kind and name it like that neighbour.
- There is no `utils/`, `helpers/` or `common/` folder: a helper lives with the code that uses it.
