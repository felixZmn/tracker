# Contract: Recurring settings UI

**Feature**: 016-recurring-settings-improvements | **Screen**: Settings → Recurring

## Page layout

| Viewport | Structure |
|----------|-----------|
| All | Header + help text + **Add rule** button + scrollable rule list |
| ≥1024px | List rows use **two-column grid**: content (min-width 0) \| actions (fixed width, right-aligned) |
| <1024px | Same grid; actions remain in right column; stacked content acceptable |

**MUST NOT** render a persistent add/edit form below the list (FR-006a).

## Help text

MUST state that recurring transactions are generated automatically on schedule (background job), not when opening the dashboard (FR-008).

## Rule list row

Each row displays:

1. **Title** (font-medium); paused badge when `active === false`
2. **Metadata line** (muted, text-xs): kind · day · amount · household/proxy hints
3. **Description** (optional, muted, text-xs, `truncate` one line) when non-empty (FR-005)
4. **Generation warning** (text-danger, text-xs) when `generationWarning` set — must not push actions to a new row on desktop (FR-007)

**Actions** (text-xs links, same order every row): **Edit** · **Pause/Resume** · **Delete**

Transfer rows: metadata includes `transfer` kind and may show `From → To` account names.

## RecurringRuleDialog (add / edit)

### Shell (match existing dialogs)

- Fixed overlay `bg-black/30`, centered panel `max-w-md`, `role="dialog"`, `aria-modal="true"`, labelled title
- Backdrop click dismisses (add: discard; edit: confirm if dirty — optional v1: discard like TransferDialog)
- Focus first field on open; trap focus within dialog

### Modes

| Mode | Title | Kind selector | Household |
|------|-------|---------------|-----------|
| Add | Add recurring rule | Enabled (3 tabs) | Editable for expense |
| Edit | Edit recurring rule | **Read-only** | **Read-only** when set |

### Kind tabs

`Expense` | `Income` | `Transfer`

| Kind | Fields shown |
|------|----------------|
| Expense | title, description, amount, household (optional), expense-for (if household), account, category, dayOfMonth |
| Income | title, description, amount, account, category (income), dayOfMonth |
| Transfer | title, description, amount, **from account**, **to account**, dayOfMonth — **no** household, category, or proxy |

### Field requirements

- Title: required, max 200
- Description: optional, max 2000, textarea
- Amount: required, decimal input → minor units (same as other dialogs)
- Day of month: 1–31, labelled UTC

### Submit

- Add → `POST /api/v1/recurring`
- Edit → `PATCH /api/v1/recurring/{id}`
- On success: close dialog, refresh list
- On validation error: inline `role="alert"` message (existing pattern)

## Accessibility

- All inputs have visible `<label>` or `aria-label`
- Kind tabs: `role="tablist"` or button group with `aria-pressed` / clear selected state
- Read-only kind/household on edit: use `disabled` controls + visible note “Type cannot be changed” / “Household cannot be changed”

## Visual regression target (SC-004)

At 1280px width, 10 rules fixture: action links share x-position within ±2px tolerance (layout test asserts grid class structure or snapshot).
