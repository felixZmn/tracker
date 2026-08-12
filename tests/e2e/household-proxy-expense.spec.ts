import { test, expect } from "@playwright/test";

test.describe("household proxy expense create", () => {
  test.skip(
    !process.env.E2E_OIDC_READY,
    "Set E2E_OIDC_READY=1 when a mock IdP is configured",
  );

  test("member A can open Add Transaction and pick Expense for another member", async ({
    page,
  }) => {
    // Requires two active household members signed in as A via OIDC session.
    await page.goto("/dashboard");
    await page.getByRole("button", { name: /add transaction/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();

    const household = page.getByLabel("Household");
    await expect(household).toBeVisible();
    const count = await household.locator("option").count();
    if (count > 1) {
      await household.selectOption({ index: 1 });
      await expect(page.getByTestId("expense-for")).toBeVisible();
      const memberCount = await page
        .getByTestId("expense-for")
        .locator("option")
        .count();
      expect(memberCount).toBeGreaterThan(0);
    }
  });
});
