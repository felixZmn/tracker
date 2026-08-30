# Feature Specification: Recurring Settings UX, Editing & Transfers

**Feature Branch**: `016-recurring-settings-improvements`

**Created**: 2026-08-30

**Status**: Draft

**Input**: User description: "Recurring transactions settings need a more consistent desktop layout; description field is missing; users cannot edit rules when something changes; only incomes and expenses can be recurring—transfers are excluded."

## Clarifications

### Session 2026-08-30

- Q: How should add and edit recurring rules interact with the settings page? → A: **Modal dialog** for both add and edit—consistent with existing transaction and transfer dialogs elsewhere in the app (focus trap, labeled fields, dismiss without losing the list context).
- Q: How should users create recurring transfers on the settings page? → A: **Unified modal** with **Expense | Income | Transfer** kind selector; Transfer shows from-account / to-account instead of category.
- Q: When editing a household recurring expense, can the designated owner (“expense for”) change? → A: **Yes** — any authorized household member who may manage the rule can reassign owner on edit, under the same rules as at create time.
- Q: Can household scope change on edit (personal ↔ household or switch households)? → A: **No** — household assignment is **locked after creation**; change scope only by delete and recreate.
- Q: How should description appear in the recurring rules list? → A: **Secondary muted line** under title/metadata, truncated to one line; full text in the edit modal.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Edit an Existing Recurring Rule (Priority: P1)

A signed-in user opens **Settings → Recurring** and can change an existing rule (title, amount, accounts, category, day of month, household/owner where allowed, pause state) without deleting and re-creating it. **Edit** opens a modal dialog pre-filled with the rule’s current values; saving closes the dialog and refreshes the list. Changes apply to **future** generated transactions only; past generated rows stay unchanged.

**Why this priority**: Users routinely need to update rent, subscriptions, or salary amounts. Forcing delete-and-recreate risks gaps, duplicate generation confusion, and lost history.

**Independent Test**: Create a recurring expense, generate one occurrence, edit the amount and title, generate again next month (or via scheduler)—only the new occurrence reflects the edit; the old transaction is untouched.

**Acceptance Scenarios**:

1. **Given** an active personal recurring expense, **When** the user opens edit and saves a new amount and title, **Then** the rule list shows the updated values and the next generated transaction uses them.
2. **Given** a recurring rule with at least one past generated transaction, **When** the user edits the rule, **Then** previously generated transactions retain their original amount, title, and links.
3. **Given** a household recurring expense designated for another member, **When** an authorized member edits allowed fields (amount, day, account on owner, description, or **reassigns owner**), **Then** the update succeeds and records who last changed the rule.
4. **Given** a user who is not permitted to manage a rule, **When** they attempt to edit it, **Then** the change is denied with no data mutation.
5. **Given** a paused recurring rule, **When** the user edits and saves, **Then** the rule remains paused unless they explicitly resume it in the same or a separate action.

---

### User Story 2 - Description on Recurring Rules (Priority: P1)

When creating or editing a recurring rule, the user opens a **modal dialog** and can optionally enter a **description** (notes, reference, invoice detail). When present, the description appears in the list as a **muted secondary line** (one-line truncation); the full text is always visible in the edit modal. Descriptions are copied onto each newly generated transaction.

**Why this priority**: Descriptions distinguish similar rules (e.g., multiple streaming subscriptions) and carry context into the ledger without repeating the title.

**Independent Test**: Add a recurring rule with a description, run generation once, confirm the list shows the description and the generated transaction includes the same text.

**Acceptance Scenarios**:

1. **Given** the add-recurring action, **When** the user opens the dialog and enters an optional description and saves, **Then** the rule stores and displays the description as a muted secondary line in the list.
2. **Given** a rule with a description, **When** generation runs, **Then** the created transaction includes that description.
3. **Given** a rule with a description, **When** the user clears the description on edit and saves, **Then** future generated transactions have no description; past transactions are unchanged.
4. **Given** a description at the maximum allowed length, **When** the user saves, **Then** the full text is preserved without truncation beyond the stated limit.

---

### User Story 3 - Consistent Recurring Settings Layout (Priority: P2)

On desktop and wide viewports, the recurring settings page is a **full-width rule list** with a primary **Add rule** action that opens a modal; there is no persistent inline form below the list. Each list row aligns title/metadata and actions predictably; long titles or warnings do not cause action buttons to jump to misaligned positions.

**Why this priority**: The current list is hard to scan when rows wrap inconsistently (e.g., actions dropping under metadata on some rows only), which slows review of many subscriptions and bills.

