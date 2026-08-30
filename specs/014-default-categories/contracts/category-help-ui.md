# Contract: Category help UI

Surfaces that list or pick personal categories MUST remain **name-first**. Help text is optional and shown **permanently** below the category name or picker when non-empty (FR-012).

## Categories settings (`CategorySettings`)

- List shows **active** categories: name + kind (as today).
- If `helpText` is non-empty, show it as muted secondary text under the row (no info toggle).
- If `helpText` is empty/null, do not show description text under the name.
- Create form: name + kind required; optional help text field.
- User can edit help text and rename via `PATCH` ([categories-api.md](./categories-api.md)).
- User can soft-archive a category from settings (confirm optional); archived rows leave the active list.

## Add Transaction / Edit Transaction category picker

- Options remain selectable by name among **active** categories (filtered by income/expense kind as today).
- When the selected category has `helpText`, show it as muted text below the picker (always visible while that category is selected).
- Do not render help text for every option simultaneously in the closed list.

## Copy expectations (acceptance)

- **Subscriptions** help (when revealed) guides recurring software / digital tools / personal SaaS (e.g. coding assistants).
- **Utilities** help guides household utilities and self-hosted / cloud VPS or server bills.

## Non-goals

- No separate “restore default help text” or “restore starter catalog” control in v1.
- No localized help strings in v1 (English only).
- No archived-category browser in v1 (unless already trivial); archive is retire-from-active-list only.
