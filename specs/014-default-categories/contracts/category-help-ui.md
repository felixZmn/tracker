# Contract: Category help UI

Surfaces that list or pick personal categories MUST remain **name-first**. Help text is optional and **on demand** (FR-012).

## Categories settings (`CategorySettings`)

- List shows **active** categories: name + kind (as today).
- If `helpText` is non-empty, show an info affordance per row; activating it reveals that row’s help text (popover, expandable detail, or equivalent).
- If `helpText` is empty/null, do not show always-on description text under the name.
- Create form: name + kind required; optional help text field.
- User can edit help text and rename via `PATCH` ([categories-api.md](./categories-api.md)).
- User can soft-archive a category from settings (confirm optional); archived rows leave the active list.

## Add Transaction / Edit Transaction category picker

- Options remain selectable by name among **active** categories (filtered by income/expense kind as today).
- When the selected or focused category has `helpText`, an info affordance reveals it without leaving the dialog.
- Do not render help text for every option simultaneously in the closed list.

## Copy expectations (acceptance)

- **Subscriptions** help (when revealed) guides recurring software / digital tools / personal SaaS (e.g. coding assistants).
- **Utilities** help guides household utilities and self-hosted / cloud VPS or server bills.

## Non-goals

- No separate “restore default help text” or “restore starter catalog” control in v1.
- No localized help strings in v1 (English only).
- No archived-category browser in v1 (unless already trivial); archive is retire-from-active-list only.