**Independent Test**: Seed several rules with short and long titles, one with a generation warning, view at desktop width—every row shows actions in the same visual column and readable metadata.

**Acceptance Scenarios**:

1. **Given** five or more recurring rules with varying title lengths at desktop width (≥1024px), **When** the user views the list, **Then** Pause/Edit/Delete (or equivalent) actions align in a consistent column on every row.
2. **Given** a rule with a generation warning, **When** displayed in the list, **Then** the warning appears without breaking action alignment on desktop.
3. **Given** a narrow/mobile viewport, **When** the user views the list, **Then** the layout remains usable (stacked rows acceptable) without horizontal overflow of essential controls.
4. **Given** the recurring settings page, **When** the user reads the introductory help text, **Then** it accurately states that generation is scheduled in the background (not triggered by opening the dashboard).

---

### User Story 4 - Recurring Transfers Between Own Accounts (Priority: P2)

A signed-in user opens the **Add rule** modal, selects **Transfer**, and configures a **recurring transfer** between two of their own accounts (same currency), posted on a chosen day each month—mirroring manual transfers: one account decreases, the other increases by the same amount, with **no effect on income/expense totals**. Income and expense rules use the same modal with their respective fields.

**Why this priority**: Users move money on a schedule (savings, loan repayment, buffer accounts). Today they must enter these manually every month.

**Independent Test**: Create a recurring transfer from Checking to Savings, run generation once, verify both account balances shift by the transfer amount and Sankey/cashflow totals exclude it as income or expense.

**Acceptance Scenarios**:

1. **Given** two active accounts in the same currency, **When** the user opens Add rule, selects **Transfer**, and saves amount, from-account, to-account, and day of month, **Then** the rule appears in the list labeled as a transfer.
2. **Given** an active recurring transfer, **When** generation runs on a due date, **Then** a transfer transaction is created linking both accounts with the exact configured amount.
3. **Given** a generated recurring transfer, **When** the user views personal cashflow/Sankey for that month, **Then** the transfer is not counted as income or expense.
4. **Given** from-account equals to-account, **When** the user tries to save, **Then** validation rejects the rule.
5. **Given** accounts in different currencies, **When** the user tries to save a recurring transfer, **Then** validation rejects the rule.
6. **Given** a recurring transfer, **When** the user edits amount or accounts, **Then** only future occurrences use the new values.

---

### Edge Cases

- Editing a rule whose account or category was archived: show a clear validation error on save; do not silently fail (tested in US1 integration suite).
- Changing `dayOfMonth` mid-cycle: next occurrence follows updated schedule without backfilling skipped months against user intent (existing catch-up/scheduler rules from feature 015 still apply).
- Recurring transfer when one account is archived before generation: skip with a user-visible warning analogous to income/expense generation warnings.
- Empty description vs whitespace-only: whitespace-only is treated as empty.
- Long descriptions in the list: show one truncated line; full text in edit modal only (does not break row action alignment).
- Very long titles in the list: truncate visually on one line with full text available in edit modal, without breaking row alignment.
- Changing rule **kind** (expense ↔ income ↔ transfer) on edit: kind selector is **read-only** when editing; user deletes and recreates to change type.
- Changing **household scope** on edit (personal ↔ household or between households): **not allowed**; household selector read-only when editing; user deletes and recreates to change scope.
- Household scope: recurring transfers remain **personal only** in v1 (household selector hidden when Transfer kind selected).
- Recurring income remains non-proxy (cannot designate another member as owner).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow authorized users to **edit** existing recurring rules (income, expense, and transfer) for all fields already supported at creation time, except where product rules forbid change (e.g., income proxy owner, **kind change**, **household scope change**). For household expenses, **owner reassignment** within the same household on edit MUST follow the same authorization and validation rules as at create time.
- **FR-002**: Edits to a recurring rule MUST apply only to **future** generated transactions; already-generated transactions MUST NOT be rewritten.
- **FR-003**: System MUST expose an optional **description** field in the add/edit recurring modal.
- **FR-004**: Descriptions MUST be stored on the rule and copied to newly generated transactions; clearing a description MUST clear it on future generations only.
- **FR-005**: Recurring settings list MUST display non-empty descriptions as a **muted secondary line** under title/metadata, truncated to one line; full description MUST be visible in the edit modal.
- **FR-006**: System MUST present **Edit** alongside Pause and Delete for each rule the user may manage; **Add rule** and **Edit** MUST use modal dialogs consistent with existing transaction/transfer dialog interaction patterns (overlay, focus management, dismiss).
- **FR-006a**: The recurring settings page MUST NOT retain a persistent inline add/edit form below the list; create and update happen only through the modal.
- **FR-007**: Desktop layout MUST keep per-row actions aligned consistently across all rules, including rows with warnings or long metadata.
- **FR-008**: Help text on the recurring settings page MUST NOT claim that generation runs when opening the dashboard.
- **FR-009**: System MUST support **recurring transfers** via the same add/edit modal with a **Transfer** kind option; Transfer uses from-account and to-account (no category); household fields MUST NOT appear for Transfer.
- **FR-010**: Generated recurring transfers MUST behave like manual transfers: exact amount debited from source and credited to destination; user-wide income/expense aggregates unchanged.
- **FR-011**: Recurring transfer creation MUST reject same from/to account and cross-currency account pairs.
- **FR-012**: Recurring transfers MUST follow the same idempotent monthly generation, pause, delete, edit, and scheduler behavior as income/expense rules unless explicitly excluded above.
- **FR-013**: Authorization for edit/delete/pause MUST match existing recurring rules policy (personal owner; household = any active member with existing constraints).

