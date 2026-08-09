# Data Model: CSV Transaction Import

No new persistent Prisma models required for v1. Import produces existing `Account`, `Category`, `Transaction` (including transfers) rows on confirm.

## Ephemeral entities (parse/preview)

### CsvImportRow (parsed)

| Field | Type | Notes |
|-------|------|--------|
| lineNumber | number | 1-based data line (after header) |
| title | string | Titel (required non-empty) |
| description | string \| null | Beschreibung |
| amountMinor | bigint | Absolute magnitude |
| signedMinor | bigint | Positive income / negative expense from Betrag sign |
| categoryName | string | Kategorie |
| effectiveDate | date (UTC calendar day) | from DD.MM.YYYY |
| who | string | Wer (trimmed) |
| accountName | string | Account |
| shared | boolean | Geteilt TRUE/FALSE (case-insensitive) |

### CsvImportPlan (preview)

| Field | Notes |
|-------|--------|
| delimiter | `,` or `;` detected |
| importerIdentity | display name if non-empty, else email; used for Wer match |
| householdId | optional selection for Geteilt=TRUE on non-transfer rows |
| actions[] | projected creates: `transaction` \| `transfer` \| skip \| fail |
| accountsToCreate[] | names projected on preview; persisted only on confirm (US2 auto-create) |
| categoriesToCreate[] | { name, kind } projected on preview; persisted only on confirm |
| counts | created / skipped / failed projections |

### CsvImportAction

| kind | Meaning |
|------|---------|
| create_transaction | Unpaired income/expense (may be household-tagged if shared) |
| create_transfer | Paired opposite-signed rows → one personal transfer (never household-tagged) |
| skip | Wer mismatch |
| fail | Validation error (empty title, zero/bad amount, bad date, shared without household on non-transfer, currency mismatch, missing account/category when auto-create not yet enabled) |

## Persistent entities (existing)

- **Account** (importer-owned): match by name (case-insensitive); auto-create on confirm in US2 (currency EUR when `€` in file).
- **Category** (importer-owned): match by **name + kind**; auto-create on confirm in US2 (income vs expense from sign; transfers may not need destination category).
- **Transaction**: income/expense via existing create; transfer via existing transfer create (balance-neutral legs, personal only).
- **Household** (optional tag): only for `create_transaction` when `shared` and `householdId` is an active membership of importer — never for transfers.

## State transitions

```text
upload → parse → preview report (no DB writes)
preview → user cancel → end (no DB writes)
preview → user confirm → re-parse → create accounts/categories → create txs/transfers → final report
```

## Validation rules

- Required headers (trimmed): Titel, Beschreibung, Betrag, Kategorie, Datum, Wer, Account, Geteilt.
- Wer must equal importer identity (display name, else email; case-insensitive) to create.
- Zero amount → **fail** with reason.
- Geteilt true on non-transfer without householdId → **fail** those rows; Geteilt on transfer pairs ignored.
- Transfer pair accounts must both resolve (and auto-create when enabled) for importer and differ.
- Max rows/file size: enforce a documented limit in service (e.g. 5_000 rows / 2 MB) with clear error.
