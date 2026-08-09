import { test, expect } from "@playwright/test";

/**
 * Viewport matrix for AppShell primary navigation.
 * Requires a signed-in session (same gate as other authenticated e2e).
 */
test.describe("mobile navigation", () => {
  test.skip(
    !process.env.E2E_OIDC_READY,
    "Set E2E_OIDC_READY=1 when a mock IdP is configured",
  );

  test.beforeEach(async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: /continue with oidc/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test("phone viewport: primary disclosure reaches Dashboard and Households", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");

    const primaryNav = page.getByRole("navigation", { name: "Primary" });
    await expect(primaryNav).toBeHidden();

    const toggle = page.getByRole("button", { name: "Primary navigation" });
    await expect(toggle).toBeVisible();
    await toggle.click();

    const menu = page.getByRole("menu", { name: "Primary navigation" });
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Households" }).click();
    await expect(page).toHaveURL(/\/households/);

    await toggle.click();
    await menu.getByRole("menuitem", { name: "Dashboard" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await expect(page.getByRole("button", { name: "Add transaction" })).toBeVisible();
  });

  test("wide viewport: horizontal primary nav visible, phone disclosure hidden", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/dashboard");

    const primaryNav = page.getByRole("navigation", { name: "Primary" });
    await expect(primaryNav).toBeVisible();
    await expect(primaryNav.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(primaryNav.getByRole("link", { name: "Households" })).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Primary navigation" }),
    ).toBeHidden();
  });

  test("phone viewport: Escape closes primary nav and returns focus to toggle", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");

    const toggle = page.getByRole("button", { name: "Primary navigation" });
    await toggle.click();
    await expect(
      page.getByRole("menu", { name: "Primary navigation" }),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("menu", { name: "Primary navigation" }),
    ).toHaveCount(0);
    await expect(toggle).toBeFocused();
  });
});
