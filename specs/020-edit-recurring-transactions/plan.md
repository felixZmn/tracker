# Implementation Plan: Edit Posted Recurring Transactions

**Branch**: `020-edit-recurring-transactions` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/020-edit-recurring-transactions/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Let a signed-in user correct one transaction a recurring rule has already posted. The save changes that row only. The rule and every other month stay as they were, and the occurrence keeps its scheduled month so the next automatic posting does not undo the correction or add a duplicate. Income and expense keep today’s transaction update. A posted recurring transfer becomes editable on that same update. A hand-entered transfer stays remove-only. The edit dialog states that the save applies only to this transaction.

## Technical Context

**Language/Version**: TypeScript / Node.js >=26.8.1 (existing app)

**Primary Dependencies**: Next.js 16 (App Router), React 19, Prisma, Auth.js (OIDC), Zod, Vitest (existing); no new packages

**Storage**: PostgreSQL via Prisma — **no new models and no migration**. Update the existing `Transaction` row. Leave `RecurringDefinition` and `RecurringOccurrence.yearMonth` unwritten. `fromRecurring` is derived from the existing occurrence relation.

**Testing**: Vitest integration `tests/integration/edit-recurring-transaction.test.ts` (expense amount and title, rule and other month unchanged, exact cashflow delta, `fromRecurring`, next due run does not duplicate, date move keeps occurrence month, household settlement stale vs personal, validation and forbidden, paused or deleted rule, recurring transfer balances and destination change, hand-entered transfer still conflict) + unit `tests/unit/edit-recurring-transaction-ui.test.ts` (notice sentence and recurring-transfer Edit condition) + OpenAPI smoke for the 020 contract

**Target Platform**: Web application (browser); same deployment as Tracker

**Project Type**: Web application (Next.js full-stack at repo root)

**Performance Goals**: The transaction lists that already load a posting also load its optional occurrence id in that same query. The save remains one transaction update.

**Constraints**: Integer minor units as decimal strings on the wire; bigint in the service; OIDC session; existing `assertCanSharedListMutate`; no float money; occurrence `yearMonth` fixed for the life of the posting; hand-entered transfers and settlements stay non-editable; delete and void stay as they are

**Scale/Scope**: One boolean on the existing transaction payload, one branch in the existing transaction update for recurring transfers, one notice and a transfer field set in the existing edit dialog. No Prisma migration.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security First**: PASS — Saves stay on `PATCH /api/v1/transactions/{id}` behind `requireUser` and `assertCanSharedListMutate`. A personal posting, including a recurring transfer, is editable only by its owner. A household income or expense uses the existing co-member gate. Transfer accounts must belong to the posting owner and match the posting currency. The response adds a boolean, not the recurring rule id. A denied save writes nothing.
- **II. Mathematical Correctness**: PASS — Amounts stay `bigint` minor units via `parseAmountMinor` and `moneyToString`. Cashflow totals change by the exact difference because they sum the same rows. Transfer balances stay derived in `computeAccountBalance` from the updated row, so a 50-to-30 edit moves each account by exactly 20. No second rounding step in the dialog beyond the existing major-to-minor conversion used for other money fields.
- **III. Expense Data Integrity**: PASS — The update runs in the existing transaction. Kind, currency, and owner are not assigned. The occurrence row stays pointed at the same transaction and the same scheduled month, so a later generation cannot replace the correction. Household settlement staleness stays on the existing income and expense path. Delete and void are untouched.
- **IV. Verified Behavior**: PASS — Integration tests assert exact minor-unit strings, unchanged rule and sibling month, no duplicate after the next due run, balance deltas, cashflow exclusion of the transfer, and forbidden or validation failures with an unchanged row. A source check locks the notice sentence.
- **V. Simplicity**: PASS — No new route, model, or permission. Recurring transfers use the transaction PATCH the list already calls. The dialog gains a notice and a destination account instead of a second editor.

Post-design re-check: still PASS — see [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [contracts/edit-posted-recurring-ui.md](./contracts/edit-posted-recurring-ui.md), [quickstart.md](./quickstart.md).

## Project Structure

### Documentation (this feature)

```text
specs/020-edit-recurring-transactions/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── openapi.yaml
│   └── edit-posted-recurring-ui.md
└── tasks.md             # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
src/server/services/transaction-service.ts   # recurring transfer branch; include occurrence
src/server/api/serialize.ts                  # fromRecurring
src/lib/schemas.ts                           # optional transferToAccountId on patch
src/lib/api-client.ts                        # ApiTransaction.fromRecurring
src/components/EditTransactionDialog.tsx     # notice, recurring-transfer Edit and fields

app/(app)/dashboard/page.tsx                 # list already serializes; flag comes from the include
app/api/v1/transactions/route.ts
app/api/v1/transactions/[transactionId]/route.ts
app/api/v1/households/[householdId]/dashboard/transactions/route.ts

tests/integration/edit-recurring-transaction.test.ts
tests/unit/edit-recurring-transaction-ui.test.ts
tests/contract/openapi-smoke.test.ts         # CRITICAL_020 strings
```

**Structure Decision**: Single Next.js app at repo root. The feature extends the transaction the user already opens from the personal or household list. Generation in `recurring-service.ts` stays as it is because an existing occurrence already skips that scheduled month.

## Complexity Tracking

No constitution violations.
