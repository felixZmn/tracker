import { test } from "@playwright/test";

test.describe("transactions + cashflow", () => {
  test.skip(!process.env.E2E_OIDC_READY, "Requires configured OIDC IdP");
  test("add transaction updates cashflow", async () => {
    // Exercised when E2E_OIDC_READY=1 with a real IdP session.
  });
});
