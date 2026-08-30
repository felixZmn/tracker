# Feature Specification: Recurring Background Scheduler

**Feature Branch**: `015-recurring-background-scheduler`

**Created**: 2026-08-30

**Status**: Draft

**Input**: User description: "Refactor recurring transaction generation from per-user dashboard trigger to automatic background scheduler that processes all active definitions system-wide. Remove dashboard load trigger. Preserve FR-015/025/026 idempotency and catch-up rules from spec 002."

## Clarifications

### Session 2026-08-30

- Q: When the scheduler cannot generate because the linked account or category is archived, what should the user experience? → A: Skip with warning — recurring settings show that generation failed (e.g., archived account/category) until resolved.
- Q: If the scheduler was unavailable longer than the catch-up lookback window, what should happen to older missed months? → A: Backfill only within the existing lookback window; older missed months are skipped permanently.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Recurring transactions appear without visiting the app (Priority: P1)

A user who defines a monthly recurring income or expense expects the corresponding transaction to appear on the scheduled day even if they do not open Tracker that day.

**Why this priority**: Today, generation only runs when a user loads their dashboard. Users who travel, use other tools, or simply forget to log in miss expected entries, breaking trust in recurring automation.

**Independent Test**: Create an active recurring definition with an occurrence date on or before today; run the system scheduler once without any user login; confirm exactly one matching transaction exists for that month.

**Acceptance Scenarios**:

1. **Given** an active personal recurring expense due today (UTC), **When** the scheduled generation run completes, **Then** a transaction with the definition’s amount, account, category, and effective date appears for the owner.
2. **Given** an active household recurring expense due today, **When** the scheduled generation run completes, **Then** a household-tagged transaction is created on the designated account with the definition’s defaults (including split behavior when configured).
3. **Given** a user who has not logged in for several days, **When** the scheduler runs daily, **Then** all due months within the existing catch-up window receive their transactions without requiring a dashboard visit.

---

### User Story 2 - All users are covered in one scheduled run (Priority: P1)

The product must process every eligible recurring definition across all users in a single scheduled pass, not only definitions belonging to whoever happens to be logged in.

**Why this priority**: Per-session generation leaves silent gaps for inactive accounts and for household recurring where no member visits the app. System-wide scheduling is the core fix.

**Independent Test**: Two unrelated users each have a due recurring definition; one scheduled run creates both transactions exactly once.

**Acceptance Scenarios**:

1. **Given** two users with active due recurring definitions, **When** one scheduled run executes, **Then** each user receives their due transaction(s) for the eligible period.
2. **Given** a household recurring definition owned by a member who has not logged in recently, **When** the scheduled run executes, **Then** the household transaction is still created on schedule.
3. **Given** a disabled or deleted recurring definition, **When** the scheduled run executes, **Then** no new transaction is created from it.

---

### User Story 3 - Dashboard no longer triggers generation (Priority: P2)

Users opening their dashboard must not cause recurring transactions to be generated. Generation is exclusively the scheduler’s responsibility in deployed environments.

**Why this priority**: Removing the implicit dashboard trigger prevents duplicate code paths, makes behavior predictable, and ensures inactive users are treated the same as active ones.

**Independent Test**: With a due recurring definition and no scheduler run yet, load the dashboard; confirm no transaction is created. After the next scheduler run, confirm the transaction appears.

**Acceptance Scenarios**:

1. **Given** a due recurring definition and no scheduler run since the occurrence became eligible, **When** the owner loads the personal dashboard, **Then** no new transaction is created.
2. **Given** the same state, **When** the scheduled run executes, **Then** the due transaction is created.
3. **Given** a user browsing settings or other pages (not the scheduler), **When** they navigate the app, **Then** no recurring generation side effects occur.

---

### Edge Cases

