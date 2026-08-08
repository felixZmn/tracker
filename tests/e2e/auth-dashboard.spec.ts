import { test, expect } from "@playwright/test";

/**
 * Smoke: OIDC mock login lands on dashboard.
 * Full OIDC requires a running IdP; this stub asserts the public surfaces compile
 * and the sign-in page is reachable. Extend with AUTH mock when IdP is available.
 */
test.describe("auth dashboard smoke", () => {
  test("sign-in page is reachable and OIDC-only", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /continue with oidc/i })).toBeVisible();
    await expect(page.getByText(/password login is not available/i)).toBeVisible();
  });

  test("OIDC mock login lands on dashboard", async ({ page }) => {
    test.skip(
      !process.env.E2E_OIDC_READY,
      "Set E2E_OIDC_READY=1 when a mock IdP is configured",
    );
    await page.goto("/sign-in");
    await page.getByRole("button", { name: /continue with oidc/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });
});
