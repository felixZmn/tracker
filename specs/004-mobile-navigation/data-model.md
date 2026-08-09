# Data Model: Mobile Navigation

No persistent entities. This feature is ephemeral UI state in the signed-in shell.

## View entities

### Primary destination

| Field | Notes |
|-------|--------|
| label | `Dashboard` or `Households` |
| href | `/dashboard` or `/households` |

Same set as today’s wide header links.

### PrimaryNavMenu (client state)

| Field | Type | Notes |
|-------|------|--------|
| open | boolean | Disclosure open/closed |
| toggle focused / panel id | DOM | For aria-controls and Escape focus return |

### App shell composition

| Region | Phone (&lt; sm) | Tablet/Desktop (sm+) |
|--------|----------------|----------------------|
| Brand link | Visible | Visible |
| Horizontal primary nav | Hidden | Visible |
| PrimaryNavMenu disclosure | Visible | Hidden |
| Add transaction | Visible | Visible |
| ProfileMenu | Visible (account only) | Visible (account only) |

## State transitions

```text
closed --activate toggle--> open
open --Escape | outside click | choose link--> closed
```

Choosing a link also navigates via Next.js client navigation.

## Validation rules

- ProfileMenu MUST NOT gain Dashboard/Households entries.
- At sm+, PrimaryNavMenu MUST NOT be in the accessibility tree as a visible control (hidden via CSS/`hidden` pairing).
- Unauthenticated users never see AppShell (existing layout gate).
