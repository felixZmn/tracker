import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTransaction } from "@/src/server/services/transaction-service";
import { getCashflowOverview } from "@/src/server/services/cashflow-service";
import { cleanupUser, createTestUser } from "./helpers";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("GET dashboard/cashflow integration", () => {
  let fixture: Awaited<ReturnType<typeof createTestUser>>;

  beforeAll(async () => {
    fixture = await createTestUser("cashflow");
    await createTransaction(fixture.user.id, {
      type: "income",
      title: "Salary",
      amountMinor: "300000",
      accountId: fixture.account.id,
      categoryId: fixture.incomeCat.id,
      effectiveAt: "2026-08-10T09:00:00.000Z",
    });
    await createTransaction(fixture.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "120000",
      accountId: fixture.account.id,
      categoryId: fixture.expenseCat.id,
      effectiveAt: "2026-08-11T09:00:00.000Z",
    });
    // Outside month — must not count
    await createTransaction(fixture.user.id, {
      type: "expense",
      title: "July snack",
      amountMinor: "500",
      accountId: fixture.account.id,
      categoryId: fixture.expenseCat.id,
      effectiveAt: "2026-07-31T23:59:59.000Z",
    });
  });

  afterAll(async () => {
    await cleanupUser(fixture.user.id);
  });

  it("returns exact totals for UTC month", async () => {
    const overview = await getCashflowOverview(fixture.user.id, "2026-08");
    expect(overview.incomeTotalMinor).toBe("300000");
    expect(overview.expenseTotalMinor).toBe("120000");
    expect(overview.leftoverMinor).toBe("180000");
    expect(overview.currency).toBe("EUR");
  });
});