### Security Requirements *(mandatory when feature touches auth, sessions, or expense data)*

- **SR-001**: Users MUST NOT edit, pause, or delete another user's personal recurring rules unless household policy explicitly allows management of that shared rule.
- **SR-002**: Recurring transfer rules MUST only reference accounts owned by the acting user; users MUST NOT create recurring transfers from or to another user's accounts.

### Calculation Requirements *(mandatory when feature involves amounts, totals, balances, or conversions)*

- **CR-001**: Generated recurring transfers MUST move exactly the configured amount in minor units from source to destination with no rounding drift.
- **CR-002**: Account balances after a recurring transfer MUST match independent summation per existing balance rules (opening + movements).
- **CR-003**: Edited recurring amounts MUST be stored and generated in exact minor units; UI entry MUST use the same decimal-to-minor conversion rules as other money inputs.

### Key Entities

- **Recurring rule**: Scheduled monthly instruction (income, expense, or transfer) with title, optional description, amount, schedule day, active flag, and generation warning when applicable.
- **Recurring transfer rule**: Recurring rule variant with from-account and to-account instead of category; personal scope only in v1.
- **Generated occurrence**: Link between a rule and a concrete transaction for a specific month; immutable after creation except via normal transaction void/edit policies outside this feature.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In acceptance tests, 100% of authorized edit attempts on fixture rules persist changes visible in the list within one save action.
- **SC-002**: In acceptance tests, 0% of edit operations modify amounts or titles on transactions already generated before the edit.
- **SC-003**: Users can complete add-or-edit of a rule including optional description in under 2 minutes in moderated usability walkthrough (desktop). Validated manually via [quickstart.md](./quickstart.md) §8 during T034.
- **SC-004**: On a 1280px-wide viewport with 10 fixture rules (including 3 with long titles and 1 with a warning), all action controls share the same horizontal alignment band (visual regression or layout test).
- **SC-005**: Recurring transfer generation in tests produces account balance deltas that match CR-001/CR-002 on every sample.
- **SC-006**: Unauthorized edit/delete attempts in tests produce denial with no mutation (SR-001).

## Assumptions

- Backend APIs for patch/create may already accept some fields (e.g., description); this feature completes **UI and any missing API/type support**, especially for transfer kind and edit flows.
- Add and edit recurring rules use **modal dialogs**, matching the interaction model of add/edit transaction and transfer dialogs elsewhere in the app.
- Recurring generation timing continues to use the background scheduler (feature 015); this feature does not change scheduler cadence.
- Recurring transfers are **personal only** in v1; household-scoped recurring transfers are out of scope.
- Add and edit recurring rules use a **single unified modal** with **Expense | Income | Transfer** kind selector (Transfer = from/to accounts; income/expense = category flow).
- Changing `kind` on an existing rule is out of scope; the edit modal shows kind as read-only.
- **Household assignment** (personal vs household, or which household) is fixed at creation; the edit modal shows household as read-only when present.
- Description length limit aligns with existing transaction description limits (assumed up to 2000 characters unless product defines otherwise).

## Dependencies

- Existing recurring definition and occurrence model (002, 007 proxy, 015 scheduler).
- Existing manual transfer behavior and balance math (002).
- Recurring settings page and authorization rules for household proxy expenses.
