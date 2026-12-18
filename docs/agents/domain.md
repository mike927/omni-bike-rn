# Domain Docs

How the engineering skills consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`docs/domain-model.md`**: domain contracts for HR, rides, BLE, Watch lifecycle, persistence, uploads and app boot.
- **`GLOSSARY.md`** at the repo root, if it exists.
- **`docs/adr/`**, if it exists: read ADRs that touch the area you're about to work in.

If `GLOSSARY.md` or `docs/adr/` don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## Layout

Single context:

```
/
├── GLOSSARY.md            # created lazily
├── docs/
│   ├── domain-model.md    # contracts
│   └── adr/               # created lazily
└── src/
```

## Use the domain vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as `docs/domain-model.md` or `GLOSSARY.md` defines it. Don't drift to synonyms.

If the concept you need isn't defined yet, either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (…), but worth reopening because…_
