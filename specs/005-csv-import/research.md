# Research: CSV Transaction Import

## Decision: Pure parse module + service that wraps existing creates

**Decision**: Implement `src/server/domain/csv-import.ts` for delimiter/header/Betrag/Datum/pairing/preview plan; `import-service.ts` calls existing account/category/transaction/transfer services only on confirm.

**Rationale**: Keeps money math and pairing unit-testable without DB; integrity stays on proven create paths.

**Alternatives considered**:
- Bulk raw Prisma inserts: rejected — bypasses validation/authz/transfer invariants.
- Client-side parse only: rejected — cannot trust money math or Wer filter.

## Decision: Re-parse on confirm (no preview session store)

**Decision**: Preview and confirm both accept the CSV (+ optional householdId). Confirm re-parses with the same pure function, then writes. Cancel = user never calls confirm.

**Rationale**: Satisfies FR-011 with zero new tables and no stale preview tokens; identical parse logic guarantees preview matches commit.

**Alternatives considered**:
- Server-side Redis/DB preview token: more infra for little gain at personal scale.
- Client echoes parsed plan on confirm: risk of tampering unless fully revalidated (equivalent to re-parse).

## Decision: German Betrag → integer minor units via decimal string normalize

**Decision**: Strip currency/spaces, detect sign, remove `.` thousands, replace `,` decimal with `.`, then convert to minor units with exact scale-2 rules (bigint)—never `parseFloat` for the money value.

**Rationale**: Constitution II; matches sample `2.800,00 €` / `- 90,87 €`.

**Alternatives considered**:
- `Number`/`parseFloat`: rejected — float drift.
- External money library: unnecessary for fixed EUR scale-2 import.

## Decision: Transfer pairing key

**Decision**: Among eligible (Wer-matched) rows, pair two rows that share title+date+absolute amount, opposite signs, different account names. Prefer treating as transfer regardless of category names when pair matches; unpaired negatives with Kategorie Transfer still import as expense.

**Rationale**: Matches sample (Transfer out + Sparen in); FR-008.

**Alternatives considered**:
- Require Kategorie===Transfer on outflow only: more brittle if export categories vary.
- Always import as income/expense: rejected — distorts cashflow/balances.

## Decision: Auto-create accounts/categories only on confirm (US2)

**Decision**: Preview reports “would create account/category X” but does not persist. US1 confirm resolves existing names only (category by name+kind) and fails the row if missing. US2 confirm auto-creates missing importer accounts/categories (EUR when `€` present; kind from sign).

**Rationale**: FR-011 cancel must leave ledger unchanged; splitting resolve vs auto-create avoids US1/US2 task overlap.

**Alternatives considered**:
- Create on preview: violates FR-011.
- Auto-create in US1 MVP: couples MVP to full mapping story; rejected after analyze remediation.

## Decision: Transfers ignore Geteilt

**Decision**: Paired transfers are always personal; Geteilt on either leg is ignored (no householdId on transfer create).

**Rationale**: Own-account transfers are balance movements, not household expenses; avoids ambiguous settlement impact.

**Alternatives considered**:
- Tag transfers when Geteilt TRUE: unclear for settlement/Sankey; deferred.

## Decision: Settings entry + multipart OpenAPI

**Decision**: UI under Settings → Import; API `POST /api/v1/imports/preview` and `POST /api/v1/imports/confirm` with `multipart/form-data` file field.

**Rationale**: Discoverable (FR-010); consistent with authenticated Route Handlers.

**Alternatives considered**:
- JSON body with base64 CSV: heavier clients, same security needs.