- What happens when the scheduler is delayed or missed for one or more days? The next run MUST catch up eligible months per existing catch-up rules (FR-026 from spec 002), without creating duplicates.
- What happens when the scheduler was unavailable longer than the catch-up lookback window (e.g., current and previous UTC month)? Only months within that window are backfilled; older missed months while the definition was active are NOT auto-generated.
- What happens when two scheduler runs overlap (retry, restart, or concurrent execution)? Each definition/month pair MUST still produce at most one transaction.
- What happens when a definition is created or reactivated after its occurrence day has already passed in the current UTC month? The create/activate skip rule (FR-025 from spec 002) MUST still apply; the first eligible month is the next UTC month.
- What happens when a recurring definition is edited after past occurrences were generated? Past generated transactions MUST remain unchanged (existing spec 002 behavior).
- What happens when account or category referenced by a definition is archived before generation runs? That definition is skipped for the run; other definitions continue. The recurring definition shows a visible warning in settings (e.g., archived account or category) until the user restores the linked resource or updates the definition; the warning clears after a successful generation.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: In deployed environments, the system MUST run recurring transaction generation on a fixed schedule without requiring any user to be logged in.
- **FR-002**: The default schedule MUST be once per UTC calendar day; operators MAY configure a different interval in deployment settings, but sub-hourly scheduling is out of scope.
- **FR-003**: Each scheduled run MUST evaluate all active, non-deleted recurring definitions across all users (personal and household scope).
- **FR-004**: Scheduled generation MUST create at most one transaction per recurring definition per UTC month (FR-015 from spec 002).
- **FR-005**: Scheduled generation MUST apply the create/activate skip rule (FR-025 from spec 002): when a definition is created or becomes active after the current UTC month’s occurrence date is strictly before today, the current month MUST NOT receive an occurrence.
- **FR-006**: Scheduled generation MUST apply catch-up (FR-026 from spec 002): for months in which a definition was already active on the occurrence date, if no occurrence exists yet and the occurrence date is on or before today (UTC), that month’s transaction MUST be created exactly once. Lookback is limited to the current and previous UTC month; months older than that window MUST NOT be backfilled even after extended scheduler downtime.
- **FR-007**: Loading the dashboard or any other user-facing page MUST NOT trigger recurring generation.
- **FR-008**: End users MUST NOT have a self-service action that generates recurring transactions on demand; generation is reserved for the system scheduler (and operator-only manual triggers in non-production environments).
- **FR-009**: Generated transactions MUST preserve correct ownership, household tagging, split behavior, and proxy attribution consistent with the recurring definition (same outcomes as today’s generation logic).
- **FR-010**: When a household recurring definition generates a transaction, settlement preview state for that household/month MUST remain consistent with existing household expense rules (stale/live settlement behavior unchanged).
- **FR-011**: When generation is skipped because a linked account or category is archived, the recurring definition MUST display a user-visible warning in recurring settings until the underlying issue is resolved and a subsequent run succeeds; the scheduler MUST continue processing other definitions in the same run.

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: Only the system scheduler (and authorized operators in non-production) MAY invoke global recurring generation; authenticated end users MUST NOT trigger generation for themselves or others through the product UI.
- **SR-002**: Scheduler credentials or shared secrets MUST NOT be exposed to browsers, client-side code, or user-visible error messages.
- **SR-003**: Global generation MUST NOT leak one user’s recurring definition details to another user; each created transaction MUST remain attributable only to its rightful owner and authorized household members per existing access rules.

### Calculation Requirements *(mandatory when feature involves amounts, totals, balances, or conversions)*

- **CR-001**: Generated transaction amounts MUST equal the recurring definition amount in integer minor units in the definition’s currency; no rounding drift or floating-point arithmetic.
- **CR-002**: Account balances and dashboard totals after scheduled generation MUST match the same formulas as manually created transactions of the same kind (income, expense, household split).

### Key Entities *(include if feature involves data)*

- **Recurring definition**: A user- or household-scoped template (amount, account, category, monthly day, active flag) that drives automatic transaction creation. Unchanged by this feature except for how generation is triggered.
- **Recurring occurrence**: The record linking a definition to a specific UTC month and the generated transaction, enforcing at-most-once generation per month.
- **Generated transaction**: A normal income or expense entry created from a due occurrence, with effective date on the configured day-of-month (or last day of month when the day does not exist).
- **Scheduler run**: A single system-initiated pass that evaluates all eligible definitions and creates missing occurrences.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In acceptance tests, 100% of active recurring definitions with due occurrences receive exactly one transaction after a scheduled run, without any user login.
- **SC-002**: Re-running the scheduler for the same period produces 0 duplicate transactions (100% idempotency for definition/month pairs under test).
- **SC-003**: Users who do not visit the app for 30 consecutive days still receive all due monthly occurrences within the catch-up window (current and previous UTC month), provided the scheduler runs normally during that period.
- **SC-004**: Dashboard load time is not increased by recurring generation work (no generation side effect on page load). *Verified by removing the dashboard trigger; no separate performance benchmark in v1.*
- **SC-005**: 100% of generated transaction amounts in test fixtures match their source definition amounts in minor units.
- **SC-006**: Unauthorized end-user attempts to trigger global generation are denied in acceptance tests.
- **SC-007**: In acceptance tests where generation is blocked by an archived account or category, 100% of affected recurring definitions show a warning in settings until the block is resolved and generation succeeds.

## Assumptions

- Deployed environments include a durable background scheduler capable of invoking generation on the configured cadence (implementation chosen during planning).
- Once per UTC day is sufficient for monthly recurring schedules; users do not require sub-day precision for when the transaction first appears.
- Existing recurring CRUD, schedule configuration (monthly day-of-month only), and FR-015/FR-025/FR-026 semantics from spec 002 remain unchanged.
- Non-production environments MAY expose an operator-only manual trigger to run generation for testing; this is not a user-facing product feature.
- Removing the dashboard generation trigger is intentional; users rely on the scheduler for timeliness.

## Dependencies

- Requires existing recurring definitions, occurrence tracking, and generation rules from spec 002 (`002-dashboard-household-recurring`).
- Requires deployed environment support for scheduled background work (introduced or extended during implementation planning).

## Out of Scope

- Changing recurring definition CRUD, schedule types (e.g., weekly/yearly), or end-date behavior.
- Email or push notifications when recurring transactions are created.
- Real-time or sub-hourly scheduling.
- Consumer-cluster automatic upgrade of scheduler configuration (existing release automation unchanged).
