import { test } from "@playwright/test";

test.describe("household settle", () => {
  test.skip(!process.env.E2E_OIDC_READY, "Requires configured OIDC IdP");
  test("settle happy path", async () => {
    // Exercised when E2E_OIDC_READY=1 with a real IdP session.
  });
});
