# Feature Specification: CSV Transaction Import

**Feature Branch**: `005-csv-import`

**Created**: 2026-08-09

**Status**: Implemented

**Input**: User description: "please add an csv import of data" with a German export sample (Titel, Beschreibung, Betrag, Kategorie, Datum, Wer, Account, Geteilt) including incomes, expenses, transfer pairs, euro amounts with German grouping, and dates as DD.MM.YYYY.

## Clarifications

### Session 2026-08-09

- Q: Who’s rows get imported from a multi-person CSV? → A: Only rows where Wer matches the signed-in user’s display name; other rows are skipped and reported (each person imports their own lines)
- Q: Preview before writing ledger data? → A: Preview/parse first; user must explicitly confirm before any transactions are created
- Q: CSV delimiter? → A: Auto-detect comma or semicolon from the header row

### Session 2026-08-09 (analyze remediation)

- Zero-amount rows → status `failed` (not skipped)
- Category resolve → name + kind (income vs expense)
- Transfer pairs are never household-tagged (Geteilt ignored for `create_transfer`)
- Wer match identity → display name, else full email (case-insensitive); if both empty, import setup fails clearly
- US1 confirm resolves existing accounts/categories only; auto-create is US2

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Import a Compatible CSV into My Ledger (Priority: P1)

A signed-in user uploads a CSV in the documented export format and sees their matching rows become personal transactions (title, description, amount, category, date, account), with a clear summary of how many rows succeeded, were skipped, or failed.

**Why this priority**: Bulk migration from an existing spreadsheet/export is the core value; without a reliable import path, users must re-enter history manually.

**Independent Test**: Upload a fixture matching the sample columns; rows where “Wer” matches the importer identity become ledger entries with exact amounts and dates; non-matching rows are skipped; zero/invalid amounts **fail**; preview writes nothing.

**Acceptance Scenarios**:

1. **Given** a signed-in user and a well-formed CSV with the required header columns, **When** they run import, **Then** each eligible row creates one transaction with title from Titel, optional description from Beschreibung, category from Kategorie, account from Account, and effective date from Datum.
2. **Given** a Betrag like `2.800,00 €` or `- 90,87 €`, **When** imported, **Then** the stored amount equals the exact euro-and-cent value (2800.00 or 90.87) with sign meaning income (positive) vs expense (negative), and no floating-point drift vs independent arithmetic.
3. **Given** Datum `01.01.2026`, **When** imported, **Then** the transaction is dated 1 January 2026 (calendar day preserved; time MAY default to start-of-day in the product’s established date convention).
4. **Given** a file has been parsed, **When** the user views the preview, **Then** they see projected created / skipped / failed counts and row-level reasons **before** any ledger rows are written.
5. **Given** a preview is shown, **When** the user confirms, **Then** eligible rows are written and a final report reflects what was actually created; **When** the user cancels, **Then** no transactions, accounts, or categories are created by that run.

---

### User Story 2 - Map Accounts, Categories, Ownership, and Sharing Flags (Priority: P2)

Import resolves Account and Kategorie by name for the importer, respects Wer for ownership eligibility, and applies Geteilt for household tagging when the user has selected a household for the import.

**Why this priority**: Correct attribution and sharing are required for balances, Sankey, and household settlement to stay trustworthy after migration.

**Independent Test**: Fixture with known account/category names, Wer matching and non-matching rows, and Geteilt TRUE/FALSE; verify mapping, skips, and household tagging rules.

**Acceptance Scenarios**:

1. **Given** an Account name that already exists for the importer, **When** that row imports, **Then** the transaction uses that account (case-insensitive name match).
2. **Given** an Account or Kategorie name that does not exist for the importer, **When** import runs, **Then** the system creates the missing account/category for the importer (currency/kind inferred from the file and amount sign) or reports a clear failure if creation is impossible—never attaches to another user’s account.
3. **Given** a row whose Wer does not match the importer identity (display name, or email if name empty), **When** import runs, **Then** that row is skipped (not created under another person) and listed in the skip report.
4. **Given** Geteilt is FALSE, **When** imported, **Then** the transaction is personal (not household-tagged).
5. **Given** Geteilt is TRUE on a non-transfer row and the user selected a household they belong to, **When** confirmed, **Then** the transaction is tagged to that household using the split rules in effect for its date; if no household was selected, those rows **fail** with an explicit reason.
6. **Given** a transfer pair where either line has Geteilt TRUE, **When** imported as a transfer, **Then** the transfer is created without a household tag (Geteilt ignored for transfers).

