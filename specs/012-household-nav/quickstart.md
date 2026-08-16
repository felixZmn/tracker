# Quickstart: Household Navigation

Validate feature 012 against [spec.md](./spec.md), [data-model.md](./data-model.md), and [contracts/household-nav-ui.md](./contracts/household-nav-ui.md).

## Prerequisites

- `pnpm install`
- `DATABASE_URL` and a migrated schema that includes `User.lastUsedHouseholdId`

```bash
pnpm db:migrate
```

## Automated checks

```bash
pnpm exec vitest run \
  tests/unit/household-nav.test.ts \
  tests/unit/household-nav-layout.test.ts \
  tests/integration/household-nav.test.ts \
  tests/e2e/mobile-nav.spec.ts \
  tests/integration/household-members-splits.test.ts \
  tests/integration/settlement.test.ts
```

Expected after implementation (see [plan.md](./plan.md)):

- `resolvePrimaryHousehold`: last-used wins if still a member; else lexicographic min id; empty → null
- Stale last-used after leave is ignored by resolve (FR-002); leave (self-exit) UI navigates to `/households`; remove of another member stays on settings
- Create household and accept invite set last-used to that household
- Non-member cannot load another household’s dashboard or settings
- Layout: `PRIMARY_NAV_ITEMS` Households → `/households`; dashboard source has switcher/settings and not `HouseholdPanel`; settings page has the panel; `PendingInvites` not imported on settings
- Mobile e2e: Households control still exists and navigates (may land on dashboard via redirect)
- Split and settlement suites still pass (SC-006)

## Manual UI smoke

- [ ] One household: Households in the main nav opens **that** household’s dashboard. No switcher. Settings is a dedicated page (members/split), not the dashboard body. Open settings and view members in under 30 seconds (SC-003).
- [ ] Two households: compact switcher on the dashboard (includes the current household, marked selected); pick the other; Households on a **later visit** (new session) still opens the one you picked. Many names remain choosable (native overflow).
- [ ] Zero households: empty state with create + incoming invite; after create, land on the new dashboard. Create or handle a pending invite in under 1 minute (SC-004).
- [ ] Incoming invite while already a member: compact notice on the **dashboard** (not a second dashboard); not on that household’s settings. Accept → that household’s dashboard.
- [ ] Leave (self-exit) from the household whose settings you are on: you immediately see another remaining household’s dashboard, or the empty state — not that household’s settings and not the personal Dashboard (SC-007).
- [ ] Remove another member from settings: you stay on that household’s settings (SC-008).
- [ ] Personal Dashboard nav still opens the personal overview.
- [ ] Non-member URL for another household’s dashboard/settings does not show its data. After you have been removed, a later visit to that household’s address does not show its data (no live kick required).

## References

- [data-model.md](./data-model.md) — last-used and resolve rules
- [contracts/household-nav-ui.md](./contracts/household-nav-ui.md) — paths and composition
