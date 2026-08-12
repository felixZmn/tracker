# Research: Household Proxy Expenses

## 1. Ownership vs actor on Transaction

**Decision**: Keep `Transaction.userId` as the **designated owner/payer** (ledger impact, settlement “paid by”). Add `createdByUserId` (required, immutable after create) and `updatedByUserId` (set on every successful mutation). Add `createdViaProxy` boolean: `true` when at create time `createdByUserId !== userId`.

**Rationale**: Settlement and balances already key off `userId`. Separating recorder avoids rewriting settlement math. `createdViaProxy` preserves shared-list mutate rights after household tag removal (spec edge case) without inferring from current membership alone.

**Alternatives considered**:
- Overload `userId` as recorder and add `paidByUserId` — rejected; would break all existing settlement/balance code.
- No provenance flag; treat only household-tagged as shared-list — rejected; contradicts clarified FR-004 after untag of proxy-created rows.

## 2. Shared-list mutate authorization

**Decision**: Actor may PATCH/DELETE (void) a transaction owned by another user iff:
1. Actor and owner share at least one **active** `HouseholdMembership`, AND
2. Either `transaction.householdId` is set and actor is an active member of that household, OR `transaction.createdViaProxy === true` (and still share an active household with the owner).

Owner may always mutate their own non-voided transactions (existing rules). Self-entered personal untagged (`householdId` null and `createdViaProxy` false) remain owner-only.

**Rationale**: Matches clarified Option B (household + proxy). Centralize in one helper used by transaction update/delete.

**Alternatives considered**:
- Full co-member ledger trust — rejected in clarify.
- Proxy-created-only mutate — rejected; household-tagged self-entered lines must be correctable by flatmates.

## 3. Proxy create rules

**Decision**: POST `/transactions` accepts optional `ownerUserId` (default = session user). When `ownerUserId !== session user`:
- `type` MUST be `expense` (income proxy out of scope).
- `householdId` MUST be present; actor and owner MUST both be active members of that household.
- `accountId` / `categoryId` MUST belong to `ownerUserId`.
- Persist `userId = ownerUserId`, `createdByUserId = session user`, `createdViaProxy = true`.

When creating for self, `createdViaProxy = false`, `createdByUserId = userId` (same as today).

**Rationale**: Spec FR-001/FR-003/FR-013. Reuse create path with an ownership parameter rather than a separate endpoint.

**Alternatives considered**:
- Separate `/households/{id}/proxy-expenses` — more surface area, duplicate validation.
- Allow untagged proxy create — rejected in clarify.

## 4. Recurring designated owner

**Decision**: For household-scoped recurring **expense** definitions, `RecurringDefinition.userId` remains the designated owner (generation already posts `userId: definition.userId`). Allow create/patch to set `userId` to any active household member when `householdId` is set and `kind === expense`; validate `accountId`/`categoryId` against that designated owner. Add `createdByUserId` / `updatedByUserId` for attribution. Personal recurring and household recurring **income** stay creator/owner-only as today (no proxy income).

**Rationale**: Minimal schema change; generation path already correct if `userId` is the designated person. Matches FR-005/FR-006/FR-012/FR-013.

**Alternatives considered**:
- New `designatedOwnerUserId` column alongside creator `userId` — redundant with generation using `userId`.
- Allow proxy income — out of scope.

## 5. Auto-disable on leave (FR-014)

**Decision**: In `membership-service` leave/remove path (where status → `left`), in the same transaction: set `active = false` on all `RecurringDefinition` rows with `householdId = that household` and `userId = leaving user` and `deletedAt` null. Do not delete definitions or rewrite past occurrences/transactions.

**Rationale**: Fail closed; revivable by reassign + re-enable. Hook at membership mutation is the single authoritative leave point.

**Alternatives considered**:
- Lazy check at generation only — risk of races; still need disable for UI clarity.
- Auto-delete — loses template history; rejected in clarify preference for disable.

## 6. UI / lookup helpers

**Decision**: Extend Add Transaction dialog: when a household is selected, show “Expense for” member picker (active members); when other member selected, load that member’s accounts and expense categories via new or extended read APIs scoped to shared household (e.g. `GET /households/{id}/members/{userId}/accounts` and `.../categories`, or include in household member detail). Show recorder vs owner on transaction detail/list for proxy rows. Recurring UI: allow household scope + designated member for expenses.

**Rationale**: FR-003 requires owner’s accounts/categories; UI must not expose private personal expenses of the other member beyond what’s needed for shared-list work (household views already show household-tagged txs).

**Alternatives considered**:
- Client-side only assume actor’s categories — rejected by clarify (owner’s categories).

## 7. Read access for shared-list edit

**Decision**: Do not grant full personal ledger list of another user. Co-members continue to see household-tagged transactions via household dashboard/history. Non-owner **GET by id** is allowed only when shared-list mutate rules pass (same gate as PATCH/DELETE)—not a broader “visibility” list. For proxy-created rows that later lose household tag, owner still sees them personally; co-members retain mutate-by-id if they still share membership—listing of untagged proxy rows to co-members is **not** required in v1. When untagging in the UI, warn that the line leaves household views (**FR-016**); co-member edit of untagged-but-proxy rows remains API-allowed per **FR-004** without a dedicated co-member personal browse.

**Rationale**: Limits privacy expansion while satisfying FR-004 API rules; household create path keeps lines visible on household surfaces.

**Alternatives considered**:
- Full co-member browse of all shared-list-eligible txs including untagged proxy — more privacy surface; defer unless UX proves necessary.
- GET for any household member of any household-tagged tx without mutate rights — rejected; keep one authz gate for read-by-id and mutate.
