# Quickstart: Validate CSV Transaction Import

## Prerequisites

- Signed-in user whose **display name** (or email if name empty) matches `Wer` values in the fixture (e.g. `Felix`)
- Optional household membership if testing `Geteilt=TRUE`
- `pnpm install` and test DB as used by existing integration suite

## Unit (parse / money / pairing)

```bash
pnpm exec vitest run tests/unit/csv-import.test.ts
```

**Expected**: German Betrag → exact minor units; `,`/`;` header detect; Wer filter; transfer pairs; zero/invalid rows classified.

## Integration

```bash
pnpm exec vitest run tests/integration/csv-import.test.ts
```

**Expected**:
- Preview does not create accounts, categories, or transactions
- Confirm creates only Wer-matching rows; skips others
- Transfer pair is balance-neutral
- Geteilt=TRUE without household fails those rows; with valid household tags them
- Non-member `householdId` → 403

## Contract

```bash
pnpm exec vitest run tests/contract/imports.test.ts
```

Aligns with [contracts/openapi.yaml](./contracts/openapi.yaml).

## Manual UI smoke

1. Settings → Import (or equivalent entry).
2. Upload sample-shaped CSV (comma or semicolon).
3. Preview shows creates/skips/failures; cancel → no new ledger rows.
4. Confirm → rows appear on dashboard/accounts; re-import duplicates (v1).

## Sample header

```text
Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
```

See product spec for amount/date/`Wer` rules.
