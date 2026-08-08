import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { setUserCurrency } from "@/src/server/services/currency-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { ServiceError } from "@/src/server/api/service-error";
import { cleanupUser, createTestUser } from "./helpers";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("currency lock", () => {
  let fixture: Awaited<ReturnType<typeof createTestUser>>;

  beforeAll(async () => {
    fixture = await createTestUser("currency");
  });

  afterAll(async () => {
    await cleanupUser(fixture.user.id);
  });

  it("allows currency change before first transaction then locks (409)", async () => {
    const unlocked = await setUserCurrency(fixture.user.id, "USD");
    expect(unlocked.currency).toBe("USD");
    expect(unlocked.currencyLocked).toBe(false);

    // Re-fetch account after currency sync
    const account = await prisma.account.findFirstOrThrow({
      where: { userId: fixture.user.id },
    });

    await createTransaction(fixture.user.id, {
      type: "expense",
      title: "First",
      amountMinor: "100",
      accountId: account.id,
      categoryId: fixture.expenseCat.id,
      effectiveAt: "2026-08-01T00:00:00.000Z",
    });

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: fixture.user.id },
    });
    expect(user.currencyLocked).toBe(true);

    await expect(setUserCurrency(fixture.user.id, "EUR")).rejects.toMatchObject({
      code: "conflict",
    } satisfies Partial<ServiceError>);
  });
});
