# Research: Recurring Settings UX, Editing & Transfers

**Feature**: 016-recurring-settings-improvements | **Date**: 2026-08-30

## R1 — Add/edit UX pattern

**Decision**: Modal dialog (`RecurringRuleDialog`) for both create and update; remove persistent inline form from `RecurringSettings.tsx`.

**Rationale**: Clarification session chose modal; codebase already uses overlay dialogs for add/edit transaction and one-off transfer (`AddTransactionDialog`, `EditTransactionDialog`, `TransferDialog`) with `role="dialog"`, `aria-modal`, backdrop dismiss, and `max-w-md` panel.

**Alternatives considered**:
- Master-detail (form replaces add section) — rejected in clarify in favor of modal consistency.
- Inline row expansion — poor fit for many fields (household, proxy owner, split).

## R2 — Unified kind selector (expense | income | transfer)

**Decision**: Single modal with three-way kind toggle; on edit, kind is read-only (disabled control + helper text).

**Rationale**: Clarification A; reduces duplicate components; transfer fields swap category for from/to accounts.

**Alternatives considered**:
- Separate transfer modal — mirrors dashboard but splits recurring settings entry points unnecessarily.

## R3 — Schema for recurring transfers

**Decision**: Extend Prisma `RecurringDefinition`:
- Change `kind` from `CategoryKind` to new enum `RecurringDefinitionKind`: `income | expense | transfer`.
- `categoryId` → nullable (required when kind ≠ transfer).
- Add `transferToAccountId String?` FK to Account (required when kind = transfer; `accountId` = from account).

**Rationale**: `Transaction` already models transfers via `type: transfer`, `transferToAccountId`, null category. Reusing parallel fields on the definition keeps generation straightforward. `CategoryKind` remains on `Category` model only.

**Alternatives considered**:
- Separate `RecurringTransferDefinition` table — rejected (duplicate scheduler/list/authz).
- Store transfer as expense with sentinel category — violates FR-010 and breaks Sankey.

## R4 — Patch constraints from clarifications

**Decision**:
- **Allow** `ownerUserId` reassignment on household expense patch (existing proxy rules).
- **Reject** `householdId` changes on patch (409/validation_error) — scope locked after create.
- **Reject** `kind` changes on patch (UI read-only; server ignores or errors if sent).

**Rationale**: Clarifications B (scope locked) and kind read-only; matches FR-001 without migration of historical occurrences.

## R5 — Description UX

**Decision**: Optional textarea in modal (max 2000, same as transactions); list shows muted secondary line with CSS `truncate`; full text only in edit modal.

**Rationale**: Clarification A; backend already persists `description` on create/patch and copies to generated txs in `processDueMonthsForDefinition`.

**Alternatives considered**:
- Tooltip on hover — poor mobile access; spec requires list visibility.

## R6 — List layout fix

**Decision**: Replace `flex flex-wrap justify-between` row with CSS grid two-column layout; fixed action column width; `min-w-0` on content column.

**Rationale**: Screenshot issue (actions dropping under metadata on some rows) caused by wrap when left column grows (warnings, long metadata). Grid prevents action column from reflowing.

**Alternatives considered**:
- Two-column page (list | form) — obsolete once form moves to modal.

## R7 — Transfer generation path

**Decision**: In `processDueMonthsForDefinition`, branch on `kind === transfer` to insert transfer-shaped transaction (same validation as `createTransfer`: distinct accounts, same currency, both owned by `definition.userId`, neither archived).

**Rationale**: Constitution V — one authoritative path; duplicate minimal validation in recurring service avoids nested `$transaction` calling `createTransfer`.

**Alternatives considered**:
- Extract shared `buildTransferTransactionData()` — acceptable follow-up if duplication grows; not required for v1.

## R8 — Help text correction

**Decision**: Replace “Runs when you open the dashboard” with copy referencing background scheduler (daily generation, no login required).

**Rationale**: FR-008; dashboard trigger removed in 015.