---

### User Story 3 - Recognize Same-Person Transfer Pairs (Priority: P3)

Rows that represent moving money between the importer’s own accounts (sample pattern: same Titel and Datum, opposite-signed Beträge, one side Kategorie Transfer / outflow account, companion inflow on another account) import as a single transfer rather than unrelated income+expense that would distort cashflow.

**Why this priority**: The sample export encodes savings transfers as paired lines; treating them as normal income/expense would break leftover/shortfall and balances.

**Independent Test**: Fixture with paired Liechtenstein Life / SwissLife lines; import yields a balance-neutral transfer between the two accounts for the importer; unpaired Transfer rows remain ordinary expenses (or fail clearly).

**Acceptance Scenarios**:

1. **Given** two eligible rows for the same Wer (importer) with the same Titel and Datum, equal absolute Betrag, opposite signs, different Accounts, **When** imported, **Then** they are recorded as one transfer between those accounts (not as separate income and expense that inflate cashflow).
2. **Given** a negative Transfer-category row with no matching companion, **When** imported, **Then** it is imported as a normal expense (or skipped with reason)—never as a half-applied transfer that leaves accounts inconsistent.
3. **Given** a successful transfer import, **When** balances are checked, **Then** the sum of the two account effects is zero for that transfer amount.

---

### Edge Cases

- Extra empty trailing columns after Geteilt are ignored.
- Files may use `,` or `;` as delimiter; detection uses the header row.
- Header names may include incidental spaces (e.g. ` Betrag`); matching is by trimmed header name.
- Amounts with spaces and euro sign; thousands separators `.` and decimal `,`.
- Empty Beschreibung is allowed; empty Titel is rejected.
- Duplicate file upload: re-import MAY create duplicates unless the product later adds idempotency; v1 reports created counts honestly (no silent overwrite).
- Mixed currencies or missing € marker: fail the row if currency cannot be determined to match the target account.
- Very large files: import remains usable for typical personal history (thousands of rows), with progress or a clear “still working” state.
- UTF-8 with German characters (e.g. Berufsunfähigkeitsversicherung) preserved in title/description/category.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The product MUST allow a signed-in user to upload a CSV file using the column set: Titel, Beschreibung, Betrag, Kategorie, Datum, Wer, Account, Geteilt (trailing empty columns ignored). The field delimiter MUST be auto-detected as comma or semicolon from the header row; if neither yields the required headers, the upload MUST fail with a clear format error.
- **FR-001a**: Extra empty trailing columns after Geteilt MUST be ignored regardless of delimiter.
- **FR-002**: The product MUST parse Betrag in German euro notation (optional spaces, optional thousands `.`, decimal `,`, optional `€`, optional leading minus) into exact minor units with no floating-point money math.
- **FR-003**: Positive Betrag MUST import as income; negative Betrag MUST import as expense (amount magnitude exact); zero-amount rows MUST be marked **failed** with reason (not skipped).
- **FR-004**: Datum MUST be interpreted as `DD.MM.YYYY`.
- **FR-005**: Only rows whose Wer matches the importer identity MUST be eligible to create data; other rows MUST be skipped and reported. Importer identity for matching is: trimmed display name if non-empty, otherwise the user’s full email (case-insensitive). If neither display name nor email is available, preview/confirm MUST fail the whole upload with a clear setup error. Import MUST NOT write into another user’s ledger even when those users share a household.
- **FR-006**: Account MUST resolve by name (case-insensitive) for the importer. Kategorie MUST resolve by **name and kind** (income vs expense inferred from amount sign). On confirm, missing account/category names MUST be auto-created for the importer (currency/kind inferred) unless creation fails with a reported error. Preview MUST only project would-create names and MUST NOT persist them.
- **FR-007**: For non-transfer (`create_transaction`) rows: Geteilt FALSE MUST create a personal transaction; Geteilt TRUE MUST require a user-selected household for the import and tag that transaction to the household, or **fail** the row with reason if none selected.
- **FR-008**: Eligible opposite-signed pairs (same Titel, same Datum, same absolute amount, different Accounts, same Wer) MUST import as one own-account transfer; unpaired rows follow FR-003 as normal income/expense. Transfer actions MUST remain personal account movements: **Geteilt MUST be ignored** for paired transfers (no household tag on `create_transfer`).
- **FR-009**: Import MUST return a per-run report: created count, skipped count, failed count, and row-level reasons for skips/failures.
- **FR-010**: Import MUST be available from a discoverable place in the signed-in product (e.g. settings or a dedicated import entry) without requiring developers or database tools.
- **FR-011**: Import MUST be a two-step flow: (1) parse and preview projected outcomes with no ledger writes; (2) write only after explicit user confirmation. Canceling after preview MUST leave the ledger unchanged (including no account/category side-effects from that run).

