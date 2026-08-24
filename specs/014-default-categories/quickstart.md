# Quickstart: Default Categories

Validate feature 014 against [spec.md](./spec.md), [data-model.md](./data-model.md), and [contracts/](./contracts/).

## Prerequisites

- `pnpm install`
- `DATABASE_URL` and a migrated schema that includes `Category.helpText`, `User.defaultCategoriesProvisionedAt`, and the active `(userId, name, kind)` uniqueness rule

```bash
pnpm db:migrate
```

## Automated checks

```bash
pnpm exec vitest run \
  tests/unit/default-categories.test.ts \
  tests/unit/ensure-starter-categories.test.ts \
  tests/unit/default-categories-layout.test.ts \
  tests/integration/default-categories.test.ts \
  tests/integration/packaging-authz.test.ts
```

Expected after implementation (see [plan.md](./plan.md)):

- Catalog constant: exactly 18 starters; every helpText non-empty; names/kinds match FR-003; Subscriptions/Utilities cover SaaS and VPS/hosting intents
- New empty user: first list/GET yields 18 items; expense can be created with a starter (SC-002); concurrent ensure does not duplicate actives
- User with existing category rows: ensure sets flag without inserting duplicates
- After provision + soft-archive-all: ensure does not re-insert
- User A cannot list/patch/archive user B’s categories
- GET/POST/PATCH helpText + soft-archive round-trip
- UI: on-demand help; archive control in settings; not always-on help under every name

## Manual UI smoke

- [ ] New account: Categories settings shows 18 starters; Add Transaction saves an expense using one of them (SC-001, SC-002).
- [ ] Reveal help on **Subscriptions** and **Utilities**; confirm SaaS vs VPS/hosting guidance (SC-007, SC-008).
- [ ] Rename a starter; edit help; soft-archive one starter — it leaves the active list and picker; others remain.
- [ ] User who already had categories before the feature: category count unchanged on first load after upgrade (SC-003).
- [ ] Sign in again: still 18 starters for a seeded user, not 36 (SC-004).

## References

- [data-model.md](./data-model.md) — ensure algorithm (all-rows count + flag) and soft-archive
- [contracts/categories-api.md](./contracts/categories-api.md) — HTTP shapes
- [contracts/category-help-ui.md](./contracts/category-help-ui.md) — on-demand help + archive UX
