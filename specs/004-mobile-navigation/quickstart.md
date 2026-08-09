# Quickstart: Validate Mobile Navigation

## Prerequisites

- App runnable locally (`pnpm dev`) with a signed-in session (existing e2e auth helpers or manual OIDC)
- Playwright installed as in the repo today

## Automated checks

```bash
pnpm exec playwright test tests/e2e/mobile-nav.spec.ts
```

**Expected** (see [contracts/ui-shell-nav.md](./contracts/ui-shell-nav.md)):

- Phone viewport (~390px): primary disclosure visible; Dashboard and Households reachable; horizontal primary nav not shown
- Wide viewport (≥640px): horizontal primary nav visible; phone disclosure not shown
- Choosing a phone menu link navigates to the correct path

## Manual smoke (required when `E2E_OIDC_READY` is unset)

1. Open DevTools device mode at 390×844, signed in.
2. Confirm a **Primary navigation** menu control reveals Dashboard and Households (not inside the avatar/profile menu).
3. Open each destination; panel closes; **Add** / Add transaction and profile (Settings / Sign out) still work.
4. Widen past 640px: horizontal Dashboard / Households links return; phone menu disappears.
5. Keyboard: Tab to menu, Enter/Space open, Escape closes and focus returns to the toggle.
