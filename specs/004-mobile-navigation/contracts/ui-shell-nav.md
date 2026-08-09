# Contract: Signed-in Shell Primary Navigation

UI contract for `AppShell` primary destinations. No HTTP API changes.

## Destinations

| Label | Path |
|-------|------|
| Dashboard | `/dashboard` |
| Households | `/households` |

## Breakpoint behavior

Uses the same breakpoint as today’s horizontal nav (`sm`, 640px CSS width).

| Viewport | Horizontal `<nav aria-label="Primary">` | `PrimaryNavMenu` disclosure |
|----------|----------------------------------------|-----------------------------|
| width &lt; 640px | Not visible | Visible toggle; panel lists both destinations |
| width ≥ 640px | Visible with both links | Not visible |

## Disclosure behavior

1. Toggle has accessible name implying primary navigation (e.g. “Primary navigation” / “Menu”).
2. `aria-expanded` reflects open state; panel referenced via `aria-controls`.
3. Escape closes the panel and returns focus to the toggle.
4. Activating a destination navigates and closes the panel.
5. Outside pointer down closes the panel (same pattern as ProfileMenu).

## Non-goals

- Profile menu MUST remain Settings + Sign out only.
- No new routes or auth changes.
- No bottom tab bar.