### Security Requirements

- **SR-001**: Import MUST NOT create, modify, or attach transactions to another user’s personal accounts or categories.
- **SR-002**: Household tagging via Geteilt MUST only target a household where the importer is an active member.
- **SR-003**: Uploaded file contents MUST NOT be exposed to other users; error responses and logs MUST NOT include the full CSV body or other users’ row payloads.

### Calculation Requirements

- **CR-001**: Parsed amounts MUST equal independent decimal arithmetic on the euro string (exact cents).
- **CR-002**: Transfer imports MUST be balance-neutral across the two accounts for the transferred amount (exact).
- **CR-003**: Floating-point types MUST NOT be used for money parsing or persistence of imported amounts.

### Key Entities

- **Import file**: User-uploaded CSV conforming to the column contract.
- **Import row**: One data line mapped to title, description, amount, category name, date, person name, account name, shared flag.
- **Import report**: Outcome summary and row diagnostics for a single import run.
- **Transaction / Transfer**: Existing ledger concepts created by successful rows (personal income/expense or own-account transfer; optional household tag).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Using the sample-shaped fixture, 100% of rows where Wer matches the importer import with exact amounts and dates (or are correctly classified as transfer pairs per FR-008).
- **SC-002**: 100% of rows where Wer does not match the importer are skipped with a visible reason (zero silent creates under the wrong person).
- **SC-003**: In transfer-pair fixtures, account balances change by exact +A and −A with net zero across the pair.
- **SC-004**: Users can complete an import of a 100-row compatible file and understand the outcome (created/skipped/failed) without support intervention in a guided walkthrough.
- **SC-005**: Spot-check of 20 imported amounts against the CSV strings shows 100% cent-exact agreement.

## Assumptions

- Confirmed: v1 import is per signed-in user only; multi-person files work by each person importing their own Wer rows (or filtering the file); never writing into another user’s ledger.
- Wer matching uses profile display name when set; otherwise the account email. Users should align export “Wer” with that identity string.
- Currency for auto-created accounts defaults to EUR when the amount includes `€`; accounts with a different currency reject mismatched rows.
- Category kind for match/auto-create: income for positive amounts, expense for negative; transfer pairing does not require a destination income category when modeled as a transfer.
- Geteilt on transfer-pair lines is ignored (transfers are not household-tagged in v1).
- Re-import of the same file creates additional transactions (no deduplication key in v1).
- Preview-then-confirm is mandatory; side effects (including auto-created accounts/categories) occur only on confirm.
- Empty trailing CSV columns and BOM/UTF-8 encoding are tolerated.
- Delimiter is comma or semicolon via header auto-detect (confirmed); other delimiters are out of scope for v1.
- Settlement-generated rows are out of scope for special handling in v1 (imported like normal rows if present).
